// Vẽ biểu đồ bằng Apache ECharts (vendor/echarts.min.js, lưu cục bộ, không gọi CDN).
// mockup.js dựng HTML với chỗ giữ .ec-gauge / .ec-spark, rồi gọi Charts.mount(app, data).
(function () {
  const { fmt } = window.Score;
  let charts = [];

  // Đọc màu từ biến CSS hiện hành để chủ đề sáng/tối/treo tường luôn khớp với phần còn lại.
  function palette(el) {
    const cs = getComputedStyle(el);
    const v = (n) => cs.getPropertyValue(n).trim();
    return {
      ink: v('--ink'), ink2: v('--ink-2'), ink3: v('--ink-3'), surface: v('--surface-solid'),
      c: v('--c') || v('--good'), tv: document.body.classList.contains('tv'),
    };
  }
  const alpha = (hex, a) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex);
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Đồng hồ kết quả ----------
  // Cung ngoài: tiến độ đạt được (0..1). Chấm trên cung: mốc lẽ ra phải tới hôm nay.
  function gaugeOption(g, p, size, w, h) {
    const s = g.score;
    const mark = g.kind === 'trajectory' ? s.elapsed : s.mark;
    const W = Math.max(8, Math.round(size * 0.075));
    const font = Math.round(size * 0.2);
    // Mốc kế hoạch: tính toạ độ trên đường giữa của cung (ECharts: góc tính ngược chiều kim đồng hồ từ 3 giờ)
    const R = 0.92 * Math.min(w, h) / 2, rMid = R - W / 2, cx = w * 0.5, cy = h * 0.56;
    const ang = (210 - 240 * Math.min(Math.max(mark, 0), 1)) * Math.PI / 180;
    const dot = { type: 'circle', silent: true, z: 10,
      shape: { cx: cx + rMid * Math.cos(ang), cy: cy - rMid * Math.sin(ang), r: W * 0.62 },
      style: { fill: p.surface, stroke: p.ink, lineWidth: Math.max(2, W * 0.26) } };
    return {
      graphic: [dot],
      animation: !reduced(), animationDuration: 1100, animationEasing: 'cubicOut',
      series: [
        { // cung tiến độ
          type: 'gauge', startAngle: 210, endAngle: -30, min: 0, max: 1, radius: '92%', center: ['50%', '56%'],
          progress: { show: true, roundCap: true, width: W,
            itemStyle: {
              color: { type: 'linear', x: 0, y: 1, x2: 1, y2: 0,
                colorStops: [{ offset: 0, color: alpha(p.c, 0.45) }, { offset: 1, color: p.c }] },
              shadowBlur: p.tv ? 14 : 0, shadowColor: alpha(p.c, 0.7),
            } },
          axisLine: { roundCap: true, lineStyle: { width: W, color: [[1, alpha(p.ink3, p.tv ? 0.22 : 0.16)]] } },
          pointer: { show: false }, axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false },
          anchor: { show: false }, title: { show: false },
          detail: {
            valueAnimation: true, offsetCenter: [0, '2%'], fontSize: font, fontWeight: 300, color: p.ink,
            fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
            formatter: () => `{v|${fmt(s.current)}}{u| ${g.unit}}`,
            rich: { v: { fontSize: font, fontWeight: 300, color: p.ink },
                    u: { fontSize: Math.round(font * 0.42), fontWeight: 500, color: p.ink3, padding: [0, 0, Math.round(font * 0.12), 0] } },
          },
          data: [{ value: s.done }],
        },
      ],
    };
  }

  // ---------- Đường diễn biến (kiểu B) ----------
  // Đường thực tế có vùng tô mờ; đường kế hoạch nét đứt; điểm cuối nhấn.
  function sparkOption(g, p) {
    const h = g.history;
    let plan, xs;
    if (g.kind === 'trajectory') {
      const total = Math.max(h.length, Math.round(h.length / Math.max(g.score.elapsed, 0.01)));
      xs = Array.from({ length: total }, (_, i) => i);
      plan = xs.map((i) => +(g.baseline + (g.goal - g.baseline) * (i / (total - 1))).toFixed(3));
    } else {
      xs = h.map((_, i) => i);
      plan = xs.map(() => g.goal);
    }
    const real = xs.map((i) => (i < h.length ? h[i] : null));
    const all = [...h, ...plan];
    const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo || 1) * 0.12;
    return {
      animation: !reduced(), animationDuration: 1000,
      grid: { left: 2, right: 8, top: 6, bottom: 4 },
      tooltip: {
        trigger: 'axis', confine: true, backgroundColor: p.surface, borderWidth: 0, padding: [6, 10],
        textStyle: { color: p.ink, fontSize: 12 },
        formatter: (ps) => {
          const r = ps.find((x) => x.seriesName === 'thực tế'), k = ps.find((x) => x.seriesName === 'kế hoạch');
          return `Kỳ ${ps[0].dataIndex + 1}<br>${r && r.value != null ? `Thực tế <b>${fmt(r.value)}</b> ${g.unit}<br>` : ''}${k ? `Kế hoạch ${fmt(k.value)} ${g.unit}` : ''}`;
        },
      },
      xAxis: { type: 'category', data: xs, show: false, boundaryGap: false },
      yAxis: { type: 'value', show: false, min: lo - pad, max: hi + pad },
      series: [
        { name: 'kế hoạch', type: 'line', data: plan, symbol: 'none', silent: true,
          lineStyle: { type: [4, 5], width: 1.3, color: alpha(p.ink3, 0.9) } },
        { name: 'thực tế', type: 'line', data: real, smooth: 0.35, symbol: 'none', connectNulls: false,
          lineStyle: { width: 2.6, color: p.c, shadowBlur: p.tv ? 10 : 4, shadowColor: alpha(p.c, 0.45), cap: 'round' },
          areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: alpha(p.c, 0.28) }, { offset: 1, color: alpha(p.c, 0) }] } },
          markPoint: { symbol: 'circle', symbolSize: 9, silent: true, label: { show: false },
            itemStyle: { color: p.c, borderColor: p.surface, borderWidth: 2 },
            data: [{ coord: [h.length - 1, h[h.length - 1]] }] } },
      ],
    };
  }

  function mount(root, data) {
    last = [root, data];
    charts.forEach((c) => c.dispose());
    charts = [];
    const byId = Object.fromEntries(data.lags.map((g) => [g.id, g]));
    root.querySelectorAll('.ec').forEach((el) => {
      const g = byId[el.dataset.lag];
      if (!g) return;
      const host = el.closest('[class*="s-"]') || el;
      const p = palette(host);
      const chart = echarts.init(el, null, { renderer: 'canvas' });
      const size = Math.min(el.clientWidth, el.clientHeight * 1.15) || 160;
      chart.setOption(el.classList.contains('ec-gauge') ? gaugeOption(g, p, size, el.clientWidth, el.clientHeight) : sparkOption(g, p));
      charts.push(chart);
    });
  }

  // Đổi cỡ cửa sổ / bật tắt chế độ treo tường thì vẽ lại cho nét
  let t, last = null;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => last && mount(...last), 150); });

  window.Charts = { mount, count: () => charts.length };
})();
