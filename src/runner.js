// Chạy importer theo lịch và ghi nhịp tim. Importer chỉ được ĐỌC nguồn và trả về sự kiện chuẩn.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getState, recordRun, runsFor, saveEvents, setState } from './store.js';
import { parseDuration } from './time.js';

const TIMEOUT_MS = 120_000;

async function loadImporter(root, type) {
  const file = path.join(root, 'importers', `${type}.js`);
  const mod = await import(pathToFileURL(file).href);
  if (typeof mod.run !== 'function') throw new Error(`importers/${type}.js phải export hàm run()`);
  return mod;
}

/**
 * Chạy importer của một mục tiêu.
 * dryRun = true: chỉ trả về sự kiện, không ghi gì (dùng để thử importer mới).
 */
export async function runImporter(db, root, goal, { dryRun = false } = {}) {
  if (!goal.importer) throw new Error(`Mục tiêu "${goal.id}" không có importer (nhập tay)`);
  const started = Date.now();
  const state = getState(db, goal.id);
  let result;
  try {
    const mod = await loadImporter(root, goal.importer.type);
    const ctx = { goal, params: goal.importer.params, state: structuredClone(state), root, now: started };
    result = await Promise.race([
      mod.run(ctx),
      new Promise((_, rej) => setTimeout(() => rej(new Error(`Quá thời gian ${TIMEOUT_MS / 1000}s`)), TIMEOUT_MS).unref()),
    ]);
    if (!result || !Array.isArray(result.events)) throw new Error('run() phải trả về { events: [...] }');
  } catch (err) {
    if (!dryRun) recordRun(db, { goal: goal.id, started_ms: started, finished_ms: Date.now(), ok: false, error: err.message });
    return { ok: false, error: err.message };
  }

  const source = goal.importer.type;
  const events = result.events.map((e) => ({ source, trust: 'auto', ...e }));
  if (dryRun) return { ok: true, dryRun: true, events, state: result.state };

  const { saved, invalid } = saveEvents(db, goal, events);
  const ok = invalid.length === 0;
  const error = ok ? null : `${invalid.length} sự kiện sai chuẩn, ví dụ #${invalid[0].index}: ${invalid[0].issues.join('; ')}`;
  if (result.state !== undefined) setState(db, goal.id, result.state);
  recordRun(db, { goal: goal.id, started_ms: started, finished_ms: Date.now(), ok, error, fetched: events.length, invalid: invalid.length });
  return { ok, error, fetched: events.length, saved, invalid };
}

/** Bộ lập lịch: mỗi 30 giây xem importer nào tới hạn thì chạy. */
export function startScheduler(db, root, getGoals, log = console.log) {
  const running = new Set();
  const tick = async () => {
    const { goals } = getGoals();
    for (const g of goals) {
      if (!g.importer || g.archived || running.has(g.id)) continue;
      let every;
      try { every = parseDuration(g.importer.every); } catch { continue; }
      const { last } = runsFor(db, g.id);
      if (last && Date.now() - last.started_ms < every) continue;
      running.add(g.id);
      runImporter(db, root, g)
        .then((r) => log(`[importer] ${g.id}: ${r.ok ? `ok, ${r.fetched} sự kiện` : `LỖI: ${r.error}`}`))
        .catch((err) => log(`[importer] ${g.id}: LỖI: ${err.message}`))
        .finally(() => running.delete(g.id));
    }
  };
  tick();
  const timer = setInterval(tick, 30_000);
  return () => clearInterval(timer);
}
