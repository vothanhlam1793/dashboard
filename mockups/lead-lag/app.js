// v4 · Bố cục Tabler + biểu đồ ECharts. URL: ?view=a|b|c&tv=1&theme=light|dark
(function () {
  const { evaluateAll, fmt } = window.Score;
  const data = evaluateAll();
  const app = document.getElementById('app');
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TB = { green: 'green', yellow: 'yellow', red: 'red', grey: 'secondary' };
  const badge = (status, text) => `<span class="badge bg-${TB[status]}-lt">${esc(text)}</span>`;
  const glow = (status) => `--glow:${window.Charts.COL[status] || window.Charts.COL.grey}`;

  // Điểm cho ma trận: x = % hành động liên kết giữ nhịp; y = kết quả so kế hoạch, chuẩn hoá để mốc "đạt" = 100
  const points = data.lags.filter((g) => g.leads.length).map((g) => {
    const x = g.leads.filter((a) => a.score.status === 'green').length / g.leads.length * 100;
    const raw = g.kind === 'trajectory' ? g.score.pace * 100 : g.score.current / g.goal * 100;
    const y = g.kind === 'trajectory' ? g.score.pace / 0.97 * 100 : raw;
    return { g, x, y: Math.min(Math.max(y, 42), 148), raw };
  });

  // ---------- Bảng tỉ số ----------
  function kpis() {
    const lagOk = data.lags.filter((g) => g.score.status === 'green').length;
    const leadOk = data.leads.filter((a) => a.score.status === 'green').length;
    const st = (ok, n) => (ok === n ? 'green' : ok / n >= 0.6 ? 'yellow' : 'red');
    const best = [...data.leads].sort((x, y) => y.score.streak - x.score.streak)[0];
    const worst = [...data.lags].sort((x, y) => (y.score.lagDays ?? -999) - (x.score.lagDays ?? -999))[0];
    const alerts = data.lags.filter((g) => g.diag.key === 'alarm' || g.diag.key === 'wrong-lever').length + data.leads.filter((a) => ['red', 'grey'].includes(a.score.status)).length;
    const ringCard = (ok, n, s, label) => `
      <div class="col-sm-6 col-xl-3"><div class="card card-sm h-100"><div class="card-body kpi">
        <div class="ec ch-ring" data-chart="ring" data-ok="${ok}" data-total="${n}" data-status="${s}"></div>
        <div class="kpi-text"><div class="kpi-num">${ok}<small>/ ${n}</small></div><div class="kpi-lab">${label}</div></div>
      </div></div></div>`;
    const iconCard = (icon, color, num, small, label) => `
      <div class="col-sm-6 col-xl-3"><div class="card card-sm h-100"><div class="card-body kpi">
        <div class="kpi-icon bg-${color}-lt text-${color}">${icon}</div>
        <div class="kpi-text"><div class="kpi-num">${num}<small>${small}</small></div><div class="kpi-lab">${label}</div></div>
      </div></div></div>`;
    return `<div class="row row-cards">
      ${ringCard(lagOk, data.lags.length, st(lagOk, data.lags.length), 'Kết quả đúng tiến độ')}
      ${ringCard(leadOk, data.leads.length, st(leadOk, data.leads.length), 'Hành động giữ nhịp')}
      ${iconCard('🔥', 'green', best.score.streak, ` ${best.period}`, `Chuỗi dài nhất · ${esc(best.name)}`)}
      ${iconCard('⚠', alerts ? 'red' : 'green', alerts, ' điểm', `Cần chú ý · tụt nhất: ${esc(worst.name)}`)}
    </div>`;
  }

  // ---------- Thẻ đồng hồ kết quả ----------
  function gaugeCard(g, compact) {
    const s = g.score;
    const stats = g.kind === 'trajectory'
      ? [[fmt(g.goal), `đích (${g.unit})`], [fmt(s.expected), 'kế hoạch nay'], [`${s.daysLeft}`, 'ngày còn lại']]
      : [[`≥ ${fmt(g.goal)}`, `đích (${g.unit})`], [`${s.trend > 0 ? '▲' : s.trend < 0 ? '▼' : '■'} ${fmt(Math.abs(s.trend))}`, 'so kỳ trước'], [fmt(s.gap), 'chênh đích']];
    return `<div class="card lag-card h-100 position-relative" style="${glow(s.status)}">
      <span class="glow-line"></span>
      <div class="card-body">
        <div class="d-flex justify-content-between align-items-center gap-2">
          <div class="role">${esc(g.role)}</div>${badge(s.status, s.verdict)}
        </div>
        <h3 title="${esc(g.name)}">${esc(g.name)}</h3>
        <div class="ec ch-gauge" data-chart="gauge" data-id="${g.id}" data-compact="${compact ? 1 : 0}"
             role="img" aria-label="${esc(g.name)}: ${fmt(s.current)} ${esc(g.unit)}, ${esc(s.verdict)}"></div>
        ${compact ? `<div class="text-center"><span class="badge bg-${diagColor(g.diag.key)}-lt">${esc(g.diag.label)}</span></div>`
                  : `<div class="stats">${stats.map(([b, l]) => `<div><b>${esc(b)}</b><span>${esc(l)}</span></div>`).join('')}</div>`}
      </div></div>`;
  }
  const diagColor = (k) => ({ 'on-track': 'green', lucky: 'blue', 'wrong-lever': 'yellow', alarm: 'red', none: 'secondary' }[k]);

  function heatCard() {
    const h = `calc(${data.leads.length} * 2.35rem + 2.2rem)`;
    return `<div class="card"><div class="card-header border-0 pb-0"><h3 class="card-title">Nhịp hành động · 8 kỳ gần nhất</h3>
        <div class="card-actions small text-secondary d-flex gap-3">
          <span><span class="badge bg-green p-1"></span> đạt đích</span><span><span class="badge bg-yellow p-1"></span> đạt tối thiểu</span>
          <span><span class="badge bg-red p-1"></span> lỡ</span><span><span class="badge bg-blue-lt p-1"></span> đang chạy</span></div></div>
      <div class="card-body pt-2"><div class="ec ch-heat" data-chart="heat" style="height:${h}" role="img" aria-label="Bản đồ nhịp các hành động"></div></div></div>`;
  }

  const sec = (t) => `<div class="sec-title">${t}</div>`;

  // ---------- A · Đồng hồ ----------
  function viewA() {
    return `${kpis()}${sec('Kết quả')}
      <div class="row row-cards row-cols-1 row-cols-sm-2 row-cols-lg-3 row-cols-xl-5">${data.lags.map((g) => `<div class="col">${gaugeCard(g, false)}</div>`).join('')}</div>
      ${sec('Hành động')}${heatCard()}`;
  }

  // ---------- B · Kết quả + hành động ----------
  function leadRow(a) {
    return `<tr>
      <td class="w-1"><span class="status-dot status-${TB[a.score.status]} ${a.score.status === 'red' ? 'status-dot-animated' : ''}"></span></td>
      <td><div class="lead-name">${esc(a.name)}</div><div class="lead-sub">${a.min}–${a.target} ${esc(a.unit)}/${esc(a.period)} · ${esc(a.owner)}</div></td>
      <td class="w-1"><div class="ec ch-bars" data-chart="bars" data-id="${a.id}"></div></td>
      <td class="w-1 text-end text-nowrap"><b>${a.current}</b><span class="text-secondary">/${a.target}</span><div class="lead-sub">kỳ này</div></td>
      <td class="w-1 text-end">${badge(a.score.status, a.score.verdict)}</td>
    </tr>`;
  }
  function viewB() {
    const rows = data.lags.map((g) => `
      <div class="card position-relative" style="${glow(g.score.status)}"><span class="glow-line"></span>
        <div class="row g-0">
          <div class="col-lg-5 border-end"><div class="card-body">
            <div class="d-flex justify-content-between align-items-start">
              <div><div class="role small text-secondary text-uppercase fw-bold">${esc(g.role)}</div><h3 class="card-title mb-1">${esc(g.name)}</h3></div>
              ${badge(g.score.status, g.score.verdict)}</div>
            <div class="big-num">${fmt(g.score.current)}<small>${esc(g.unit)}</small></div>
            <div class="ec ch-trend" data-chart="trend" data-id="${g.id}" role="img" aria-label="Diễn biến ${esc(g.name)}"></div>
            <div class="d-flex justify-content-between small text-secondary mt-1"><span>${esc(g.source)}</span>
              <span class="badge bg-${diagColor(g.diag.key)}-lt">${esc(g.diag.label)}</span></div>
          </div></div>
          <div class="col-lg-7"><div class="card-body">
            ${g.leads.length ? `<table class="table table-vcenter card-table lead-table mb-0"><tbody>${g.leads.map(leadRow).join('')}</tbody></table>`
                             : `<div class="empty py-4"><p class="empty-title">Chưa gắn hành động</p><p class="empty-subtitle text-secondary">Chọn 1–2 hành động đẩy kết quả này</p></div>`}
            <div class="small text-secondary mt-2">${esc(g.diag.hint)}</div>
          </div></div>
        </div></div>`).join('');
    const solo = data.solo.length ? `${sec('Hành động độc lập')}<div class="card"><div class="card-body"><table class="table table-vcenter card-table lead-table mb-0"><tbody>${data.solo.map(leadRow).join('')}</tbody></table></div></div>` : '';
    return `${kpis()}${sec('Kết quả và hành động đẩy nó')}<div class="d-flex flex-column gap-3">${rows}</div>${solo}`;
  }

  // ---------- C · Chẩn đoán ----------
  function viewC() {
    const lonely = data.lags.filter((g) => !g.leads.length);
    return `${kpis()}
      <div class="row row-cards mt-0">
        <div class="col-xl-7">${sec('Kết quả')}
          <div class="row row-cards row-cols-2 row-cols-md-3 gauge-row-c">${data.lags.map((g) => `<div class="col">${gaugeCard(g, true)}</div>`).join('')}</div></div>
        <div class="col-xl-5">${sec('Chẩn đoán kết quả × hành động')}
          <div class="card"><div class="card-body">
            <div class="ec ch-matrix" data-chart="matrix" role="img" aria-label="Ma trận chẩn đoán"></div>
            ${lonely.length ? `<div class="small text-secondary mt-1">Chưa chẩn đoán được (chưa gắn hành động): ${lonely.map((g) => `<b>${esc(g.name)}</b>`).join(', ')}</div>` : ''}
          </div></div></div>
      </div>
      ${sec('Hành động')}${heatCard()}`;
  }

  const VIEWS = { a: viewA, b: viewB, c: viewC };
  let view = VIEWS[params.get('view')] ? params.get('view') : 'a';

  function render() {
    app.innerHTML = VIEWS[view]();
    // Thẻ có viền phát sáng màu trạng thái (dùng chung màu với biểu đồ)
    window.Charts.mount(app, { data, points });
    document.querySelectorAll('#tabs .btn').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    const u = new URL(location.href);
    u.searchParams.set('view', view);
    root.classList.contains('tv') ? u.searchParams.set('tv', '1') : u.searchParams.delete('tv');
    history.replaceState(null, '', u);
  }

  // Chủ đề: treo tường luôn tối; máy tính nhớ lựa chọn
  const saved = params.get('theme') || localStorage.getItem('dash-theme') || 'dark';
  function applyTheme() {
    root.setAttribute('data-bs-theme', root.classList.contains('tv') ? 'dark' : (localStorage.getItem('dash-theme') || saved));
  }
  document.getElementById('theme').addEventListener('click', () => {
    const next = root.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
    localStorage.setItem('dash-theme', next); applyTheme(); render();
  });
  document.querySelectorAll('#tabs .btn').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
  const tv = document.getElementById('tv');
  tv.checked = params.get('tv') === '1';
  root.classList.toggle('tv', tv.checked);
  tv.addEventListener('change', () => { root.classList.toggle('tv', tv.checked); applyTheme(); render(); });
  applyTheme();

  // Chống lưu ảnh trên màn treo tường: mỗi 4 phút dịch toàn bộ vài pixel
  let shift = 0;
  setInterval(() => {
    if (!root.classList.contains('tv')) { document.body.style.translate = ''; return; }
    const P = [[0, 0], [3, 2], [-2, 3], [-3, -2], [2, -3]];
    const [x, y] = P[++shift % P.length];
    document.body.style.translate = `${x}px ${y}px`;
  }, 4 * 60 * 1000);

  document.getElementById('clock').textContent = 'Dữ liệu giả · ' + new Date(window.MOCK.now).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  // Chờ font Inter tải xong rồi vẽ, để chữ trong canvas đúng font
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(render);
})();
