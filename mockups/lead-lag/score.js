// Bộ chấm dùng riêng cho bản thử. Tách khỏi giao diện để sau này chuyển vào src/evaluate.js.
(function () {
  const DAY = 86400000;
  const now = () => new Date(window.MOCK.now);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const last = (a) => a[a.length - 1];

  // ---------- LAG: kết quả ----------
  function scoreLag(g) {
    const current = last(g.history);
    if (g.kind === 'trajectory') {
      const t0 = new Date(g.start), t1 = new Date(g.deadline), t = now();
      const span = g.goal - g.baseline;
      const elapsed = clamp((t - t0) / (t1 - t0), 0, 1);
      const expected = g.baseline + span * elapsed;
      const done = (current - g.baseline) / span;               // 0..1 quãng đường đã đi
      const pace = elapsed > 0 ? done / elapsed : 1;            // 1 = đúng kế hoạch
      // Bị chậm bao nhiêu ngày so với đường kế hoạch
      const dueAt = t0.getTime() + done * (t1 - t0);
      const lagDays = Math.round((t - dueAt) / DAY);
      // Dự báo theo tốc độ trung bình từ đầu kỳ
      const forecast = elapsed > 0 ? g.baseline + span * Math.min(done / elapsed, 3) : current;
      const status = pace >= 0.97 ? 'green' : pace >= 0.8 ? 'yellow' : 'red';
      const gap = current - expected;
      return {
        status, current, expected, done: clamp(done, 0, 1), elapsed, pace, lagDays, forecast, gap,
        daysLeft: Math.max(0, Math.round((t1 - t) / DAY)),
        verdict: status === 'green' ? (lagDays < -1 ? `vượt ${-lagDays} ngày` : 'đúng tiến độ')
               : `chậm ${lagDays >= 14 ? Math.round(lagDays / 7) + ' tuần' : lagDays + ' ngày'}`,
      };
    }
    // level: giữ một mức
    const status = current >= g.goal ? 'green' : current >= g.goal - g.band ? 'yellow' : 'red';
    const prev = g.history.length > 1 ? g.history[g.history.length - 2] : current;
    return {
      status, current, expected: g.goal, gap: current - g.goal,
      done: clamp((current - g.scaleMin) / (g.scaleMax - g.scaleMin), 0, 1),
      mark: clamp((g.goal - g.scaleMin) / (g.scaleMax - g.scaleMin), 0, 1),
      trend: current - prev,
      verdict: status === 'green' ? 'đạt mức' : `thiếu ${fmt(g.goal - current)} ${g.unit}`,
    };
  }

  // ---------- LEAD: hành động ----------
  // Duy trì: kỳ đang chạy đạt min -> xanh; nếu chưa, đếm số kỳ đã đóng bị lỡ liên tiếp.
  // Hiệu quả: trung bình min(v/target,1) của 4 kỳ đã đóng gần nhất.
  function scoreLead(a) {
    let missed = 0;
    for (let i = a.history.length - 1; i >= 0 && a.history[i] < a.min; i--) missed++;
    let streak = 0;
    for (let i = a.history.length - 1; i >= 0 && a.history[i] >= a.min; i--) streak++;
    const status = a.current >= a.min || missed === 0 ? 'green'
      : missed === 1 ? 'yellow' : missed <= 3 ? 'red' : 'grey';
    const recent = a.history.slice(-4);
    const eff = recent.reduce((s, v) => s + Math.min(v / a.target, 1), 0) / recent.length;
    const effStatus = eff >= 0.9 ? 'green' : eff >= 0.6 ? 'yellow' : 'red';
    const cells = a.history.slice(-8).map((v) => (v >= a.target ? 'good' : v >= a.min ? 'weak' : 'miss'));
    return {
      status, missed, streak, eff, effStatus, cells,
      verdict: status === 'green' ? (streak ? `${streak} ${a.period} liền` : 'đang giữ nhịp')
             : status === 'grey' ? `bỏ ${missed} ${a.period}` : `lỡ ${missed} ${a.period}`,
    };
  }

  // ---------- Chẩn đoán lag × lead (ma trận 2×2) ----------
  function diagnose(lag, lagScore, leadScores) {
    if (!leadScores.length) return { key: 'none', label: 'Chưa gắn hành động', hint: 'Chọn 1–2 hành động đẩy kết quả này' };
    const ok = leadScores.filter((s) => s.status === 'green').length / leadScores.length >= 0.75;
    const up = lagScore.status === 'green';
    if (ok && up) return { key: 'on-track', label: 'Đúng hướng', hint: 'Giữ nhịp hiện tại' };
    if (ok && !up) return { key: 'wrong-lever', label: 'Sai đòn bẩy', hint: 'Làm đều mà kết quả không lên → xem lại hành động' };
    if (!ok && up) return { key: 'lucky', label: 'Nhờ ngoại cảnh', hint: 'Kết quả lên nhưng hành động bỏ → khó bền' };
    return { key: 'alarm', label: 'Báo động', hint: 'Hành động bị bỏ, kết quả tụt → làm lại hành động trước' };
  }

  function fmt(x) {
    const r = Math.abs(x) >= 100 ? Math.round(x) : Math.round(x * 100) / 100;
    return r.toLocaleString('vi-VN');
  }

  function evaluateAll() {
    const { lags, leads } = window.MOCK;
    const leadOut = leads.map((a) => ({ ...a, score: scoreLead(a) }));
    const lagOut = lags.map((g) => {
      const score = scoreLag(g);
      const linked = leadOut.filter((a) => a.drives === g.id);
      return { ...g, score, leads: linked, diag: diagnose(g, score, linked.map((a) => a.score)) };
    });
    return { lags: lagOut, leads: leadOut, solo: leadOut.filter((a) => !a.drives) };
  }

  window.Score = { evaluateAll, scoreLag, scoreLead, fmt };
})();
