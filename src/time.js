// Tính nhịp theo giờ địa phương của máy chạy (Việt Nam: UTC+7, không có giờ mùa hè).
// Tuần bắt đầu từ thứ Hai.

export const PERIOD_NAMES = { day: 'ngày', week: 'tuần', month: 'tháng' };
export const CURRENT_NAMES = { day: 'Hôm nay', week: 'Tuần này', month: 'Tháng này' };

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' -> 0h giờ địa phương (ms) */
export function parseLocalDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

/** Thời điểm sự kiện: 'YYYY-MM-DD', 'YYYY-MM-DD HH:mm[:ss]' (giờ địa phương) hoặc ISO có múi giờ. */
export function parseEventTime(s) {
  if (s instanceof Date) return s.getTime();
  if (typeof s === 'number') return s;
  const str = String(s).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(str);
  if (m) {
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)).getTime();
  }
  const t = Date.parse(str);
  if (Number.isNaN(t)) throw new Error(`Không đọc được thời gian: "${str}"`);
  return t;
}

export function periodStart(ms, period) {
  const d = new Date(ms);
  const y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  switch (period) {
    case 'day': return new Date(y, m, day).getTime();
    case 'week': return new Date(y, m, day - ((d.getDay() + 6) % 7)).getTime();
    case 'month': return new Date(y, m, 1).getTime();
  }
  throw new Error(`Nhịp không hợp lệ: ${period}`);
}

export function nextPeriodStart(startMs, period) {
  const d = new Date(startMs);
  const y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  switch (period) {
    case 'day': return new Date(y, m, day + 1).getTime();
    case 'week': return new Date(y, m, day + 7).getTime();
    case 'month': return new Date(y, m + 1, 1).getTime();
  }
  throw new Error(`Nhịp không hợp lệ: ${period}`);
}

export function periodLabel(startMs, period) {
  const d = new Date(startMs);
  if (period === 'month') return `Tháng ${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  if (period === 'week') return `Tuần từ ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** '15m' | '2h' | '1d' -> ms */
export function parseDuration(s) {
  const m = /^(\d+)(m|h|d)$/.exec(s);
  if (!m) throw new Error(`Khoảng thời gian không hợp lệ: "${s}" (dùng dạng 15m, 2h, 1d)`);
  return Number(m[1]) * { m: 60e3, h: 3600e3, d: 86400e3 }[m[2]];
}
