// Dashboard chỉ để XEM. Trang chính = bảng đồng hồ (màu + một con số).
// Bấm vào một ô mới mở chi tiết. Muốn làm việc thì từ chi tiết bấm sang nơi làm việc thật.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 1 }));

const PERIOD = { day: 'ngày', week: 'tuần', month: 'tháng' };
const CURRENT = { day: 'Hôm nay', week: 'Tuần này', month: 'Tháng này' };
const MAINT = {
  green: { ico: '✓', text: 'Xanh' }, yellow: { ico: '!', text: 'Vàng' }, red: { ico: '✕', text: 'Đỏ' },
  grey: { ico: '–', text: 'Xám' }, paused: { ico: '‖', text: 'Tạm dừng' }, pending: { ico: '?', text: 'Chưa rõ' },
};
const EFFECT_ICO = { green: '✓', yellow: '!', red: '✕', none: '·' };
const RANK = { red: 5, yellow: 4, grey: 3, green: 1, paused: 0, pending: 0 };

let data = null;
let openId = null;

function ago(ms, now) {
  const s = Math.round((now - ms) / 1000);
  if (s < 60) return 'vừa xong';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} phút trước`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} giờ trước`;
  return `${Math.round(h / 24)} ngày trước`;
}
const dt = (ms) => new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
function left(ms, now) {
  const h = (ms - now) / 3600e3;
  return h < 1 ? `còn ${Math.max(1, Math.round(h * 60))} phút` : h < 48 ? `còn ${Math.round(h)} giờ` : `còn ${Math.round(h / 24)} ngày`;
}

function maintText(g) {
  const p = PERIOD[g.period];
  switch (g.maintenance) {
    case 'green': return 'Đúng nhịp';
    case 'yellow': case 'red': return `Lỡ ${g.missed} ${p}`;
    case 'grey': return `Bỏ ${g.missed} ${p} liên tiếp`;
    case 'paused': return 'Đang tạm dừng có lý do';
    default: return g.signal.state === 'manual' ? 'Chưa tới ngày bắt đầu' : 'Chưa có dữ liệu để đánh giá';
  }
}

// Ghép 2 trục -> chẩn đoán (chỉ hiện trong chi tiết)
function advice(g) {
  const m = g.maintenance, e = g.effectLevel;
  if (m === 'grey') return { c: 'grey', t: '<b>Mục tiêu không còn sống.</b> Cần quyết định: làm lại, hạ chuẩn hay lưu trữ.' };
  if ((m === 'red' || m === 'yellow') && e === 'green') return { c: m, t: '<b>Làm thì tốt nhưng không đều.</b> Có thể đang quá tải — cân nhắc giảm tần suất.' };
  if (m === 'red' && (e === 'red' || e === 'yellow')) return { c: 'red', t: '<b>Cả nhịp lẫn chất lượng đều kém.</b> Nên xem lại mục tiêu.' };
  if (m === 'green' && (e === 'red' || e === 'yellow')) return { c: e, t: '<b>Có duy trì nhưng chưa tới.</b> Làm cho có — xem lại chất lượng.' };
  return null;
}

/* ---------- TRANG CHÍNH: bảng đồng hồ ---------- */

function tileHtml(g) {
  const m = MAINT[g.maintenance];
  const pct = g.effect === null ? null : Math.round(g.effect * 100);
  const lost = g.signal.state === 'lost';
  const flags = (lost ? '<span class="flag bad" aria-label="Mất tín hiệu">⛓</span>' : '')
    + (g.atRisk ? '<span class="flag" aria-label="Sắp rớt màu">⏰</span>' : '');
  const tip = `${g.name} — Duy trì: ${m.text} (${maintText(g)}) · Hiệu quả: ${pct === null ? 'chưa có' : pct + '%'}`
    + (lost ? ' · Mất tín hiệu' : '') + (g.atRisk ? ' · Sắp rớt màu' : '');
  return `<button type="button" class="tile s-${g.maintenance}${lost ? ' dim' : ''}" data-goal="${esc(g.id)}" title="${esc(tip)}">
    <span class="t-top"><span class="ico">${m.ico}</span><span class="t-name">${esc(g.name)}</span>${flags}</span>
    <span class="t-num">${pct === null ? '—' : `${pct}<small>%</small>`}</span>
    <span class="t-bar s-${g.effectLevel}"><i style="width:${pct ?? 0}%"></i></span>
  </button>`;
}

