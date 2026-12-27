// ————————————————————————————————————————————————
// 程序化贴图（CanvasTexture）：全部本地生成，无外部资源
// ————————————————————————————————————————————————
import * as THREE from "three";

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h = w) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

function tex(c, { repeat = [1, 1], srgb = true, aniso = 8, clamp = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// 值噪声：用于所有自然材质
function valueNoise(w, h, cells, seed) {
  const r = rng(seed), g = new Float32Array((cells + 1) * (cells + 1));
  for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(w * h), cw = w / cells, ch = h / cells;
  for (let y = 0; y < h; y++) {
    const fy = y / ch, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < w; x++) {
      const fx = x / cw, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
      const a = g[y0 * (cells + 1) + x0], b = g[y0 * (cells + 1) + x0 + 1];
      const c = g[(y0 + 1) * (cells + 1) + x0], d = g[(y0 + 1) * (cells + 1) + x0 + 1];
      out[y * w + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
    }
  }
  return out;
}

function fbm(w, h, baseCells, octaves, seed, gain = 0.5) {
  const out = new Float32Array(w * h);
  let amp = 1, tot = 0, cells = baseCells;
  for (let o = 0; o < octaves; o++) {
    const n = valueNoise(w, h, cells, seed + o * 977);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    tot += amp; amp *= gain; cells *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function pnoise(x, y, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const a = hash2(x0, y0, seed), b = hash2(x0 + 1, y0, seed), c = hash2(x0, y0 + 1, seed), d = hash2(x0 + 1, y0 + 1, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

// —— 青石（块面 + 风化 + 地衣）————————————————————————
export function makeStoneMaps(seed = 11, tint = [116, 122, 118]) {
  const S = 512, c = canvas(S), b = canvas(S);
  const ctx = c.getContext("2d"), btx = b.getContext("2d");
  const img = ctx.createImageData(S, S), bim = btx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    // 多尺度噪声：大块色差 + 细粒
    const n1 = pnoise(x * 0.018, y * 0.018, seed);
    const n2 = pnoise(x * 0.07, y * 0.07, seed + 5);
    const n3 = pnoise(x * 0.35, y * 0.35, seed + 9);
    // 凿痕：沿 x 方向的短刻线
    const row = Math.floor(y / 6), stro = pnoise(x * 0.09 + row * 13.7, row * 3.1, seed + 21);
    const groove = Math.abs(stro - 0.5) < 0.075 ? 0.86 : 1;
    const v = (n1 * 0.5 + n2 * 0.3 + n3 * 0.2);
    const lich = Math.max(0, pnoise(x * 0.025, y * 0.025, seed + 41) - 0.62) * 2.4;
    let r = tint[0] * (0.62 + v * 0.72) * groove;
    let g = tint[1] * (0.62 + v * 0.72) * groove;
    let bl = tint[2] * (0.62 + v * 0.72) * groove;
    r = r * (1 - lich * 0.7) + 118 * lich * 0.7;
    g = g * (1 - lich * 0.4) + 132 * lich * 0.4;
    bl = bl * (1 - lich * 0.6) + 86 * lich * 0.6;
    img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = bl; img.data[i + 3] = 255;
    const bv = Math.max(0, Math.min(255, 128 + (v - 0.5) * 190 + (groove - 1) * 260));
    bim.data[i] = bim.data[i + 1] = bim.data[i + 2] = bv; bim.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); btx.putImageData(bim, 0, 0);
  // 裂纹
  const r = rng(seed + 77);
  for (let k = 0; k < 9; k++) {
    let x = r() * S, y = r() * S, a = r() * 6.28;
    ctx.strokeStyle = "rgba(18,22,24,.5)"; btx.strokeStyle = "rgba(20,20,20,.85)";
    ctx.lineWidth = 0.8 + r() * 1.6; btx.lineWidth = ctx.lineWidth;
    ctx.beginPath(); btx.beginPath(); ctx.moveTo(x, y); btx.moveTo(x, y);
    for (let s = 0; s < 26; s++) {
      a += (r() - 0.5) * 0.9; x += Math.cos(a) * 7; y += Math.sin(a) * 7;
      ctx.lineTo(x, y); btx.lineTo(x, y);
      if (r() < 0.18) { const nx = x + (r() - 0.5) * 22, ny = y + (r() - 0.5) * 22; ctx.moveTo(nx, ny); btx.moveTo(nx, ny); }
    }
    ctx.stroke(); btx.stroke();
  }
  return { map: tex(c), bumpMap: tex(b, { srgb: false }) };
}

// —— 地面细节（草 / 土颗粒，叠在顶点色地形上）————————————————
export function makeGroundDetail(seed = 3) {
  const S = 256, c = canvas(S), ctx = c.getContext("2d"), img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const n = pnoise(x * 0.09, y * 0.09, seed) * 0.45 + pnoise(x * 0.4, y * 0.4, seed + 3) * 0.35 + pnoise(x * 1.1, y * 1.1, seed + 7) * 0.2;
    const v = 222 + (n - 0.5) * 80;
    img.data[i] = Math.min(255, v * 1.02); img.data[i + 1] = Math.min(255, v * 1.04); img.data[i + 2] = v * 0.92; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = tex(c, { repeat: [64, 64] });
  return t;
}

// —— 雪地 / 沙地 ——————————————————————————————
export function makeSandMap(seed = 17) {
  const S = 256, c = canvas(S), ctx = c.getContext("2d"), img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const ripple = Math.sin((x + pnoise(x * 0.03, y * 0.03, seed) * 30) * 0.22) * 0.5 + 0.5;
    const n = pnoise(x * 0.06, y * 0.06, seed + 3) * 0.6 + pnoise(x * 0.5, y * 0.5, seed + 8) * 0.4;
    const v = 0.78 + (ripple * 0.45 + n * 0.55 - 0.5) * 0.36;
    img.data[i] = 205 * v; img.data[i + 1] = 184 * v; img.data[i + 2] = 140 * v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c);
}

// —— 木纹（梁、闸板、门）—————————————————————————
export function makeWoodMap(seed = 23, dark = false) {
  const W = 256, H = 256, c = canvas(W, H), ctx = c.getContext("2d"), img = ctx.createImageData(W, H);
  const base = dark ? [74, 52, 34] : [124, 88, 52];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const plank = Math.floor(x / 42);
    const warp = pnoise(x * 0.02, y * 0.008, seed + plank * 7) * 26;
    const grain = Math.sin((y + warp) * 0.34 + pnoise(x * 0.01, y * 0.012, seed + 2) * 9) * 0.5 + 0.5;
    const fine = pnoise(x * 0.45, y * 0.05, seed + 5);
    let v = 0.62 + grain * 0.26 + fine * 0.16;
    if (x % 42 < 2) v *= 0.42;            // 板缝
    img.data[i] = base[0] * v; img.data[i + 1] = base[1] * v; img.data[i + 2] = base[2] * v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c);
}

// —— 屋瓦（灰瓦垄，森哈城民居与城墙檐）—————————————————
export function makeRoofMap(seed = 29) {
  const S = 256, c = canvas(S), ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, "#3d434a"); g.addColorStop(1, "#262b31");
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  const rows = 8, cols = 8, rh = S / rows, cw = S / cols;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = k * cw, y = r * rh;
    const lg = ctx.createLinearGradient(x, 0, x + cw, 0);
    lg.addColorStop(0, "rgba(0,0,0,.55)"); lg.addColorStop(0.35, "rgba(150,160,170,.32)");
    lg.addColorStop(0.6, "rgba(90,98,108,.12)"); lg.addColorStop(1, "rgba(0,0,0,.5)");
    ctx.fillStyle = lg; ctx.fillRect(x, y, cw, rh);
    ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(x, y + rh - 3, cw, 3);
    ctx.fillStyle = "rgba(200,205,210,.1)"; ctx.fillRect(x, y, cw, 2);
  }
  const r = rng(seed);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = r() > 0.5 ? "rgba(110,130,100,.16)" : "rgba(0,0,0,.16)";
    ctx.fillRect(r() * S, r() * S, 2 + r() * 5, 1 + r() * 3);
  }
  return tex(c, { repeat: [3, 3] });
}

