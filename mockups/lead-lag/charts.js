// v4 · Mọi biểu đồ vẽ bằng Apache ECharts (vendor/echarts.min.js, lưu cục bộ).
// app.js dựng HTML với các ô .ec[data-chart=...], rồi gọi Charts.mount(root, ctx).
(function () {
  const { fmt } = window.Score;
  const COL = { green: '#2fd67a', yellow: '#ffb020', red: '#ff4d5e', grey: '#6b7380', blue: '#4f8bff' };
  let charts = [];
  let last = null;

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  function theme() {
    const dark = document.documentElement.getAttribute('data-bs-theme') !== 'light';
    return dark
      ? { dark, ink: '#e8edf5', ink2: '#9aa5b5', ink3: '#5d6878', line: 'rgba(255,255,255,.07)', card: '#141a24', tip: '#1b2330' }
      : { dark, ink: '#182433', ink2: '#5b6676', ink3: '#9aa3b0', line: 'rgba(20,30,50,.08)', card: '#ffffff', tip: '#ffffff' };
  }
  const tooltipBase = (t, r) => ({
    confine: true, backgroundColor: t.tip, borderColor: t.line, borderWidth: 1, padding: [r * .45, r * .7],
    textStyle: { color: t.ink, fontSize: r * .78 }, extraCssText: 'border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.35);',
  });
  const anim = (ms = 1200) => ({ animation: !reduced(), animationDuration: ms, animationEasing: 'cubicOut' });

  // ---------- Đồng hồ tốc độ cho một kết quả ----------
  // Mặt đồng hồ chia vùng đỏ/vàng/xanh ĐÚNG theo luật chấm của mục tiêu; kim = thực tế; tam giác = kế hoạch hôm nay.
  function gauge(g, t, r, compact) {
    const s = g.score, traj = g.kind === 'trajectory';
    let min, max, value, plan, bands, label;
    if (traj) {
      min = 0; max = 100; value = s.done * 100; plan = s.elapsed * 100;
      bands = [[plan * 0.8 / 100, COL.red], [plan * 0.97 / 100, COL.yellow], [1, COL.green]];
      label = (v) => fmt(g.baseline + (g.goal - g.baseline) * v / 100);
    } else {
      min = g.scaleMin; max = g.scaleMax; value = s.current; plan = g.goal;
      const f = (x) => (x - min) / (max - min);
      bands = [[f(g.goal - g.band), COL.red], [f(g.goal), COL.yellow], [1, COL.green]];
      label = (v) => fmt(v);
    }
    // vùng màu mờ, chỉ vùng chứa kim sáng rõ
    const W = r * (compact ? .5 : .62);
    const c = COL[s.status] || COL.grey;
    const faded = bands.map(([p, col]) => [p, rgba(col, t.dark ? .28 : .22)]);
    const common = { type: 'gauge', min, max, startAngle: 215, endAngle: -35, radius: compact ? '92%' : '88%', center: ['50%', compact ? '58%' : '56%'], splitNumber: 4 };
    return {
      ...anim(1400),
      tooltip: { ...tooltipBase(t, r), formatter: () => `<b>${g.name}</b><br>Thực tế: <b>${fmt(s.current)} ${g.unit}</b><br>${traj ? `Kế hoạch hôm nay: ${fmt(s.expected)} ${g.unit}<br>Đích: ${fmt(g.goal)} ${g.unit} · còn ${s.daysLeft} ngày` : `Đích: ≥ ${fmt(g.goal)} ${g.unit}`}` },
      series: [
        { ...common, // mặt chia vùng + vạch chia + nhãn
          axisLine: { roundCap: false, lineStyle: { width: W, color: faded } },
          progress: { show: true, width: W, itemStyle: { color: { type: 'linear', x: 0, y: 1, x2: 1, y2: 0, colorStops: [{ offset: 0, color: rgba(c, .55) }, { offset: 1, color: c }] }, shadowBlur: t.dark ? r * 1.1 : r * .3, shadowColor: rgba(c, .7) } },
          splitLine: { show: !compact, distance: -W - r * .15, length: r * .45, lineStyle: { color: t.ink3, width: 1.5 } },
          axisTick: { show: !compact, distance: -W - r * .15, length: r * .22, splitNumber: 5, lineStyle: { color: t.ink3, width: 1 } },
          axisLabel: { show: !compact, distance: -W - r * 1.35, color: t.ink3, fontSize: r * .6, formatter: label },
          pointer: { show: true, icon: 'path://M2 -54 L-2 -54 L-4 0 L4 0 Z', length: compact ? '62%' : '66%', width: r * .42, offsetCenter: [0, 0], itemStyle: { color: c, shadowBlur: r * .6, shadowColor: rgba(c, .8) } },
          anchor: { show: true, size: r * (compact ? .9 : 1.1), showAbove: true, itemStyle: { color: t.card, borderColor: c, borderWidth: r * .2 } },
          title: { show: false },
          detail: {
            valueAnimation: true, offsetCenter: [0, compact ? '46%' : '42%'],
            formatter: () => `{v|${fmt(s.current)}}{u| ${g.unit}}`,
            rich: { v: { fontSize: r * (compact ? 1.45 : 1.9), fontWeight: 300, color: t.ink, fontFamily: 'Inter Variable, system-ui, sans-serif' },
                    u: { fontSize: r * .78, fontWeight: 500, color: t.ink2, padding: [0, 0, r * .2, 0] } },
          },
          data: [{ value }],
        },
        { ...common, // tam giác đánh dấu kế hoạch hôm nay / mức đích, nằm ngoài cung
          axisLine: { show: false }, progress: { show: false }, splitLine: { show: false }, axisTick: { show: false }, axisLabel: { show: false },
          anchor: { show: false }, title: { show: false }, detail: { show: false }, silent: true,
          pointer: { show: true, icon: 'triangle', length: r * .7, width: r * .7, offsetCenter: [0, compact ? '-112%' : '-114%'], keepAspect: true,
            itemStyle: { color: t.ink, shadowBlur: r * .3, shadowColor: 'rgba(0,0,0,.4)' } },
          data: [{ value: Math.min(Math.max(plan, min), max) }],
        },
      ],
    };
  }

  // ---------- Vòng tỉ số (bảng tỉ số) ----------
  function ring(ok, total, status, t, r) {
    const c = COL[status];
    return {
      ...anim(1200),
      series: [{ type: 'gauge', startAngle: 90, endAngle: -270, min: 0, max: total, radius: '92%',
        pointer: { show: false }, axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false },
        axisLine: { lineStyle: { width: r * .55, color: [[1, t.line]] } },
        progress: { show: true, roundCap: true, width: r * .55, itemStyle: { color: c, shadowBlur: t.dark ? r * .8 : 0, shadowColor: rgba(c, .7) } },
        detail: { valueAnimation: true, offsetCenter: [0, 0], fontSize: r * 1.05, fontWeight: 700, color: t.ink, formatter: () => `${Math.round(ok / total * 100)}%` },
        data: [{ value: ok }] }],
    };
  }

  // ---------- Bản đồ nhiệt nhịp hành động ----------
  // Hàng = hành động; cột = 8 kỳ gần nhất + kỳ đang chạy. Nhãn bên phải = kết luận.
  function heat(leads, t, r) {
    const cols = ['-8', '-7', '-6', '-5', '-4', '-3', '-2', '-1', 'Nay'];
    const rows = leads.map((a) => a.name).reverse();
    const n = leads.length;
    const data = [];
    leads.forEach((a, i) => {
      const y = n - 1 - i;
      const h = a.history.slice(-8);
      const pad = 8 - h.length;
      h.forEach((v, k) => data.push([k + pad, y, v >= a.target ? 2 : v >= a.min ? 1 : 0, v, a]));
      data.push([8, y, a.current >= a.target ? 2 : a.current >= a.min ? 1 : 3, a.current, a]);
    });
    const verdict = leads.map((a) => a.score).reverse();
    const key = { green: 'g', yellow: 'y', red: 'r', grey: 's' };
    const rich = { g: { color: COL.green, fontWeight: 600 }, y: { color: COL.yellow, fontWeight: 600 }, r: { color: COL.red, fontWeight: 600 }, s: { color: COL.grey, fontWeight: 600 } };
    Object.values(rich).forEach((x) => (x.fontSize = r * .76));
    return {
      ...anim(900),
      grid: { left: r * 9.5, right: r * 7.8, top: r * .4, bottom: r * 1.6 },
      tooltip: { ...tooltipBase(t, r), formatter: (p) => {
        const [x, , cat, v, a] = p.data;
        const what = cat === 3 ? 'đang chạy' : ['lỡ (dưới tối thiểu)', 'đạt tối thiểu', 'đạt đích'][cat];
        return `<b>${a.name}</b> · ${x === 8 ? 'kỳ này' : `${8 - x} ${a.period} trước`}<br>${v} / ${a.target} ${a.unit} · ${what}<br><span style="opacity:.7">Tối thiểu ${a.min} · Đích ${a.target} · ${a.owner}</span>`;
      } },
      xAxis: { type: 'category', data: cols, axisLine: { show: false }, axisTick: { show: false }, splitArea: { show: false },
        axisLabel: { color: t.ink3, fontSize: r * .66 } },
      yAxis: [
        { type: 'category', data: rows, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: t.ink, fontSize: r * .8, fontWeight: 550, width: r * 9, overflow: 'truncate' } },
        { type: 'category', data: verdict.map((s, i) => i), position: 'right', axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { rich, formatter: (i) => `{${key[verdict[i].status]}|${verdict[i].verdict}}` } },
      ],
      visualMap: { show: false, type: 'piecewise', dimension: 2, pieces: [
        { value: 0, color: COL.red }, { value: 1, color: COL.yellow }, { value: 2, color: COL.green }, { value: 3, color: rgba(COL.blue, .25) }] },
      series: [{ type: 'heatmap', data, itemStyle: { borderColor: t.card, borderWidth: r * .28, borderRadius: r * .35 },
        emphasis: { itemStyle: { shadowBlur: r * .8, shadowColor: 'rgba(0,0,0,.5)' } } }],
    };
  }

  // ---------- Ma trận chẩn đoán ----------
  // x = % hành động liên kết đang giữ nhịp, y = kết quả so với kế hoạch (100 = đúng kế hoạch).
  function matrix(points, t, r) {
    const Q = (x1, x2, y1, y2, col, name) => [{ xAxis: x1, yAxis: y1, name, itemStyle: { color: rgba(col, t.dark ? .1 : .08) } }, { xAxis: x2, yAxis: y2 }];
    return {
      ...anim(1000),
      grid: { left: r * 3, right: r * 1, top: r * 1, bottom: r * 2.6 },
      tooltip: { ...tooltipBase(t, r), formatter: (p) => p.data && p.data.g ? `<b>${p.data.g.name}</b> · ${p.data.g.diag.label}<br>Hành động giữ nhịp: ${Math.round(p.data.value[0])}%<br>Kết quả so kế hoạch: ${Math.round(p.data.raw)}%<br><span style="opacity:.7">${p.data.g.diag.hint}</span>` : '' },
      xAxis: { min: -5, max: 105, name: 'Hành động giữ nhịp →', nameLocation: 'middle', nameGap: r * 1.5, nameTextStyle: { color: t.ink2, fontSize: r * .72 },
        splitLine: { show: false }, axisLine: { lineStyle: { color: t.line } }, axisTick: { show: false }, axisLabel: { color: t.ink3, fontSize: r * .62, formatter: (v) => (v >= 0 && v <= 100 ? v + '%' : '') } },
      yAxis: { min: 40, max: 150, name: 'Kết quả so kế hoạch', nameTextStyle: { color: t.ink2, fontSize: r * .72, align: 'left' },
        splitLine: { show: false }, axisLine: { lineStyle: { color: t.line } }, axisLabel: { color: t.ink3, fontSize: r * .62, formatter: (v) => v + '%' } },
      series: [{
        type: 'scatter', symbolSize: (v, p) => r * 1.4, z: 5,
        data: points.map((p) => ({ value: [p.x, p.y], raw: p.raw, g: p.g, itemStyle: { color: COL[p.g.score.status], shadowBlur: r * 1.2, shadowColor: rgba(COL[p.g.score.status], .8), borderColor: t.card, borderWidth: 2 } })),
        label: { show: true, position: 'right', distance: r * .5, color: t.ink, fontSize: r * .74, fontWeight: 600, formatter: (p) => p.data.g.name },
        labelLayout: { hideOverlap: false, moveOverlap: 'shiftY' },
        markArea: { silent: true, label: { color: t.ink2, fontSize: r * .74, fontWeight: 700, position: 'insideTopLeft', distance: r * .6 },
          data: [Q(75, 105, 100, 150, COL.green, 'ĐÚNG HƯỚNG'), Q(-5, 75, 100, 150, COL.blue, 'NHỜ NGOẠI CẢNH'),
                 Q(75, 105, 40, 100, COL.yellow, 'SAI ĐÒN BẨY'), Q(-5, 75, 40, 100, COL.red, 'BÁO ĐỘNG')] },
        markLine: { silent: true, symbol: 'none', lineStyle: { color: t.ink3, type: [4, 4], width: 1 }, label: { show: false }, data: [{ xAxis: 75 }, { yAxis: 100 }] },
      }],
    };
  }

  // ---------- Diễn biến kết quả (kiểu B) ----------
  function trend(g, t, r) {
    const h = g.history, traj = g.kind === 'trajectory';
    let xs, plan;
    if (traj) {
      const total = Math.max(h.length, Math.round(h.length / Math.max(g.score.elapsed, .01)));
      xs = Array.from({ length: total }, (_, i) => `Tuần ${i + 1}`);
      plan = xs.map((_, i) => +(g.baseline + (g.goal - g.baseline) * (i / (total - 1))).toFixed(3));
    } else { xs = h.map((_, i) => `Kỳ ${i + 1}`); plan = xs.map(() => g.goal); }
    const real = xs.map((_, i) => (i < h.length ? h[i] : null));
    const all = [...h, ...plan], lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo || 1) * .15;
    const c = COL[g.score.status];
    return {
      ...anim(1300),
      grid: { left: r * .4, right: r * 3.2, top: r * .8, bottom: r * .4 },
      tooltip: { ...tooltipBase(t, r), trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: t.ink3 } },
        formatter: (ps) => `${ps[0].axisValue}<br>${ps.filter((p) => p.value != null).map((p) => `${p.marker}${p.seriesName}: <b>${fmt(p.value)}</b> ${g.unit}`).join('<br>')}` },
      xAxis: { type: 'category', data: xs, boundaryGap: false, show: false },
      yAxis: { type: 'value', show: false, min: lo - pad, max: hi + pad },
      series: [
        { name: 'Kế hoạch', type: 'line', data: plan, symbol: 'none', lineStyle: { type: [5, 5], width: 1.4, color: t.ink3 },
          endLabel: { show: true, color: t.ink3, fontSize: r * .66, formatter: () => `đích ${fmt(g.goal)}` } },
        { name: 'Thực tế', type: 'line', data: real, smooth: .4, symbol: 'circle', symbolSize: r * .35, showSymbol: false,
          lineStyle: { width: r * .2, color: c, shadowBlur: r * .7, shadowColor: rgba(c, .6) }, itemStyle: { color: c },
          areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: rgba(c, .35) }, { offset: 1, color: rgba(c, 0) }] } },
          markPoint: { symbol: 'circle', symbolSize: r * .7, silent: true, label: { show: false }, itemStyle: { color: c, borderColor: t.card, borderWidth: 3, shadowBlur: r, shadowColor: c },
            data: [{ coord: [h.length - 1, h[h.length - 1]] }] } },
      ],
    };
  }

  // ---------- Cột nhịp từng hành động (kiểu B) ----------
  function bars(a, t, r) {
    const h = [...a.history.slice(-8), a.current];
    return {
      ...anim(800),
      grid: { left: 0, right: 0, top: r * .2, bottom: 0 },
      tooltip: { ...tooltipBase(t, r), formatter: (p) => `${p.dataIndex === h.length - 1 ? 'Kỳ này' : `${h.length - 1 - p.dataIndex} ${a.period} trước`}: <b>${p.value}</b> / ${a.target} ${a.unit}` },
      xAxis: { type: 'category', show: false, data: h.map((_, i) => i) },
      yAxis: { type: 'value', show: false, min: 0, max: Math.max(a.target, ...h) * 1.1 },
      series: [{ type: 'bar', barWidth: '62%', data: h.map((v, i) => ({ value: v, itemStyle: {
          color: i === h.length - 1 ? rgba(COL.blue, .55) : v >= a.target ? COL.green : v >= a.min ? COL.yellow : COL.red,
          borderRadius: [r * .2, r * .2, r * .08, r * .08] } })),
        markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: t.ink3, type: [3, 3], width: 1 }, data: [{ yAxis: a.min }] } }],
    };
  }

  function mount(root, ctx) {
    last = [root, ctx];
    charts.forEach((c) => c.dispose());
    charts = [];
    const t = theme(), r = rem();
    const lag = Object.fromEntries(ctx.data.lags.map((g) => [g.id, g]));
    const lead = Object.fromEntries(ctx.data.leads.map((a) => [a.id, a]));
    root.querySelectorAll('.ec').forEach((el) => {
      const k = el.dataset.chart, id = el.dataset.id;
      let opt = null;
      if (k === 'gauge') opt = gauge(lag[id], t, r, el.dataset.compact === '1');
      else if (k === 'ring') opt = ring(+el.dataset.ok, +el.dataset.total, el.dataset.status, t, r);
      else if (k === 'heat') opt = heat(ctx.data.leads, t, r);
      else if (k === 'matrix') opt = matrix(ctx.points, t, r);
      else if (k === 'trend') opt = trend(lag[id], t, r);
      else if (k === 'bars') opt = bars(lead[id], t, r);
      if (!opt) return;
      const c = echarts.init(el, null, { renderer: 'canvas' });
      c.setOption(opt);
      charts.push(c);
    });
  }

  let timer;
  addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => last && mount(...last), 150); });
  window.Charts = { mount, count: () => charts.length, COL };
})();