function renderBoard() {
  const { now, goals, errors } = data;
  $('#updated').textContent = `Cập nhật ${dt(now)}`;

  const count = (k) => goals.filter((g) => g.maintenance === k).length;
  const lost = goals.filter((g) => g.signal.state === 'lost').length;
  $('#summary').innerHTML = ['red', 'yellow', 'grey', 'green']
    .map((k) => `<div class="gauge s-${k}${count(k) ? '' : ' zero'}"><span class="g-num">${count(k)}</span><span class="g-label"><span class="ico">${MAINT[k].ico}</span>${MAINT[k].text}</span></div>`)
    .join('');

  const alerts = [];
  if (errors.length) alerts.push(`<div class="alert s-red">⚠ ${errors.length} file cấu hình lỗi — chưa được giám sát: ${errors.map((e) => esc(e.file)).join(', ')}</div>`);
  if (lost) alerts.push(`<div class="alert s-red">⛓ ${lost} mục tiêu mất tín hiệu</div>`);
  $('#alerts').innerHTML = alerts.join('');

  const groups = new Map();
  for (const g of goals) {
    if (!groups.has(g.role)) groups.set(g.role, []);
    groups.get(g.role).push(g);
  }
  const worst = (list) => Math.max(...list.map((g) => RANK[g.maintenance]));
  $('#board').innerHTML = [...groups.entries()]
    .sort((a, b) => worst(b[1]) - worst(a[1]) || a[0].localeCompare(b[0], 'vi'))
    .map(([role, list]) => `<section class="row"><h2>${esc(role)}</h2><div class="tiles">${list.map(tileHtml).join('')}</div></section>`)
    .join('') || '<p class="muted">Chưa có mục tiêu nào. Thêm file vào thư mục <code>goals/</code>.</p>';
  $('#board').insertAdjacentHTML('beforeend', '<p class="hint">Màu ô = duy trì · Con số = hiệu quả · Bấm vào ô để xem chi tiết</p>');
}

/* ---------- CHI TIẾT ---------- */

function signalHtml(g, now) {
  const s = g.signal;
  const btn = g.importer ? `<button data-run="${esc(g.id)}" title="Lấy dữ liệu ngay">↻</button>` : '';
  switch (s.state) {
    case 'manual': return `<span class="sig" title="Không có importer — dữ liệu do người tự khai">✍ Tự khai</span>`;
    case 'ok': return `<span class="sig" title="Importer ${esc(g.importer)} — lấy dữ liệu lần cuối ${dt(s.dataUntil)}">● Tự động · ${ago(s.dataUntil, now)}${btn}</span>`;
    case 'flaky': return `<span class="sig warn" title="${esc(s.error)}">⚠ Lần chạy cuối lỗi${btn}</span>`;
    case 'waiting': return `<span class="sig">⏳ Chờ lần chạy đầu${btn}</span>`;
    case 'lost': return `<span class="sig bad" title="${esc(s.error ?? '')}">⛓ Mất tín hiệu${btn}</span>`;
  }
  return '';
}

function actionHtml(a, g, now) {
  const cur = a.current
    ? `${CURRENT[a.period]}: <b>${fmt(a.current.value)}</b> / ${fmt(a.min)}${a.target !== a.min ? `–${fmt(a.target)}` : ''} ${esc(a.unit)}`
    : '';
  const cells = a.strip.map((p) => `<i class="cell ${p.cell}" title="${esc(p.label)}: ${fmt(p.value)} ${esc(a.unit)}"></i>`).join('');
  const self = g.importer && a.selfRatio > 0.5 ? ' <span class="tag" title="Phần lớn dữ liệu là tự khai">tự khai</span>' : '';
  const who = a.assignee && a.assignee !== g.assignee ? ` · ${esc(a.assignee)}` : '';
  const risk = a.atRisk ? `<div class="risk">⏰ Sắp rớt màu — ${left(a.deadline, now)}</div>` : '';
  return `<li>
    <div class="act-row"><span class="name">${esc(a.name)}${self}</span><span class="cur">${cur}</span></div>
    <div class="act-meta">Mỗi ${PERIOD[a.period]}: tối thiểu ${fmt(a.min)}, mục tiêu ${fmt(a.target)} ${esc(a.unit)}${who}</div>
    <div class="strip" aria-label="Các nhịp gần nhất">${cells}</div>${risk}
  </li>`;
}

