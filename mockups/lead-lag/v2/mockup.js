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
  // Đồng hồ cung 240°: phần tô = đã đạt, vạch trắng = vị trí lẽ ra phải tới (kế hoạch/mức đích).
  // Cung tô dùng gradient theo màu trạng thái; điểm kế hoạch là chấm tròn nằm trên cung.
  let dialSeq = 0;
  function dial(done, mark, status) {
    const R = 50, C = 2 * Math.PI * R, arc = C * (240 / 360);
    const angle = (f) => (150 + 240 * f) * Math.PI / 180;
    const mx = 60 + R * Math.cos(angle(mark)), my = 60 + R * Math.sin(angle(mark));
    const id = `g${++dialSeq}`;
    const fill = Math.max(arc * done, 0.01);
    return `<svg class="dial s-${status}" viewBox="0 0 120 104" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" class="g0"/><stop offset="1" class="g1"/></linearGradient></defs>
      <circle cx="60" cy="60" r="${R}" class="track" stroke-dasharray="${arc} ${C}" transform="rotate(150 60 60)"/>
      <circle cx="60" cy="60" r="${R}" class="fill" stroke="url(#${id})" style="--len:${fill.toFixed(1)};--C:${C.toFixed(1)}"
        stroke-dasharray="${fill.toFixed(1)} ${C.toFixed(1)}" transform="rotate(150 60 60)"/>
      <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="4.2" class="mark"/>
    </svg>`;
  }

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
      <div class="dial-wrap">${dial(g.score.done, n.mark, g.score.status)}
        <div class="dial-num"><b data-count="${n.raw}">${n.big}</b><small>${esc(n.small)}</small></div></div>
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
  function spark(g) {
    const W = 220, H = 48, h = g.history;
    const plan = g.kind === 'trajectory';
    const vals = plan ? [...h, g.baseline, g.goal] : [...h, g.goal];
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi === lo) hi = lo + 1;
    const y = (v) => H - 4 - ((v - lo) / (hi - lo)) * (H - 8);
    const totalPts = plan ? Math.max(h.length, Math.round(h.length / Math.max(g.score.elapsed, 0.01))) : h.length;
    const x = (i) => 2 + (i / Math.max(totalPts - 1, 1)) * (W - 4);
    const line = h.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const ref = plan
      ? `<line x1="${x(0)}" y1="${y(g.baseline)}" x2="${x(totalPts - 1)}" y2="${y(g.goal)}" class="plan"/>`
      : `<line x1="0" y1="${y(g.goal)}" x2="${W}" y2="${y(g.goal)}" class="plan"/>`;
    return `<svg class="spark s-${g.score.status}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${ref}
      <polyline points="${line}" class="real"/><circle cx="${x(h.length - 1)}" cy="${y(h[h.length - 1])}" r="3" class="dot"/></svg>`;
  }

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
          ${spark(g)}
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
    '<span>Đồng hồ: phần tô = đã đạt · vạch trắng = lẽ ra phải tới hôm nay</span>' +
    '<span>Ô vuông: xanh = đạt đích · vàng = đạt tối thiểu · đỏ = lỡ · viền = kỳ đang chạy</span>';
  render();
})();
