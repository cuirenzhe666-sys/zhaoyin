// 肇垠纪事 · 第十四号界石 —— 离线逐帧摄制脚本（注入页面后挂到 window.__film）
(async () => {
  if (window.__film) return "already";
  const Wm = await import("./wp/world.js");
  const heightAt = Wm.heightAt;
  const Z = window.__zhaoyin;
  if (!Z || !Z.ready) throw new Error("page not ready");
  const FW = 1280, FH = 720, FPS = 24, TOTAL = 48.0, BAR = 92, DISS = 0.5;
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;

  // —— 停掉主循环（rAF 置空，等已排队的几帧跑完）——
  window.requestAnimationFrame = function () { return 0; };
  await new Promise((res) => setTimeout(res, 3400));
  Z.startGame();
  try { if (Z.audio && Z.audio.setActive) Z.audio.setActive(false); } catch (e) {}
  const uiEl = document.getElementById("ui"); if (uiEl) uiEl.style.display = "none";

  const r = Z.renderer, cam = Z.camera, sc = Z.scene, world = Z.world;
  const lights = world.lights, sky = world.sky;
  r.setPixelRatio(1); r.setSize(FW, FH, false);
  cam.aspect = FW / FH; cam.near = 0.12; cam.far = 5400;
  const uni = sky.group.children[0].material.uniforms;
  const stars = sky.group.children[1], sunGlow = sky.sunGlow, moonT = sky.moonT, moonS = sky.moonS;
  const moonTmat = moonT.children[0].material, moonSmat = moonS.children[0].material;
  const moonTglow = moonT.children[1].material, moonSglow = moonS.children[1].material;
  const domeMat = sky.group.children[0].material;
  // 把天空穹顶里写死的暮光项换成可调 uniform（夜景可压成冷蓝）
  domeMat.fragmentShader = domeMat.fragmentShader
    .replace("uniform vec3 cTop, cMid, cHor, cGnd, sunDir, sunCol;", "uniform vec3 cTop, cMid, cHor, cGnd, sunDir, sunCol, uDusk;")
    .replace("vec3(0.42, 0.2, 0.06)", "uDusk");
  domeMat.uniforms.uDusk = { value: domeMat.uniforms.cTop.value.clone().setRGB(0.42, 0.2, 0.06) };
  domeMat.needsUpdate = true;

  // ———————————————— 调色板（每种光影气氛）————————————————
  const dirFromAzEl = (az, el) => [(Math.cos(az * D2R) * Math.cos(el * D2R)), Math.sin(el * D2R), (Math.sin(az * D2R) * Math.cos(el * D2R))];
  const LOOKS = {
    golden: {
      cTop: 0x0c1c48, cMid: 0x4d69a8, cHor: 0xffa765, cGnd: 0x5e5146,
      sunDir: [-0.60, 0.25, 0.76], sunCol: 0xffc489, glow: true, glowC: 0xffd2a0, glowS: 600, glowO: 0.95,
      fog: 0xe0b48c, fogD: 0.00145,
      hemiSky: 0xa8bee8, hemiGnd: 0x6f543c, hemiI: 0.98,
      sunC: 0xffc286, sunI: 3.2, fillC: 0x8ea9ff, fillI: 0.62,
      exp: 1.08, stars: 0.0, moons: null, moonEm: 0.62, moonGlow: 0.55, dusk: [0.42, 0.2, 0.06],
    },
    night: {
      cTop: 0x030714, cMid: 0x0b1636, cHor: 0x24335c, cGnd: 0x080c14,
      sunDir: dirFromAzEl(160, 24.5), sunCol: 0x8fa8e8, glow: true, glowC: 0xb9ccff, glowS: 340, glowO: 0.38,
      fog: 0x0e1a32, fogD: 0.00135,
      hemiSky: 0x3a5086, hemiGnd: 0x161c28, hemiI: 0.64,
      sunC: 0xa9c4ff, sunI: 1.05, fillC: 0x5f7fe0, fillI: 0.22,
      exp: 1.14, stars: 1.0, dusk: [0.05, 0.075, 0.14],
      moons: [{ az: 166, el: 20.5, dist: 980 }, { az: 157, el: 22.3, dist: 760 }],
      moonEm: 1.35, moonGlow: 0.85,
    },
  };
  // 夜景主光方向（月光）：取双月中值、略高，使阴影有长度
  LOOKS.night.lightDir = dirFromAzEl(161, 36);
  LOOKS.golden.lightDir = LOOKS.golden.sunDir;
  for (const k in LOOKS) {
    const L = LOOKS[k];
    const v = L.lightDir; const n = Math.hypot(v[0], v[1], v[2]) || 1; L.lightDir = [v[0] / n, v[1] / n, v[2] / n];
    const s = L.sunDir; const m = Math.hypot(s[0], s[1], s[2]) || 1; L.sunDir = [s[0] / m, s[1] / m, s[2] / m];
  }

  function applyLook(L) {
    uni.cTop.value.setHex(L.cTop); uni.cMid.value.setHex(L.cMid); uni.cHor.value.setHex(L.cHor); uni.cGnd.value.setHex(L.cGnd);
    uni.sunDir.value.set(L.sunDir[0], L.sunDir[1], L.sunDir[2]); uni.sunCol.value.setHex(L.sunCol);
    sc.fog.color.setHex(L.fog); sc.fog.density = L.fogD;
    lights.hemi.color.setHex(L.hemiSky); lights.hemi.groundColor.setHex(L.hemiGnd); lights.hemi.intensity = L.hemiI;
    lights.sun.color.setHex(L.sunC); lights.sun.intensity = L.sunI;
    lights.fill.color.setHex(L.fillC); lights.fill.intensity = L.fillI;
    r.toneMappingExposure = L.exp;
    domeMat.uniforms.uDusk.value.setRGB(L.dusk[0], L.dusk[1], L.dusk[2]);
    stars.material.opacity = L.stars; stars.visible = L.stars > 0.01;
    sunGlow.visible = !!L.glow;
    if (L.glow) {
      sunGlow.position.set(L.sunDir[0] * 1700, L.sunDir[1] * 1700, L.sunDir[2] * 1700);
      sunGlow.material.color.setHex(L.glowC); sunGlow.material.opacity = L.glowO; sunGlow.scale.set(L.glowS, L.glowS, 1);
    }
    moonTmat.emissiveIntensity = L.moonEm; moonSmat.emissiveIntensity = L.moonEm;
    moonTglow.opacity = L.moonGlow; moonSglow.opacity = L.moonGlow;
    moonT.visible = moonS.visible = !!L.moons;
  }

  // ———————————————— 轨迹插值 ————————————————
  function tr(keys, u) {
    const n = keys.length;
    if (n === 1) return keys[0].slice(1);
    let i = 0; while (i < n - 2 && u > keys[i + 1][0]) i++;
    const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
    let w = (u - k1[0]) / (k2[0] - k1[0]); w = Math.max(0, Math.min(1, w));
    const out = [];
    for (let c = 1; c < k1.length; c++) {
      const a = k0[c], b = k1[c], cc = k2[c], d = k3[c];
      out.push(0.5 * ((2 * b) + (-a + cc) * w + (2 * a - 5 * b + 4 * cc - d) * w * w + (-a + 3 * b - 3 * cc + d) * w * w * w));
    }
    return out;
  }
  const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

  // —— 丰水渠中心线（过各闸桥的 Catmull-Rom 采样）——
  const CAN = [[-430, -173], [-398.2, -149.1], [-372.4, -130.2], [-346.6, -111.2], [-320.8, -92.3], [-296.3, -71.8], [-274.5, -48.5], [-252.6, -25.1], [-230.7, -1.8]];
  const canPts = [], canLen = [0];
  {
    const cr = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
    for (let i = 0; i < CAN.length - 1; i++) {
      const p0 = CAN[Math.max(0, i - 1)], p1 = CAN[i], p2 = CAN[i + 1], p3 = CAN[Math.min(CAN.length - 1, i + 2)];
      for (let k = 0; k < 20; k++) { const w = k / 20; canPts.push([cr(p0[0], p1[0], p2[0], p3[0], w), cr(p0[1], p1[1], p2[1], p3[1], w)]); }
    }
    canPts.push(CAN[CAN.length - 1]);
    for (let i = 1; i < canPts.length; i++) canLen.push(canLen[i - 1] + Math.hypot(canPts[i][0] - canPts[i - 1][0], canPts[i][1] - canPts[i - 1][1]));
  }
  function canAt(s) {
    s = Math.max(0, Math.min(canLen[canLen.length - 1], s));
    let i = 0; while (i < canLen.length - 2 && canLen[i + 1] < s) i++;
    const w = (s - canLen[i]) / ((canLen[i + 1] - canLen[i]) || 1);
    const a = canPts[i], b = canPts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
    return { x: a[0] + dx * w, z: a[1] + dz * w, tx: dx / L, tz: dz / L };
  }

  // ———————————————— 镜头表 ————————————————
  const C = { x: -152, z: 48 };
  const SHOTS = [
    { id: "river", t0: 0.0, t1: 6.6, look: "golden", simOff: 0, fov: 50,
      path: { p: [[0, 6, 88, -170], [0.5, -66, 52, -88], [1, -118, 26, -24]], l: [[0, -215, 66, 28], [0.5, -186, 30, 42], [1, -160, 13, 47]] } },
    { id: "city", t0: 6.6, t1: 15.2, look: "golden", simOff: 0, fov: 48,
      orb: { c: [C.x, C.z], k: [[0, 354, 74, 45], [0.42, 306, 54, 32], [0.76, 277, 32, 19], [1, 268, 15.5, 12.6]] },
      path: { l: [[0, -152, 5, 48], [0.42, -152, 6, 48], [0.76, -152, 6.5, 48], [1, -152, 6.8, 50.5]] } },
    { id: "canal", t0: 15.2, t1: 23.2, look: "golden", simOff: 0, fov: 55,
      canal: { s: [[0, 14], [0.5, 62], [1, 114]], y: [[0, 10.6], [0.3, 10.3], [0.62, 10.6], [0.82, 11.7], [1, 10.6]], lookY: 4.6, ahead: 21, lateral: 0 } },
    { id: "village", t0: 23.2, t1: 28.4, look: "golden", simOff: 0, fov: 46,
      path: { p: [[0, -221.2, 5.8, 12.6], [0.42, -221.0, 6.5, 0.4], [1, -223.2, 4.6, -6.8]], l: [[0, -221.4, 4.4, -12], [0.42, -222.4, 4.9, -16.5], [1, -226.6, 5.6, -18.6]] } },
    { id: "stones", t0: 28.4, t1: 34.4, look: "golden", simOff: 0, fov: 48,
      path: { p: [[0, -438, 8.2, -164.5], [0.5, -392, 6.7, -165.8], [1, -348, 6.2, -165.0]], l: [[0, -404, 3.0, -177], [0.5, -358, 3.4, -177.6], [1, -308, 4.4, -178.2]] } },
    { id: "r14", t0: 34.4, t1: 39.4, look: "golden", simOff: 0, survey: true, fov: 48,
      orb: { c: [-364, -176.8], k: [[0, 64, 25, 4.3], [0.5, 36, 19.5, 4.0], [1, 10, 15.5, 4.6]] },
      path: { l: [[0, -364, 6.6, -176.8], [0.5, -364, 7.0, -176.8], [1, -364, 7.6, -176.8]] } },
    { id: "night", t0: 39.4, t1: 48.0, look: "night", simOff: 3400 - 39.4, survey: true, fov: 54,
      path: { p: [[0, -350, 9.5, -157], [0.3, -316, 27, -126], [0.65, -222, 48, -64], [1, -102, 60, 8]], l: [[0, -364, 5.8, -177], [0.3, -375, 30, -136], [0.65, -420, 70, -48], [1, -420, 86, -44]] } },
  ];
  const CUTS = SHOTS.slice(1).map((s) => s.t0);

  function shotCam(s, u) {
    let p, l;
    if (s.orb) {
      const [a, rad, y] = tr(s.orb.k, u);
      p = [s.orb.c[0] + Math.cos(a * D2R) * rad, y, s.orb.c[1] + Math.sin(a * D2R) * rad];
      l = tr(s.path.l, u);
    } else if (s.canal) {
      const sD = tr(s.canal.s, u)[0], y = tr(s.canal.y, u)[0];
      const a = canAt(sD), b = canAt(sD + s.canal.ahead);
      const lx = s.canal.lateral || 0;
      p = [a.x - a.tz * -lx, y, a.z + a.tx * -lx]; l = [b.x, s.canal.lookY, b.z];
    } else {
      p = tr(s.path.p, u); l = tr(s.path.l, u);
    }
    return { p, l, fov: s.fov };
  }

  // ———————————————— 3D 渲染 ————————————————
  function render3D(s, u, simT) {
    const L = LOOKS[s.look];
    applyLook(L);
    const c = shotCam(s, u);
    cam.fov = c.fov; cam.position.set(c.p[0], c.p[1], c.p[2]);
    cam.up.set(0, 1, 0); cam.lookAt(c.l[0], c.l[1], c.l[2]);
    if (c.roll) cam.rotateZ(c.roll);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    world.setSurvey(!!s.survey);
    world.update(1 / FPS, simT, cam);
    if (L.moons) {
      const setM = (g, m) => {
        const a = m.az * D2R, e = m.el * D2R;
        g.position.set(Math.cos(a) * Math.cos(e) * m.dist, Math.sin(e) * m.dist, Math.sin(a) * Math.cos(e) * m.dist);
        g.lookAt(cam.position.x, 0, cam.position.z);
      };
      setM(moonT, L.moons[0]); setM(moonS, L.moons[1]);
    }
    const sd = L.lightDir, fx = cam.position.x, fz = cam.position.z;
    lights.sun.position.set(fx + sd[0] * 240, Math.max(30, sd[1] * 240), fz + sd[2] * 240);
    lights.sun.target.position.set(fx, 0, fz); lights.sun.target.updateMatrixWorld();
    lights.fill.position.set(fx - sd[0] * 100, 60, fz - sd[2] * 100);
    r.render(sc, cam);
  }

  // ———————————————— 2D 合成 ————————————————
  const out = document.createElement("canvas"); out.width = FW; out.height = FH;
  const ctx = out.getContext("2d");
  const vig = document.createElement("canvas"); vig.width = FW; vig.height = FH;
  {
    const g = vig.getContext("2d");
    const rg = g.createRadialGradient(640, 355, 170, 640, 360, 780);
    rg.addColorStop(0, "rgba(0,0,0,0)"); rg.addColorStop(0.6, "rgba(0,0,0,0.14)"); rg.addColorStop(1, "rgba(0,0,0,0.62)");
    g.fillStyle = rg; g.fillRect(0, 0, FW, FH);
  }
  const gn = document.createElement("canvas"); gn.width = 320; gn.height = 180;
  const gctx = gn.getContext("2d");
  let seed = 12345;
  function grain() {
    const img = gctx.createImageData(320, 180); const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = 128 + (((seed >>> 16) & 255) - 128) * 0.55;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    gctx.putImageData(img, 0, 0);
  }
  const SERIF = '"Noto Serif SC","STSong","SimSun",serif';
  const KAI = '"STKaiti","KaiTi","Noto Serif SC",serif';
  function T(str, x, y, font, color, ls = 0, align = "center", shadow = true) {
    ctx.font = font; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
    ctx.letterSpacing = ls + "px";
    if (shadow) { ctx.shadowColor = "rgba(0,0,0,0.8)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 2; }
    ctx.fillStyle = color;
    ctx.fillText(str, x + (align === "center" ? ls / 2 : 0), y);
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.letterSpacing = "0px";
  }
  function rule(cx, y, halfW, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(cx - halfW, y); ctx.lineTo(cx - 12, y); ctx.moveTo(cx + 12, y); ctx.lineTo(cx + halfW, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, y - 5); ctx.lineTo(cx + 5, y); ctx.lineTo(cx, y + 5); ctx.lineTo(cx - 5, y); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const fadeIO = (t, a, b, c, d) => Math.min(smooth((t - a) / (b - a)), 1 - smooth((t - c) / (d - c)));
  const GOLD = "rgba(233,203,140,0.95)", IVORY = "rgba(255,244,226,0.97)";

  const CAPS = [
    { t0: 1.5, t1: 6.0, idx: "壹", main: "丰水盆地 · 河渠纵横", sub: "肇垠三十三年 · 雁月" },
    { t0: 7.7, t1: 14.3, idx: "贰", main: "森哈城 · 六门重楼", sub: "森哈大区首府 · 界石之约" },
    { t0: 16.3, t1: 22.4, idx: "叁", main: "丰水渠 · 十二闸桥", sub: "渠首水轮二具 · 漕船载二百斗" },
    { t0: 24.1, t1: 27.8, idx: "肆", main: "塔氏村 · 宗祠", sub: "BIO-P1-002 · 语料残篇藏卷处" },
    { t0: 29.3, t1: 34.0, idx: "伍", main: "古河床带 · 十二至十七号界石", sub: "维洛尔河故道 · 六石法定里程" },
    { t0: 35.4, t1: 39.0, idx: "陆", main: "依宪重勘 · 第十四号界石", sub: "CON-C-02　十三、十五两石连线取中" },
  ];
  function drawCaps(t) {
    for (const c of CAPS) {
      const a = fadeIO(t, c.t0, c.t0 + 0.55, c.t1 - 0.55, c.t1);
      if (a <= 0.001) continue;
      ctx.save(); ctx.globalAlpha = a;
      // 下黑边内：序号 + 主标题
      ctx.font = '600 17px ' + SERIF; ctx.letterSpacing = "4px"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      const w1 = ctx.measureText(c.idx).width;
      ctx.font = '500 24px ' + SERIF; ctx.letterSpacing = "5px";
      const w2 = ctx.measureText(c.main).width;
      const gap = 20, total = w1 + gap + w2, x0 = 640 - total / 2;
      ctx.shadowColor = "rgba(0,0,0,0.9)"; ctx.shadowBlur = 8;
      ctx.font = '600 17px ' + SERIF; ctx.letterSpacing = "4px"; ctx.fillStyle = GOLD; ctx.fillText(c.idx, x0 + 2, 660);
      ctx.font = '500 24px ' + SERIF; ctx.letterSpacing = "5px"; ctx.fillStyle = IVORY; ctx.fillText(c.main, x0 + w1 + gap, 661);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.letterSpacing = "0px";
      T(c.sub, 640, 690, '400 15px ' + SERIF, "rgba(226,208,176,0.80)", 3, "center", false);
      ctx.restore();
    }
  }
  function drawOpenTitle(t) {
    const a = fadeIO(t, 0.6, 1.5, 3.95, 4.9);
    if (a <= 0.001) return;
    ctx.save(); ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(640, 350, 40, 640, 350, 470);
    g.addColorStop(0, "rgba(5,7,13,0.52)"); g.addColorStop(0.5, "rgba(5,7,13,0.24)"); g.addColorStop(1, "rgba(5,7,13,0)");
    ctx.fillStyle = g; ctx.fillRect(40, 70, 1200, 560);
    T("PANDECTA · 文明语料工程", 640, 290, '500 17px ' + SERIF, GOLD, 9);
    T("肇垠纪事", 640, 394, '400 106px ' + KAI, "#fff6e2", 28);
    rule(640, 428, 168, "rgba(233,203,140,0.88)");
    T("第十四号界石", 640, 474, '400 29px ' + SERIF, IVORY, 17);
    ctx.restore();
  }
  function drawEndTitle(t) {
    const a = fadeIO(t, 43.1, 44.5, 46.5, 47.2);
    if (a <= 0.001) return;
    ctx.save(); ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(640, 345, 60, 640, 345, 560);
    g.addColorStop(0, "rgba(2,4,10,0.68)"); g.addColorStop(0.55, "rgba(2,4,10,0.34)"); g.addColorStop(1, "rgba(2,4,10,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 70, 1280, 580);
    T("PANDECTA · 世界框架 v1.1", 640, 272, '500 17px ' + SERIF, GOLD, 10);
    T("肇垠纪事 · 第十四号界石", 640, 372, '400 74px ' + KAI, "#fff6e2", 12);
    rule(640, 406, 230, "rgba(233,203,140,0.88)");
    T("全部画面为 three.js 程序化实时渲染 · 逐帧离线摄制", 640, 446, '400 17px ' + SERIF, "rgba(232,224,208,0.90)", 4);
    T("在线试玩　cuirenzhe666-sys.github.io/zhaoyin", 640, 484, '500 19px ' + SERIF, GOLD, 2);
    ctx.restore();
  }

  function drawScene(t, forceShot, forceU) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; ctx.filter = "none";
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, FW, FH);
    const GR = "saturate(1.08) contrast(1.045) brightness(1.01)";
    let done = false;
    if (forceShot == null) {
      for (let ci = 0; ci < CUTS.length; ci++) {
        const c = CUTS[ci];
        if (Math.abs(t - c) < DISS / 2) {
          const w = smooth((t - (c - DISS / 2)) / DISS);
          const A = SHOTS[ci], B = SHOTS[ci + 1];
          ctx.filter = GR; render3D(A, 1, t + A.simOff); ctx.drawImage(r.domElement, 0, 0, FW, FH);
          render3D(B, 0, t + B.simOff); ctx.globalAlpha = w; ctx.drawImage(r.domElement, 0, 0, FW, FH);
          ctx.globalAlpha = 1; ctx.filter = "none"; done = true; break;
        }
      }
    }
    if (!done) {
      let s, u;
      if (forceShot != null) { s = SHOTS[forceShot]; u = forceU; }
      else { s = SHOTS[SHOTS.length - 1]; for (let i = 0; i < SHOTS.length; i++) if (t >= SHOTS[i].t0 && t < SHOTS[i].t1) { s = SHOTS[i]; break; } u = (t - s.t0) / (s.t1 - s.t0); }
      ctx.filter = GR; render3D(s, u, t + s.simOff); ctx.drawImage(r.domElement, 0, 0, FW, FH); ctx.filter = "none";
    }
    // 黑边（2.39:1）
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, FW, BAR); ctx.fillRect(0, FH - BAR, FW, BAR);
    // 暗角
    ctx.drawImage(vig, 0, 0);
    // 字幕与标题
    drawOpenTitle(t); drawCaps(t); drawEndTitle(t);
    // 颗粒
    grain();
    ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = 0.085; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(gn, 0, 0, FW, FH);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    // 全片淡入淡出
    const fin = 1 - smooth(t / 1.3), fout = smooth((t - (TOTAL - 1.5)) / 1.4);
    const f = Math.max(fin, fout);
    if (f > 0.001) { ctx.globalAlpha = f; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, FW, FH); ctx.globalAlpha = 1; }
  }

  window.__film = {
    FW, FH, FPS, TOTAL, FRAMES: Math.round(TOTAL * FPS), shots: SHOTS.map((s) => ({ id: s.id, t0: s.t0, t1: s.t1 })),
    frame(i) {
      drawScene(i / FPS, null);
      return out.toDataURL("image/jpeg", 0.93);
    },
    // 静帧：shotIdx 镜号，u 0..1；overlay=false 时不画字幕
    still(shotIdx, u, overlay = true) {
      const s = SHOTS[shotIdx]; const t = s.t0 + u * (s.t1 - s.t0);
      if (overlay) drawScene(t, shotIdx, u);
      else {
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = "saturate(1.08) contrast(1.045)";
        render3D(s, u, t + s.simOff); ctx.drawImage(r.domElement, 0, 0, FW, FH); ctx.filter = "none";
      }
      return out.toDataURL("image/jpeg", 0.9);
    },
  };
  return "film ready: " + window.__film.FRAMES + " frames";
})()