// —— 城墙砖 ——————————————————————————————————
export function makeBrickMap(seed = 31) {
  const S = 256, c = canvas(S), ctx = c.getContext("2d"), img = ctx.createImageData(S, S);
  const rows = 12, cols = 6, rh = S / rows, cw = S / cols;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const row = Math.floor(y / rh), off = (row % 2) * cw * 0.5;
    const bx = Math.floor((x + off) / cw), ly = y % rh, lx = (x + off) % cw;
    const id = hash2(bx, row, seed);
    const mortar = ly < 2.5 || lx < 2.5 ? 0.5 : 1;
    const n = pnoise(x * 0.12, y * 0.12, seed + 4);
    const v = (0.72 + id * 0.3 + (n - 0.5) * 0.22) * mortar;
    img.data[i] = 112 * v; img.data[i + 1] = 106 * v; img.data[i + 2] = 98 * v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c);
}

// —— 白灰墙（粉墙带斑驳）———————————————————————————
export function makePlasterMap(seed = 37) {
  const S = 256, c = canvas(S), ctx = c.getContext("2d"), img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const n = pnoise(x * 0.02, y * 0.02, seed) * 0.5 + pnoise(x * 0.15, y * 0.15, seed + 3) * 0.35 + pnoise(x * 0.6, y * 0.6, seed + 8) * 0.15;
    const stain = Math.max(0, pnoise(x * 0.012, y * 0.03, seed + 12) - 0.56) * 1.9;
    const v = 0.8 + (n - 0.5) * 0.22;
    img.data[i] = (226 * v) * (1 - stain * 0.3) + 128 * stain * 0.3;
    img.data[i + 1] = (216 * v) * (1 - stain * 0.34) + 122 * stain * 0.34;
    img.data[i + 2] = (196 * v) * (1 - stain * 0.3) + 108 * stain * 0.3; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c);
}

