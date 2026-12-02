// Bộ đánh giá: luật chung cho MỌI mục tiêu. Đầu vào: cấu hình + sự kiện + nhịp tim importer.
import { nextPeriodStart, parseDuration, parseLocalDate, periodLabel, periodStart } from './time.js';

export const MAINT_RANK = { grey: 4, red: 3, yellow: 2, green: 1, paused: 0, pending: 0 };
export const EFFECT_RANK = { red: 3, yellow: 2, green: 1, none: 0 };
const DEFAULT_WINDOW = { day: 14, week: 8, month: 6 };

function aggregate(evs, action) {
  if (action.aggregate === 'count') return evs.length;
  const vals = evs.map((e) => e[action.field]).filter((v) => typeof v === 'number');
  if (!vals.length) return 0;
  const sum = vals.reduce((a, b) => a + b, 0);
  if (action.aggregate === 'sum') return sum;
  if (action.aggregate === 'max') return Math.max(...vals);
  return sum / vals.length;
}

const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

function effectLevel(effect, th) {
  if (effect === null) return 'none';
  if (effect >= th.effect_green) return 'green';
  if (effect >= th.effect_yellow) return 'yellow';
  return 'red';
}

/** Tình trạng nhịp tim của importer -> có tin được dữ liệu tới thời điểm nào. */
export function evaluateSignal(goal, runs, now) {
  if (!goal.importer) return { state: 'manual', asOf: now };
  const every = parseDuration(goal.importer.every);
  const staleAfter = goal.importer.stale_after ? parseDuration(goal.importer.stale_after) : every * 3;
  const startMs = Math.min(now, parseLocalDate(goal.start));
  const { last, lastOk } = runs ?? {};
  if (!last) return { state: 'waiting', asOf: startMs };
  if (!lastOk) return { state: 'lost', error: last.error, asOf: startMs, dataUntil: null, lastRun: last.finished_ms };
  if (now - lastOk.finished_ms > staleAfter) {
    return { state: 'lost', error: last.ok ? null : last.error, asOf: lastOk.finished_ms, dataUntil: lastOk.finished_ms, lastRun: last.finished_ms };
  }
  if (!last.ok) return { state: 'flaky', error: last.error, asOf: lastOk.finished_ms, dataUntil: lastOk.finished_ms, lastRun: last.finished_ms };
  return { state: 'ok', asOf: now, dataUntil: lastOk.finished_ms, lastRun: last.finished_ms };
}

