/* =====================================================================
 * charts.js — сыртқы кітапханасыз шағын графиктер (Canvas 2D).
 * Интернетсіз де жұмыс істейді: сызықтық график, бағаналы, сақиналы.
 * ===================================================================== */
(function (root) {
  'use strict';
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  function prep(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 160;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px ' + (css('--font') || 'sans-serif');
    return { ctx, w, h };
  }
  function niceStep(range, n) {
    const raw = range / n; const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
  }
  const pad2 = (n) => String(n).padStart(2, '0');
  const tlabel = (t, sec) => { const d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + (sec ? ':' + pad2(d.getSeconds()) : ''); };
  const num = (v) => (Math.abs(v) >= 100 ? Math.round(v) : Math.abs(v) < 1 && v !== 0 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10).toString().replace('.', ',');

  /* series: [{name, color, data:[{x,y}], fill?, step?}], opts: {min, max, lines:[{y,label,color}], unit, xTime} */
  function line(canvas, series, opts = {}) {
    const { ctx, w, h } = prep(canvas);
    const L = 38, R = 10, T = 10, B = 22;
    const pw = w - L - R, ph = h - T - B;
    const all = series.flatMap((s) => s.data);
    const grid = css('--grid'), axis = css('--ink-3');
    if (all.length < 2) { ctx.fillStyle = axis; ctx.fillText('Деректер жиналуда…', L + 8, T + ph / 2); return; }
    let xmin = Math.min(...all.map((p) => p.x)), xmax = Math.max(...all.map((p) => p.x));
    if (xmax === xmin) xmax = xmin + 1;
    let ymin = opts.min != null ? opts.min : Math.min(...all.map((p) => p.y), ...(opts.lines || []).map((l) => l.y));
    let ymax = opts.max != null ? opts.max : Math.max(...all.map((p) => p.y), ...(opts.lines || []).map((l) => l.y));
    if (ymax - ymin < 1e-6) { ymax += 1; ymin -= 1; }
    const st = niceStep(ymax - ymin, 4);
    if (opts.min == null) ymin = Math.floor(ymin / st) * st;
    if (opts.max == null) ymax = Math.ceil(ymax / st) * st;
    const X = (x) => L + (x - xmin) / (xmax - xmin) * pw;
    const Y = (y) => T + ph - (y - ymin) / (ymax - ymin) * ph;
    // тор
    ctx.strokeStyle = grid; ctx.lineWidth = 1; ctx.fillStyle = axis; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let v = ymin; v <= ymax + 1e-9; v += st) {
      const y = Math.round(Y(v)) + 0.5; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke();
      ctx.fillText(num(v), L - 6, y);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const nx = Math.max(2, Math.floor(pw / 90));
    for (let i = 0; i <= nx; i++) {
      const x = xmin + (xmax - xmin) * i / nx;
      ctx.fillText(opts.xTime === false ? num(x) : tlabel(x, xmax - xmin < 1200e3), Math.min(Math.max(X(x), L + 16), L + pw - 16), T + ph + 6);
    }
    // шек сызықтары
    (opts.lines || []).forEach((l) => {
      if (l.y < ymin || l.y > ymax) return;
      ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = l.color || css('--warn'); ctx.lineWidth = 1.2;
      const y = Math.round(Y(l.y)) + 0.5; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke(); ctx.restore();
      if (l.label) { ctx.fillStyle = l.color || css('--warn'); ctx.textAlign = 'right'; const below = y - T < 14; ctx.textBaseline = below ? 'top' : 'bottom'; ctx.fillText(l.label, L + pw - 2, below ? y + 3 : y - 2); }
    });
    // сызықтар
    series.forEach((s) => {
      if (s.data.length < 2) return;
      ctx.beginPath();
      s.data.forEach((p, i) => { const x = X(p.x), y = Y(p.y); if (i === 0) ctx.moveTo(x, y); else if (s.step) { ctx.lineTo(x, Y(s.data[i - 1].y)); ctx.lineTo(x, y); } else ctx.lineTo(x, y); });
      ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 2; ctx.lineJoin = 'round'; ctx.setLineDash(s.dash || []); ctx.stroke(); ctx.setLineDash([]);
      if (s.fill) {
        ctx.lineTo(X(s.data[s.data.length - 1].x), T + ph); ctx.lineTo(X(s.data[0].x), T + ph); ctx.closePath();
        ctx.globalAlpha = 0.12; ctx.fillStyle = s.color; ctx.fill(); ctx.globalAlpha = 1;
      }
    });
    if (opts.points) {
      opts.points.data.forEach((p) => { ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 1.8, 0, 7); ctx.fillStyle = opts.points.color; ctx.fill(); });
    }
  }

  function bars(canvas, labels, values, opts = {}) {
    const { ctx, w, h } = prep(canvas);
    const L = 34, R = 8, T = 10, B = 22; const pw = w - L - R, ph = h - T - B;
    const max = Math.max(opts.min || 0.1, ...values);
    const st = niceStep(max, 4); const ymax = Math.ceil(max / st) * st;
    ctx.strokeStyle = css('--grid'); ctx.fillStyle = css('--ink-3'); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let v = 0; v <= ymax + 1e-9; v += st) { const y = Math.round(T + ph - v / ymax * ph) + 0.5; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke(); ctx.fillText(num(v), L - 5, y); }
    const bw = pw / labels.length;
    labels.forEach((lb, i) => {
      const v = values[i] || 0; const bh = v / ymax * ph;
      ctx.fillStyle = (opts.colorFn && opts.colorFn(i)) || css('--accent');
      const x = L + i * bw + bw * 0.15, ww = bw * 0.7;
      if (bh > 0) { ctx.beginPath(); const r = Math.min(3, ww / 2, bh); ctx.moveTo(x, T + ph); ctx.lineTo(x, T + ph - bh + r); ctx.quadraticCurveTo(x, T + ph - bh, x + r, T + ph - bh); ctx.lineTo(x + ww - r, T + ph - bh); ctx.quadraticCurveTo(x + ww, T + ph - bh, x + ww, T + ph - bh + r); ctx.lineTo(x + ww, T + ph); ctx.fill(); }
      if (i % (opts.every || 3) === 0) { ctx.fillStyle = css('--ink-3'); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(lb, x + ww / 2, T + ph + 6); }
    });
  }

  function donut(canvas, parts, opts = {}) {
    const { ctx, w, h } = prep(canvas);
    const total = parts.reduce((s, p) => s + p.v, 0);
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 6, ir = r * 0.64;
    let a = -Math.PI / 2;
    if (total <= 0) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.arc(cx, cy, ir, 7, 0, true); ctx.fillStyle = css('--grid'); ctx.fill(); }
    parts.forEach((p) => {
      if (p.v <= 0) return;
      const da = p.v / total * Math.PI * 2;
      ctx.beginPath(); ctx.arc(cx, cy, r, a, a + da); ctx.arc(cx, cy, ir, a + da, a, true); ctx.closePath();
      ctx.fillStyle = p.color; ctx.fill();
      ctx.strokeStyle = css('--surface'); ctx.lineWidth = 2; ctx.stroke();
      a += da;
    });
    ctx.fillStyle = css('--ink'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 20px ' + css('--font'); ctx.fillText(opts.center || num(total), cx, cy - 6);
    ctx.font = '11px ' + css('--font'); ctx.fillStyle = css('--ink-3'); ctx.fillText(opts.sub || '', cx, cy + 14);
  }

  root.Charts = { line, bars, donut };
})(typeof self !== 'undefined' ? self : this);
