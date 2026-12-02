// Ba cách hiển thị cùng một dữ liệu. URL: ?view=a|b|c&tv=1
(function () {
  const { evaluateAll, fmt } = window.Score;
  const data = evaluateAll();
  const app = document.getElementById('app');
  const params = new URLSearchParams(location.search);
  const LABEL = { green: 'Ổn', yellow: 'Chú ý', red: 'Gấp', grey: 'Đã bỏ' };
  const ICON = { green: '✓', yellow: '!', red: '✕', grey: '–' };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- Thành phần dùng chung ----------
  // Biểu đồ (đồng hồ, đường diễn biến) do charts.js vẽ bằng ECharts.
  // Số đếm lên khi mở trang (bỏ qua nếu máy tắt hiệu ứng chuyển động)
  function countUp(root) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.querySelectorAll('[data-count]').forEach((el) => {
      const end = Number(el.dataset.count), text = el.textContent;
      if (!Number.isFinite(end)) return;
      const t0 = performance.now(), dur = 900;
      const step = (t) => {
        const k = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3);
        el.textContent = k < 1 ? fmt(end * e) : text;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  function lagNumbers(g) {
    const s = g.score;
    if (g.kind === 'trajectory') {
      return { big: fmt(s.current), raw: s.current, small: g.unit, sub: `đích ${fmt(g.goal)} · còn ${s.daysLeft} ngày`,
               mark: s.elapsed, extra: `kế hoạch hôm nay ${fmt(s.expected)}` };
    }
    const arrow = s.trend > 0 ? '▲' : s.trend < 0 ? '▼' : '■';
    return { big: fmt(s.current), raw: s.current, small: g.unit, sub: `đích ≥ ${fmt(g.goal)} ${g.unit}`,
             mark: s.mark, extra: `${arrow} ${fmt(Math.abs(s.trend))} so kỳ trước` };
  }

  function badge(status, text) {
    return `<span class="badge s-${status}"><i class="ico">${ICON[status]}</i>${esc(text)}</span>`;
  }

  function cells(a) {
    return `<span class="strip">${a.score.cells.map((c) => `<i class="cell ${c}"></i>`).join('')}<i class="cell open" title="kỳ đang chạy"></i></span>`;
  }

  // Bảng tỉ số: kiểu "bảng điểm trận đấu" ở đầu mọi màn
  function scoreboard() {
    const lagOk = data.lags.filter((g) => g.score.status === 'green').length;
    const leadOk = data.leads.filter((a) => a.score.status === 'green').length;
    const best = [...data.leads].sort((x, y) => y.score.streak - x.score.streak)[0];
    const worst = [...data.lags].sort((x, y) => (y.score.lagDays ?? 0) - (x.score.lagDays ?? 0))[0];
    const st = (ok, n) => (ok === n ? 'green' : ok / n >= 0.6 ? 'yellow' : 'red');
    return `<section class="board">
      <div class="sb s-${st(lagOk, data.lags.length)}"><span class="sb-num"><b data-count="${lagOk}">${lagOk}</b><small>/${data.lags.length}</small></span><span class="sb-lab">Kết quả đúng tiến độ</span></div>
      <div class="sb s-${st(leadOk, data.leads.length)}"><span class="sb-num"><b data-count="${leadOk}">${leadOk}</b><small>/${data.leads.length}</small></span><span class="sb-lab">Hành động giữ nhịp</span></div>
      <div class="sb s-green"><span class="sb-num"><b data-count="${best.score.streak}">${best.score.streak}</b><small> ${best.period}</small></span><span class="sb-lab">Chuỗi dài nhất · ${esc(best.name)}</span></div>
      <div class="sb s-${worst.score.status}"><span class="sb-num">${esc(worst.score.verdict)}</span><span class="sb-lab">Tụt nhiều nhất · ${esc(worst.name)}</span></div>
    </section>`;
  }

  function gaugeCard(g, withDiag) {
    const n = lagNumbers(g);
    const diag = withDiag ? `<div class="diag d-${g.diag.key}" title="${esc(g.diag.hint)}">${esc(g.diag.label)}</div>` : '';
    return `<article class="gauge s-${g.score.status}">
      <header><span class="role">${esc(g.role)}</span>${badge(g.score.status, g.score.verdict)}</header>
      <h3>${esc(g.name)}</h3>
      <div class="dial-wrap"><div class="ec ec-gauge" data-lag="${g.id}" role="img" aria-label="${esc(g.name)}: ${n.big} ${esc(n.small)}"></div></div>
      <p class="sub">${esc(n.sub)}</p>
      <p class="extra">${esc(n.extra)}</p>
      ${diag}
    </article>`;
  }

  // Đèn báo hành động: gọn, chỉ tên + màu + chuỗi
  function lights() {
    return `<section class="lights">${data.leads.map((a) => `
      <div class="light s-${a.score.status}" title="${esc(a.name)} · ${esc(a.score.verdict)}">
        <i class="lamp"></i><span class="l-name">${esc(a.name)}</span>
        <span class="l-val">${esc(a.score.verdict)}</span>
      </div>`).join('')}</section>`;
  }

  // ---------- A · Đồng hồ ----------
  function viewA() {
    return `${scoreboard()}
      <h2 class="sec">Kết quả</h2>
      <section class="gauges">${data.lags.map((g) => gaugeCard(g, false)).join('')}</section>
      <h2 class="sec">Hành động</h2>
      ${lights()}`;
  }

  // ---------- B · Kết quả + hành động đi kèm ----------
  function leadRow(a) {
    return `<li class="lead s-${a.score.status}">
      <i class="lamp"></i>
      <span class="ln">${esc(a.name)}<small>${a.min}–${a.target} ${esc(a.unit)}/${esc(a.period)} · ${esc(a.owner)}</small></span>
      ${cells(a)}
      <span class="lv">${a.current}<small>/${a.target} kỳ này</small></span>
      ${badge(a.score.status, a.score.verdict)}
    </li>`;
  }

  function viewB() {
    const rows = data.lags.map((g) => {
      const n = lagNumbers(g);
      return `<article class="pair s-${g.score.status}">
        <div class="lag">
          <div class="lag-head"><span class="role">${esc(g.role)}</span><h3>${esc(g.name)}</h3></div>
          <div class="lag-num"><b data-count="${n.raw}">${n.big}</b><small>${esc(n.small)}</small></div>
          <div class="ec ec-spark" data-lag="${g.id}" role="img" aria-label="Diễn biến ${esc(g.name)}"></div>
          <div class="lag-meta">${badge(g.score.status, g.score.verdict)}<span class="muted">${esc(n.sub)}</span></div>
        </div>
        <ul class="leads">${g.leads.length ? g.leads.map(leadRow).join('') : '<li class="empty">Chưa gắn hành động nào</li>'}</ul>
      </article>`;
    }).join('');
    const solo = data.solo.length
      ? `<h2 class="sec">Hành động độc lập</h2><article class="pair solo"><ul class="leads">${data.solo.map(leadRow).join('')}</ul></article>` : '';
    return `${scoreboard()}<h2 class="sec">Kết quả và hành động đẩy nó</h2><section class="pairs">${rows}</section>${solo}`;
  }

  // ---------- A+C · Đồng hồ + chẩn đoán ----------
  function viewC() {
    const Q = [
      ['on-track', 'Đúng hướng', 'Làm đều · kết quả lên'],
      ['lucky', 'Nhờ ngoại cảnh', 'Làm không đều · kết quả lên'],
      ['wrong-lever', 'Sai đòn bẩy', 'Làm đều · kết quả không lên'],
      ['alarm', 'Báo động', 'Làm không đều · kết quả tụt'],
    ];
    const matrix = `<section class="matrix">
      <div class="axis-y">Kết quả<br><b>lên ↑</b> / <b>tụt ↓</b></div>
      ${Q.map(([k, t, d]) => `<div class="q d-${k}"><h4>${t}</h4><p>${d}</p>
        <ul>${data.lags.filter((g) => g.diag.key === k).map((g) => `<li>${esc(g.name)}</li>`).join('') || '<li class="none">—</li>'}</ul></div>`).join('')}
      <div class="axis-x">Hành động: <b>đều</b> ← → <b>không đều</b></div>
    </section>`;
    return `${scoreboard()}
      <div class="split">
        <div><h2 class="sec">Kết quả</h2><section class="gauges">${data.lags.map((g) => gaugeCard(g, true)).join('')}</section></div>
        <div><h2 class="sec">Chẩn đoán</h2>${matrix}</div>
      </div>
      <h2 class="sec">Hành động</h2>${lights()}`;
  }

  const VIEWS = { a: viewA, b: viewB, c: viewC };
  let view = VIEWS[params.get('view')] ? params.get('view') : 'a';

  function render() {
    app.classList.remove('enter');
    app.innerHTML = VIEWS[view]();
    // Thứ tự xuất hiện lần lượt cho các khối
    app.querySelectorAll('.sb, .gauge, .light, .pair, .q').forEach((el, i) => el.style.setProperty('--i', i));
    void app.offsetWidth;
    app.classList.add('enter');
    countUp(app);
    window.Charts.mount(app, data);
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.view === view));
    const u = new URL(location.href);
    u.searchParams.set('view', view);
    document.body.classList.contains('tv') ? u.searchParams.set('tv', '1') : u.searchParams.delete('tv');
    history.replaceState(null, '', u);
  }

  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
  const tv = document.getElementById('tv');
  tv.checked = params.get('tv') === '1';
  document.body.classList.toggle('tv', tv.checked);
  tv.addEventListener('change', () => { document.body.classList.toggle('tv', tv.checked); render(); });

  // Chống lưu ảnh trên màn treo tường: mỗi 4 phút dịch toàn bộ vài pixel
  let shift = 0;
  setInterval(() => {
    if (!document.body.classList.contains('tv')) { document.body.style.translate = ''; return; }
    const P = [[0, 0], [3, 2], [-2, 3], [-3, -2], [2, -3]];
    const [x, y] = P[++shift % P.length];
    document.body.style.translate = `${x}px ${y}px`;
  }, 4 * 60 * 1000);

  document.getElementById('clock').textContent = new Date(window.MOCK.now).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  document.getElementById('legend').innerHTML =
    ['green', 'yellow', 'red', 'grey'].map((s) => `<span class="s-${s}"><i class="ico">${ICON[s]}</i>${LABEL[s]}</span>`).join('') +
    '<span>Đồng hồ: cung = đã đạt · chấm trắng = lẽ ra phải tới hôm nay</span>' +
    '<span>Chấm: xanh = đạt đích · vàng = đạt tối thiểu · đỏ = lỡ · viền = kỳ đang chạy</span>';
  render();
})();