/** Đánh giá một hành động duy trì tại thời điểm asOf. */
export function evaluateAction(goal, action, events, asOf) {
  const th = goal.thresholds;
  const target = action.target ?? action.min;
  const base = {
    id: action.id, name: action.name, period: action.period, aggregate: action.aggregate,
    unit: action.unit ?? (action.aggregate === 'count' ? 'lần' : ''), min: action.min, target,
    assignee: action.assignee ?? goal.assignee ?? null,
  };
  const first = periodStart(parseLocalDate(goal.start), action.period);
  const cur = periodStart(asOf, action.period);
  if (first > cur) {
    return { ...base, maintenance: 'pending', missed: 0, effect: null, effectLevel: 'none', atRisk: false, periods: [], current: null, selfRatio: 0 };
  }
  const goalStart = parseLocalDate(goal.start);
  const pauses = goal.paused.map((p) => [parseLocalDate(p.from), nextPeriodStart(parseLocalDate(p.to), 'day')]);

  const buckets = new Map();
  let lastEventMs = null;
  for (const e of events) {
    if (e.action !== action.id || e.at_ms < goalStart || e.at_ms > asOf) continue;
    const k = periodStart(e.at_ms, action.period);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(e);
    lastEventMs = Math.max(lastEventMs ?? 0, e.at_ms);
  }

  const periods = [];
  for (let s = first; s <= cur; s = nextPeriodStart(s, action.period)) {
    const end = nextPeriodStart(s, action.period);
    const evs = buckets.get(s) ?? [];
    const value = aggregate(evs, action);
    const met = evs.length > 0 && value >= action.min;
    const pausedMs = pauses.reduce((t, [a, b]) => t + overlap(s, end, a, b), 0);
    periods.push({
      start: s, end, label: periodLabel(s, action.period), open: end > asOf,
      count: evs.length, value, met,
      score: evs.length ? Math.min(value / target, 1) : null,
      paused: !met && pausedMs >= (end - s) / 2,
      self: evs.filter((e) => e.trust === 'self').length,
    });
  }

  // DUY TRÌ: nhịp hiện tại đã đạt -> xanh; nếu chưa, đếm số nhịp đã đóng bị lỡ liên tiếp gần nhất.
  const current = periods.at(-1);
  let missed = 0;
  if (!current.met) {
    for (let i = periods.length - 2; i >= 0; i--) {
      const p = periods[i];
      if (p.met) break;
      if (p.paused) continue;
      missed++;
    }
  }
  let maintenance;
  if (current.paused) maintenance = 'paused';
  else if (missed >= th.grey_after) maintenance = 'grey';
  else if (missed >= th.red_after) maintenance = 'red';
  else if (missed >= th.yellow_after) maintenance = 'yellow';
  else if (!current.met && !periods.slice(0, -1).some((p) => !p.paused)) maintenance = 'pending';
  else maintenance = 'green';

  // HIỆU QUẢ: trung bình điểm (giá trị / target, tối đa 1) của các nhịp ĐÃ ĐÓNG có hoạt động.
  const win = th.window ?? DEFAULT_WINDOW[action.period];
  const recentClosed = periods.filter((p) => !p.open && !p.paused).slice(-win);
  const active = recentClosed.filter((p) => p.count > 0);
  const effect = active.length ? active.reduce((t, p) => t + p.score, 0) / active.length : null;

  const totalEv = recentClosed.reduce((t, p) => t + p.count, 0) + current.count;
  const selfEv = recentClosed.reduce((t, p) => t + p.self, 0) + current.self;

  const elapsed = (asOf - current.start) / (current.end - current.start);
  const atRisk = !current.met && !current.paused && maintenance !== 'grey' && elapsed >= th.at_risk;

  const strip = periods.slice(-win).map((p) => ({
    label: p.label, value: p.value, count: p.count,
    cell: p.met
      ? (p.score >= th.effect_green ? 'good' : 'weak')
      : p.open ? (p.count ? 'partial-open' : 'open')
        : p.paused ? 'paused' : p.count ? 'partial' : 'miss',
  }));

  return {
    ...base, maintenance, missed, effect, effectLevel: effectLevel(effect, th), atRisk,
    deadline: current.end, lastEventMs,
    current: { label: current.label, value: current.value, count: current.count, met: current.met },
    selfRatio: totalEv ? selfEv / totalEv : 0,
    strip,
  };
}

const worst = (items, rank) => items.reduce((a, b) => (rank[b] > rank[a] ? b : a));

/** Đánh giá cả mục tiêu: màu mục tiêu = màu của hành động tệ nhất. */
export function evaluateGoal(goal, events, runs, now) {
  const signal = evaluateSignal(goal, runs, now);
  let actions = goal.actions.map((a) => evaluateAction(goal, a, events, signal.asOf));
  // Importer chưa từng lấy được dữ liệu -> không có căn cứ để tô màu
  const noData = signal.state === 'waiting' || (signal.state === 'lost' && !signal.dataUntil);
  if (noData) actions = actions.map((a) => ({ ...a, maintenance: 'pending', missed: 0, atRisk: false }));
  const maintenance = worst(actions.map((a) => a.maintenance), MAINT_RANK);
  const effectLevelG = worst(actions.map((a) => a.effectLevel), EFFECT_RANK);
  const effects = actions.map((a) => a.effect).filter((v) => v !== null);
  const lead = actions.find((a) => a.maintenance === maintenance) ?? actions[0];
  return {
    id: goal.id, name: goal.name, role: goal.role, owner: goal.owner, assignee: goal.assignee ?? null,
    guide: goal.guide ?? null, workplace: goal.workplace ?? null, note: goal.note ?? null,
    importer: goal.importer?.type ?? null,
    signal, asOf: signal.asOf,
    maintenance, missed: lead.missed, period: lead.period,
    effect: effects.length ? Math.min(...effects) : null, effectLevel: effectLevelG,
    atRisk: actions.some((a) => a.atRisk),
    actions,
  };
}

/** Thứ tự ưu tiên trên dashboard: đỏ -> vàng -> xám -> sắp rớt -> xanh. */
export function severity(g) {
  const m = { red: 50, yellow: 40, grey: 30, green: 10, paused: 0, pending: 0 }[g.maintenance];
  const signal = g.signal.state === 'lost' ? 5 : 0;
  return m + (g.atRisk ? 8 : 0) + EFFECT_RANK[g.effectLevel] + signal;
}