function detailHtml(g, now) {
  const m = MAINT[g.maintenance];
  const eff = g.effect === null ? 'Chưa có' : `${Math.round(g.effect * 100)}%`;
  const adv = advice(g);
  const lost = g.signal.state === 'lost';
  const lostNote = lost
    ? `<div class="signal-note">Không lấy được dữ liệu${g.signal.dataUntil ? ` từ ${dt(g.signal.dataUntil)} — màu đang tính tới thời điểm đó` : ' lần nào'}.${g.signal.error ? `<br>${esc(g.signal.error)}` : ''}</div>`
    : '';
  const changed = g.configChangedMs > 0 && now - g.configChangedMs < 7 * 86400e3
    ? `<span title="Cấu hình mục tiêu vừa thay đổi">⚙ đổi cấu hình ${ago(g.configChangedMs, now)}</span>` : '';
  return `<div class="card s-${g.maintenance}">
    <div class="card-head"><div><div class="muted">${esc(g.role)}</div><h3>${esc(g.name)}</h3></div>${signalHtml(g, now)}</div>
    ${lostNote}
    <div class="kpis">
      <div class="kpi s-${g.maintenance}"><div class="k-label">Duy trì</div>
        <div class="k-val"><span class="ico">${m.ico}</span>${m.text}</div><div class="k-sub">${maintText(g)}</div></div>
      <div class="kpi s-${g.effectLevel}"><div class="k-label">Hiệu quả</div>
        <div class="k-val"><span class="ico">${EFFECT_ICO[g.effectLevel]}</span>${eff}</div><div class="k-sub">so với mục tiêu, các nhịp gần đây</div></div>
    </div>
    ${adv ? `<div class="advice s-${adv.c}">${adv.t}</div>` : ''}
    <ul class="actions">${g.actions.map((a) => actionHtml(a, g, now)).join('')}</ul>
    <div class="card-foot">
      <span>Chủ trì: <b>${esc(g.owner)}</b></span>
      ${g.assignee ? `<span>Thực hiện: <b>${esc(g.assignee)}</b></span>` : ''}
      ${g.guide ? `<a href="${esc(g.guide)}" target="_blank" rel="noopener">📘 Hướng dẫn</a>` : '<span class="warn-text">⚠ Chưa có hướng dẫn</span>'}
      ${changed}
    </div>
    ${g.workplace ? `<a class="go" href="${esc(g.workplace)}" target="_blank" rel="noopener">Sang nơi làm việc ↗</a>` : ''}
  </div>`;
}

function renderDetail() {
  const dlg = $('#detail');
  const g = openId && data?.goals.find((x) => x.id === openId);
  if (!g) { if (dlg.open) dlg.close(); return; }
  $('#detail-body').innerHTML = detailHtml(g, data.now);
  if (!dlg.open) dlg.showModal();
}

function syncFromHash() {
  openId = decodeURIComponent(location.hash.slice(1)) || null;
  renderDetail();
}

/* ---------- dữ liệu & sự kiện ---------- */

async function load() {
  try {
    const res = await fetch('/api/status');
    data = await res.json();
    renderBoard();
    renderDetail();
  } catch (err) {
    $('#updated').textContent = `Không kết nối được máy chủ: ${err.message}`;
  }
}

const closeDetail = () => { if (location.hash) history.back(); else $('#detail').close(); };

document.addEventListener('click', async (e) => {
  const tile = e.target.closest('[data-goal]');
  if (tile) { location.hash = encodeURIComponent(tile.dataset.goal); return; }
  if (e.target.closest('[data-close]') || e.target === $('#detail')) { closeDetail(); return; }
  const run = e.target.closest('[data-run]');
  if (run) {
    run.textContent = '…';
    await fetch(`/api/goals/${run.dataset.run}/run`, { method: 'POST' });
    load();
  }
});
$('#detail').addEventListener('cancel', (e) => { e.preventDefault(); closeDetail(); });
window.addEventListener('hashchange', syncFromHash);

openId = decodeURIComponent(location.hash.slice(1)) || null;
load();
setInterval(load, 60_000);