// —— 纸 / 卷轴 —————————————————————————————————
export function makePaperMap(seed = 41) {
  const S = 128, c = canvas(S), ctx = c.getContext("2d"), img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const n = pnoise(x * 0.07, y * 0.07, seed) * 0.6 + pnoise(x * 0.5, y * 0.5, seed + 2) * 0.4;
    const v = 0.86 + (n - 0.5) * 0.2;
    img.data[i] = 236 * v; img.data[i + 1] = 220 * v; img.data[i + 2] = 182 * v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c);
}

// —— 月面 ————————————————————————————————————
export function makeMoonMaps(seed, base, dark, light) {
  const S = 256, c = canvas(S), b = canvas(S);
  const ctx = c.getContext("2d"), btx = b.getContext("2d");
  const img = ctx.createImageData(S, S), bim = btx.createImageData(S, S);
  const r = rng(seed);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const n = pnoise(x * 0.03, y * 0.03, seed) * 0.55 + pnoise(x * 0.11, y * 0.11, seed + 3) * 0.3 + pnoise(x * 0.4, y * 0.4, seed + 7) * 0.15;
    const mare = Math.max(0, pnoise(x * 0.012 + 3, y * 0.012, seed + 30) - 0.52) * 2.2;
    const k = Math.min(1, mare);
    img.data[i] = (base[0] * (1 - k) + dark[0] * k) * (0.7 + n * 0.55);
    img.data[i + 1] = (base[1] * (1 - k) + dark[1] * k) * (0.7 + n * 0.55);
    img.data[i + 2] = (base[2] * (1 - k) + dark[2] * k) * (0.7 + n * 0.55); img.data[i + 3] = 255;
    bim.data[i] = bim.data[i + 1] = bim.data[i + 2] = 128 + (n - 0.5) * 120; bim.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); btx.putImageData(bim, 0, 0);
  // 环形山
  for (let k = 0; k < 46; k++) {
    const x = r() * S, y = r() * S, rad = 3 + r() * r() * 22;
    const g = ctx.createRadialGradient(x - rad * 0.2, y - rad * 0.2, rad * 0.1, x, y, rad);
    g.addColorStop(0, "rgba(255,255,255,.10)"); g.addColorStop(0.55, "rgba(0,0,0,.30)"); g.addColorStop(0.85, "rgba(255,255,255,.20)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.3); ctx.fill();
    btx.strokeStyle = "rgba(230,230,230,.55)"; btx.lineWidth = 1.6; btx.beginPath(); btx.arc(x, y, rad * 0.9, 0, 6.3); btx.stroke();
    btx.fillStyle = "rgba(40,40,40,.45)"; btx.beginPath(); btx.arc(x, y, rad * 0.62, 0, 6.3); btx.fill();
  }
  ctx.fillStyle = light; ctx.globalAlpha = 0.1;
  for (let i = 0; i < 30; i++) ctx.fillRect(r() * S, r() * S, 20 + r() * 60, 1.2);
  ctx.globalAlpha = 1;
  return { map: tex(c, { clamp: true }), bumpMap: tex(b, { srgb: false, clamp: true }) };
}

// —— 柔光圆（光晕 / 星点 / 灯晕）————————————————————
export function makeGlowTexture(inner = "rgba(255,240,210,1)", mid = "rgba(255,210,140,.45)") {
  const S = 128, c = canvas(S), ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, inner); g.addColorStop(0.25, mid); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  return tex(c, { clamp: true });
}

export function makeStarTexture() {
  const S = 32, c = canvas(S), ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.3, "rgba(255,255,255,.6)"); g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  return tex(c, { clamp: true });
}

