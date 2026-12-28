// 肇垠纪事 · 世界框架 v1.1 —— 原创概念片《把文明写成可以被校验的文字》
// 128 s · 1920×1080 · 24 fps · 2.39:1 遮幅 · 全部画面由 Canvas 2D 程序化生成
(() => {
  const W = 1920, H = 1080, BAR = 138, FPS = 24, DUR = 128.0, TOTAL = Math.round(DUR * FPS);
  const cv = document.getElementById("stage");
  const ctx = cv.getContext("2d", { alpha: false });
  const D = window.ZY_DATA;
  const C = {
    ink: "#04070d", ink2: "#08101d", ivory: "#f4ead6", dim: "#b3a792", faint: "#6d7480",
    gold: "#dcb56b", goldHi: "#f6d48e", jade: "#7bd9c4", red: "#e26549", amber: "#f0a95e",
    blue: "#86a9df", violet: "#b295d8", green: "#9fd28a"
  };
  const SERIF = '"Noto Serif SC","STSong","SimSun",serif';
  const KAI = '"STKaiti","KaiTi","STXingkai",serif';
  const SANS = '"Noto Sans SC","Microsoft YaHei","Segoe UI",sans-serif';
  const MONO = '"Cascadia Mono","Consolas","Courier New",monospace';
  const NUM = '"Palatino Linotype","Book Antiqua",Georgia,serif';

  // ———————————————————————— 基础数学与动画 ————————————————————————
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const easeInOut = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const easeOutExpo = (x) => { x = clamp(x); return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); };
  const easeOutBack = (x) => { x = clamp(x); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  const ap = (t, t0, d = 0.7) => easeOut(clamp((t - t0) / d));
  const mix = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;
  const rgbaCache = new Map();
  function rgba(hex, a = 1) {
    let v = rgbaCache.get(hex);
    if (!v) { const h = hex.replace("#", ""); v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; rgbaCache.set(hex, v); }
    return "rgba(" + v[0] + "," + v[1] + "," + v[2] + "," + a + ")";
  }
  function fmt(n, dec = 0) {
    const s = Math.abs(n).toFixed(dec); const [a, b] = s.split(".");
    return (n < 0 ? "-" : "") + a.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (b ? "." + b : "");
  }
  function countUp(t, t0, dur, value, dec = 0, prefix = "", suffix = "") {
    const p = easeOutExpo(clamp((t - t0) / dur));
    return prefix + fmt(value * p, dec) + suffix;
  }
  function setFont(size, weight = 400, family = SERIF, ls = 0) {
    ctx.font = weight + " " + size + "px " + family;
    ctx.letterSpacing = ls + "px";
  }
  function measure(str, size, weight = 400, family = SERIF, ls = 0) {
    ctx.save(); setFont(size, weight, family, ls); const w = ctx.measureText(str).width + ls; ctx.restore(); return w;
  }
  function text(str, x, y, o = {}) {
    const size = o.size ?? 28, weight = o.weight ?? 400, family = o.family ?? SERIF, color = o.color ?? C.ivory;
    const alpha = o.alpha ?? 1, align = o.align ?? "left", base = o.baseline ?? "alphabetic", ls = o.ls ?? 0;
    if (alpha <= 0.002) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    setFont(size, weight, family, ls);
    ctx.textAlign = align; ctx.textBaseline = base;
    const dx = align === "center" ? ls / 2 : (align === "right" ? ls : 0);
    if (o.shadow) { ctx.shadowColor = o.shadow.color; ctx.shadowBlur = o.shadow.blur; ctx.shadowOffsetY = o.shadow.y || 0; }
    ctx.fillStyle = color;
    ctx.fillText(str, x + dx, y);
    if (o.stroke) { ctx.shadowColor = "transparent"; ctx.strokeStyle = o.stroke.color; ctx.lineWidth = o.stroke.width || 2; ctx.strokeText(str, x + dx, y); }
    ctx.restore();
  }
  // 多色混排；parts 支持 color / alpha / dy / size / family / weight
  function rich(parts, cx, y, o = {}) {
    const size = o.size ?? 40, weight = o.weight ?? 300, family = o.family ?? SERIF, ls = o.ls ?? 4;
    const alpha = o.alpha ?? 1;
    const ws = parts.map((p) => measure(p.text, p.size ?? size, p.weight ?? weight, p.family ?? family, p.ls ?? ls));
    const total = ws.reduce((a, b) => a + b, 0);
    let x = cx - total / 2;
    parts.forEach((p, i) => {
      text(p.text, x, y + (p.dy || 0), {
        size: p.size ?? size, weight: p.weight ?? weight, family: p.family ?? family, color: p.color ?? C.ivory,
        alpha: alpha * (p.alpha ?? 1), ls: p.ls ?? ls, shadow: o.shadow
      });
      x += ws[i];
    });
    return total;
  }
  function line(x1, y1, x2, y2, color, w = 1.5, alpha = 1, dash = null) {
    if (alpha <= 0.002) return;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round";
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }
  function circle(x, y, r, fill, stroke, w = 1.5, alpha = 1) {
    if (alpha <= 0.002) return;
    ctx.save(); ctx.globalAlpha *= alpha;
    if (fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  function glow(x, y, r, hex, alpha = 0.5) {
    if (alpha <= 0.002) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(hex, alpha)); g.addColorStop(0.35, rgba(hex, alpha * 0.36)); g.addColorStop(1, rgba(hex, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
  }
  function roundRect(x, y, w, h, r, fill, stroke, lw = 1.5, alpha = 1) {
    if (alpha <= 0.002) return;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.beginPath();
    const rr = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    ctx.restore();
  }
  function diamond(cx, cy, r, fill, alpha = 1) {
    if (alpha <= 0.002) return;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = fill; ctx.beginPath();
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function rule(cx, y, half, color, alpha = 1, open = 16) {
    line(cx - half, y, cx - open, y, color, 1.5, alpha); line(cx + open, y, cx + half, y, color, 1.5, alpha); diamond(cx, y, 5, color, alpha);
  }
  // 确定性伪随机
  function mkRnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const rnd0 = mkRnd(20261227);
  const STARS = Array.from({ length: 360 }, () => ({
    x: rnd0() * W, y: rnd0() * H, r: 0.5 + Math.pow(rnd0(), 2.4) * 2.2, a: 0.18 + rnd0() * 0.62,
    ph: rnd0() * TAU, sp: 0.4 + rnd0() * 1.4, warm: rnd0() > 0.72
  }));
  const DUST = Array.from({ length: 54 }, () => ({ x: rnd0() * W, y: rnd0() * H, r: 1 + rnd0() * 2.4, ph: rnd0() * TAU, sp: 6 + rnd0() * 16, a: 0.05 + rnd0() * 0.12 }));

  // ———————————————————————— 背景、颗粒、暗角 ————————————————————————
  function drawBackground(t) {
    ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, H);
    let g = ctx.createRadialGradient(W * (0.28 + 0.05 * Math.sin(t * 0.07)), H * 0.42, 20, W * 0.35, H * 0.45, 1250);
    g.addColorStop(0, "rgba(19,38,70,0.62)"); g.addColorStop(0.45, "rgba(10,20,40,0.34)"); g.addColorStop(1, "rgba(4,7,13,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(W * (0.82 + 0.04 * Math.cos(t * 0.05)), H * 0.24, 10, W * 0.8, H * 0.3, 900);
    g.addColorStop(0, "rgba(92,58,26,0.24)"); g.addColorStop(0.5, "rgba(40,27,18,0.12)"); g.addColorStop(1, "rgba(4,7,13,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 星野
    ctx.save();
    for (const s of STARS) {
      const tw = 0.62 + 0.38 * Math.sin(t * s.sp + s.ph);
      const dx = Math.sin(t * 0.03 + s.ph) * 5;
      ctx.globalAlpha = s.a * tw * 0.8;
      ctx.fillStyle = s.warm ? "#f2d6a8" : "#c9dcff";
      ctx.beginPath(); ctx.arc(s.x + dx, s.y, s.r, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // 漂移微尘
    for (const d of DUST) {
      const x = (d.x + t * d.sp) % (W + 80) - 40, y = d.y + Math.sin(t * 0.22 + d.ph) * 30;
      glow(x, y, d.r * 9, "#e8c583", d.a * (0.6 + 0.4 * Math.sin(t * 0.5 + d.ph)));
    }
  }
  const grainTiles = [];
  {
    const gr = mkRnd(777);
    for (let k = 0; k < 6; k++) {
      const c = document.createElement("canvas"); c.width = 480; c.height = 270; const g = c.getContext("2d");
      const im = g.createImageData(480, 270), d = im.data;
      for (let i = 0; i < d.length; i += 4) { const v = 128 + (gr() - 0.5) * 150; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
      g.putImageData(im, 0, 0); grainTiles.push(c);
    }
  }
  const vignette = document.createElement("canvas"); vignette.width = W / 2; vignette.height = H / 2;
  {
    const g = vignette.getContext("2d"); g.scale(0.5, 0.5);
    const rg = g.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, W * 0.68);
    rg.addColorStop(0, "rgba(0,0,0,0)"); rg.addColorStop(0.62, "rgba(0,0,0,0.16)"); rg.addColorStop(1, "rgba(0,0,0,0.68)");
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
  }
  function drawFinish(t, frame) {
    ctx.drawImage(vignette, 0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = 0.075; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(grainTiles[frame % grainTiles.length], 0, 0, W, H); ctx.restore();
  }

  // ———————————————————————— 时间轴与章节表头 ————————————————————————
  const SCENES = [
    { idx: 0, no: "序", cn: "肇垠纪事", en: "PROLOGUE", start: 0.0, end: 8.0, fn: null },
    { idx: 1, no: "01", cn: "宇宙", en: "ANGKARA", start: 8.0, end: 19.0, fn: null },
    { idx: 2, no: "02", cn: "历法", en: "CALENDAR", start: 19.0, end: 31.0, fn: null },
    { idx: 3, no: "03", cn: "法度", en: "MEASURE & LAW", start: 31.0, end: 42.0, fn: null },
    { idx: 4, no: "04", cn: "疆域", en: "REK-1", start: 42.0, end: 53.0, fn: null },
    { idx: 5, no: "05", cn: "城郭", en: "GEO-P1-002", start: 53.0, end: 64.0, fn: null },
    { idx: 6, no: "06", cn: "人物", en: "FOL · BIO", start: 64.0, end: 92.0, fn: null },
    { idx: 7, no: "07", cn: "史料", en: "CON-I-04", start: 92.0, end: 102.0, fn: null },
    { idx: 8, no: "08", cn: "案例", en: "CON-C-02", start: 102.0, end: 114.0, fn: null },
    { idx: 9, no: "09", cn: "校验", en: "PANDECTA", start: 114.0, end: 128.0, fn: null }
  ];
  function currentScene(t) { for (let i = SCENES.length - 1; i >= 0; i--) if (t >= SCENES[i].start) return i; return 0; }
  function chapterHeader(local, no, cn, en, sub) {
    const a = ap(local, 0.15, 0.65);
    text(no + " / 09", 140, 186, { size: 22, weight: 700, family: SANS, color: C.gold, alpha: a, ls: 6 });
    line(232, 179, 232 + 72 * a, 179, C.gold, 1.5, a * 0.8);
    text(en, 322, 186, { size: 21, weight: 600, family: SANS, color: rgba(C.ivory, 0.55), alpha: ap(local, 0.35, 0.65), ls: 8 });
    text(cn, 138, 256, { size: 58, weight: 500, family: SERIF, color: C.ivory, alpha: ap(local, 0.25, 0.75), ls: 10, shadow: { color: "rgba(0,0,0,0.7)", blur: 18, y: 3 } });
    if (sub) text(sub, 1780, 250, { size: 28, weight: 400, family: SERIF, color: rgba(C.ivory, 0.72), alpha: ap(local, 0.6, 0.8), align: "right", ls: 3 });
    const rw = 1640 * ap(local, 0.45, 1.1);
    line(140, 282, 140 + rw, 282, rgba(C.gold, 0.4), 1.2, 0.8);
    line(140, 282, 140 + 160 * ap(local, 0.45, 0.9), 282, C.gold, 2, 0.9);
  }
  function drawChrome(t) {
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, BAR); ctx.fillRect(0, H - BAR, W, BAR);
    line(0, BAR - 0.5, W, BAR - 0.5, rgba(C.gold, 0.16), 1, 1); line(0, H - BAR + 0.5, W, H - BAR + 0.5, rgba(C.gold, 0.16), 1, 1);
    const ca = smooth(t / 1.0) * (1 - smooth((t - (DUR - 0.8)) / 0.7));
    text("PANDECTA  ·  肇垠纪事", 84, 76, { size: 18, weight: 600, family: SANS, color: rgba(C.ivory, 0.48), alpha: ca, ls: 5 });
    text("世界框架  v1.1", W - 84, 76, { size: 18, weight: 600, family: SANS, color: rgba(C.ivory, 0.48), alpha: ca, ls: 5, align: "right" });
    const ci = currentScene(t);
    text("REK-1  ·  文明语料工程", 84, H - 70, { size: 17, weight: 600, family: SANS, color: rgba(C.ivory, 0.38), alpha: ca, ls: 4 });
    const mm = String(Math.floor(t / 60)).padStart(2, "0"), ss = String(Math.floor(t % 60)).padStart(2, "0");
    const tm = Math.floor(DUR / 60), ts = Math.floor(DUR % 60);
    text("CC BY 4.0  ·  " + mm + ":" + ss + " / " + String(tm).padStart(2, "0") + ":" + String(ts).padStart(2, "0"), W - 84, H - 70, { size: 17, weight: 600, family: SANS, color: rgba(C.ivory, 0.38), alpha: ca, ls: 4, align: "right" });
    // 进度：十段（按场景起止比例填充）
    const nSeg = SCENES.length, segW = 36, gapW = 10, totalW = nSeg * segW + (nSeg - 1) * gapW, x0 = W / 2 - totalW / 2, y0 = H - 76;
    for (let i = 0; i < nSeg; i++) {
      const x = x0 + i * (segW + gapW), active = i === ci, past = i < ci;
      roundRect(x, y0, segW, 3, 1.5, rgba(C.ivory, 0.14), null, 0, ca);
      let fill = past ? 1 : 0;
      if (active) { const s0 = SCENES[i].start, s1 = SCENES[i].end; fill = clamp((t - s0) / (s1 - s0)); }
      if (fill > 0.002) roundRect(x, y0, Math.max(segW * fill, 2), 3, 1.5, active ? C.gold : rgba(C.gold, 0.5), null, 0, ca);
    }
  }

  // =====================================================================
  //  序 · 冷开场与片名（0–8 s）
  // =====================================================================
  function sceneTitle(t, dur) {
    // 0.8–4.2：三句叩问
    const qa = smooth((t - 0.75) / 0.5) * (1 - smooth((t - 3.9) / 0.5));
    if (qa > 0.002) {
      ctx.save(); ctx.globalAlpha *= qa;
      const l1 = ap(t, 0.95, 0.85);
      text("如果文明可以被书写", W / 2, 448 + (1 - l1) * 18, { size: 62, weight: 300, family: SERIF, color: C.ivory, alpha: l1, align: "center", ls: 14, shadow: { color: "rgba(0,0,0,0.7)", blur: 24, y: 4 } });
      const p1 = ap(t, 1.85, 0.5), p2 = ap(t, 2.35, 0.5), p3 = ap(t, 2.85, 0.5);
      const l2 = ap(t, 1.65, 0.7);
      rich([
        { text: "它能否同时被", color: rgba(C.ivory, 0.9), alpha: l2 },
        { text: "计算", color: C.jade, alpha: p1, weight: 500 }, { text: "、", color: rgba(C.ivory, 0.7), alpha: p2 },
        { text: "质疑", color: C.red, alpha: p2, weight: 500 }, { text: "、", color: rgba(C.ivory, 0.7), alpha: p3 },
        { text: "校验", color: C.goldHi, alpha: p3, weight: 500 }, { text: "？", color: rgba(C.ivory, 0.85), alpha: p3 }
      ], W / 2, 556 + (1 - l2) * 16, { size: 54, weight: 300, family: SERIF, ls: 8, shadow: { color: "rgba(0,0,0,0.7)", blur: 22, y: 4 } });
      line(W / 2 - 190 * ap(t, 3.15, 0.8), 612, W / 2 + 190 * ap(t, 3.15, 0.8), 612, rgba(C.gold, 0.75), 1.5, 0.9);
      diamond(W / 2, 612, 5, C.gold, ap(t, 3.3, 0.4));
      ctx.restore();
    }
    // 4.35–7.6：片名
    const ta = smooth((t - 4.35) / 0.9) * (1 - smooth((t - 7.5) / 0.5));
    if (ta > 0.002) {
      ctx.save(); ctx.globalAlpha *= ta;
      const push = 1 + 0.018 * clamp((t - 4.4) / 3.4);
      glow(W / 2, 500, 660, "#d9a45a", 0.16 + 0.03 * Math.sin(t * 1.4));
      // 环
      ctx.save(); ctx.translate(W / 2, 488); ctx.scale(push, push);
      const rr = ap(t, 4.4, 1.5);
      ctx.save(); ctx.rotate(t * 0.035);
      ctx.strokeStyle = rgba(C.gold, 0.26 * rr); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, 446, 0, TAU); ctx.stroke();
      ctx.setLineDash([3, 16]); ctx.strokeStyle = rgba(C.ivory, 0.22 * rr); ctx.beginPath(); ctx.arc(0, 0, 510, 0, TAU); ctx.stroke();
      ctx.restore();
      ctx.save(); ctx.rotate(-t * 0.055);
      for (let i = 0; i < 48; i++) {
        const a = i / 48 * TAU, o = (i % 4 === 0) ? 1 : 0.45, r1 = 540, r2 = 540 + (i % 4 === 0 ? 22 : 10);
        line(Math.cos(a) * r1, Math.sin(a) * r1, Math.cos(a) * r2, Math.sin(a) * r2, rgba(C.gold, 0.38 * rr * o), 1.2, 1);
      }
      ctx.restore(); ctx.restore();
      // 标题字：逐字浮现
      const chars = ["肇", "垠", "纪", "事"], gap = 44, size = 238, width = 0;
      const ws = chars.map((c) => measure(c, size, 400, KAI, 0));
      const total = ws.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
      let x = W / 2 - total / 2;
      text("PANDECTA · 文明语料工程", W / 2, 312, { size: 25, weight: 600, family: SANS, color: C.gold, alpha: ap(t, 4.7, 0.8), align: "center", ls: 15 });
      chars.forEach((c, i) => {
        const p = ap(t, 4.6 + i * 0.16, 0.9);
        const cw = ws[i];
        text(c, x + cw / 2, 588 + (1 - p) * 42, { size, weight: 400, family: KAI, color: C.ivory, alpha: p, align: "center", shadow: { color: "rgba(0,0,0,0.75)", blur: 34, y: 8 } });
        x += cw + gap;
      });
      const rp = ap(t, 5.7, 0.9);
      rule(W / 2, 640, 330 * rp, rgba(C.gold, 0.9), rp, 18);
      text("世界框架  v1.1", W / 2, 704, { size: 44, weight: 400, family: SERIF, color: C.ivory, alpha: ap(t, 5.9, 0.8), align: "center", ls: 12 });
      text("A  SELF-CONSISTENT,  MACHINE-VERIFIABLE  WORLD", W / 2, 758, { size: 19, weight: 600, family: SANS, color: rgba(C.gold, 0.82), alpha: ap(t, 6.25, 0.8), align: "center", ls: 9 });
      // 装饰双魄
      const mA = ap(t, 5.5, 1.2);
      const mx = W / 2 + 560, my = 312;
      glow(mx, my, 80, "#f2d6a8", 0.25 * mA); circle(mx, my, 23, rgba("#f0d9ae", 0.95 * mA), null, 1, 1);
      glow(mx - 48, my + 36, 62, "#8fd8d0", 0.22 * mA); circle(mx - 48, my + 36, 15, rgba("#a6dcd4", 0.9 * mA), null, 1, 1);
      line(mx - 23, my + 12, mx - 35, my + 26, rgba(C.gold, 0.5 * mA), 1, 1);
      ctx.restore();
    }
  }

  // =====================================================================
  //  01 · 宇宙：双月与历法之源（8–19 s）
  // =====================================================================
  function sceneCosmos(local, dur) {
    chapterHeader(local, "01", "宇宙", "ANGKARA", "先有双月，后有年月");
    const cx = 604, cy = 622, Rp = 178, rS = 286, rT = 392;
    const inA = ap(local, 0.5, 1.1);
    // 主星哈兰
    const sunX = cx - 470, sunY = 392;
    glow(sunX, sunY, 190, "#ffd690", 0.36 * inA);
    glow(sunX, sunY, 54, "#fff3d0", 0.9 * inA);
    circle(sunX, sunY, 19, rgba("#fff4d9", 0.98 * inA), null, 1, 1);
    text("哈兰", sunX - 52, sunY - 36, { size: 26, weight: 500, family: SERIF, color: C.goldHi, alpha: ap(local, 1.0, 0.7), ls: 6, align: "right" });
    text("主恒星", sunX - 52, sunY - 6, { size: 19, weight: 500, family: SANS, color: rgba(C.ivory, 0.55), alpha: ap(local, 1.15, 0.7), ls: 4, align: "right" });
    // 轨道
    const orbA = ap(local, 0.7, 1.3);
    ctx.save();
    ctx.strokeStyle = rgba(C.blue, 0.28 * orbA); ctx.lineWidth = 1.4; ctx.setLineDash([4, 12]);
    ctx.beginPath(); ctx.arc(cx, cy, rS * orbA, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(C.gold, 0.32 * orbA);
    ctx.beginPath(); ctx.arc(cx, cy, rT * orbA, 0, TAU); ctx.stroke();
    ctx.restore();
    // 安珂拉
    ctx.save(); ctx.globalAlpha *= inA;
    const pg = ctx.createRadialGradient(cx - 62, cy - 74, 10, cx, cy, Rp);
    pg.addColorStop(0, "#5b8fc6"); pg.addColorStop(0.42, "#255080"); pg.addColorStop(0.8, "#122a4d"); pg.addColorStop(1, "#081528");
    ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, TAU); ctx.fillStyle = pg; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, TAU); ctx.clip();
    ctx.strokeStyle = "rgba(160,205,245,0.16)"; ctx.lineWidth = 1.2;
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.ellipse(cx, cy, Rp, Math.max(4, Math.abs(i) * Rp * 0.3 + 8), 0, 0, TAU); ctx.stroke(); }
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(cx, cy, Rp * (0.3 + i * 0.15), Rp, 0, 0, TAU); ctx.stroke(); }
    const sg = ctx.createLinearGradient(cx - Rp, cy - Rp, cx + Rp * 0.5, cy + Rp);
    sg.addColorStop(0, "rgba(255,220,170,0.20)"); sg.addColorStop(0.45, "rgba(255,220,170,0)"); sg.addColorStop(1, "rgba(0,0,0,0.5)");
    ctx.fillStyle = sg; ctx.fillRect(cx - Rp, cy - Rp, Rp * 2, Rp * 2);
    ctx.restore();
    ctx.strokeStyle = rgba(C.gold, 0.65); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, TAU); ctx.stroke();
    glow(cx, cy, Rp * 1.9, "#5b8fd0", 0.16); ctx.restore();
    text("安珂拉", cx, cy - 8, { size: 54, weight: 500, family: SERIF, color: C.ivory, alpha: ap(local, 1.2, 0.8), align: "center", ls: 10, shadow: { color: "rgba(0,0,0,0.8)", blur: 18, y: 3 } });
    text("ANGKARA", cx, cy + 34, { size: 21, weight: 600, family: SANS, color: rgba(C.goldHi, 0.9), alpha: ap(local, 1.3, 0.8), align: "center", ls: 8 });
    text("半径 6,200 公里", cx, cy + 68, { size: 22, weight: 500, family: SANS, color: rgba(C.ivory, 0.76), alpha: ap(local, 1.45, 0.8), align: "center", ls: 4 });
    // 双月位置：以 4.8 s 为大合璧时刻
    const d = (local - 4.8) * 1.7, aConj = -0.62;
    const aT = aConj + TAU * d / 31.1, aS = aConj + TAU * d / 17.5;
    const tx = cx + Math.cos(aT) * rT, ty = cy + Math.sin(aT) * rT;
    const sx = cx + Math.cos(aS) * rS, sy = cy + Math.sin(aS) * rS;
    const orbVis = ap(local, 1.2, 0.9), conj = Math.exp(-Math.pow((local - 4.8) / 0.5, 2));
    // 视线
    const ray = ap(local, 1.2, 0.9) * (0.35 + 0.65 * conj);
    line(cx + Math.cos(aConj) * (Rp + 8), cy + Math.sin(aConj) * (Rp + 8), cx + Math.cos(aConj) * (rT + 54), cy + Math.sin(aConj) * (rT + 54), rgba(C.goldHi, 0.6 * ray), 1.5, 1, [6, 10]);
    // 外月 忒米尔
    glow(tx, ty, 72, "#ffdca0", 0.34 * orbVis + 0.4 * conj);
    circle(tx, ty, 25, rgba("#f1d8aa", orbVis), rgba("#fff3d8", orbVis), 1.5, 1);
    ctx.save(); ctx.globalAlpha *= orbVis * 0.35; ctx.fillStyle = "#a68a66";
    ctx.beginPath(); ctx.arc(tx - 7, ty - 4, 5, 0, TAU); ctx.arc(tx + 8, ty + 6, 7, 0, TAU); ctx.arc(tx - 4, ty + 11, 3, 0, TAU); ctx.fill(); ctx.restore();
    // 内月 索卢
    glow(sx, sy, 58, "#9ee0da", 0.3 * orbVis + 0.42 * conj);
    circle(sx, sy, 18, rgba("#a9dcd6", orbVis), rgba("#dcfaf6", orbVis), 1.5, 1);
    // 固定标签（引线连至轨道方位）
    const lA = ap(local, 1.8, 0.8);
    const lx1 = cx + Math.cos(2.42) * (rT + 26), ly1 = cy + Math.sin(2.42) * (rT + 26);
    line(lx1, ly1, lx1 - 22, ly1 - 36, rgba(C.gold, 0.6 * lA), 1.2, 1);
    text("忒米尔", lx1 - 30, ly1 - 66, { size: 28, weight: 500, family: SERIF, color: C.goldHi, alpha: lA, align: "right", ls: 4 });
    text("31.1 日 / 朔望月", lx1 - 30, ly1 - 34, { size: 19, weight: 500, family: SANS, color: rgba(C.ivory, 0.66), alpha: lA, align: "right", ls: 2 });
    const la2 = -2.52, lx2 = cx + Math.cos(la2) * (rS + 6), ly2 = cy + Math.sin(la2) * (rS + 6);
    line(lx2 - 4, ly2 - 6, lx2 - 20, ly2 - 22, rgba(C.jade, 0.6 * lA), 1.2, 1);
    text("索卢", lx2 - 28, ly2 - 46, { size: 28, weight: 500, family: SERIF, color: C.jade, alpha: lA, align: "right", ls: 4 });
    text("17.5 日 / 朔望月", lx2 - 28, ly2 - 16, { size: 19, weight: 500, family: SANS, color: rgba(C.ivory, 0.66), alpha: lA, align: "right", ls: 2 });
    // 合璧闪光
    if (conj > 0.02) {
      const fx = cx + Math.cos(aConj) * rT, fy = cy + Math.sin(aConj) * rT;
      glow(fx, fy, 260 * conj, "#ffe2a8", 0.55 * conj);
      circle(fx, fy, 44 + (1 - conj) * 60, null, rgba(C.goldHi, 0.5 * conj), 1.5, 1);
    }
    // 右侧数据
    const rx = 1136;
    text("双月之数", rx, 356, { size: 24, weight: 600, family: SANS, color: C.gold, alpha: ap(local, 0.9, 0.7), ls: 8 });
    line(rx, 372, rx + 640, 372, rgba(C.gold, 0.3), 1, ap(local, 0.9, 0.8));
    // 31.1
    let p = ap(local, 1.0, 0.8);
    text(countUp(local, 1.0, 1.4, 31.1, 1), rx, 480, { size: 112, weight: 400, family: NUM, color: C.ivory, alpha: p, ls: 2, shadow: { color: "rgba(0,0,0,0.6)", blur: 18, y: 3 } });
    text("日", rx + measure("31.1", 112, 400, NUM, 2) + 22, 476, { size: 34, weight: 500, family: SERIF, color: C.gold, alpha: ap(local, 1.3, 0.6), ls: 2 });
    text("忒米尔朔望月", rx, 522, { size: 25, weight: 500, family: SANS, color: rgba(C.ivory, 0.62), alpha: ap(local, 1.3, 0.7), ls: 4 });
    // 17.5
    p = ap(local, 1.55, 0.8);
    text(countUp(local, 1.55, 1.4, 17.5, 1), rx, 638, { size: 112, weight: 400, family: NUM, color: C.ivory, alpha: p, ls: 2, shadow: { color: "rgba(0,0,0,0.6)", blur: 18, y: 3 } });
    text("日", rx + measure("17.5", 112, 400, NUM, 2) + 22, 634, { size: 34, weight: 500, family: SERIF, color: C.jade, alpha: ap(local, 1.85, 0.6), ls: 2 });
    text("索卢朔望月", rx, 680, { size: 25, weight: 500, family: SANS, color: rgba(C.ivory, 0.62), alpha: ap(local, 1.85, 0.7), ls: 4 });
    // 5,442.5
    const hl = ap(local, 3.2, 0.8);
    line(rx, 712, rx + 640, 712, rgba(C.gold, 0.3), 1, ap(local, 2.2, 0.8));
    text("双魄大合璧周期", rx, 758, { size: 25, weight: 500, family: SANS, color: rgba(C.ivory, 0.62), alpha: ap(local, 2.3, 0.7), ls: 4 });
    p = ap(local, 2.35, 0.8);
    text(countUp(local, 2.35, 1.9, 5442.5, 1), rx, 868, { size: 108, weight: 400, family: NUM, color: C.goldHi, alpha: p, ls: 2, shadow: { color: "rgba(220,170,90,0.25)", blur: 26, y: 3 } });
    text("日", rx + measure("5,442.5", 108, 400, NUM, 2) + 22, 864, { size: 34, weight: 500, family: SERIF, color: C.goldHi, alpha: ap(local, 2.8, 0.6), ls: 2 });
    // 下一次
    const nx = ap(local, 4.2, 0.8);
    roundRect(rx, 896, 640, 0, 8, null, null, 0, 0);
    line(rx, 892, rx + 640, 892, rgba(C.gold, 0.3 * nx), 1, 1);
    text("下一次大合璧", rx, 916, { size: 20, weight: 600, family: SANS, color: C.gold, alpha: nx, ls: 5 });
    // 底部引文
    const q = ap(local, 5.2, 0.9);
    line(140, 894, 140 + 56 * q, 894, C.gold, 2, q);
    text("两月同日而朔，又同合于哈兰视线方向 —— 纪元因以肇始。", 140, 922, { size: 26, weight: 400, family: SERIF, color: rgba(C.ivory, 0.78), alpha: q, ls: 2 });
    // 将“下一次”放在右列底部之上：重排为两行，压在时间线下方
    text("肇垠 5469 年 · 启元月 · 一日 · 日中", rx + 640, 916, { size: 25, weight: 500, family: SERIF, color: C.ivory, alpha: ap(local, 4.4, 0.8), align: "right", ls: 2 });
  }

  // =====================================================================
  //  02 · 历法：十二月轮与闰晷日（19–31 s）
  // =====================================================================
  function sceneCalendar(local, dur) {
    chapterHeader(local, "02", "历法", "CALENDAR", "一年十二个月，每月三十二日");
    const cx = 566, cy = 620, rO = 252, rI = 168, rM = rO + 42;
    const seasons = [
      { from: 0, to: 2, name: "旱季", mon: "1–3 月", col: C.red },
      { from: 3, to: 8, name: "雨季", mon: "4–9 月", col: C.jade },
      { from: 9, to: 11, name: "凉季", mon: "10–12 月", col: C.blue }
    ];
    const seasonOf = (i) => seasons.find((s) => i >= s.from && i <= s.to);
    // 底环
    const base = ap(local, 0.5, 1.0);
    circle(cx, cy, rO, rgba("#0a1424", 0.72 * base), null, 1, 1);
    circle(cx, cy, (rO + rI) / 2, null, rgba(C.gold, 0.18 * base), 1, 1);
    circle(cx, cy, rI, rgba("#050b15", 0.92 * base), rgba(C.gold, 0.42 * base), 1.5, 1);
    glow(cx, cy, 350, "#d9a45a", 0.08 * base);
    for (let i = 0; i < 12; i++) {
      const a0 = -Math.PI / 2 + i * TAU / 12, a1 = a0 + TAU / 12, gap = 0.018;
      const p = easeOut(clamp((local - 0.85 - i * 0.1) / 0.55));
      if (p <= 0) continue;
      const s = seasonOf(i);
      const b0 = a0 + gap, b1 = a0 + (TAU / 12 - gap) * p;
      ctx.save();
      // 环带
      ctx.beginPath(); ctx.arc(cx, cy, rO, b0, b1); ctx.arc(cx, cy, rI, b1, b0, true); ctx.closePath();
      ctx.fillStyle = rgba(s.col, 0.055 + 0.025 * Math.sin(local * 1.2 - i * 0.5)); ctx.fill();
      ctx.strokeStyle = rgba(C.gold, 0.55 * p); ctx.lineWidth = 1.5; ctx.stroke();
      // 每四日一小刻度（每月八格）
      for (let k = 1; k < 8; k++) {
        const a = a0 + k * (TAU / 12) / 8; if (a > b1) break;
        line(cx + Math.cos(a) * (rO - 16), cy + Math.sin(a) * (rO - 16), cx + Math.cos(a) * (rO - 4), cy + Math.sin(a) * (rO - 4), rgba(C.ivory, 0.34), 1, p);
      }
      // 月名
      const am = a0 + TAU / 24, lx = cx + Math.cos(am) * rM, ly = cy + Math.sin(am) * rM;
      text(D.months[i], lx, ly + 9, { size: 28, weight: 500, family: SERIF, color: i === 11 ? C.goldHi : C.ivory, alpha: easeOut(clamp((local - 1.1 - i * 0.1) / 0.5)), align: "center", ls: 2 });
      ctx.restore();
    }
    // 月度分区辐条
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + i * TAU / 12, p = easeOut(clamp((local - 0.85 - i * 0.1) / 0.55));
      line(cx + Math.cos(a) * (rI + 14), cy + Math.sin(a) * (rI + 14), cx + Math.cos(a) * (rO - 12), cy + Math.sin(a) * (rO - 12), rgba(C.gold, 0.6 * p), 1.4, p);
    }
    // 环心
    const core = ap(local, 0.8, 0.8);
    text("常年", cx, cy - 62, { size: 23, weight: 600, family: SANS, color: C.gold, alpha: core, align: "center", ls: 8 });
    text("384", cx, cy + 34, { size: 120, weight: 400, family: NUM, color: C.ivory, alpha: core, align: "center", ls: 2, shadow: { color: "rgba(0,0,0,0.6)", blur: 20, y: 4 } });
    text("日 / 年", cx, cy + 74, { size: 27, weight: 500, family: SERIF, color: rgba(C.ivory, 0.7), alpha: core, align: "center", ls: 5 });
    line(cx - 58, cy + 92, cx + 58, cy + 92, rgba(C.gold, 0.55), 1.2, core);
    text("12 × 32", cx, cy + 126, { size: 28, weight: 500, family: NUM, color: C.goldHi, alpha: ap(local, 1.6, 0.7), align: "center", ls: 3 });
    // 闰晷日：闭户月末的额外一日
    const leap = ap(local, 3.2, 0.9);
    const la = -Math.PI / 2 - TAU / 24; // 闭户月中心（上方偏左）
    const lx = cx + Math.cos(la) * (rO + 2), ly = cy + Math.sin(la) * (rO + 2);
    if (leap > 0.01) {
      glow(lx, ly, 46, "#ffe1a0", 0.5 * leap);
      diamond(lx, ly, 10 + Math.sin(local * 4) * 1.2, C.goldHi, leap);
      line(lx - 6, ly + 14, cx - 20, cy - 126, rgba(C.goldHi, 0.7), 1.4, leap);
      circle(cx - 20, cy - 126, 3.5, C.goldHi, null, 1, leap);
      roundRect(cx - 68, cy - 122, 136, 38, 19, rgba(C.gold, 0.12 * leap), rgba(C.goldHi, 0.8 * leap), 1.5, leap);
      text("闰晷日", cx, cy - 95, { size: 25, weight: 500, family: SERIF, color: C.goldHi, alpha: leap, align: "center", ls: 4 });
    }
    // 右侧
    const rx = 1080;
    const A = ap(local, 0.8, 0.7);
    text("计时", rx, 350, { size: 23, weight: 600, family: SANS, color: C.gold, alpha: A, ls: 8 });
    text("一日 16 刻 · 一刻 90 息", rx, 408, { size: 44, weight: 400, family: SERIF, color: C.ivory, alpha: ap(local, 0.95, 0.7), ls: 3 });
    // 16 刻条
    for (let i = 0; i < 16; i++) {
      const p = easeOut(clamp((local - 1.15 - i * 0.055) / 0.5));
      const x = rx + i * 41, h = 14 + (i % 4 === 0 ? 12 : 0);
      roundRect(x, 442 - h * p, 26, h * p, 3, rgba(i < 8 ? C.blue : C.gold, 0.55), rgba(C.gold, 0.6), 1, p);
    }
    text(countUp(local, 1.4, 1.2, 1440), rx, 518, { size: 58, weight: 400, family: NUM, color: C.goldHi, alpha: ap(local, 1.4, 0.7), ls: 2 });
    text("息 / 日  =  16 × 90", rx + 190, 514, { size: 27, weight: 500, family: SANS, color: rgba(C.ivory, 0.68), alpha: ap(local, 1.7, 0.7), ls: 3 });
    line(rx, 556, rx + 690, 556, rgba(C.gold, 0.3), 1, ap(local, 2.0, 0.8));
    // 闰周
    text("五年一闰周", rx, 606, { size: 48, weight: 500, family: SERIF, color: C.ivory, alpha: ap(local, 2.4, 0.7), ls: 6 });
    text("闭户月末，加 1 日「闰晷日」", rx, 650, { size: 27, weight: 400, family: SERIF, color: rgba(C.ivory, 0.7), alpha: ap(local, 2.65, 0.7), ls: 3 });
    const pills = ["不签约", "不婚配", "不开市"];
    pills.forEach((s, i) => {
      const p = ap(local, 4.3 + i * 0.22, 0.55), px = rx + i * 154;
      roundRect(px, 678, 136, 44, 22, rgba(C.red, 0.1 * p), rgba(C.red, 0.75 * p), 1.5, p);
      text(s, px + 68, 708, { size: 24, weight: 500, family: SERIF, color: C.red, alpha: p, align: "center", ls: 3 });
    });
    line(rx, 752, rx + 690, 752, rgba(C.gold, 0.3), 1, ap(local, 3.2, 0.8));
    // 三季
    text("三季", rx, 794, { size: 23, weight: 600, family: SANS, color: C.gold, alpha: ap(local, 3.3, 0.7), ls: 8 });
    // 岁实
    text("回归岁实 384.2 日", rx + 710, 798, { size: 22, weight: 500, family: SANS, color: rgba(C.gold, 0.85), alpha: ap(local, 3.5, 0.7), align: "right", ls: 3 });
    seasons.forEach((s, i) => {
      const p = ap(local, 3.45 + i * 0.15, 0.6), x = rx + i * 232;
      circle(x + 8, 850, 7, s.col, null, 1, p);
      text(s.name, x + 26, 859, { size: 29, weight: 500, family: SERIF, color: C.ivory, alpha: p, ls: 4 });
      text(s.mon, x + 26, 892, { size: 21, weight: 500, family: SANS, color: rgba(C.ivory, 0.58), alpha: p, ls: 2 });
    });
  }

  // =====================================================================
  //  03 · 法度：度、量、币、赋（31–42 s）
  // =====================================================================
  function sceneMeasure(local, dur) {
    chapterHeader(local, "03", "法度", "MEASURE & LAW", "万物有数，诸事有界");
    // 左：度量衡
    const lx = 150, rx = 1010;
    text("度量衡", lx, 350, { size: 23, weight: 600, family: SANS, color: C.gold, alpha: ap(local, 0.6, 0.6), ls: 8 });
    const mrows = [["1 里", "320 公尺"], ["1 亩", "512 平方公尺"], ["1 斗", "12 升  ≈  10 公斤"]];
    mrows.forEach(([a, b], i) => {
      const p = ap(local, 0.8 + i * 0.28, 0.7), y = 428 + i * 88;
      text(a, lx, y, { size: 52, weight: 500, family: SERIF, color: C.goldHi, alpha: p, ls: 4 });
      text("＝", lx + 188, y, { size: 40, weight: 400, family: SERIF, color: rgba(C.ivory, 0.5), alpha: p, ls: 0 });
      text(b, lx + 270, y, { size: 50, weight: 400, family: SERIF, color: C.ivory, alpha: p, ls: 3 });
      line(lx, y + 26, lx + 760 * p, y + 26, rgba(C.gold, 0.22), 1, p);
    });
    // 右：币制
    text("币制 · 四级十进", rx, 350, { size: 23, weight: 600, family: SANS, color: C.gold, alpha: ap(local, 1.2, 0.6), ls: 8 });
    const coins = [["科朗", "1"], ["记", "10"], ["岑", "100"], ["分", "1000"]];
    coins.forEach(([n, v], i) => {
      const p = ap(local, 1.95 + i * 0.24, 0.6), x = rx + i * 184, y = 392;
      const hi = i === 0;
      roundRect(x, y, 144, 122, 10, hi ? rgba(C.gold, 0.16 * p) : rgba("#0c1728", 0.8 * p), hi ? rgba(C.gold, 0.9 * p) : rgba(C.gold, 0.45 * p), 1.6, p);
      text(n, x + 72, y + 54, { size: 36, weight: 500, family: SERIF, color: hi ? C.goldHi : C.ivory, alpha: p, align: "center", ls: 4 });
      text(v, x + 72, y + 98, { size: 29, weight: 400, family: NUM, color: rgba(C.ivory, 0.72), alpha: p, align: "center", ls: 1 });
      if (i < 3) text("×10", x + 144 + 20, y + 72, { size: 20, weight: 600, family: SANS, color: rgba(C.gold, 0.65), alpha: p, align: "center", ls: 0 });
    });
    text("1 科朗 = 10 记 = 100 岑 = 1,000 分", rx, 558, { size: 27, weight: 400, family: SERIF, color: rgba(C.ivory, 0.78), alpha: ap(local, 2.9, 0.7), ls: 2 });
    // 被否决的“厘”
    const rj = ap(local, 3.55, 0.55);
    roundRect(1752, 392, 0, 0, 0, null, null, 0, 0);
    const gx = rx + 4 * 184 + 14;
    roundRect(gx, 392, 104, 122, 10, rgba(C.red, 0.06 * rj), rgba(C.red, 0.55 * rj), 1.6, rj);
    text("厘", gx + 52, 446, { size: 36, weight: 500, family: SERIF, color: rgba(C.red, 0.8 * rj), alpha: rj, align: "center", ls: 4 });
    const strike = ap(local, 4.0, 0.35);
    line(gx + 10, 478, gx + 10 + 84 * strike, 478 - 76 * strike, C.red, 3.5, rj);
    text("无「厘」位", gx + 52, 558, { size: 24, weight: 600, family: SANS, color: C.red, alpha: ap(local, 4.15, 0.6), align: "center", ls: 3 });
    // 分隔
    line(150, 616, 1790, 616, rgba(C.gold, 0.3), 1.2, ap(local, 3.7, 0.8));
    // 下：三张法条卡
    const cols = [
      { x: 150, tag: "田赋", big: "12 kg", unit: "每亩 · 岁", l1: "一斗二升  →  0.375 科朗", l2: "三记七岑五分 · 不得另加「厘」位", col: C.goldHi, t0: 4.15 },
      { x: 712, tag: "丁役", big: "30 日", unit: "每户 · 岁", l1: "全折 6 科朗 · 一丁日 0.2 科朗", l2: "授田：口均八亩 · 户均四十亩", col: C.blue, t0: 4.55 },
      { x: 1274, tag: "炉温", big: "1,200℃", unit: "法定上限", l1: "逾 1,350℃ 入禁技", l2: "薪柴 · 干草 · 煤饼（木炭不入冶炉）", col: C.amber, t0: 4.95 }
    ];
    cols.forEach((c, i) => {
      const p = ap(local, c.t0, 0.8), y = 664;
      if (i > 0) line(c.x - 34, 668, c.x - 34, 846, rgba(C.gold, 0.22), 1, p);
      text(c.tag, c.x, y + 22, { size: 23, weight: 600, family: SANS, color: c.col, alpha: p, ls: 8 });
      text(c.big, c.x - 2, y + 108, { size: 82, weight: 400, family: NUM, color: C.ivory, alpha: p, ls: 1, shadow: { color: "rgba(0,0,0,0.55)", blur: 16, y: 3 } });
      text(c.unit, c.x + (i === 2 ? 286 : 214), y + 104, { size: 24, weight: 500, family: SERIF, color: rgba(C.ivory, 0.58), alpha: p, ls: 3 });
      text(c.l1, c.x, y + 152, { size: 27, weight: 500, family: SERIF, color: c.col, alpha: ap(local, c.t0 + 0.3, 0.7), ls: 2 });
      text(c.l2, c.x, y + 188, { size: 21, weight: 500, family: SANS, color: rgba(C.ivory, 0.56), alpha: ap(local, c.t0 + 0.45, 0.7), ls: 2 });
    });
    // 温度条（置于「炉温」标签右侧，作为卡片刻度头）
    const barP = ap(local, 5.5, 1.3);
    const bx = 1352, by = 673, bw = 410;
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, rgba(C.blue, 0.5)); grad.addColorStop(0.55, rgba(C.gold, 0.8)); grad.addColorStop(0.84, rgba(C.amber, 0.9)); grad.addColorStop(1, rgba(C.red, 0.95));
    ctx.save(); ctx.globalAlpha *= barP;
    roundRect(bx, by, bw, 5, 2.5, grad, null, 0, 1);
    const capX = bx + bw * 0.62, banX = bx + bw * 0.83;
    line(capX, by - 7, capX, by + 9, C.ivory, 2, 1);
    line(banX, by - 7, banX, by + 9, C.red, 2, 1);
    ctx.restore();
    text("1,200℃", capX + 10, by - 6, { size: 16, weight: 600, family: NUM, color: rgba(C.ivory, 0.72), alpha: barP, align: "right", ls: 1 });
    text("1,350℃ 禁技", bx + bw, by - 6, { size: 16, weight: 600, family: SANS, color: C.red, alpha: barP, align: "right", ls: 1 });
    // 禁技四目
    const ban = ap(local, 6.3, 0.7);
    text("禁技四目", 150, 904, { size: 21, weight: 700, family: SANS, color: C.red, alpha: ban, ls: 6 });
    const items = ["蒸汽压力机械", "火药类爆燃物", "发条坠锤之自动机械", "炉温逾 1,350℃ 之冶炼"];
    let ix = 272;
    items.forEach((s, i) => {
      const p = ap(local, 6.42 + i * 0.13, 0.55);
      const w = measure(s, 23, 500, SERIF, 2) + 36;
      roundRect(ix, 875, w, 42, 21, rgba(C.red, 0.08 * p), rgba(C.red, 0.55 * p), 1.2, p);
      text(s, ix + 18, 904, { size: 23, weight: 500, family: SERIF, color: rgba(C.ivory, 0.9), alpha: p, ls: 2 });
      ix += w + 14;
    });
    text("水力直动器（如水轮磨）豁免", 1780, 904, { size: 20, weight: 500, family: SANS, color: rgba(C.jade, 0.85), alpha: ap(local, 7.2, 0.7), align: "right", ls: 2 });
  }

  // =====================================================================
  //  04 · 疆域：五区实测多边形（42–53 s）
  // =====================================================================
  function sceneRealm(local, dur) {
    chapterHeader(local, "04", "疆域", "REK-1", "以原点为尺，量尽山河");
    const RC = [C.blue, C.violet, C.amber, C.jade, C.red];
    const mx = 604, my = 600, ms = 0.9;
    const P = (wx, wy) => [mx + (wx + 5) * ms, my - (wy - 105) * ms];
    // 图框四角与淡网格
    const fr = ap(local, 0.35, 0.9);
    const vx0 = 168, vy0 = 322, vx1 = 1042, vy1 = 878;
    ctx.save(); ctx.globalAlpha *= fr * 0.6; ctx.strokeStyle = rgba(C.gold, 0.4); ctx.lineWidth = 1.4;
    [[vx0, vy0, 1, 1], [vx1, vy0, -1, 1], [vx0, vy1, 1, -1], [vx1, vy1, -1, -1]].forEach(([x, y, sx, sy]) => {
      ctx.beginPath(); ctx.moveTo(x + 26 * sx, y); ctx.lineTo(x, y); ctx.lineTo(x, y + 26 * sy); ctx.stroke();
    });
    ctx.restore();
    for (let wx = -400; wx <= 400; wx += 100) {
      const [x] = P(wx, 0); line(x, vy0 + 8, x, vy1 - 8, rgba(C.blue, 0.07), 1, fr);
    }
    for (let wy = -100; wy <= 300; wy += 100) {
      const [, y] = P(0, wy); line(vx0 + 8, y, vx1 - 8, y, rgba(C.blue, 0.07), 1, fr);
    }
    // 五区真实多边形
    D.regions.forEach((reg, i) => {
      const p = easeOut(clamp((local - 0.75 - i * 0.22) / 0.85));
      if (p <= 0.004) return;
      const pts = reg.poly.map(([x, y]) => P(x, y));
      ctx.save(); ctx.globalAlpha *= p;
      const isS = i === 4;
      ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
      const g = ctx.createLinearGradient(pts[0][0], vy0, pts[0][0], vy1);
      g.addColorStop(0, rgba(RC[i], isS ? 0.3 : 0.2)); g.addColorStop(1, rgba(RC[i], isS ? 0.16 : 0.07));
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba(RC[i], isS ? 0.95 : 0.8); ctx.lineWidth = isS ? 2.8 : 1.8; ctx.lineJoin = "round"; ctx.stroke();
      ctx.restore();
    });
    // 区域名与面积
    const labs = [
      { wx: -265, wy: 242, name: "阔尔玛大区", area: "62,700 km²", i: 2, a: 0.62 },
      { wx: 95, wy: 178, name: "维洛尔大区", area: "84,076 km²", i: 1, a: 0.66 },
      { wx: 342, wy: 152, name: "阿舒恩大区", area: "23,352 km²", i: 3, a: 0.7 },
      { wx: -122, wy: 4, name: "科拉德大区", area: "125,078 km²", i: 0, a: 0.74 }
    ];
    labs.forEach((l) => {
      const p = ap(local, l.a, 0.75), [x, y] = P(l.wx, l.wy), col = RC[l.i];
      text(l.name, x, y - 14, { size: 27, weight: 500, family: SERIF, color: C.ivory, alpha: p, align: "center", ls: 3, shadow: { color: "rgba(0,0,0,0.85)", blur: 12, y: 2 } });
      text(l.area, x, y + 14, { size: 20, weight: 500, family: SANS, color: rgba(col, 0.95), alpha: p, align: "center", ls: 2, shadow: { color: "rgba(0,0,0,0.85)", blur: 10, y: 2 } });
    });
    // 原点十字
    const op = ap(local, 2.6, 0.8), [ox, oy] = P(0, 0);
    const pulse = 0.5 + 0.5 * Math.sin(local * 2.6);
    circle(ox, oy, 15 + pulse * 6, null, rgba(C.goldHi, 0.55 * op * (1 - pulse)), 1.4, 1);
    circle(ox, oy, 7, rgba(C.goldHi, 0.95 * op), rgba("#fff2d0", op), 1.5, 1);
    line(ox - 20, oy, ox - 10, oy, C.goldHi, 2, op); line(ox + 10, oy, ox + 20, oy, C.goldHi, 2, op);
    line(ox, oy - 20, ox, oy - 10, C.goldHi, 2, op); line(ox, oy + 10, ox, oy + 20, C.goldHi, 2, op);
    text("原点 (0,0) · 科拉德城", ox, oy + 36, { size: 21, weight: 600, family: SANS, color: C.goldHi, alpha: op, align: "center", ls: 2, shadow: { color: "rgba(0,0,0,0.9)", blur: 10, y: 2 } });
    text("古观象台圭表石心", ox, oy + 62, { size: 18, weight: 500, family: SANS, color: rgba(C.ivory, 0.72), alpha: op, align: "center", ls: 2, shadow: { color: "rgba(0,0,0,0.9)", blur: 10, y: 2 } });
    // 森哈：42 km 平地陆界（北界顶边）
    const bp = ap(local, 3.5, 0.75);
    const [bx0, by0] = P(80, 10), [bx1] = P(122, 10);
    line(bx0, by0, bx1, by0, C.goldHi, 4.5, bp);
    glow((bx0 + bx1) / 2, by0, 34, "#ffd98a", 0.5 * bp);
    text("42 km 平地陆界", bx1 + 12, by0 - 10, { size: 20, weight: 600, family: SANS, color: C.goldHi, alpha: bp, ls: 2, shadow: { color: "rgba(0,0,0,0.9)", blur: 10, y: 2 } });
    // 森哈标签与引线
    const sp = ap(local, 3.9, 0.75);
    line(804, 758, 834, 790, rgba(C.red, 0.7 * sp), 1.3, sp);
    diamond(804, 758, 5, C.red, sp);
    text("森哈大区", 842, 806, { size: 26, weight: 500, family: SERIF, color: C.ivory, alpha: sp, ls: 3, shadow: { color: "rgba(0,0,0,0.9)", blur: 10, y: 2 } });
    text("净陆 21,864 km²", 842, 834, { size: 20, weight: 500, family: SANS, color: rgba(C.red, 0.95), alpha: sp, ls: 2, shadow: { color: "rgba(0,0,0,0.9)", blur: 10, y: 2 } });

    // ———— 右栏：总计与分区 ————
    const rx = 1096, rr = 1790;
    text("五区陆地面积", rx, 352, { size: 23, weight: 600, family: SANS, color: C.gold, alpha: ap(local, 0.8, 0.6), ls: 8 });
    const totalStr = countUp(local, 1.0, 2.3, 317070);
    text(totalStr, rx, 450, { size: 106, weight: 400, family: NUM, color: C.ivory, alpha: ap(local, 0.95, 0.7), ls: 2, shadow: { color: "rgba(0,0,0,0.6)", blur: 18, y: 3 } });
    const unitX = rx + measure("317,070", 106, 400, NUM, 2) + 16;
    text("km²", unitX, 446, { size: 36, weight: 500, family: NUM, color: C.gold, alpha: ap(local, 1.5, 0.6), ls: 2 });
    line(rx, 480, rr, 480, rgba(C.gold, 0.32), 1, ap(local, 1.2, 0.8));
    const maxArea = 125078;
    D.regions.forEach((reg, i) => {
      const p = ap(local, 1.7 + i * 0.2, 0.65), yb = 520 + i * 54, col = RC[i], isS = i === 4;
      roundRect(rx, yb - 19, 5, 22, 2.5, col, null, 0, p);
      text(reg.name, rx + 22, yb, { size: 27, weight: 500, family: SERIF, color: isS ? C.goldHi : C.ivory, alpha: p, ls: 3 });
      text(fmt(reg.area), rr, yb, { size: 35, weight: 400, family: NUM, color: isS ? C.goldHi : C.ivory, alpha: p, align: "right", ls: 1 });
      roundRect(rx + 22, yb + 12, rr - rx - 22, 3, 1.5, rgba(C.ivory, 0.08 * p), null, 0, p);
      const bw = (rr - rx - 22) * (reg.area / maxArea) * easeOut(clamp((local - 1.85 - i * 0.2) / 1.0));
      roundRect(rx + 22, yb + 12, Math.max(bw, 2), 3, 1.5, rgba(col, 0.85), null, 0, p);
    });
    // 森哈实测卡
    const bp2 = ap(local, 3.1, 0.8), by = 772;
    roundRect(rx, by, rr - rx, 128, 12, rgba(C.gold, 0.055 * bp2), rgba(C.gold, 0.36 * bp2), 1.4, bp2);
    text("森哈大区 · 实测", rx + 24, by + 32, { size: 20, weight: 600, family: SANS, color: C.gold, alpha: bp2, ls: 5 });
    text("净陆 21,864 km²", rx + 24, by + 76, { size: 36, weight: 500, family: SERIF, color: C.ivory, alpha: bp2, ls: 2 });
    text("外接框 31,968 km² · 非实土", rx + 24, by + 108, { size: 22, weight: 500, family: SANS, color: rgba(C.ivory, 0.62), alpha: bp2, ls: 2 });
    text("净陆 / 外接框", rr - 24, by + 42, { size: 19, weight: 500, family: SANS, color: rgba(C.ivory, 0.55), alpha: bp2, align: "right", ls: 2 });
    text(countUp(local, 3.35, 1.2, 68.4, 1) + "%", rr - 24, by + 92, { size: 54, weight: 400, family: NUM, color: C.goldHi, alpha: bp2, align: "right", ls: 1 });
    roundRect(rr - 150, by + 104, 126, 4, 2, rgba(C.ivory, 0.12 * bp2), null, 0, bp2);
    roundRect(rr - 150, by + 104, 126 * 0.684 * easeOut(clamp((local - 3.5) / 1.0)), 4, 2, C.red, null, 0, bp2);
  }

  // =====================================================================
  //  05 · 史料：三序裁决与朱砂「存疑」印（53–63 s）
  // =====================================================================
  function sceneHistory(local, dur) {
    chapterHeader(local, "07", "史料", "CON-I-04", "三序裁决，一印定疑");
    const seqs = [
      { no: "第一序", a: "官修", b: "私记", t0: 0.55 },
      { no: "第二序", a: "近时", b: "远时", t0: 1.1 },
      { no: "第三序", a: "多证", b: "孤证", t0: 1.65 }
    ];
    seqs.forEach((s, i) => {
      const p = ap(local, s.t0, 0.75), x = 150 + i * 578, y = 326 + (1 - p) * 26, w = 500, h = 236;
      if (p <= 0.002) return;
      const settled = local > 2.5;
      const hot = settled ? 0 : (local > s.t0 && local < s.t0 + 0.55);
      roundRect(x, y, w, h, 14, rgba("#0a1526", 0.78 * p), hot ? rgba(C.goldHi, 0.95 * p) : rgba(C.gold, 0.42 * p), hot ? 2.4 : 1.5, p);
      // 顶边金线
      line(x + 44, y + 34, x + 44 + 96 * p, y + 34, C.gold, 2.4, p);
      text(s.no, x + 44, y + 74, { size: 24, weight: 600, family: SANS, color: C.gold, alpha: p, ls: 7 });
      text("0" + (i + 1), x + w - 44, y + 74, { size: 26, weight: 400, family: NUM, color: rgba(C.ivory, 0.32), alpha: p, align: "right", ls: 2 });
      const cx = x + w / 2, cy = y + 144;
      text(s.a, cx - 122, cy, { size: 62, weight: 500, family: SERIF, color: C.goldHi, alpha: p, align: "center", ls: 6, shadow: { color: "rgba(0,0,0,0.6)", blur: 12, y: 2 } });
      text(s.b, cx + 122, cy, { size: 62, weight: 400, family: SERIF, color: rgba(C.ivory, 0.86), alpha: p, align: "center", ls: 6 });
      circle(cx, cy - 22, 29, rgba(C.red, 0.1 * p), rgba(C.red, 0.8 * p), 1.8, p);
      text("压", cx, cy - 9, { size: 31, weight: 500, family: KAI, color: C.red, alpha: p, align: "center", ls: 0 });
      line(x + 44, y + 190, x + w - 44, y + 190, rgba(C.gold, 0.22), 1, p);
      text(s.a + " 压 " + s.b, x + 44, y + 218, { size: 20, weight: 500, family: SANS, color: rgba(C.ivory, 0.5), alpha: p, ls: 4 });
      text("先序", x + w - 44, y + 218, { size: 19, weight: 500, family: SANS, color: rgba(C.ivory, 0.32), alpha: p, align: "right", ls: 4 });
      // 箭头
      if (i < 2) {
        const pa = ap(local, s.t0 + 0.45, 0.5), ax = x + w + 39, ay = 444;
        line(ax - 22, ay, ax + 16, ay, rgba(C.gold, 0.8 * pa), 2.2, pa);
        line(ax + 16, ay, ax + 4, ay - 9, rgba(C.gold, 0.8 * pa), 2.2, pa);
        line(ax + 16, ay, ax + 4, ay + 9, rgba(C.gold, 0.8 * pa), 2.2, pa);
      }
    });
    // 前序能裁，不启后序
    const pp = ap(local, 2.45, 0.7);
    const pw = 420, px = W / 2 - pw / 2, py = 592;
    line(150, py + 29, px - 26, py + 29, rgba(C.gold, 0.3 * pp), 1, pp);
    line(px + pw + 26, py + 29, 1790, py + 29, rgba(C.gold, 0.3 * pp), 1, pp);
    roundRect(px, py, pw, 58, 29, rgba(C.gold, 0.09 * pp), rgba(C.gold, 0.75 * pp), 1.6, pp);
    text("前序能裁  ·  不启后序", W / 2, py + 38, { size: 31, weight: 500, family: SERIF, color: C.goldHi, alpha: pp, align: "center", ls: 5 });
    // 下区
    line(150, 682, 1790, 682, rgba(C.gold, 0.28), 1, ap(local, 3.3, 0.8));
    // 左：三序皆不能裁 → 存疑印
    text("三序皆不能裁", 150, 738, { size: 36, weight: 500, family: SERIF, color: C.ivory, alpha: ap(local, 3.6, 0.65), ls: 5 });
    text("以朱砂大印章盖「存疑」", 150, 782, { size: 24, weight: 500, family: SANS, color: rgba(C.ivory, 0.6), alpha: ap(local, 3.95, 0.65), ls: 3 });
    // 虚线引至印
    if (local > 4.3) {
      const dp = ap(local, 4.3, 0.5);
      line(150 + 250 * dp, 812, 466, 812, rgba(C.red, 0.7 * dp), 1.6, dp, [8, 8]);
      line(466, 812, 480, 812, rgba(C.red, 0.7 * dp), 1.6, dp);
    }
    // 印章
    const sIn = clamp((local - 5.0) / 0.24), hit = local >= 5.24;
    if (sIn > 0) {
      const sc = 1 + (1 - easeOut(sIn)) * 1.7, sa = clamp(sIn * 2.5);
      const dt = hit ? local - 5.24 : 0;
      const bounce = hit ? Math.exp(-dt * 7) * Math.sin(dt * 30) * 0.022 : 0;
      if (hit) {
        const ring = clamp(dt / 0.6);
        if (ring < 1) {
          ctx.save(); ctx.globalAlpha *= (1 - ring) * 0.85; ctx.strokeStyle = C.red; ctx.lineWidth = 3.2 * (1 - ring) + 0.8;
          ctx.beginPath(); ctx.ellipse(590, 812, 116 + ring * 140, 108 + ring * 128, -0.105, 0, TAU); ctx.stroke(); ctx.restore();
        }
        glow(590, 812, 280, "#ff5a3c", 0.24 * Math.exp(-dt * 3.0));
      }
      ctx.save(); ctx.translate(590, 812); ctx.rotate(-0.105 + bounce); ctx.scale(sc, sc); ctx.globalAlpha *= sa;
      roundRect(-92, -92, 184, 184, 12, "#b6321d", null, 0, 0.95);
      roundRect(-82, -82, 164, 164, 6, null, "#ffe6d2", 2.2, 0.9);
      // 印泥斑驳
      const sr = mkRnd(4242);
      for (let k = 0; k < 90; k++) {
        const px2 = -86 + sr() * 172, py2 = -86 + sr() * 172, rw = 2 + sr() * 7, rh = 1.5 + sr() * 3.5;
        ctx.fillStyle = sr() > 0.45 ? "rgba(60,14,8,0.30)" : "rgba(255,150,120,0.16)";
        ctx.fillRect(px2, py2, rw, rh);
      }
      // 印面缺墨
      for (let k = 0; k < 16; k++) {
        const px2 = -94 + sr() * 188, py2 = -94 + sr() * 188, rr2 = 1.5 + sr() * 3;
        ctx.fillStyle = "rgba(179,50,29,0.55)"; ctx.beginPath(); ctx.arc(px2, py2, rr2, 0, TAU); ctx.fill();
      }
      text("存", -40, 29, { size: 80, weight: 700, family: KAI, color: "#fff1e3", align: "center", ls: 0 });
      text("疑", 40, 29, { size: 80, weight: 700, family: KAI, color: "#fff1e3", align: "center", ls: 0 });
      ctx.restore();
    }
    // 右：CON-I-06 不补断
    const rp = ap(local, 4.4, 0.75);
    line(726, 706, 726, 902, rgba(C.gold, 0.24 * rp), 1, rp);
    text("CON-I-06", 780, 734, { size: 22, weight: 700, family: SANS, color: C.red, alpha: rp, ls: 7 });
    text("底本阙残 · 不补断", 780, 798, { size: 56, weight: 500, family: SERIF, color: C.ivory, alpha: rp, ls: 6, shadow: { color: "rgba(0,0,0,0.65)", blur: 16, y: 3 } });
    text("底本阙残，依 CON-I-06，不补断。", 780, 842, { size: 25, weight: 400, family: SERIF, color: rgba(C.ivory, 0.62), alpha: ap(local, 4.75, 0.7), ls: 3 });
    // 残卷条：有阙不补
    const tp = ap(local, 5.3, 0.9);
    if (tp > 0.002) {
      const tx0 = 780, tx1 = 1720, ty = 876, gap0 = 1178, gap1 = 1258;
      roundRect(tx0, ty, (gap0 - tx0) * tp, 9, 4.5, rgba(C.gold, 0.5), null, 0, 1);
      roundRect(gap1, ty, (tx1 - gap1) * tp, 9, 4.5, rgba(C.gold, 0.5), null, 0, 1);
      // 断口锯齿
      if (tp > 0.9) {
        const sp = ap(local, 5.6, 0.5);
        line(gap0, ty - 9, gap0, ty + 18, C.red, 2, sp); line(gap1, ty - 9, gap1, ty + 18, C.red, 2, sp);
        text("阙", (gap0 + gap1) / 2, ty + 8, { size: 25, weight: 600, family: KAI, color: C.red, alpha: sp, align: "center" });
        text("底本阙残", (tx0 + gap0) / 2, ty + 34, { size: 18, weight: 500, family: SANS, color: rgba(C.ivory, 0.42), alpha: sp, align: "center", ls: 4 });
        text("留白 · 不臆补", (gap1 + tx1) / 2, ty + 34, { size: 18, weight: 500, family: SANS, color: rgba(C.gold, 0.7), alpha: ap(local, 6.1, 0.6), align: "center", ls: 4 });
      }
    }
  }

  // =====================================================================
  //  06 · 案例：第十四号界石 R14 / C14 / S14（63–75 s）
  // =====================================================================

  function sceneStone(local, dur) {
    chapterHeader(local, "08", "案例", "CON-C-02", "第十四号镇界石 · 失 · 待补立");
    // ———— 上：42 km 平地陆界六石 ————
    const lx0 = 180, lx1 = 1780, ly = 414, kpx = 1600 / 42;
    const KX = (km) => lx0 + km * kpx;
    const stripA = ap(local, 0.3, 0.7);
    text("42 km 平地陆界 · 六石", 150, 344, { size: 23, weight: 600, family: SANS, color: C.gold, alpha: stripA, ls: 5 });
    text("T12 — T17 · 法定里程 1 / 9 / 17 / 25 / 33 / 41 km", 1790, 344, { size: 20, weight: 500, family: SANS, color: rgba(C.ivory, 0.5), alpha: ap(local, 0.45, 0.8), align: "right", ls: 2 });
    line(lx0, ly, lx1, ly, rgba(C.gold, 0.75), 2.2, stripA);
    for (let km = 0; km <= 42; km += 3) {
      const big = km % 6 === 0 || km === 42;
      line(KX(km), ly - (big ? 8 : 4), KX(km), ly + (big ? 8 : 4), rgba(C.gold, big ? 0.55 : 0.3), 1.2, stripA);
      if (km % 6 === 0 || km === 42) text(km + (km === 42 ? " km" : ""), KX(km), ly + 32, { size: 17, weight: 500, family: SANS, color: rgba(C.ivory, 0.45), alpha: stripA, align: "center", ls: 1 });
    }
    const stones = D.senha.stones;
    stones.forEach((st, i) => {
      const p = i === 2 ? ap(local, 1.0, 0.6) : ap(local, 0.5 + i * 0.1, 0.55), x = KX(st.km);
      if (p <= 0.002) return;
      if (st.pos) {
        glow(x, ly, 24, "#ffd98a", 0.35 * p);
        diamond(x, ly, 8 * p, C.goldHi, 1);
        text("T" + st.no, x, ly - 18, { size: 24, weight: 600, family: NUM, color: C.goldHi, alpha: p, align: "center", ls: 1 });
      } else {
        circle(x, ly, 12, rgba("#1a0d0c", 0.9 * p), rgba(C.red, 0.95 * p), 2, p);
        text("T14", x, ly - 22, { size: 26, weight: 700, family: NUM, color: C.red, alpha: p, align: "center", ls: 1 });
        text("失 · 待补立", x, ly - 48, { size: 19, weight: 600, family: SANS, color: C.red, alpha: ap(local, 1.2, 0.55), align: "center", ls: 3 });
      }
    });
    // 放大取景框 T13–T15
    const win = ap(local, 1.7, 0.45);
    if (win > 0.004) {
      const wx0 = KX(7.2), wx1 = KX(26.8), wy0 = 352, wy1 = 446;
      roundRect(wx0, wy0, wx1 - wx0, wy1 - wy0, 8, rgba(C.gold, 0.07 * win), rgba(C.goldHi, 0.9 * win), 1.8, win);
      // 取景框底部两角小标
      line(wx0 + 14, wy1, wx0 + 14, wy1 + 10, rgba(C.goldHi, 0.8 * win), 1.6, win);
      line(wx1 - 14, wy1, wx1 - 14, wy1 + 10, rgba(C.goldHi, 0.8 * win), 1.6, win);
    }

    // ———— 下：放大测绘图（y 486–800） ————
    const sx = (x) => 240 + (x - 87) * 72, sy = (y) => 800 - (y - 7.45) * 64.8;
    const chartIn = ap(local, 1.5, 0.8);
    if (chartIn <= 0.002) return;
    ctx.save(); ctx.globalAlpha *= chartIn;
    const AX = 800, yTop = sy(12), yBot = sy(8);
    // 古河床带 y ∈ [8, 12]
    const bandIn = ap(local, 1.7, 0.9);
    const bg = ctx.createLinearGradient(0, yTop, 0, yBot);
    bg.addColorStop(0, rgba(C.amber, 0.1 * bandIn)); bg.addColorStop(0.5, rgba(C.amber, 0.045 * bandIn)); bg.addColorStop(1, rgba(C.amber, 0.1 * bandIn));
    ctx.fillStyle = bg; ctx.fillRect(240, yTop, 1476, yBot - yTop);
    line(240, yTop, 1716, yTop, rgba(C.amber, 0.55 * bandIn), 1.4, bandIn, [10, 8]);
    line(240, yBot, 1716, yBot, rgba(C.amber, 0.55 * bandIn), 1.4, bandIn, [10, 8]);
    // 古河床注记：带内右上 / 右下；说明行放在带下、轴线上方
    text("古河床北堤 · 旧称北岸", 1700, yTop + 28, { size: 19, weight: 600, family: SANS, color: rgba(C.amber, 0.92), alpha: bandIn, align: "right", ls: 2 });
    text("古河床南堤 · 旧称南岸", 1700, yBot - 12, { size: 19, weight: 600, family: SANS, color: rgba(C.amber, 0.92), alpha: bandIn, align: "right", ls: 2 });
    text("古维洛尔河故道 · 河床带 y 8–12 km · 已干涸为陆", 262, AX - 9, { size: 18, weight: 500, family: SANS, color: rgba(C.amber, 0.8), alpha: bandIn, ls: 2 });
    // 网格与坐标轴
    for (let kx = 88; kx <= 107; kx++) {
      const x = sx(kx); line(x, 506, x, AX, rgba(C.blue, kx % 2 === 0 ? 0.14 : 0.06), 1, bandIn);
      if (kx % 2 === 0) text(kx + " km", x, AX + 26, { size: 17, weight: 500, family: SANS, color: rgba(C.ivory, 0.48), alpha: bandIn, align: "center", ls: 1 });
    }
    for (let ky = 8; ky <= 12; ky++) {
      const y = sy(ky); line(240, y, 1716, y, rgba(C.blue, 0.1), 1, bandIn);
      text(ky + " km", 226, y + 6, { size: 17, weight: 500, family: SANS, color: rgba(C.ivory, 0.48), alpha: bandIn, align: "right", ls: 1 });
    }
    line(240, AX, 1716, AX, rgba(C.gold, 0.55), 1.5, bandIn);
    line(240, 498, 240, AX, rgba(C.gold, 0.55), 1.5, bandIn);
    line(240, yBot + 10, 240, yBot + 18, rgba(C.gold, 0.5), 1.5, bandIn);

    // T13 / T15
    const p13 = ap(local, 2.3, 0.6), x13 = sx(89), y13 = sy(9.6);
    const p15 = ap(local, 2.5, 0.6), x15 = sx(105), y15 = sy(10.8);
    glow(x13, y13, 34, "#ffd98a", 0.4 * p13); diamond(x13, y13, 9 * p13, C.goldHi, p13);
    glow(x15, y15, 34, "#ffd98a", 0.4 * p15); diamond(x15, y15, 9 * p15, C.goldHi, p15);
    text("T13 (89.0, 9.6)", x13, y13 + 46, { size: 25, weight: 600, family: NUM, color: C.goldHi, alpha: p13, align: "center", ls: 1, shadow: { color: "rgba(0,0,0,0.75)", blur: 10, y: 2 } });
    text("现存 · 旧曾内徙 0.4 km", x13, y13 + 72, { size: 18, weight: 500, family: SANS, color: rgba(C.ivory, 0.62), alpha: ap(local, 2.5, 0.6), align: "center", ls: 2, shadow: { color: "rgba(0,0,0,0.75)", blur: 8, y: 2 } });
    text("T15 (105.0, 10.8)", x15, y15 + 40, { size: 25, weight: 600, family: NUM, color: C.goldHi, alpha: p15, align: "center", ls: 1, shadow: { color: "rgba(0,0,0,0.75)", blur: 10, y: 2 } });
    text("现存 · 旧曾外徙 0.8 km", x15, y15 + 66, { size: 18, weight: 500, family: SANS, color: rgba(C.ivory, 0.62), alpha: ap(local, 2.7, 0.6), align: "center", ls: 2, shadow: { color: "rgba(0,0,0,0.75)", blur: 8, y: 2 } });

    // T13–T15 连线
    const lp = easeInOut(clamp((local - 2.85) / 0.8));
    if (lp > 0.002) {
      ctx.save();
      ctx.strokeStyle = rgba(C.goldHi, 0.9); ctx.lineWidth = 2.2; ctx.setLineDash([12, 7]); ctx.lineDashOffset = -local * 26;
      ctx.beginPath(); ctx.moveTo(x13, y13); ctx.lineTo(mix(x13, x15, lp), mix(y13, y15, lp)); ctx.stroke(); ctx.restore();
    }

    // R14 法定补位
    const xr = sx(97), yr = sy(10.2);
    const pr = ap(local, 3.55, 0.65);
    if (pr > 0.002) {
      const beat = 1 + 0.06 * Math.sin(local * 3.4);
      glow(xr, yr, 92, "#ffd98a", (0.42 + 0.12 * Math.sin(local * 3.0)) * pr);
      circle(xr, yr, 21 * beat, rgba("#2a1f0c", 0.85 * pr), rgba(C.goldHi, 0.9 * pr), 2, pr);
      diamond(xr, yr, 11 * pr, C.goldHi, 1);
      line(xr, yr + 18, xr - 20, yr + 46, rgba(C.goldHi, 0.8 * pr), 1.4, pr);
      text("R14 (97.0, 10.2)", xr - 30, yr + 72, { size: 27, weight: 700, family: NUM, color: C.goldHi, alpha: pr, align: "right", ls: 1, shadow: { color: "rgba(0,0,0,0.8)", blur: 10, y: 2 } });
      text("法定补位 · 现行界线", xr - 30, yr + 100, { size: 20, weight: 600, family: SANS, color: rgba(C.ivory, 0.82), alpha: ap(local, 3.75, 0.6), align: "right", ls: 2, shadow: { color: "rgba(0,0,0,0.8)", blur: 10, y: 2 } });
    }
    // C14 科拉德志
    const xc = sx(95.8), yc = sy(11.5);
    const pc = ap(local, 4.5, 0.65);
    if (pc > 0.002) {
      glow(xc, yc, 64, "#ff8a66", 0.4 * pc);
      circle(xc, yc, 14 * pc, rgba("#2a0f0b", 0.9 * pc), rgba(C.red, 0.95 * pc), 2.2, pc);
      circle(xc, yc, 4.5 * pc, C.red, null, 1, pc);
      line(xc + 12, yc - 6, xc + 28, yc - 10, rgba(C.red, 0.8 * pc), 1.4, pc);
      text("C14 (95.8, 11.5)", xc + 34, yc - 4, { size: 27, weight: 700, family: NUM, color: "#ff9b7d", alpha: pc, ls: 1, shadow: { color: "rgba(0,0,0,0.8)", blur: 10, y: 2 } });
      text("科拉德志 · 旧志所记", xc + 34, yc + 22, { size: 20, weight: 600, family: SANS, color: rgba(C.ivory, 0.78), alpha: ap(local, 4.7, 0.6), ls: 2, shadow: { color: "rgba(0,0,0,0.8)", blur: 10, y: 2 } });
    }
    // S14 森哈志
    const xs = sx(98.4), ys = sy(8.8);
    const ps = ap(local, 5.1, 0.65);
    if (ps > 0.002) {
      glow(xs, ys, 64, "#ff8a66", 0.4 * ps);
      circle(xs, ys, 14 * ps, rgba("#2a0f0b", 0.9 * ps), rgba(C.red, 0.95 * ps), 2.2, ps);
      circle(xs, ys, 4.5 * ps, C.red, null, 1, ps);
      line(xs + 12, ys - 3, xs + 26, ys - 6, rgba(C.red, 0.8 * ps), 1.4, ps);
      text("S14 (98.4, 8.8)", xs + 32, ys + 2, { size: 27, weight: 700, family: NUM, color: "#ff9b7d", alpha: ps, ls: 1, shadow: { color: "rgba(0,0,0,0.8)", blur: 10, y: 2 } });
      text("森哈志 · 旧志所记", xs + 32, ys + 26, { size: 19, weight: 600, family: SANS, color: rgba(C.ivory, 0.78), alpha: ap(local, 5.3, 0.6), ls: 2, shadow: { color: "rgba(0,0,0,0.8)", blur: 10, y: 2 } });
    }
    // 距离连线
    const dl = easeOut(clamp((local - 5.35) / 0.6));
    if (dl > 0.002) {
      drawSeg(xc, yc, xr, yr, dl, rgba(C.red, 0.85), 2, [7, 6]);
      drawSeg(xr, yr, xs, ys, dl, rgba(C.red, 0.85), 2, [7, 6]);
      drawSeg(xc, yc, xs, ys, easeOut(clamp((local - 5.75) / 0.7)), rgba("#ff9b7d", 0.75), 1.6, [3, 7]);
      // 距离值胶囊
      const d1 = ap(local, 5.7, 0.55), d2 = ap(local, 6.0, 0.55), d3 = ap(local, 6.3, 0.55);
      const pill = (txt2, cx2, cy2, a2, col) => {
        if (a2 <= 0.002) return;
        const w2 = measure(txt2, 23, 700, NUM, 1) + 28;
        roundRect(cx2 - w2 / 2, cy2 - 19, w2, 38, 19, rgba("#0a0f18", 0.92 * a2), rgba(col, 0.8 * a2), 1.4, a2);
        text(txt2, cx2, cy2 + 8, { size: 23, weight: 700, family: NUM, color: col, alpha: a2, align: "center", ls: 1 });
      };
      pill("1.769 km", 742, yr - 46, d1, C.goldHi);
      pill("1.980 km", 1178, 662, d2, C.goldHi);
      pill("3.748 km", 790, 640, d3, "#ff9b7d");
    }
    // 三点距离表（左上）
    const bx0 = 262, by0 = 486, bw0 = 344, bh0 = 116;
    const dp = ap(local, 5.6, 0.75);
    roundRect(bx0, by0, bw0, bh0, 12, rgba("#081221", 0.9 * dp), rgba(C.gold, 0.42 * dp), 1.4, dp);
    text("距离（REK-1 实算）", bx0 + 22, by0 + 30, { size: 18, weight: 600, family: SANS, color: C.gold, alpha: dp, ls: 3 });
    [["R14 — C14", "1.769 km", C.goldHi], ["R14 — S14", "1.980 km", C.goldHi], ["C14 — S14", "3.748 km", "#ff9b7d"]].forEach((r2, i) => {
      const a2 = ap(local, 5.75 + i * 0.2, 0.55), yy = by0 + 56 + i * 24;
      text(r2[0], bx0 + 22, yy, { size: 21, weight: 600, family: NUM, color: rgba(C.ivory, 0.8), alpha: a2, ls: 1 });
      text(r2[1], bx0 + bw0 - 22, yy, { size: 22, weight: 700, family: NUM, color: r2[2], alpha: a2, align: "right", ls: 1 });
    });
    ctx.restore();

    // ———— 底部结论（y 838–926） ————
    const rv = ap(local, 7.0, 0.75);
    if (rv > 0.002) {
      ctx.save(); ctx.globalAlpha *= rv;
      roundRect(150, 840, 476, 86, 12, rgba(C.gold, 0.09), rgba(C.gold, 0.7), 1.6, 1);
      diamond(188, 870, 7, C.goldHi, 1);
      text("现行补位  R14", 210, 879, { size: 28, weight: 600, family: SERIF, color: C.goldHi, ls: 2 });
      text("明确", 210, 908, { size: 21, weight: 600, family: SANS, color: rgba(C.jade, 0.95), ls: 6 });
      roundRect(656, 840, 430, 86, 12, rgba(C.red, 0.09), rgba(C.red, 0.65), 1.6, 1);
      diamond(692, 870, 7, C.red, 1);
      text("历史原位  C14 / S14", 714, 879, { size: 28, weight: 600, family: SERIF, color: "#ff9b7d", ls: 2 });
      text("存疑", 714, 908, { size: 21, weight: 600, family: SANS, color: rgba(C.red, 0.95), ls: 6 });
      ctx.restore();
    }
    const tg = ap(local, 8.2, 0.8);
    if (tg > 0.002) {
      rule(1380, 856, 200 * tg, rgba(C.gold, 0.7), tg, 14);
      text("一明一疑，两轨并行", 1380, 912, { size: 44, weight: 500, family: KAI, color: C.ivory, alpha: tg, align: "center", ls: 8, shadow: { color: "rgba(0,0,0,0.7)", blur: 16, y: 3 } });
    }
  }
  function drawSeg(x1, y1, x2, y2, p, color, w, dash) {
    if (p <= 0.002) return;
    line(x1, y1, mix(x1, x2, p), mix(y1, y2, p), color, w, Math.min(1, p * 2), dash);
  }

  // =====================================================================
  //  07 · 校验：可机器校验的文明（75–84 s）
  // =====================================================================
  function sceneAudit(local, dur) {
    chapterHeader(local, "09", "校验", "PANDECTA", "把文明写成可以被校验的文字");
    // 左：终审判定卡
    const vp = ap(local, 0.45, 0.75), vx = 150, vy = 322, vw = 500, vh = 316;
    if (vp > 0.002) {
      roundRect(vx, vy, vw, vh, 14, rgba("#0a1526", 0.78 * vp), rgba(C.gold, 0.48 * vp), 1.6, vp);
      line(vx + 38, vy + 60, vx + 38 + 96 * vp, vy + 60, C.gold, 2.4, vp);
      text("终审判定", vx + 38, vy + 44, { size: 22, weight: 600, family: SANS, color: C.gold, alpha: vp, ls: 6 });
      // PASS 大字
      const pass = ap(local, 0.85, 0.9);
      text("PASS", vx + 34, vy + 172, { size: 114, weight: 700, family: NUM, color: C.jade, alpha: pass, ls: 5, shadow: { color: "rgba(123,217,196,0.28)", blur: 28, y: 3 } });
      // 朱印「通过」
      const sp = clamp((local - 1.75) / 0.24);
      if (sp > 0) {
        const sc = 1 + (1 - easeOut(sp)) * 1.4, sa = clamp(sp * 2.4);
        ctx.save(); ctx.translate(vx + vw - 108, vy + 86); ctx.rotate(-0.1); ctx.scale(sc, sc); ctx.globalAlpha *= sa;
        roundRect(-66, -30, 132, 60, 8, rgba(C.red, 0.12), C.red, 2.6, 0.95);
        roundRect(-59, -23, 118, 46, 5, null, rgba(C.red, 0.9), 1.4, 0.9);
        text("通过", 0, 11, { size: 32, weight: 700, family: KAI, color: "#ff8668", align: "center", ls: 4 });
        ctx.restore();
      }
      line(vx + 38, vy + 206, vx + vw - 38, vy + 206, rgba(C.gold, 0.28), 1, ap(local, 1.2, 0.7));
      text("硬冲突", vx + 38, vy + 248, { size: 27, weight: 500, family: SERIF, color: rgba(C.ivory, 0.72), alpha: ap(local, 1.3, 0.7), ls: 4 });
      text("0", vx + vw - 40, vy + 252, { size: 56, weight: 400, family: NUM, color: C.jade, alpha: ap(local, 1.35, 0.7), align: "right" });
      text("已检硬伤全部闭合 · 存疑项系刻意保留", vx + 38, vy + 286, { size: 20, weight: 500, family: SANS, color: rgba(C.ivory, 0.52), alpha: ap(local, 1.6, 0.7), ls: 2 });
    }
    // 右：四张计数卡
    const stats = [
      { val: "84", unit: "条 CON 条文", sub: "64 条 A–I 公理 ＋ 20 条 CON-J", tag: "CON", t0: 0.85 },
      { val: "33", unit: "篇 canon", sub: "另 2 篇 COM 编年汇编", tag: "CANON", t0: 1.05 },
      { val: "782", unit: "个去重引用关系", sub: "篇内去重求和 · 无悬空 ID", tag: "REF", t0: 1.25 },
      { val: "28", unit: "类变异测试", sub: "注入错误与边界场景 · 必被拦截", tag: "TEST", t0: 1.45 }
    ];
    stats.forEach((s, i) => {
      const p = ap(local, s.t0, 0.7), x = 710 + (i % 2) * 550, y = 322 + Math.floor(i / 2) * 164, w = 530, h = 142;
      if (p <= 0.002) return;
      roundRect(x, y, w, h, 14, rgba("#0a1526", 0.72 * p), rgba(C.gold, 0.36 * p), 1.4, p);
      const vw2 = measure(s.val, 76, 400, NUM, 2);
      text(countUp(local, s.t0 + 0.15, 1.1, +s.val), x + 32, y + 88, { size: 76, weight: 400, family: NUM, color: C.ivory, alpha: p, ls: 2, shadow: { color: "rgba(0,0,0,0.5)", blur: 12, y: 2 } });
      text(s.unit, x + 32 + vw2 + 14, y + 84, { size: 27, weight: 500, family: SERIF, color: C.goldHi, alpha: p, ls: 3 });
      text(s.sub, x + 34, y + 120, { size: 21, weight: 500, family: SANS, color: rgba(C.ivory, 0.56), alpha: ap(local, s.t0 + 0.35, 0.6), ls: 2 });
      text(s.tag, x + w - 26, y + 34, { size: 16, weight: 700, family: SANS, color: rgba(C.gold, 0.55), alpha: p, align: "right", ls: 4 });
    });
    // 复算事实带
    const fp = ap(local, 2.9, 0.75);
    if (fp > 0.002) {
      rich([
        { text: "五区合计 ", color: rgba(C.ivory, 0.72) }, { text: "317,070 km²", color: C.goldHi, weight: 500 },
        { text: "   ◆   ", color: rgba(C.gold, 0.55), size: 15 }, { text: "R14 ＝ T13–T15 中点", color: C.ivory },
        { text: "   ◆   ", color: rgba(C.gold, 0.55), size: 15 }, { text: "31.1 × 175 ＝ 17.5 × 311", color: C.ivory },
        { text: "   ◆   ", color: rgba(C.gold, 0.55), size: 15 }, { text: "782 个去重引用", color: C.ivory }
      ], W / 2, 678, { size: 22, weight: 500, family: SERIF, ls: 2, alpha: fp });
    }
    // 实跑命令条
    const cp = ap(local, 3.9, 0.75);
    if (cp > 0.002) {
      roundRect(150, 704, 1640, 58, 10, rgba("#03070e", 0.9 * cp), rgba(C.gold, 0.3 * cp), 1.3, cp);
      ctx.save(); ctx.globalAlpha *= cp; ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(182, 733, 5.5, 0, TAU); ctx.fill(); ctx.restore();
      text("$  python tools/sync_index.py --check   ·   python tools/audit.py   ·   python -m unittest discover -s tests", 200, 740, { size: 20, weight: 500, family: MONO, color: rgba(C.ivory, 0.84), alpha: cp, ls: 0 });
      text("GitHub Actions CI", 1764, 740, { size: 18, weight: 600, family: SANS, color: rgba(C.jade, 0.85), alpha: ap(local, 4.3, 0.7), align: "right", ls: 2 });
    }
    // 收束句
    const cl = ap(local, 6.0, 0.9) * (1 - smooth((local - 8.2) / 0.5));
    if (cl > 0.002) {
      rule(W / 2, 800, 220 * ap(local, 6.0, 0.9), rgba(C.gold, 0.75), cl, 14);
      text("校验不是终点，而是文明得以被信任的起点。", W / 2, 866, { size: 44, weight: 400, family: KAI, color: C.ivory, alpha: cl, align: "center", ls: 6, shadow: { color: "rgba(0,0,0,0.7)", blur: 16, y: 3 } });
    }
    // 片尾卡
    const ep = ap(local, 8.7, 0.85);
    if (ep > 0.002) {
      const ey = 778 + (1 - ep) * 18;
      roundRect(150, ey, 1640, 150, 18, rgba("#091322", 0.84 * ep), rgba(C.gold, 0.55 * ep), 1.8, ep);
      glow(W / 2, ey + 74, 520, "#d9a45a", 0.12 * ep);
      text("肇垠纪事 · 世界框架 v1.1", W / 2, ey + 68, { size: 52, weight: 400, family: KAI, color: C.ivory, alpha: ep, align: "center", ls: 8, shadow: { color: "rgba(0,0,0,0.7)", blur: 18, y: 3 } });
      rule(W / 2, ey + 88, 300 * ep, rgba(C.gold, 0.8), ep, 14);
      // 三枚链接胶囊
      const chips = [
        { t: "GitHub   cuirenzhe666-sys/zhaoyin", col: C.ivory, a: 0.6 },
        { t: "在线试玩   cuirenzhe666-sys.github.io/zhaoyin", col: C.jade, a: 0.86 },
        { t: "CC BY 4.0", col: C.goldHi, a: 0.86 }
      ];
      const cws = chips.map((c) => measure(c.t, 20, 500, c.family || SANS, 2) + 44);
      let cx = W / 2 - (cws.reduce((a, b) => a + b, 0) + 20 * (chips.length - 1)) / 2;
      chips.forEach((c, i) => {
        const ca = ap(local, 9.2 + i * 0.18, 0.55);
        roundRect(cx, ey + 104, cws[i], 36, 18, rgba(c.col, 0.06 * ca), rgba(c.col, c.a * ca), 1.3, ca);
        text(c.t, cx + cws[i] / 2, ey + 129, { size: 20, weight: 500, family: SANS, color: rgba(c.col, 0.95), alpha: ca, align: "center", ls: 2 });
        cx += cws[i] + 20;
      });
    }
  }





  // =====================================================================
  //  05 · 城郭：森哈城全景（53–64 s）· 数据取自 GEO-P1-002
  // =====================================================================
  function sceneCity(local, dur) {
    chapterHeader(local, "05", "城郭", "GEO-P1-002", "夯土为城，编户为里");
    const KX = 150, KY = 60, KZ = 28, ox = 640, oy = 548;
    const P = (u, v, z = 0) => [ox + (u - v) * KX, oy + (u + v) * KY - z * KZ];
    const poly = (pts, fill, stroke, lw = 1, alpha = 1) => {
      if (alpha <= 0.002) return;
      ctx.save(); ctx.globalAlpha *= alpha; ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.stroke(); }
      ctx.restore();
    };
    const seg = (a, b, color, w = 1, alpha = 1, dash) => line(a[0], a[1], b[0], b[1], color, w, alpha, dash);
    const prism = (u, v, r, z0, h, cTop, cE, cS, alpha = 1) => {
      const a = P(u + r, v - r, z0), b = P(u + r, v + r, z0), c = P(u + r, v + r, z0 + h), d = P(u + r, v - r, z0 + h);
      const e = P(u - r, v + r, z0), f = P(u - r, v + r, z0 + h), g = P(u - r, v - r, z0 + h);
      poly([b, e, f, c], cS, null, 0, alpha);
      poly([a, b, c, d], cE, null, 0, alpha);
      if (cTop) poly([d, c, f, g], cTop, null, 0, alpha);
    };
    const roof = (u, v, z, r, hr, cE, cS, alpha = 1) => {
      const E = P(u + r, v - r, z), S = P(u + r, v + r, z), W = P(u - r, v + r, z);
      const rr = r * 0.4, R1 = P(u - rr, v, z + hr), R2 = P(u + rr, v, z + hr);
      poly([W, [W[0] - 9, W[1] + 4], [W[0] + 3, W[1] - 4]], cS, null, 0, alpha);
      poly([S, [S[0] + 10, S[1] + 7], [S[0] + 2, S[1] - 5]], cS, null, 0, alpha);
      poly([E, [E[0] + 9, E[1] + 4], [E[0] - 3, E[1] - 4]], cE, null, 0, alpha);
      poly([W, S, R2, R1], cS, null, 0, alpha);
      poly([S, E, R2], cE, null, 0, alpha);
      seg(R1, R2, rgba("#ffe3b0", 0.9 * alpha), 2);
      seg(W, S, rgba("#f2c689", 0.5 * alpha), 1.2); seg(S, E, rgba("#f2c689", 0.5 * alpha), 1.2);
    };
    const tower = (u, v, z, r, hb, hr, dbl, alpha = 1) => {
      prism(u, v, r, z, hb, "#6d5c49", "#9a8267", "#584738", alpha);
      roof(u, v, z + hb, r * 1.6, hr, "#c98a52", "#83502e", alpha);
      if (dbl) {
        const z1 = z + hb + hr * 0.42;
        prism(u, v, r * 0.72, z1, hb * 0.8, "#6d5c49", "#9a8267", "#584738", alpha);
        roof(u, v, z1 + hb * 0.8, r * 1.25, hr * 1.05, "#d3965c", "#8d5833", alpha);
      }
      const lp = P(u, v + r, z + hb * 0.62);
      glow(lp[0], lp[1], 24, "#ffc46b", 0.34 * alpha * (0.75 + 0.25 * Math.sin(local * 3 + u * 5 + v * 3)));
    };

    // ———— 左：城市全景画框 ————
    const FX = 84, FY = 312, FW = 1076, FH = 500;
    const pin = ap(local, 0.3, 0.9);
    ctx.save(); ctx.beginPath(); ctx.rect(FX, FY, FW, FH); ctx.clip();
    ctx.globalAlpha *= pin;
    // 暮色天空
    let g = ctx.createLinearGradient(0, FY, 0, FY + FH);
    g.addColorStop(0, "#081226"); g.addColorStop(0.4, "#14243c"); g.addColorStop(0.62, "#3b3142"); g.addColorStop(0.76, "#8a5334"); g.addColorStop(1, "#2c2523");
    ctx.fillStyle = g; ctx.fillRect(FX, FY, FW, FH);
    // 星与月
    const sr = mkRnd(5151);
    for (let i = 0; i < 90; i++) {
      const x = FX + sr() * FW, y = FY + sr() * 240, a = (0.2 + sr() * 0.6) * (0.6 + 0.4 * Math.sin(local * 1.2 + i));
      ctx.fillStyle = rgba("#dfe8ff", a); ctx.beginPath(); ctx.arc(x, y, 0.5 + sr() * 1.2, 0, TAU); ctx.fill();
    }
    const mx = 536, my = 350;
    glow(mx, my, 80, "#ffe0a8", 0.32); circle(mx, my, 18, rgba("#f7e4bd", 0.95), null, 1, 1);
    ctx.save(); ctx.fillStyle = "#14233c"; ctx.beginPath(); ctx.arc(mx + 8, my - 4, 16, 0, TAU); ctx.fill(); ctx.restore();
    // 岑岭远山
    const ridge = (yBase, amp, seed, col, a) => {
      const r2 = mkRnd(seed); ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(FX, FY + FH);
      let x = FX; ctx.lineTo(FX, yBase - r2() * amp);
      while (x < FX + FW) { x += 46 + r2() * 60; const y = yBase - amp * (0.35 + r2() * 0.65); ctx.lineTo(Math.min(x - 30, FX + FW), y); x += 30; ctx.lineTo(Math.min(x, FX + FW), yBase - r2() * amp * 0.3); }
      ctx.lineTo(FX + FW, FY + FH); ctx.closePath(); ctx.fill(); ctx.restore();
    };
    ridge(452, 68, 31, "#1b2438", 0.95);
    ridge(474, 40, 77, "#232c3c", 0.95);
    text("岑岭 · 主峰岑顶 (212, -84) 海拔 2,280 m", FX + FW - 128, 340, { size: 17, weight: 500, family: SANS, color: rgba(C.ivory, 0.58), alpha: ap(local, 1.1, 0.7), align: "right", ls: 2 });
    // 原野
    g = ctx.createLinearGradient(0, 462, 0, FY + FH);
    g.addColorStop(0, "#2c2d2b"); g.addColorStop(0.4, "#232824"); g.addColorStop(1, "#131a1c");
    ctx.fillStyle = g; ctx.fillRect(FX, 462, FW, FY + FH - 462);
    // 田畴（透视地块）
    const fr = mkRnd(808);
    for (let i = 0; i < 22; i++) {
      const u0 = -2.6 + fr() * 3.4, v0 = 1.3 + fr() * 1.5, du = 0.3 + fr() * 0.35, dv = 0.18 + fr() * 0.22;
      const col = ["#3d4a33", "#4a4a32", "#33423a", "#51462f"][i % 4];
      poly([P(u0, v0), P(u0 + du, v0), P(u0 + du, v0 + dv), P(u0, v0 + dv)], rgba(col, 0.5), rgba("#0a0c10", 0.4), 1);
    }
    // 丰水渠（城西）
    ctx.save();
    ctx.strokeStyle = rgba("#356882", 0.9); ctx.lineWidth = 28; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(FX - 12, 512); ctx.bezierCurveTo(FX + 60, 556, FX + 26, 700, FX + 86, FY + FH + 12); ctx.stroke();
    ctx.strokeStyle = rgba("#8fc3dd", 0.45); ctx.lineWidth = 3; ctx.setLineDash([18, 12]); ctx.lineDashOffset = -local * 22; ctx.stroke(); ctx.restore();
    text("丰水渠 · 城西 8 km", FX + 92, 744, { size: 17, weight: 600, family: SANS, color: rgba("#a8d4ea", 0.92), alpha: ap(local, 1.2, 0.7), ls: 2, shadow: { color: "rgba(0,0,0,0.9)", blur: 8, y: 2 } });

    // 城壕 → 水面 → 城基
    const ring = (r, chamfer) => {
      const q = chamfer ? 0.86 : 1;
      return [P(-q * r, -r), P(r, -r), P(r, r), P(-r, r), P(-r, -q * r)];
    };
    const moatA = ap(local, 0.5, 0.7);
    poly(ring(1.21, false), rgba("#0d1820", 0.95), null, 0, moatA);
    poly(ring(1.17, false), rgba("#2a5d7c", 0.96), rgba("#6fb3d6", 0.4), 1.2, moatA);
    for (let i = 0; i < 26; i++) {
      const t2 = (i + 0.5) / 26, k = i % 2 ? 1 : -1;
      let a, b;
      if (k === 1) { a = P(mix(-1.14, 1.14, t2), 1.11); b = P(mix(-1.14, 1.14, t2) + 0.08, 1.11); }
      else { a = P(1.11, mix(-1.14, 1.14, t2)); b = P(1.11, mix(-1.14, 1.14, t2) + 0.08); }
      seg(a, b, rgba("#c9e9f8", 0.32 + 0.24 * Math.sin(local * 2 + i)), 1.4, moatA);
    }
    poly(ring(1.055, true), rgba("#3b3931", 1), rgba("#14120f", 0.9), 1.5, moatA);
    poly(ring(1.0, true), rgba("#2d2b27", 1), null, 0, moatA);

    // 城外郭厢（墙外民居）
    const outA = ap(local, 1.3, 0.95);
    if (outA > 0.002) {
      const or2 = mkRnd(9090), outs = [];
      for (let i = 0; i < 84; i++) {
        const u = -0.55 + or2() * 2.45, v = 1.32 + or2() * 0.54;
        if (Math.abs(u - 0.04) < 0.18) continue;
        outs.push({ u, v, r: 0.05 + or2() * 0.032, h: 0.07 + or2() * 0.07, w: ["#a5805c", "#8f6c50", "#b58e68"][i % 3], d: ["#6a4c36", "#59402f", "#73533c"][i % 3] });
      }
      for (let i = 0; i < 30; i++) {
        const u = 1.34 + or2() * 0.5, v = -0.5 + or2() * 1.6;
        if (Math.abs(v - 0.34) < 0.14 || Math.abs(v + 0.42) < 0.14) continue;
        outs.push({ u, v, r: 0.05 + or2() * 0.03, h: 0.07 + or2() * 0.06, w: ["#a5805c", "#8f6c50", "#b58e68"][i % 3], d: ["#6a4c36", "#59402f", "#73533c"][i % 3] });
      }
      outs.sort((a, b) => (a.u + a.v) - (b.u + b.v));
      ctx.save(); ctx.globalAlpha *= outA;
      poly([P(-10, 1.24, 0.004), P(10, 1.24, 0.004), P(10, 1.92, 0.004), P(-10, 1.92, 0.004)], rgba("#77664f", 0.22), null, 0, 1);
      poly([P(-0.06, 1.24, 0.005), P(0.1, 1.24, 0.005), P(0.1, 1.9, 0.005), P(-0.06, 1.9, 0.005)], rgba("#8a7860", 0.4), null, 0, 1);
      outs.forEach((h) => { prism(h.u, h.v, h.r, 0, h.h, null, h.w, h.d); roof(h.u, h.v, h.h, h.r * 1.22, 0.1, "#c69466", "#85593c"); });
      ctx.restore();
    }

    // 城内：地面、街巷、民居、鼓楼、官仓、官渠、井
    const inA = ap(local, 0.72, 0.85);
    if (inA > 0.002) {
      ctx.save(); ctx.globalAlpha *= inA;
      poly([P(-1, -1, 0), P(1, -1, 0), P(1, 1, 0), P(-1, 1, 0)], rgba("#35332d", 0.97), rgba("#0b0a09", 0.7), 1.4);
      const st = rgba("#6a5b48", 0.5);
      poly([P(-0.05, -1, 0.01), P(0.06, -1, 0.01), P(0.06, 1, 0.01), P(-0.05, 1, 0.01)], st, null, 0, 1);
      poly([P(-1, -0.05, 0.01), P(1, -0.05, 0.01), P(1, 0.05, 0.01), P(-1, 0.05, 0.01)], st, null, 0, 1);
      const hr = mkRnd(2024), houses = [];
      for (let i = 0; i < 70; i++) {
        const u = -0.86 + hr() * 1.72, v = -0.86 + hr() * 1.72;
        if (Math.abs(u) < 0.14 || Math.abs(v) < 0.11) continue;
        if (Math.hypot(u, v) < 0.3) continue;
        if (u > 0.28 && u < 0.86 && v > -0.88 && v < -0.28) continue;
        houses.push({ u, v, r: 0.055 + hr() * 0.03, h: 0.1 + hr() * 0.09, w: ["#b98a5e", "#a67c58", "#c39a70", "#8f6e50"][i % 4], d: ["#7a553a", "#6b4a33", "#835c3e", "#5d4130"][i % 4] });
      }
      houses.sort((a, b) => (a.u + a.v) - (b.u + b.v));
      houses.forEach((h) => { prism(h.u, h.v, h.r, 0, h.h, null, h.w, h.d); roof(h.u, h.v, h.h, h.r * 1.25, 0.11, "#d09a66", "#8a5a3a"); });
      // 官仓 4 座（城内东北隅，仓底架空）
      for (let i = 0; i < 4; i++) {
        const gu = 0.42 + (i % 2) * 0.24, gv = -0.7 + Math.floor(i / 2) * 0.2;
        prism(gu, gv, 0.085, 0.04, 0.2, null, "#b08d63", "#7d6146");
        roof(gu, gv, 0.24, 0.11, 0.1, "#d8a871", "#946240");
      }
      // 鼓楼（城心，暮鼓所出）
      tower(0, 0, 0.02, 0.13, 0.38, 0.24, true);
      // 官渠 2 条
      ctx.save(); ctx.lineJoin = "round"; ctx.lineCap = "round";
      let c1 = [P(-0.9, -0.24, 0.02), P(0.2, -0.24, 0.02), P(0.2, -0.9, 0.02)];
      ctx.strokeStyle = rgba("#5aa7cd", 0.9); ctx.lineWidth = 5; ctx.setLineDash([]); ctx.beginPath(); c1.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
      ctx.strokeStyle = rgba("#d8f3ff", 0.65); ctx.lineWidth = 1.4; ctx.setLineDash([8, 9]); ctx.lineDashOffset = -local * 16; ctx.stroke();
      let c2 = [P(0.02, 0.94, 0.02), P(0.28, 0.58, 0.02), P(0.58, 0.42, 0.02), P(0.97, 0.42, 0.02)];
      ctx.strokeStyle = rgba("#5aa7cd", 0.9); ctx.lineWidth = 5; ctx.setLineDash([]); ctx.beginPath(); c2.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
      ctx.strokeStyle = rgba("#d8f3ff", 0.65); ctx.lineWidth = 1.4; ctx.setLineDash([8, 9]); ctx.lineDashOffset = -local * 16; ctx.stroke(); ctx.restore();
      // 井（示意）
      const wr = mkRnd(1212);
      for (let i = 0; i < 16; i++) {
        const u = -0.82 + wr() * 1.64, v = -0.82 + wr() * 1.64;
        if (Math.abs(u) < 0.1 || Math.abs(v) < 0.08) continue;
        const p = P(u, v, 0.03); circle(p[0], p[1], 3, rgba("#9fd8f2", 0.85), rgba("#0a1620", 0.8), 1.2, 1);
      }
      ctx.restore();
    }

    // 城墙（正立面）、角楼、城楼
    const wnA = ap(local, 0.98, 0.85);
    if (wnA > 0.002) {
      ctx.save(); ctx.globalAlpha *= wnA;
      const h = 0.9;
      // 远侧墙顶马道（东北边）
      poly([P(-0.9, -0.95, h), P(1, -1, h), P(1, -0.94, h), P(-0.94, -0.94, h), P(-0.94, -0.86, h)], "#6a5a49", rgba("#2a2118", 0.8), 1);
      // 东墙立面（u=1）
      poly([P(1, -1, 0), P(1, 1, 0), P(1, 1, h), P(1, -1, h)], "#7b6650", rgba("#2a2018", 0.9), 1.2);
      // 南墙立面（v=1）
      poly([P(1, 1, 0), P(-1, 1, 0), P(-1, 1, h), P(1, 1, h)], "#57483b", rgba("#221a13", 0.9), 1.2);
      for (let k = 1; k <= 3; k++) {
        seg(P(1, -1, h * k / 4), P(1, 1, h * k / 4), rgba("#1c140e", 0.3), 1);
        seg(P(-1, 1, h * k / 4), P(1, 1, h * k / 4), rgba("#140e0a", 0.34), 1);
      }
      // 雉堞
      for (let k = 0; k < 30; k++) {
        const v = -1 + (k + 0.5) / 30 * 2; const p = P(1, v, h);
        ctx.fillStyle = "#917a60"; ctx.fillRect(p[0] - 2.6, p[1] - 6.5, 5.2, 6.5);
      }
      for (let k = 0; k < 30; k++) {
        const u = -1 + (k + 0.5) / 30 * 2; const p = P(u, 1, h);
        ctx.fillStyle = "#6a5843"; ctx.fillRect(p[0] - 3.1, p[1] - 6.5, 6.2, 6.5);
      }
      seg(P(1, -1, h), P(1, 1, h), rgba("#e6c390", 0.55), 1.5); seg(P(-1, 1, h), P(1, 1, h), rgba("#c7a274", 0.42), 1.5);

      // 角楼（东北、东南、西南；西北隅微收处折角一座）
      const corners = [[-0.9, -0.95], [1, -1], [1, 1], [-1, 1]];
      corners.forEach(([u, v]) => { prism(u, v, 0.155, 0, h, "#6d5c49", "#8f7962", "#57483b"); roof(u, v, h + 0.1, 0.225, 0.2, "#c98a52", "#83502e"); });
      corners.forEach(([u, v], i) => { const p = P(u, v, h + 0.22); glow(p[0], p[1], 18, "#ffc46b", 0.32 * (0.7 + 0.3 * Math.sin(local * 2.4 + i * 1.7))); });

      // 城门：东二（v = -0.42, 0.34），南一（u = 0.0）
      const gateE = (v, ph) => {
        poly([P(1, v - 0.12, 0), P(1, v + 0.12, 0), P(1, v + 0.12, 0.5), P(1, v - 0.12, 0.5)], rgba("#0b0908", 0.95), rgba("#d2ab79", 0.6), 1.4);
        const m = P(1, v, 0.22); glow(m[0] + 8, m[1] + 6, 32, "#ffb65a", 0.4 + 0.1 * Math.sin(local * 3 + ph));
        tower(0.94, v, h, 0.13, 0.17, 0.17, true);
      };
      const gateS = (u, ph) => {
        poly([P(u - 0.12, 1, 0), P(u + 0.12, 1, 0), P(u + 0.12, 1, 0.5), P(u - 0.12, 1, 0.5)], rgba("#0b0908", 0.95), rgba("#d2ab79", 0.6), 1.4);
        const m = P(u, 1, 0.22); glow(m[0], m[1] + 4, 32, "#ffb65a", 0.4 + 0.1 * Math.sin(local * 3 + ph));
        tower(u, 0.94, h, 0.13, 0.17, 0.17, true);
      };
      gateE(-0.42, 0.4); gateE(0.34, 1.7); gateS(0.0, 2.9);
      ctx.restore();
    }

    // 指北针（右上角）
    const nA = ap(local, 2.0, 0.6);
    text("北", FX + FW - 30, FY + 36, { size: 17, weight: 600, family: SERIF, color: rgba(C.ivory, 0.62), alpha: nA, align: "center", ls: 0 });
    line(FX + FW - 30, FY + 72, FX + FW - 30, FY + 46, rgba(C.ivory, 0.5), 1.6, nA);
    poly([[FX + FW - 30, FY + 38], [FX + FW - 36, FY + 52], [FX + FW - 24, FY + 52]], rgba(C.ivory, 0.6), null, 0, nA);
    // 方位提示
    text("↖ 西北 156.89 km · 科拉德城（都城）", FX + 24, FY + FH - 18, { size: 18, weight: 600, family: SANS, color: rgba(C.goldHi, 0.9), alpha: ap(local, 2.5, 0.7), ls: 2, shadow: { color: "rgba(0,0,0,0.85)", blur: 8, y: 2 } });
    text("↘ 东南 60 km · 白沙浦岸标 (186, -94)", FX + FW - 24, FY + FH - 18, { size: 18, weight: 600, family: SANS, color: rgba(C.ivory, 0.66), alpha: ap(local, 2.8, 0.7), align: "right", ls: 2, shadow: { color: "rgba(0,0,0,0.85)", blur: 8, y: 2 } });
    ctx.restore();

    // 画框描边与角标
    roundRect(FX, FY, FW, FH, 10, null, rgba(C.gold, 0.4 * pin), 1.4, pin);
    [[FX, FY, 1, 1], [FX + FW, FY, -1, 1], [FX, FY + FH, 1, -1], [FX + FW, FY + FH, -1, -1]].forEach(([x, y, sx2, sy2]) => {
      line(x + 24 * sx2, y, x + 3 * sx2, y, rgba(C.goldHi, 0.85 * pin), 2.2, pin); line(x, y, x, y + 24 * sy2, rgba(C.goldHi, 0.85 * pin), 2.2, pin);
    });

    // ———— 图内标注（引线） ————
    const call = (label, sub, lx, ly, px2, py2, t0, col = C.goldHi, align = "left") => {
      const a = ap(local, t0, 0.6);
      if (a <= 0.002) return;
      line(lx, ly + 8, mix(lx, px2, easeOut(a)), mix(ly + 8, py2, easeOut(a)), rgba(col, 0.6), 1.3, a);
      circle(px2, py2, 10 + 4 * Math.sin(local * 3 + lx), null, rgba(col, 0.4 * a), 1.2, a);
      circle(px2, py2, 4, col, null, 1, a);
      text(label, lx, ly, { size: 22, weight: 600, family: SERIF, color: col, alpha: a, align, ls: 2, shadow: { color: "rgba(0,0,0,0.92)", blur: 10, y: 2 } });
      if (sub) text(sub, lx, ly + 24, { size: 16, weight: 500, family: SANS, color: rgba(C.ivory, 0.8), alpha: a, align, ls: 2, shadow: { color: "rgba(0,0,0,0.92)", blur: 8, y: 2 } });
    };
    // 左带（画框左侧空地）— 引线落在城体左缘
    call("城楼 · 六门", "东二 · 西二 · 南一 · 北一", 100, 356, 340, 520, 1.9, C.goldHi);
    call("鼓楼 · 城心", "城内正户占一成", 100, 468, 640, 524, 2.3, C.goldHi);
    call("官渠 2 条 · 各 960 m", "一绕官仓市坊 · 一穿南城工匠巷", 100, 592, 504, 606, 2.7, "#a8d4ea");
    // 右带（右上天空）— 官仓
    call("官仓 4 座", "额定储粮 24 万斗 · 可支全城 72 日以上", 1134, 426, 811, 536, 2.1, C.goldHi, "right");
    // 右下：城壕
    text("城壕 · 深 2 m · 宽 4 m · 绕城一周", 1134, 762, { size: 18, weight: 600, family: SANS, color: rgba("#bfe4f4", 0.92), alpha: ap(local, 3.0, 0.6), align: "right", ls: 2, shadow: { color: "rgba(0,0,0,0.9)", blur: 8, y: 2 } });

    // ———— 右栏：编户、仓粮、城址 ————
    const rx = 1206, rr = 1836;
    const rA = ap(local, 0.8, 0.8);
    if (rA > 0.002) {
      ctx.save(); ctx.globalAlpha *= rA;
      text("森哈城 · 在册编户", rx, 340, { size: 21, weight: 600, family: SANS, color: C.gold, ls: 6 });
      const hh = countUp(local, 1.0, 1.6, 11000);
      text(hh, rx - 2, 434, { size: 96, weight: 400, family: NUM, color: C.ivory, ls: 2, shadow: { color: "rgba(0,0,0,0.6)", blur: 18, y: 3 } });
      const hw = measure("11,000", 96, 400, NUM, 2);
      text("户", rx + hw + 16, 430, { size: 36, weight: 500, family: SERIF, color: C.goldHi, ls: 2 });
      text("口 55,000", rx + hw + 76, 430, { size: 44, weight: 400, family: SERIF, color: rgba(C.ivory, 0.88), ls: 3 });
      // 城内 / 郭厢 比例条
      const bw2 = rr - rx, by2 = 462, p10 = easeOut(clamp((local - 1.9) / 0.9));
      roundRect(rx, by2, bw2, 12, 6, rgba(C.gold, 0.85), null, 0, 1);
      roundRect(rx, by2, bw2 * 0.9 * p10, 12, 6, rgba(C.red, 0.82), null, 0, 1);
      roundRect(rx, by2, Math.max(bw2 * 0.1 * p10, 4), 12, 6, rgba(C.goldHi, 0.98), null, 0, 1);
      text("城内正户 1,100 户 · 口 5,500", rx, 512, { size: 21, weight: 600, family: SANS, color: C.goldHi, alpha: ap(local, 2.1, 0.6), ls: 2 });
      text("关外郭厢 9,900 户", rr, 512, { size: 21, weight: 600, family: SANS, color: "#ff9b7d", alpha: ap(local, 2.3, 0.6), align: "right", ls: 2 });
      line(rx, 540, rr, 540, rgba(C.gold, 0.26), 1, ap(local, 2.0, 0.6));
      // 官仓
      text("官仓 · 额定储粮", rx, 578, { size: 20, weight: 600, family: SANS, color: C.gold, alpha: ap(local, 2.3, 0.6), ls: 5 });
      text("24 万斗", rx - 2, 640, { size: 58, weight: 500, family: SERIF, color: C.ivory, alpha: ap(local, 2.45, 0.7), ls: 2 });
      text("＝ 240 万公斤 · 可支全城 72 日以上", rx, 680, { size: 22, weight: 500, family: SANS, color: rgba(C.ivory, 0.7), alpha: ap(local, 2.65, 0.7), ls: 2 });
      line(rx, 706, rr, 706, rgba(C.gold, 0.26), 1, ap(local, 2.6, 0.6));
      // 城址与四至
      text("城址  REK-1 (150, -46)  ·  至都城科拉德城 156.89 km", rx, 742, { size: 21, weight: 600, family: SANS, color: C.goldHi, alpha: ap(local, 2.9, 0.7), ls: 1.5 });
      text("四至：东 127.69 · 南 50.46 · 西 52 · 北 68 km", rx, 776, { size: 20, weight: 500, family: SANS, color: rgba(C.ivory, 0.66), alpha: ap(local, 3.1, 0.7), ls: 1.5 });
      text("五区首府：科拉德城 · 维洛尔城 · 阔尔玛城 · 阿舒恩城 · 森哈城", rx, 810, { size: 19, weight: 500, family: SANS, color: rgba(C.ivory, 0.56), alpha: ap(local, 3.3, 0.7), ls: 1 });
      ctx.restore();
    }

    // ———— 画框下：史志原句 ————
    const qA = ap(local, 3.6, 0.8);
    if (qA > 0.002) {
      line(FX, 840, FX + 46, 840, C.gold, 2, qA);
      text("暮鼓未歇，盐腥、稻气与桐油帆影已先满城。", FX + 62, 850, { size: 27, weight: 400, family: SERIF, color: rgba(C.ivory, 0.86), alpha: qA, ls: 3 });
      text("—— GEO-P1-002 · 森哈城志", rr, 850, { size: 19, weight: 600, family: SANS, color: rgba(C.gold, 0.8), alpha: qA, align: "right", ls: 2 });
    }
    // ———— 底部数据条 ————
    const chips = ["城墙周长 3,200 m", "墙高 9 m", "墙底厚 4 m", "城壕 深 2 m 宽 4 m", "六门 · 东西各二、南北各一", "官渠 2 条 · 各 960 m", "井 12 眼", "官仓 4 座"];
    let cx2 = FX;
    chips.forEach((s, i) => {
      const p = ap(local, 3.9 + i * 0.07, 0.55);
      const w = measure(s, 21, 500, SANS, 2) + 34;
      roundRect(cx2, 872, w, 42, 21, rgba(C.gold, 0.07 * p), rgba(C.gold, 0.42 * p), 1.3, p);
      text(s, cx2 + w / 2, 899, { size: 21, weight: 500, family: SANS, color: rgba(C.ivory, 0.9), alpha: p, align: "center", ls: 2 });
      cx2 += w + 11;
    });
  }


  // =====================================================================
  //  06 · 人物：两段舞台式对白（64–92 s）· 据 FOL-P1-002 / BIO-P1-005 演绎
  // =====================================================================
  function drawPerson(x, fy, dir, o, t) {
    // 扁平舞台人物：x 站位，fy 足底，dir +1 面向右 / -1 面向左
    const h = o.h || 1, dim = o.dim === undefined ? 1 : o.dim;
    const breath = Math.sin(t * 1.25 + (o.ph || 0)) + (o.talk || 0) * 0.8;
    const sw = Math.sin(t * 1.1 + (o.ph || 0) + 1.2) * 2.4, g = o.gesture || 0;
    const L = (lx, ly) => [x + lx * h, fy + ly * h];
    const pp = (pts, fill, stroke, lw = 1, alpha = 1) => {
      if (alpha <= 0.003) return;
      ctx.save(); ctx.globalAlpha *= alpha; ctx.beginPath();
      pts.forEach((p, i) => { const q = L(p[0], p[1]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
      ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw * h; ctx.lineJoin = "round"; ctx.stroke(); } ctx.restore();
    };
    ctx.save(); ctx.globalAlpha *= dim;
    // 说话者暖光
    if ((o.talk || 0) > 0.01) glow(x, fy - 240 * h, 250 * h, "#ffcf8a", 0.13 * o.talk);
    // 地面投影
    ctx.save(); const sg = ctx.createRadialGradient(x, fy + 6, 0, x, fy + 6, 150 * h);
    sg.addColorStop(0, "rgba(0,0,0,0.55)"); sg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(x, fy + 6, 150 * h, 24 * h, 0, 0, TAU); ctx.fill(); ctx.restore();
    const top = -350 + breath;
    // 后袖
    pp([[-30, top + 12], [-78, -270], [-70, -168], [-22, -176], [-22, -262]], o.robeD, null, 0, 0.9);
    // 袍身
    ctx.save();
    const rg = ctx.createLinearGradient(x - 104 * h, 0, x + 104 * h, 0);
    rg.addColorStop(0, o.robeL); rg.addColorStop(0.32, o.robe); rg.addColorStop(1, o.robeD);
    ctx.beginPath();
    ctx.moveTo(...L(-68, top + 8));
    ctx.quadraticCurveTo(...L(-42, top - 2), ...L(-18, top - 2));
    ctx.lineTo(...L(18, top - 2));
    ctx.quadraticCurveTo(...L(42, top - 2), ...L(68, top + 8));
    ctx.quadraticCurveTo(...L(84, top + 42), ...L(86, -150));
    ctx.lineTo(...L(104, -6 + sw));
    ctx.quadraticCurveTo(...L(0, 12 + sw), ...L(-104, -6 + sw));
    ctx.lineTo(...L(-86, -150));
    ctx.quadraticCurveTo(...L(-84, top + 42), ...L(-68, top + 8));
    ctx.closePath();
    ctx.fillStyle = rg; ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1.4 * h; ctx.stroke();
    ctx.restore();
    // 衣褶
    const fold = (pts) => { ctx.save(); ctx.beginPath(); pts.forEach((p, i) => { const q = L(p[0], p[1]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.strokeStyle = "rgba(0,0,0,0.24)"; ctx.lineWidth = 2.2 * h; ctx.lineCap = "round"; ctx.stroke(); ctx.restore(); };
    fold([[-34, -232], [-46, -130], [-54, -16 + sw]]);
    fold([[36, -232], [46, -120], [58, -12 + sw]]);
    // 下摆饰边
    ctx.save(); ctx.beginPath(); ctx.moveTo(...L(-104, -6 + sw)); ctx.quadraticCurveTo(...L(0, 12 + sw), ...L(104, -6 + sw)); ctx.strokeStyle = rgba(o.trim, 0.55); ctx.lineWidth = 5 * h; ctx.lineCap = "round"; ctx.stroke(); ctx.restore();
    // 交领右衽
    pp([[-30, top], [30, top], [0, -290]], o.inner, null, 0, 1);
    pp([[22, top], [38, top], [-4, -284], [-16, -292]], o.trim, null, 0, 0.92);
    pp([[-38, top], [-23, top], [40, -272], [27, -260]], o.trim, null, 0, 0.96);
    line(x + 30 * h, fy - 268 * h, x + 37 * h, fy - 170 * h, rgba(o.trim, 0.35), 2 * h);
    // 腰间大带
    roundRect(x - 80 * h, fy - 272 * h, 160 * h, 20 * h, 5 * h, o.sash, null, 0, 1);
    roundRect(x - 80 * h, fy - 272 * h, 160 * h, 20 * h, 5 * h, null, "rgba(0,0,0,0.3)", 1.2, 1);
    pp([[-14, -252], [2, -252], [6, -168], [-10, -174]], o.sash, null, 0, 0.92);
    circle(x - 6 * h, fy - 262 * h, 5 * h, rgba("#1a1408", 0.8), rgba(o.trim, 0.9), 1.4 * h, 1);
    // 前袖（抬手）
    const dirx = dir;
    const A = [dirx * 48, top + 10], B = [dirx * (92 + g * 22), top + 46 - g * 26], C = [dirx * (116 + g * 44), -214 - g * 76], D = [dirx * (68 + g * 24), -192 - g * 68], E = [dirx * 34, -244], F = [dirx * 44, top + 20];
    ctx.save(); ctx.beginPath(); const A2 = L(A[0], A[1]), B2 = L(B[0], B[1]), C2 = L(C[0], C[1]), D2 = L(D[0], D[1]), E2 = L(E[0], E[1]), F2 = L(F[0], F[1]);
    ctx.moveTo(...A2); ctx.lineTo(...B2); ctx.lineTo(...C2); ctx.lineTo(...D2); ctx.quadraticCurveTo(...L(dirx * 34, -208 - g * 30), ...E2); ctx.lineTo(...F2); ctx.closePath();
    const slg = ctx.createLinearGradient(...L(dirx * 30, -340), ...L(dirx * 120, -200)); slg.addColorStop(0, o.robeL); slg.addColorStop(1, o.robe);
    ctx.fillStyle = slg; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,0.32)"; ctx.lineWidth = 1.5 * h; ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
    line(C2[0], C2[1], D2[0], D2[1], rgba(o.trim, 0.9), 7 * h);
    // 手
    circle(...L(dirx * (102 + g * 40), -206 - g * 68), 13 * h, o.skin, rgba("#5a3a28", 0.6), 1.4 * h, 1);
    // 颈
    pp([[-13, top - 14], [13, top - 14], [13, top + 6], [-13, top + 6]], o.skinD, null, 0, 1);
    // ———— 头部 ————
    const fcx = x + dirx * 10 * h, fcy = fy + (-392 + breath) * h, r = 31 * h;
    // 后发
    if (o.female) circle(fcx - dirx * 6 * h, fcy - 6 * h, r + 6 * h, o.hair, null, 0, 1);
    else circle(fcx - dirx * 4 * h, fcy - 5 * h, r + 2.5 * h, o.hair, null, 0, 1);
    // 脸
    ctx.save(); ctx.beginPath(); ctx.ellipse(fcx + dirx * 2 * h, fcy, r * 0.92, r, 0, 0, TAU); ctx.fillStyle = o.skin; ctx.fill(); ctx.restore();
    // 耳
    circle(fcx - dirx * 24 * h, fcy + 2 * h, 6.5 * h, o.skinD, null, 0, 1);
    // 眼
    const ey = fcy - 5 * h, ex = fcx + dirx * 8 * h;
    [-1, 1].forEach((k) => {
      const pex = ex + k * 10.5 * h;
      if (o.blink > 0.5) line(pex - 5.5 * h, ey, pex + 5.5 * h, ey, "#1d1a20", 2.4 * h);
      else { ctx.save(); ctx.beginPath(); ctx.ellipse(pex, ey, 3.6 * h, 4 * h, 0, 0, TAU); ctx.fillStyle = "#1d1a20"; ctx.fill(); ctx.restore(); }
      line(pex - 6.5 * h, ey - 11.5 * h, pex + 6.5 * h, ey - (k === dirx ? 11 : 12.5) * h, o.browCol || o.hair, (o.bushy ? 3.6 : 2.4) * h);
    });
    // 鼻
    line(ex + dirx * 9 * h, ey + 5 * h, ex + dirx * 13 * h, ey + 11 * h, o.skinD, 2 * h);
    // 嘴
    const mo = o.mouth || 0, mx = ex + dirx * 8 * h, my = fcy + 17 * h;
    if (mo < 0.08) line(mx - 6 * h, my, mx + 6 * h, my, "#8a4a42", 2.3 * h);
    else { ctx.save(); ctx.beginPath(); ctx.ellipse(mx, my + 1 * h, (5 + mo * 2) * h, (1.4 + 4.6 * mo) * h, 0, 0, TAU); ctx.fillStyle = "#4a2222"; ctx.fill(); ctx.restore(); }
    // 胡须
    if (o.beard) {
      const bl = o.beardLen || 26;
      pp([[-19, 14], [-8, 20], [8, 20], [19, 14], [12, 14 + bl * 0.55], [2 + dirx * 2, 14 + bl], [-10, 14 + bl * 0.55]].map((q) => [q[0] + dirx * 10 + 2, q[1] + fcy - fy]), o.beard, null, 0, 0.92);
    }
    // 冠帽
    const hx = x, hy = fy + breath * h;
    if (o.head === "official") {
      pp([[-dirx * 34, -434], [-dirx * 66, -420], [-dirx * 62, -408], [-dirx * 30, -420]].map((q) => [q[0] + dirx * 8, q[1]]), o.hat, null, 0, 0.95);
      ctx.save(); ctx.beginPath(); ctx.moveTo(x + (dirx * 8 - 34) * h, hy - 420 * h); ctx.quadraticCurveTo(x + (dirx * 8 - 32) * h, hy - 462 * h, x + dirx * 8 * h, hy - 462 * h); ctx.quadraticCurveTo(x + (dirx * 8 + 32) * h, hy - 462 * h, x + (dirx * 8 + 34) * h, hy - 420 * h); ctx.lineTo(x + (dirx * 8 + 33) * h, hy - 414 * h); ctx.lineTo(x + (dirx * 8 - 33) * h, hy - 414 * h); ctx.closePath(); ctx.fillStyle = o.hat; ctx.fill(); ctx.restore();
      roundRect(x + (dirx * 8 - 37) * h, hy - 426 * h, 74 * h, 11 * h, 4 * h, o.hatTrim, null, 0, 1);
      circle(x + (dirx * 22) * h, hy - 431 * h, 4.2 * h, rgba('#f6d48e', 0.95), null, 0, 1);
    } else if (o.head === "topknot") {
      ctx.save(); ctx.beginPath(); ctx.moveTo(x + (dirx * 8 - 31) * h, hy - 418 * h); ctx.quadraticCurveTo(x + (dirx * 8 - 30) * h, hy - 456 * h, x + dirx * 8 * h, hy - 456 * h); ctx.quadraticCurveTo(x + (dirx * 8 + 30) * h, hy - 456 * h, x + (dirx * 8 + 31) * h, hy - 418 * h); ctx.closePath(); ctx.fillStyle = o.hat; ctx.fill(); ctx.restore();
      circle(x + dirx * 6 * h, hy - 460 * h, 12.5 * h, o.hat, null, 0, 1);
      pp([[dirx * 14 + 2, -452], [dirx * 38 + 2, -436], [dirx * 34 + 2, -424], [dirx * 8 + 2, -444]], o.hatTrim, null, 0, 0.95);
      roundRect(x + (dirx * 6 - 15) * h, hy - 452 * h, 30 * h, 8 * h, 4 * h, o.hatTrim, null, 0, 1);
    } else if (o.head === "scarf") {
      ctx.save(); ctx.beginPath(); ctx.moveTo(x + (dirx * 8 - 34) * h, hy - 416 * h); ctx.quadraticCurveTo(x + (dirx * 8 - 34) * h, hy - 456 * h, x + dirx * 8 * h, hy - 456 * h); ctx.quadraticCurveTo(x + (dirx * 8 + 34) * h, hy - 456 * h, x + (dirx * 8 + 34) * h, hy - 416 * h); ctx.closePath(); ctx.fillStyle = o.hat; ctx.fill(); ctx.restore();
      pp([[-dirx * 32 + 8, -432], [-dirx * 58 + 8, -410], [-dirx * 48 + 8, -398], [-dirx * 28 + 8, -418]], o.hat, null, 0, 0.95);
      ctx.save(); ctx.beginPath(); ctx.moveTo(x + (dirx * 8 - 34) * h, hy - 420 * h); ctx.quadraticCurveTo(x + dirx * 8 * h, hy - 432 * h, x + (dirx * 8 + 34) * h, hy - 420 * h); ctx.strokeStyle = rgba(o.hatTrim, 0.85); ctx.lineWidth = 6 * h; ctx.stroke(); ctx.restore();
    } else if (o.head === "bun") {
      circle(x - dirx * 6 * h, hy - 456 * h, 17 * h, o.hat || o.hair, null, 0, 1);
      pp([[dirx * 10 + 2, -450], [dirx * 32 + 2, -424], [dirx * 24 + 2, -416], [dirx * 4 + 2, -444]], o.hatTrim, null, 0, 0.95);
      line(x - dirx * 30 * h, hy - 462 * h, x + dirx * 18 * h, hy - 452 * h, rgba('#f6d48e', 0.95), 3.4 * h);
      circle(x + dirx * 20 * h, hy - 452 * h, 4 * h, rgba('#f6d48e', 0.95), null, 0, 1);
      roundRect(x - dirx * 6 * h - 13 * h, hy - 446 * h, 26 * h, 8 * h, 4 * h, o.hatTrim, null, 0, 1);
    }
    ctx.restore();
  }

  // =====================================================================
  //  06 · 人物：两段舞台式对白（64–92 s）· 据 FOL-P1-002 / BIO-P1-005 演绎

  // =====================================================================
  //  06 · 人物：两段舞台式对白（64–92 s）· 据 FOL-P1-002 / BIO-P1-005 演绎
  // =====================================================================
  function scenePeople(local, dur) {
    chapterHeader(local, "06", "人物", "FOL · BIO", "字句之间，皆有人声");
    const SX = 84, SY = 300, SW = 1752, SH = 470, SB = SY + SH;
    const DX = 84, DY = 780, DW = 1752, DH = 146;
    const SEGS = [[1.0, 3.6], [3.7, 6.3], [6.4, 9.3], [9.4, 12.5]];
    const isA = local < 14, lt = isA ? local : local - 14;
    const fin = ap(lt, 0.0, 0.6);
    const fout = isA ? 1 - smooth(clamp((local - 13.45) / 0.5)) : 1 - smooth(clamp((local - 27.45) / 0.5));
    // ———— 两段对白的文本与人物 ————
    const PAL = {
      asu: { robe: "#2c5a60", robeD: "#1d3d43", robeL: "#3d757e", trim: "#e6d6ae", sash: "#c99a4a", inner: "#13232b", hair: "#15171d", hat: "#15171d", hatTrim: "#c99a4a", skin: "#e9c6a2", skinD: "#d2a883", head: "topknot" },
      zhu: { robe: "#5b2f3a", robeD: "#43222b", robeL: "#75424f", trim: "#dcb76f", sash: "#dcb76f", inner: "#26141a", hair: "#1c1b21", hat: "#15161c", hatTrim: "#b98d4a", skin: "#e6c09a", skinD: "#cfa47f", head: "official", beard: "#2b2628", beardLen: 22 },
      ruka: { robe: "#4c4034", robeD: "#372e25", robeL: "#675947", trim: "#c9b489", sash: "#8a6a44", inner: "#201a15", hair: "#b9b3a6", hat: "#a39d8f", hatTrim: "#6e685c", skin: "#dfb58e", skinD: "#c79a75", head: "scarf", beard: "#ddd7c9", beardLen: 34, bushy: true, browCol: "#cfc9bb" },
      mina: { robe: "#2d4a6c", robeD: "#203751", robeL: "#41658f", trim: "#e6b97e", sash: "#d3604f", inner: "#13202f", hair: "#1a1618", hat: "#1a1618", hatTrim: "#d3604f", skin: "#ecc7a4", skinD: "#d6aa85", head: "bun", female: true }
    };
    const CFG_A = {
      title: "界石书", kicker: "森哈户曹书吏 · 与 · 科拉德大区田曹主簿",
      source: "据 FOL-P1-002 演绎 · 肇垠三十三年雁月二日",
      left: { x: 392, fy: 724, dir: 1, h: 0.87, pal: PAL.asu, name: "塔·伏兰·阿苏", role: "森哈户曹书吏", col: "#8fd3d8" },
      right: { x: 1528, fy: 724, dir: -1, h: 0.87, pal: PAL.zhu, name: "科拉德田曹主簿", role: "原文未载其名", col: "#f0b98a" },
      lines: [
        { who: "L", text: "贵区之志谓石在河岸之北，本区之志谓石在河岸之南。一北一南，究竟何指？" },
        { who: "R", text: "此「岸」者，非今日维洛尔河之岸。所指为何？" },
        { who: "L", text: "古河床之北堤、南堤也。请以收禾月为会勘之期，同遣勘界之吏，各出勘状。" },
        { who: "R", text: "若勘之终不能决，便依三序之例，列存疑，不擅断。" }
      ],
      notes: [
        { t: 9.55, d: 0.95, tag: "旁注", col: C.amber, l1: "钞件尾「补界之费，两区各……」", l2: "约残十二字 · 依 CON-I-06 不补断" },
        { t: 10.72, d: 3.0, tag: "校记", col: "#f0b98a", l1: "曾议以界石连线分沙洲", l2: "违 CON-C-08 · 未行" }
      ]
    };
    const CFG_B = {
      title: "穆拉港", kicker: "沙桥船主鲁卡·穆拉 · 与 · 其女米娜",
      source: "据 BIO-P1-005 演绎 · 部分称谓为演绎",
      left: { x: 392, fy: 724, dir: 1, h: 0.86, pal: PAL.ruka, name: "鲁卡·穆拉", role: "沙桥船主", col: "#f0d9a8" },
      right: { x: 1528, fy: 724, dir: -1, h: 0.81, pal: PAL.mina, name: "米娜·穆拉", role: "其女（演绎称谓）", col: "#ffb3a0" },
      lines: [
        { who: "L", text: "船不用太大，回得来最要紧。" },
        { who: "R", text: "舟人所记者，水也；石在岸上，非舟人尺绳所能尽知。" },
        { who: "L", text: "大人抢一条黄泥路，小孩数了八十只蚂蚁，路就封了。" },
        { who: "R", text: "官册记您四十四年雨足月二十日卒于家；私记却说，您卒于舵楼。" }
      ],
      notes: [
        { t: 9.6, d: 0.9, tag: "官册", col: C.jade, l1: "44 年雨足月二十日，卒于家", l2: "51 周岁 · 船籍官册在案" },
        { t: 10.62, d: 0.9, tag: "私记", col: C.red, l1: "《风涛余话》：44 年闭户月", l2: "卒于舵楼" },
        { t: 11.64, d: 2.2, tag: "定疑", col: C.goldHi, l1: "第一序：二级官册压四级私记", l2: "官册为准 · 私记存疑" }
      ]
    };
    const cfg = isA ? CFG_A : CFG_B;
    ctx.save(); ctx.globalAlpha *= fin * fout;

    // ———— 舞台布景 ————
    ctx.save(); ctx.beginPath(); ctx.roundRect(SX, SY, SW, SH, 16); ctx.clip();
    if (isA) {
      let g = ctx.createLinearGradient(0, SY, 0, SB);
      g.addColorStop(0, "#0a1322"); g.addColorStop(0.55, "#132234"); g.addColorStop(0.74, "#1c292f"); g.addColorStop(1, "#0e0f10");
      ctx.fillStyle = g; ctx.fillRect(SX, SY, SW, SH);
      for (let i = 0; i < 12; i++) { const x = SX + 70 + i * 150; line(x, SY, x, SB - 70, rgba(C.gold, 0.05), 1); }
      // 月洞窗
      const wx = 960, wy = 560, wr = 140;
      ctx.save(); ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.clip();
      let wg = ctx.createLinearGradient(0, wy - wr, 0, wy + wr);
      wg.addColorStop(0, "#14284a"); wg.addColorStop(0.46, "#3a3f60"); wg.addColorStop(0.68, "#9f5a3c"); wg.addColorStop(0.84, "#dc8c4c"); wg.addColorStop(1, "#2a2422");
      ctx.fillStyle = wg; ctx.fillRect(wx - wr, wy - wr, wr * 2, wr * 2);
      glow(wx + 24, wy + 26, 84, "#ffd08a", 0.5); circle(wx + 24, wy + 26, 21, "#ffe2ad", null, 0, 0.92);
      const rr2 = mkRnd(66); ctx.fillStyle = "#19203a"; ctx.beginPath(); ctx.moveTo(wx - wr, wy + 62);
      for (let i = 0; i <= 12; i++) ctx.lineTo(wx - wr + i * (wr * 2 / 12), wy + 50 - rr2() * 30);
      ctx.lineTo(wx + wr, wy + wr); ctx.lineTo(wx - wr, wy + wr); ctx.closePath(); ctx.fill();
      // 河面波光
      for (let i = 0; i < 7; i++) line(wx - 98 + i * 6, wy + 74 + i * 8, wx + 104 - i * 8, wy + 74 + i * 8, rgba("#ffd2a0", 0.2 + 0.12 * Math.sin(lt * 1.6 + i)), 2);
      // 界石剪影
      [[-76, 78], [-30, 84], [48, 80], [82, 86]].forEach(([dx2, dy2]) => { roundRect(wx + dx2 - 6, wy + dy2 - 28, 12, 30, 3, "#131a28", rgba("#ffd9a8", 0.3), 1, 0.96); });
      ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.clip();
      line(wx, wy - wr, wx, wy + wr, rgba(C.gold, 0.3), 2); line(wx - wr, wy, wx + wr, wy, rgba(C.gold, 0.3), 2);
      line(wx - wr, wy - 56, wx + wr, wy - 56, rgba(C.gold, 0.16), 1.2); line(wx - wr, wy + 56, wx + wr, wy + 56, rgba(C.gold, 0.16), 1.2);
      ctx.restore();
      ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.strokeStyle = rgba(C.gold, 0.5); ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(wx, wy, wr + 12, 0, TAU); ctx.strokeStyle = rgba(C.gold, 0.2); ctx.lineWidth = 1.5; ctx.stroke();
      // 立柱与挂灯
      [[196, 1], [1724, -1]].forEach(([px2, s2], i) => {
        const pg = ctx.createLinearGradient(px2 - 20, 0, px2 + 20, 0);
        pg.addColorStop(0, "#1e1512"); pg.addColorStop(0.45, "#3a2a20"); pg.addColorStop(1, "#150f0d");
        ctx.fillStyle = pg; ctx.fillRect(px2 - 20, SY, 40, SH - 64);
        line(px2 - 20, SY, px2 - 20, SB - 64, rgba(C.gold, 0.25), 1.5); line(px2 + 20, SY, px2 + 20, SB - 64, rgba(C.gold, 0.25), 1.5);
        const lx = px2 - s2 * 50, lyy = SY + 96 + Math.sin(lt * 1.3 + i * 1.6) * 4;
        line(px2 - s2 * 8, SY + 30, lx, lyy - 28, rgba(C.gold, 0.4), 1.4);
        glow(lx, lyy, 64, "#ffb45a", 0.32 + 0.05 * Math.sin(lt * 5 + i));
        roundRect(lx - 14, lyy - 26, 28, 50, 13, "#c4532f", rgba("#ffd9a0", 0.85), 1.6, 0.96);
        roundRect(lx - 10, lyy - 13, 20, 26, 8, rgba("#ffd9a0", 0.55), null, 0, 1);
        line(lx, lyy - 32, lx, lyy - 26, C.gold, 2.5); line(lx, lyy + 24, lx, lyy + 36, C.red, 2.5);
      });
      // 地面
      let fg = ctx.createLinearGradient(0, SB - 66, 0, SB); fg.addColorStop(0, "#1b1a19"); fg.addColorStop(1, "#0b0b0c");
      ctx.fillStyle = fg; ctx.fillRect(SX, SB - 66, SW, 66);
      line(SX, SB - 66, SX + SW, SB - 66, rgba(C.gold, 0.22), 1.5);
      // 案几与卷册、印
      roundRect(836, SB - 98, 248, 11, 4, "#3a2a1e", rgba(C.gold, 0.4), 1.2, 0.95);
      ctx.fillStyle = "#241812"; ctx.fillRect(854, SB - 87, 9, 22); ctx.fillRect(1057, SB - 87, 9, 22);
      roundRect(878, SB - 106, 100, 8, 3, "#d9c9a4", null, 0, 0.9); roundRect(986, SB - 105, 60, 7, 3, "#b9a680", null, 0, 0.85);
      roundRect(1032, SB - 112, 19, 14, 3, "#b23a2a", rgba("#ffd0a0", 0.5), 1, 0.95);
      circle(1041, SB - 105, 3.6, rgba(C.goldHi, 0.8), null, 0, 1);
      line(926, SB - 109, 940, SB - 134, rgba(C.gold, 0.7), 2.4);
    } else {
      // 穆拉港黄昏
      const HZ = 512;
      let g = ctx.createLinearGradient(0, SY, 0, HZ);
      g.addColorStop(0, "#0a1128"); g.addColorStop(0.4, "#1c2a4e"); g.addColorStop(0.72, "#5d3f58"); g.addColorStop(0.9, "#c86a44"); g.addColorStop(1, "#f0a25a");
      ctx.fillStyle = g; ctx.fillRect(SX, SY, SW, HZ - SY);
      const sr = mkRnd(814);
      for (let i = 0; i < 70; i++) { const x = SX + sr() * SW, y = SY + sr() * 190, a = (0.25 + sr() * 0.6) * (0.6 + 0.4 * Math.sin(lt * 1.3 + i)); ctx.fillStyle = rgba("#e6ecff", a); ctx.beginPath(); ctx.arc(x, y, 0.6 + sr() * 1.2, 0, TAU); ctx.fill(); }
      // 落日
      glow(1330, HZ - 14, 170, "#ffb468", 0.42); circle(1330, HZ - 14, 40, "#ffd08e", null, 0, 0.95);
      // 远岬
      ctx.fillStyle = "#141b31"; ctx.beginPath(); ctx.moveTo(SX, HZ); ctx.lineTo(SX, HZ - 44); ctx.quadraticCurveTo(SX + 150, HZ - 80, SX + 330, HZ - 32); ctx.quadraticCurveTo(SX + 440, HZ - 8, SX + 520, HZ); ctx.closePath(); ctx.fill();
      // 海
      let sg2 = ctx.createLinearGradient(0, HZ, 0, SB); sg2.addColorStop(0, "#3b3c5a"); sg2.addColorStop(0.3, "#1f3350"); sg2.addColorStop(1, "#0b1826");
      ctx.fillStyle = sg2; ctx.fillRect(SX, HZ, SW, SB - HZ);
      for (let i = 0; i < 14; i++) { const y = HZ + 8 + i * 11, a = 0.1 + 0.1 * Math.sin(lt * 1.4 + i * 1.1); line(SX + 40 + (i % 3) * 60, y, SX + SW - 40 - (i % 4) * 50, y, rgba("#cfe2ff", a * 0.5), 1.2); }
      for (let i = 0; i < 8; i++) { const y = HZ + 12 + i * 14, w = 54 + i * 16, a = 0.22 + 0.14 * Math.sin(lt * 2 + i); line(1330 - w, y, 1330 + w, y, rgba("#ffcf8e", a), 2.2); }
      // 帆船 · 小海燕号（长 24 m · 帆高 14 m · 吃水 1.1 m）
      const bx = 760 + Math.sin(lt * 0.5) * 6, by = HZ + 66 + Math.sin(lt * 1.2) * 3;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(lt * 1.1) * 0.014); ctx.scale(0.92, 0.92);
      let sg3 = ctx.createLinearGradient(0, -180, 0, -20); sg3.addColorStop(0, "#f3e2c0"); sg3.addColorStop(1, "#c79a6e");
      ctx.beginPath(); ctx.moveTo(8, -196); ctx.quadraticCurveTo(96, -120, 86, -34); ctx.lineTo(10, -34); ctx.closePath(); ctx.fillStyle = sg3; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-4, -170); ctx.quadraticCurveTo(-66, -100, -56, -34); ctx.lineTo(-4, -34); ctx.closePath(); ctx.fillStyle = "#d9b88f"; ctx.fill();
      line(10, -200, 10, -30, "#4a2f1e", 4); ctx.fillStyle = "#b5382c"; ctx.beginPath(); ctx.moveTo(12, -200); ctx.lineTo(44, -192); ctx.lineTo(12, -184); ctx.closePath(); ctx.fill();
      line(-4, -170, -4, -34, "#4a2f1e", 2.4);
      ctx.beginPath(); ctx.moveTo(-96, -32); ctx.quadraticCurveTo(-70, 6, -28, 8); ctx.lineTo(74, 8); ctx.quadraticCurveTo(104, 2, 122, -40); ctx.lineTo(96, -32); ctx.lineTo(60, -38); ctx.lineTo(-50, -38); ctx.closePath(); ctx.fillStyle = "#3a2418"; ctx.fill();
      line(-56, -30, 92, -30, rgba("#e0b487", 0.55), 2);
      ctx.restore();
      glow(bx + 88, by - 40, 24, "#ffbe62", 0.6); circle(bx + 88, by - 40, 4, "#ffe0a0", null, 0, 1);
      text("小海燕号 · 长 24 m · 帆高 14 m · 吃水 1.1 m", bx - 130, by + 46, { size: 17, weight: 600, family: SANS, color: rgba("#ffe0b8", 0.86), alpha: ap(lt, 1.2, 0.7), ls: 2, shadow: { color: "rgba(0,0,0,0.85)", blur: 8, y: 2 } });
      // 码头
      let qg = ctx.createLinearGradient(0, SB - 96, 0, SB); qg.addColorStop(0, "#3a2c20"); qg.addColorStop(0.25, "#241b15"); qg.addColorStop(1, "#0d0a08");
      ctx.fillStyle = qg; ctx.fillRect(SX, SB - 96, SW, 96);
      line(SX, SB - 96, SX + SW, SB - 96, "#8a6a46", 3);
      for (let i = 0; i < 14; i++) line(SX + 40 + i * 130, SB - 92, SX + 40 + i * 130, SB, rgba("#000", 0.3), 1.4);
      // 系缆桩与渔灯
      [[236, 1], [1688, -1]].forEach(([px2, s2], i) => {
        const pg = ctx.createLinearGradient(px2 - 16, 0, px2 + 16, 0); pg.addColorStop(0, "#1d130d"); pg.addColorStop(0.5, "#4a3323"); pg.addColorStop(1, "#170f0a");
        ctx.fillStyle = pg; ctx.fillRect(px2 - 11, SB - 214, 22, 118);
        roundRect(px2 - 17, SB - 224, 34, 12, 4, "#5a3d28", "#8a6a46", 1.2, 1);
        line(px2 + s2 * 12, SB - 206, px2 + s2 * 64, SB - 228, "#2a1c14", 5);
        const lx = px2 + s2 * 68, lyy = SB - 236 + Math.sin(lt * 1.5 + i * 2) * 4;
        line(px2 + s2 * 64, SB - 228, lx, lyy - 22, rgba(C.gold, 0.5), 1.5);
        glow(lx, lyy, 80, "#ffae54", 0.4 + 0.06 * Math.sin(lt * 5.5 + i * 2));
        roundRect(lx - 14, lyy - 20, 28, 44, 13, "#b44a2c", rgba("#ffd9a0", 0.85), 1.6, 0.97);
        roundRect(lx - 10, lyy - 9, 20, 22, 8, rgba("#ffdca6", 0.6), null, 0, 1);
      });
    }
    // 舞台暗角
    const vg2 = ctx.createLinearGradient(0, SY, 0, SB); vg2.addColorStop(0, "rgba(4,8,18,0.42)"); vg2.addColorStop(0.22, "rgba(4,8,18,0)"); vg2.addColorStop(0.84, "rgba(4,8,18,0)"); vg2.addColorStop(1, "rgba(4,8,18,0.5)");
    ctx.fillStyle = vg2; ctx.fillRect(SX, SY, SW, SH);
    // 标题与题注
    text("《" + cfg.title + "》", 960, SY + 44, { size: 40, weight: 500, family: KAI, color: C.goldHi, align: "center", ls: 8, shadow: { color: "rgba(0,0,0,0.9)", blur: 14, y: 3 } });
    text(cfg.kicker, 960, SY + 76, { size: 20, weight: 500, family: SANS, color: rgba(C.ivory, 0.68), align: "center", ls: 4, shadow: { color: "rgba(0,0,0,0.9)", blur: 10, y: 2 } });
    const dp2 = ap(lt, 0.5, 0.6);
    roundRect(960 - 80, SY + 86, 160, 28, 14, rgba(C.red, 0.16 * dp2), rgba(C.red, 0.75 * dp2), 1.2, dp2);
    text("依据原文演绎", 960, SY + 106, { size: 17, weight: 600, family: SANS, color: "#ffb9a6", alpha: dp2, align: "center", ls: 3 });

    // ———— 人物与对白状态 ————
    let idx = -1, sp = 0;
    for (let i = 0; i < SEGS.length; i++) { const [a, b] = SEGS[i]; if (lt >= a && (i === SEGS.length - 1 ? lt < 13.92 : lt < SEGS[i + 1][0])) { idx = i; sp = clamp((lt - a - 0.1) / 0.2) * clamp((b - 0.16 - lt) / 0.18); } }
    const spk = idx < 0 ? null : cfg.lines[idx].who;
    [cfg.left, cfg.right].forEach((p, k) => {
      const who = k ? "R" : "L", isSpk = spk === who, talk = isSpk ? sp : 0;
      const dim = spk === null ? 0.86 : (isSpk ? 1 : 0.56);
      const mouth = talk > 0.05 ? 0.28 + 0.58 * Math.abs(Math.sin(lt * 12.5 + k * 2.4)) * (0.55 + 0.45 * Math.abs(Math.sin(lt * 5.3 + 1.1))) : 0;
      const gesture = isSpk ? sp * (0.5 + 0.42 * Math.sin(lt * 2.6 + k * 1.5)) : 0;
      const bt = (lt + k * 0.9 + 0.4) % 3.4, blink = bt < 0.16 ? Math.sin(bt / 0.16 * Math.PI) : 0;
      drawPerson(p.x, p.fy, p.dir, Object.assign({}, p.pal, { h: p.h, dim, talk, gesture, mouth, blink, ph: k * 2.1 }), lt);
      // 人物名牌
      const na = ap(lt, 0.35 + k * 0.12, 0.6);
      ctx.save(); ctx.globalAlpha *= na * (isSpk ? 1 : 0.8);
      const nm = p.name + " · " + p.role, tw = measure(nm, 19, 600, SANS, 2) + 40;
      roundRect(p.x - tw / 2, p.fy + 14, tw, 30, 15, rgba("#070c18", 0.8), rgba(isSpk ? p.col : C.gold, isSpk ? 0.85 : 0.3), 1.3, 1);
      text(nm, p.x, p.fy + 35, { size: 19, weight: 600, family: SANS, color: isSpk ? p.col : rgba(C.ivory, 0.66), align: "center", ls: 2 });
      ctx.restore();
    });
    ctx.restore();

    // 舞台描边
    roundRect(SX, SY, SW, SH, 16, null, rgba(C.gold, 0.36), 1.4, 1);

    // ———— 对白框 ————
    const boxA = ap(lt, 0.25, 0.6);
    roundRect(DX, DY, DW, DH, 16, rgba("#070d1a", 0.8 * boxA), rgba(C.gold, 0.34 * boxA), 1.4, boxA);
    // 出处（右上）
    text(cfg.source, DX + DW - 36, DY + 40, { size: 19, weight: 600, family: SANS, color: rgba(C.gold, 0.86), alpha: boxA, align: "right", ls: 2 });
    if (idx >= 0) {
      const p = cfg.lines[idx].who === "L" ? cfg.left : cfg.right, ln = cfg.lines[idx], [a] = SEGS[idx];
      const sw2 = clamp((lt - a) / 0.32), sw3 = (lt - a) * 70;
      ctx.save(); ctx.beginPath(); ctx.rect(DX + 20, DY + 14, 1300, DH - 20); ctx.clip();
      line(DX + 44, DY + 46, DX + 44 + 30 * sw2, DY + 46, p.col, 3, 1);
      text(p.name, DX + 88, DY + 46, { size: 25, weight: 700, family: SANS, color: p.col, ls: 3 });
      const nw = measure(p.name, 25, 700, SANS, 3);
      text("「" + ln.text + "」", DX + 44 - Math.max(0, 16 - sw3), DY + 102, { size: 34, weight: 400, family: SERIF, color: rgba(C.ivory, 0.94), alpha: sw2, ls: 2 });
      ctx.restore();
      // 句序指示
      for (let i = 0; i < 4; i++) {
        const on = i === idx, baseX = DX + 88 + nw + 22 + i * 22;
        roundRect(baseX, DY + 28, on ? 26 : 10, 6, 3, on ? rgba(p.col, 0.95) : rgba(C.ivory, 0.22), null, 0, 1);
      }
    }
    // 节拍线
    const bl = ap(lt, 0.3, 0.5);
    line(DX + 36, DY + DH - 13, DX + DW - 36, DY + DH - 13, rgba(C.gold, 0.14), 1, bl);
    line(DX + 36, DY + DH - 13, DX + 36 + (DW - 72) * clamp(lt / 14), DY + DH - 13, rgba(C.gold, 0.6), 2, bl);
    // 注释 / 校记槽（右栏，逐条轮显）
    cfg.notes.forEach((n) => {
      const durT = lt - n.t;
      if (durT < 0 || durT > n.d + 0.3) return;
      const na = clamp(durT / 0.35) * (1 - smooth(clamp((durT - n.d) / 0.3)));
      if (na <= 0.002) return;
      const nx = 1284, ny = DY + 96 - (1 - easeOut(na)) * 8;
      ctx.save(); ctx.globalAlpha *= na;
      roundRect(nx, ny - 22, 58, 28, 6, rgba(n.col, 0.14), rgba(n.col, 0.8), 1.2, 1);
      text(n.tag, nx + 29, ny - 3, { size: 16, weight: 700, family: SANS, color: n.col, align: "center", ls: 1 });
      text(n.l1, nx + 70, ny - 1, { size: 18, weight: 600, family: SANS, color: rgba(C.ivory, 0.92), ls: 1 });
      text(n.l2, nx + 70, ny + 22, { size: 16, weight: 500, family: SANS, color: rgba(C.ivory, 0.6), ls: 1 });
      ctx.restore();
    });
    ctx.restore();
  }


  // ———————————————————————— 总合成与接口 ————————————————————————
  SCENES[0].fn = sceneTitle; SCENES[1].fn = sceneCosmos; SCENES[2].fn = sceneCalendar; SCENES[3].fn = sceneMeasure;
  SCENES[4].fn = sceneRealm; SCENES[5].fn = sceneCity; SCENES[6].fn = scenePeople; SCENES[7].fn = sceneHistory;
  SCENES[8].fn = sceneStone; SCENES[9].fn = sceneAudit;

  function renderFrame(t, frame) {
    drawBackground(t);
    const si = currentScene(t), sc = SCENES[si], local = t - sc.start, len = sc.end - sc.start;
    const ga = smooth(local / 0.5) * smooth((len - local) / 0.5);
    ctx.save(); ctx.globalAlpha = ga; sc.fn(local, len, t); ctx.restore();
    drawChrome(t);
    // 转场统一压黑边
    const tr = Math.max(1 - smooth(local / 0.42), 1 - smooth((len - local) / 0.42));
    if (tr > 0.002) { ctx.fillStyle = rgba("#02040a", tr * 0.9); ctx.fillRect(0, 0, W, H); }
    drawFinish(t, frame);
    // 全片头尾淡入淡出
    const fin = 1 - smooth(t / 1.4), fout = smooth((t - (DUR - 1.15)) / 1.0);
    const f = Math.max(fin, fout);
    if (f > 0.002) { ctx.fillStyle = rgba("#000000", f); ctx.fillRect(0, 0, W, H); }
  }
  window.__film = {
    ready: true, W, H, FPS, DUR, FRAMES: TOTAL,
    info() { return { width: W, height: H, fps: FPS, duration: DUR, frames: TOTAL }; },
    frame(i) { renderFrame(i / FPS, i); return cv.toDataURL("image/jpeg", 0.94); },
    frameAt(t) { renderFrame(t, Math.round(t * FPS)); return cv.toDataURL("image/jpeg", 0.92); },
    drawAt(t) { renderFrame(t, Math.round(t * FPS)); }
  };
  // 渲染首帧，保证页面加载后即可截图
  try { renderFrame(5.6, Math.round(5.6 * FPS)); } catch (e) { console.error(e); window.__errs && window.__errs.push(String(e.stack || e)); }
})();