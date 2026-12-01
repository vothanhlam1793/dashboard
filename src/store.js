// Kho dữ liệu của hệ giám sát (SQLite có sẵn trong Node).
// Lưu sự kiện thô; màu luôn được tính lại từ sự kiện + cấu hình, không bao giờ lưu cứng.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { EventSchema, formatIssues } from './schema.js';
import { parseEventTime } from './time.js';

export function openDb(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY,
      goal TEXT NOT NULL, action TEXT NOT NULL, at_ms INTEGER NOT NULL,
      value REAL, score REAL, actor TEXT,
      source TEXT NOT NULL, source_ref TEXT NOT NULL,
      evidence TEXT, note TEXT, trust TEXT NOT NULL,
      imported_ms INTEGER NOT NULL,
      UNIQUE (goal, source, source_ref)
    );
    CREATE INDEX IF NOT EXISTS events_goal ON events (goal, action, at_ms);
    CREATE TABLE IF NOT EXISTS importer_runs (
      id INTEGER PRIMARY KEY, goal TEXT NOT NULL,
      started_ms INTEGER NOT NULL, finished_ms INTEGER NOT NULL,
      ok INTEGER NOT NULL, error TEXT, fetched INTEGER, invalid INTEGER
    );
    CREATE INDEX IF NOT EXISTS runs_goal ON importer_runs (goal, started_ms);
    CREATE TABLE IF NOT EXISTS importer_state (goal TEXT PRIMARY KEY, state TEXT);
    CREATE TABLE IF NOT EXISTS goal_snapshot (goal TEXT PRIMARY KEY, config TEXT NOT NULL, changed_ms INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS goal_audit (
      id INTEGER PRIMARY KEY, goal TEXT NOT NULL, at_ms INTEGER NOT NULL, old TEXT, new TEXT
    );
  `);
  return db;
}

/**
 * Kiểm tra và ghi sự kiện. Trùng (goal, source, source_ref) thì cập nhật, không nhân đôi.
 * Trả về { saved, invalid: [{ index, issues }] }.
 */
export function saveEvents(db, goal, rawEvents) {
  const actionIds = new Set(goal.actions.map((a) => a.id));
  const stmt = db.prepare(`
    INSERT INTO events (goal, action, at_ms, value, score, actor, source, source_ref, evidence, note, trust, imported_ms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (goal, source, source_ref) DO UPDATE SET
      action = excluded.action, at_ms = excluded.at_ms, value = excluded.value, score = excluded.score,
      actor = excluded.actor, evidence = excluded.evidence, note = excluded.note, trust = excluded.trust,
      imported_ms = excluded.imported_ms
  `);
  const invalid = [];
  let saved = 0;
  const now = Date.now();
  db.exec('BEGIN');
  try {
    rawEvents.forEach((raw, index) => {
      const r = EventSchema.safeParse({ goal: goal.id, ...raw });
      if (!r.success) return invalid.push({ index, issues: formatIssues(r.error) });
      const e = r.data;
      const issues = [];
      if (e.goal !== goal.id) issues.push(`goal: sự kiện thuộc "${e.goal}", không phải "${goal.id}"`);
      if (!actionIds.has(e.action)) issues.push(`action: "${e.action}" không có trong mục tiêu`);
      let atMs;
      try { atMs = parseEventTime(e.at); } catch (err) { issues.push(`at: ${err.message}`); }
      if (issues.length) return invalid.push({ index, issues });
      stmt.run(e.goal, e.action, atMs, e.value ?? null, e.score ?? null, e.actor ?? null, e.source,
        e.source_ref, e.evidence ?? null, e.note ?? null, e.trust, now);
      saved++;
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { saved, invalid };
}

export function eventsFor(db, goalId) {
  return db.prepare('SELECT * FROM events WHERE goal = ? ORDER BY at_ms').all(goalId);
}

export function runsFor(db, goalId) {
  const last = db.prepare('SELECT * FROM importer_runs WHERE goal = ? ORDER BY started_ms DESC LIMIT 1').get(goalId);
  const lastOk = db.prepare('SELECT * FROM importer_runs WHERE goal = ? AND ok = 1 ORDER BY started_ms DESC LIMIT 1').get(goalId);
  return { last, lastOk };
}

export function recordRun(db, run) {
  db.prepare(`INSERT INTO importer_runs (goal, started_ms, finished_ms, ok, error, fetched, invalid) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(run.goal, run.started_ms, run.finished_ms, run.ok ? 1 : 0, run.error ?? null, run.fetched ?? 0, run.invalid ?? 0);
  // Chỉ giữ 200 lần chạy gần nhất mỗi mục tiêu
  db.prepare(`DELETE FROM importer_runs WHERE goal = ? AND id NOT IN
    (SELECT id FROM importer_runs WHERE goal = ? ORDER BY started_ms DESC LIMIT 200)`).run(run.goal, run.goal);
}

export function getState(db, goalId) {
  const row = db.prepare('SELECT state FROM importer_state WHERE goal = ?').get(goalId);
  return row ? JSON.parse(row.state) : {};
}

export function setState(db, goalId, state) {
  db.prepare(`INSERT INTO importer_state (goal, state) VALUES (?, ?)
    ON CONFLICT (goal) DO UPDATE SET state = excluded.state`).run(goalId, JSON.stringify(state ?? {}));
}

/**
 * Ghi nhật ký mỗi khi cấu hình mục tiêu thay đổi (ai đó hạ target, thêm tạm dừng...).
 * Trả về Map goalId -> thời điểm đổi cấu hình gần nhất.
 */
export function syncSnapshots(db, goals) {
  const get = db.prepare('SELECT config, changed_ms FROM goal_snapshot WHERE goal = ?');
  const upsert = db.prepare(`INSERT INTO goal_snapshot (goal, config, changed_ms) VALUES (?, ?, ?)
    ON CONFLICT (goal) DO UPDATE SET config = excluded.config, changed_ms = excluded.changed_ms`);
  const audit = db.prepare('INSERT INTO goal_audit (goal, at_ms, old, new) VALUES (?, ?, ?, ?)');
  const changes = new Map();
  const now = Date.now();
  for (const g of goals) {
    const { _file, ...cfg } = g;
    const json = JSON.stringify(cfg);
    const prev = get.get(g.id);
    if (!prev || prev.config !== json) {
      audit.run(g.id, now, prev?.config ?? null, json);
      // Lần đầu thấy mục tiêu: ghi nhật ký "tạo mới" nhưng không coi là "đổi cấu hình"
      const changed = prev ? now : 0;
      upsert.run(g.id, json, changed);
      changes.set(g.id, changed);
    } else {
      changes.set(g.id, prev.changed_ms);
    }
  }
  return changes;
}

export function auditFor(db, goalId, limit = 20) {
  return db.prepare('SELECT at_ms, old, new FROM goal_audit WHERE goal = ? ORDER BY at_ms DESC LIMIT ?').all(goalId, limit);
}