// —— 水面法线（可平铺的等高涟漪）—————————————————————
export function makeWaterNormal(seed = 53) {
  const S = 256, c = canvas(S), ctx = c.getContext("2d"), img = ctx.createImageData(S, S);
  function h(x, y) {
    const u = (x / S) * 6.28318, v = (y / S) * 6.28318;
    return Math.sin(u * 3 + Math.sin(v * 2) * 1.2) * 0.35 + Math.sin(v * 4 + u * 1.5) * 0.25 + Math.sin((u + v) * 7 + pnoise(x * 0.05, y * 0.05, seed) * 3) * 0.25 + pnoise(x * 0.12, y * 0.12, seed + 2) * 0.5;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const dx = (h(x + 1, y) - h(x - 1, y)) * 2.2, dy = (h(x, y + 1) - h(x, y - 1)) * 2.2;
    const nx = -dx, ny = -dy, nz = 1, l = Math.hypot(nx, ny, nz);
    img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, { srgb: false, repeat: [10, 10] });
}

// —— 刻字（竖排，透明底；用于刻入碑面的金字）—————————————————
// lines: 字符串数组，自右向左为列；最右列为主文
export function makeInscriptionCanvas(lines, {
  w = 192, h = 768, font = 700, size = 86, color = "#c9a35a", bg = "rgba(0,0,0,0)", gap = 1.08, shadow = true, pad = 0.08
} = {}) {
  const c = canvas(w, h), ctx = c.getContext("2d");
  if (bg !== "rgba(0,0,0,0)") { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const n = lines.length, colW = (w * (1 - pad * 2)) / n, usableH = h * (1 - pad * 2);
  const fs = Math.min(size, colW * 0.92, usableH / (Math.max(...lines.map(l => l.length)) * gap));
  ctx.font = font + " " + fs + "px 'Noto Serif SC','Source Han Serif SC','STKaiti','KaiTi','SimSun',serif";
  for (let i = 0; i < n; i++) {
    const s = lines[i], cx = w * (1 - pad) - colW * (i + 0.5), step = usableH / Math.max(s.length, 1);
    const cy0 = h * pad + step * 0.5;
    for (let k = 0; k < s.length; k++) {
      const cy = cy0 + step * k;
      if (shadow) {
        ctx.fillStyle = "rgba(8,10,12,.85)";
        ctx.fillText(s[k], cx + fs * 0.045, cy + fs * 0.05);
      }
      ctx.fillStyle = color;
      ctx.fillText(s[k], cx, cy);
    }
  }
  return c;
}

export function makeInscriptionTexture(lines, opts = {}) {
  return tex(makeInscriptionCanvas(lines, opts), { clamp: true });
}

// —— 雪顶 / 山岩细节（避免白模一片）———————————————————
export function makeRockMap(seed = 61) {
  const S = 256, c = canvas(S), ctx = c.getContext("2d"), img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const n = pnoise(x * 0.05, y * 0.05, seed) * 0.4 + pnoise(x * 0.2, y * 0.2, seed + 2) * 0.35 + pnoise(x * 0.8, y * 0.8, seed + 6) * 0.25;
    const strata = Math.sin((y + pnoise(x * 0.02, y * 0.02, seed + 9) * 40) * 0.16) * 0.5 + 0.5;
    const v = 0.56 + n * 0.34 + strata * 0.16;
    img.data[i] = 104 * v; img.data[i + 1] = 98 * v; img.data[i + 2] = 92 * v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, { repeat: [3, 3] });
}

// —— 田垄（俯视条带） ——————————————————————————————
export function makeFieldMap(seed = 67) {
  const S = 256, c = canvas(S), ctx = c.getContext("2d"), img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const row = Math.floor(y / 8);
    const furrow = (y % 8) < 2 ? 0.72 : 1;
    const n = pnoise(x * 0.08 + row * 9.1, y * 0.08, seed) * 0.5 + pnoise(x * 0.4, y * 0.4, seed + 3) * 0.5;
    const v = (0.72 + (n - 0.5) * 0.36) * furrow;
    img.data[i] = 148 * v; img.data[i + 1] = 156 * v; img.data[i + 2] = 86 * v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, { repeat: [4, 4] });
}

// —— 水轮 / 风帆布 ————————————————————————————————
export function makeClothMap(seed = 71) {
  const S = 128, c = canvas(S), ctx = c.getContext("2d"), img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const weave = ((x % 4 < 2) !== (y % 4 < 2)) ? 0.93 : 1.03;
    const n = pnoise(x * 0.05, y * 0.05, seed) * 0.5 + pnoise(x * 0.3, y * 0.3, seed + 2) * 0.5;
    const v = weave * (0.8 + (n - 0.5) * 0.24);
    img.data[i] = 214 * v; img.data[i + 1] = 200 * v; img.data[i + 2] = 168 * v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c);
}
