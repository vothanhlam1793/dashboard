import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GoalSchema } from '../src/schema.js';
import { evaluateGoal, evaluateSignal } from '../src/evaluate.js';
import { parseEventTime } from '../src/time.js';

const goal = (extra = {}) => GoalSchema.parse({
  id: 'chay', name: 'Chạy', role: 'Bản thân', owner: 'Tôi', start: '2026-11-01',
  actions: [{ id: 'chay', name: 'Chạy', period: 'day', aggregate: 'sum', min: 1, target: 2, unit: 'km' }],
  ...extra,
});
const ev = (at, value, trust = 'auto') => ({ action: 'chay', at_ms: parseEventTime(at), value, trust });
const NOW = parseEventTime('2026-11-20 10:00');
const days = (from, to, value) => {
  const out = [];
  for (let d = from; d <= to; d++) out.push(ev(`2026-11-${String(d).padStart(2, '0')} 06:00`, value));
  return out;
};

test('làm đủ mỗi ngày -> xanh / xanh', () => {
  const g = evaluateGoal(goal(), days(1, 19, 2), null, NOW);
  assert.equal(g.maintenance, 'green');
  assert.equal(g.effectLevel, 'green');
  assert.equal(g.effect, 1);
});

test('chạy 1km thay vì 2km -> duy trì xanh, hiệu quả đỏ (50%)', () => {
  const g = evaluateGoal(goal(), days(1, 19, 1), null, NOW);
  assert.equal(g.maintenance, 'green');
  assert.equal(g.effect, 0.5);
  assert.equal(g.effectLevel, 'red');
});

test('lỡ 1 ngày -> vàng, 2 ngày -> đỏ, 4 ngày -> xám', () => {
  assert.equal(evaluateGoal(goal(), days(1, 18, 2), null, NOW).maintenance, 'yellow');
  assert.equal(evaluateGoal(goal(), days(1, 17, 2), null, NOW).maintenance, 'red');
  assert.equal(evaluateGoal(goal(), days(1, 15, 2), null, NOW).maintenance, 'grey');
});

test('ghi nhận trong nhịp hiện tại -> xanh trở lại ngay', () => {
  const g = evaluateGoal(goal(), [...days(1, 10, 2), ev('2026-11-20 06:00', 2)], null, NOW);
  assert.equal(g.maintenance, 'green');
});

test('ngày đầu chưa đạt -> chờ, không tính trước sự kiện tối nay', () => {
  const g = goal({ start: '2026-11-20' });
  const evening = ev('2026-11-20 21:00', 2);
  const morning = evaluateGoal(g, [evening], null, NOW);
  assert.equal(morning.maintenance, 'pending');
  assert.equal(morning.actions[0].current.count, 0);
  assert.equal(evaluateGoal(g, [evening], null, evening.at_ms).maintenance, 'green');
});

test('sự kiện trước ngày bắt đầu không lấp chỉ tiêu của tuần đầu', () => {
  const g = goal({ start: '2026-11-18', actions: [{ id: 'chay', name: 'Gym', period: 'week' }] });
  const r = evaluateGoal(g, [ev('2026-11-17 18:00', 1)], null, NOW);
  assert.equal(r.maintenance, 'pending');
  assert.equal(r.actions[0].current.count, 0);
});

test('làm dưới mức tối thiểu không tính là duy trì', () => {
  const g = evaluateGoal(goal(), [...days(1, 18, 2), ev('2026-11-19 06:00', 0.5)], null, NOW);
  assert.equal(g.maintenance, 'yellow');
});

test('ngày tạm dừng không bị tính là lỡ', () => {
  const g = evaluateGoal(goal({ paused: [{ from: '2026-11-16', to: '2026-11-19' }] }), days(1, 15, 2), null, NOW);
  assert.equal(g.maintenance, 'green');
});

test('sắp hết nhịp mà chưa làm -> báo sắp rớt', () => {
  const late = parseEventTime('2026-11-20 20:00');
  const g = evaluateGoal(goal(), days(1, 19, 2), null, late);
  assert.equal(g.maintenance, 'green');
  assert.equal(g.atRisk, true);
  assert.equal(evaluateGoal(goal(), days(1, 19, 2), null, NOW).atRisk, false);
});

test('nhịp tuần, đếm số lần', () => {
  const g = goal({ actions: [{ id: 'chay', name: 'Gym', period: 'week', aggregate: 'count', min: 2, target: 3 }] });
  // tuần 2–8/11: 3 lần, tuần 9–15/11: 2 lần, tuần 16–22/11 (hiện tại): 0
  const evs = ['02', '04', '06', '10', '12'].map((d) => ev(`2026-11-${d} 18:00`));
  const r = evaluateGoal(g, evs, null, NOW);
  assert.equal(r.maintenance, 'green');
  assert.ok(Math.abs(r.effect - (1 + 2 / 3) / 2) < 1e-9);
});

test('importer mất tín hiệu -> màu đóng băng tại lần lấy dữ liệu cuối', () => {
  const g = goal({ importer: { type: 'csv', every: '1h' } });
  const lastOk = { ok: 1, started_ms: parseEventTime('2026-11-15 12:00'), finished_ms: parseEventTime('2026-11-15 12:00') };
  const s = evaluateSignal(g, { last: { ...lastOk, ok: 0, error: 'mất kết nối' }, lastOk }, NOW);
  assert.equal(s.state, 'lost');
  // Dữ liệu chỉ tới 14/11 nhưng không bị phạt các ngày sau đó
  const r = evaluateGoal(g, days(1, 14, 2), { last: { ...lastOk, ok: 0 }, lastOk }, NOW);
  assert.equal(r.maintenance, 'green');
});

test('importer lỗi gần mốc đóng kỳ -> chưa tính thêm kỳ lỡ', () => {
  const g = goal({ importer: { type: 'csv', every: '1h' } });
  const lastOk = { ok: 1, finished_ms: parseEventTime('2026-11-19 23:30') };
  const now = parseEventTime('2026-11-20 00:30');
  const last = { ok: 0, error: 'nguồn chưa cập nhật', finished_ms: now };
  const r = evaluateGoal(g, days(1, 18, 2), { last, lastOk }, now);
  assert.equal(r.signal.state, 'flaky');
  assert.equal(r.asOf, lastOk.finished_ms);
  assert.equal(r.maintenance, 'green');
  assert.equal(r.missed, 0);
});

test('cấu hình sai bị từ chối', () => {
  assert.throws(() => goal({ actions: [{ id: 'x', name: 'x', period: 'day', min: 3, target: 2 }] }));
  assert.throws(() => goal({ thresholds: { red_after: 5, grey_after: 3 } }));
  assert.throws(() => goal({ mau: 'xanh' }));
});
