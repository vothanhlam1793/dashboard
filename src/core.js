// Lõi dùng chung cho mọi "cửa": web server, CLI, và MCP sau này.
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGoals } from './config.js';
import { evaluateGoal, severity } from './evaluate.js';
import { runImporter } from './runner.js';
import { auditFor, eventsFor, openDb, runsFor, saveEvents, syncSnapshots } from './store.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function createCore(root = ROOT, dbFile = process.env.MONITOR_DB ?? path.join(root, 'data', 'monitor.db')) {
  const db = openDb(dbFile);

  const getGoals = () => loadGoals(root);

  function findGoal(id) {
    const { goals } = getGoals();
    const g = goals.find((x) => x.id === id);
    if (!g) throw new Error(`Không có mục tiêu "${id}" (hoặc file cấu hình đang lỗi — chạy "npm run check")`);
    return g;
  }

  /** Bức tranh toàn cảnh cho dashboard. */
  function status(now = Date.now()) {
    const { goals, errors } = getGoals();
    const changes = syncSnapshots(db, goals);
    const evaluated = goals
      .filter((g) => !g.archived)
      .map((g) => ({ ...evaluateGoal(g, eventsFor(db, g.id), runsFor(db, g.id), now), configChangedMs: changes.get(g.id) ?? null }))
      .sort((a, b) => severity(b) - severity(a) || a.name.localeCompare(b.name, 'vi'));
    return { now, goals: evaluated, errors };
  }

  /** Ghi nhận tay (tự khai). */
  function logManual(goalId, input) {
    const goal = findGoal(goalId);
    const list = Array.isArray(input) ? input : [input];
    const events = list.map((e) => ({
      at: new Date().toISOString(),
      source_ref: crypto.randomUUID(),
      ...e,
      goal: goalId,
      source: 'manual',
      trust: 'self',
    }));
    return saveEvents(db, goal, events);
  }

  const runNow = (goalId, opts) => runImporter(db, root, findGoal(goalId), opts);
  const history = (goalId) => ({ events: eventsFor(db, goalId), audit: auditFor(db, goalId) });

  return { db, root, getGoals, findGoal, status, logManual, runNow, history };
}
