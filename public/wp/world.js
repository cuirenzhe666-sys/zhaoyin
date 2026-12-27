// ————————————————————————————————————————————————
// 世界：地形 / 水系 / 天空 / 双月 / 光照 / 场景要素
// 坐标：x 向东为正，z 向南为正（北 = -z）
// 布局依 PANDECTA 世界框架 v1.1 · REK-1 空间数据（world/geo/senha_survey.json）：
//   缩尺 KM = 4 公尺／公里（横向统一），rk(x, y) = [(x - 188) * 4, -(y + 34) * 4]
//   原点多在科拉德城 (0, 0)；森哈大区在 REK-1 中为 x 80..296、y -108..40 公里，
//   折合世界坐标 x ∈ [-432, 432]、z ∈ [-296, 296]。
//   注：河道、渠槽、城墙、城郭等横向尺寸为便于行走与观感已放大（见 README「缩尺」一节），
//       各要素的中心线、里程比例与相对方位仍严格按 REK-1 坐标换算。
// ————————————————————————————————————————————————
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as TX from "./textures.js";
import { SHARDS, STONES, DISPUTE_SPOTS, SITES, WORLD_META } from "./data.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
function sstep(e0, e1, x) {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function hash2i(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2i(xi, yi), b = hash2i(xi + 1, yi), c = hash2i(xi, yi + 1), d = hash2i(xi + 1, yi + 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
function fbm2(x, y) { return vnoise(x, y) * 0.55 + vnoise(x * 2.03 + 11.3, y * 2.03 + 7.1) * 0.28 + vnoise(x * 4.1 + 3.7, y * 4.1 + 9.2) * 0.17; }
function gauss(x, z, cx, cz, s) { const dx = x - cx, dz = z - cz; return Math.exp(-(dx * dx + dz * dz) / (2 * s * s)); }

// ————————————————————————————————————————————————
// REK-1 布局常量
// ————————————————————————————————————————————————
export const SEA_Y = -0.5, RIVER_Y = -0.22, CANAL_Y = -0.35;
export const KM = 4, ORIGIN_KM = [188, -34];
export const rk = (x, y) => [(x - ORIGIN_KM[0]) * KM, -(y - ORIGIN_KM[1]) * KM];

// 森哈大区边界（senha_survey.json · boundary，世界坐标）
export const BND = [[80, 10], [122, 10], [164, 28], [204, 40], [248, 26], [296, -12], [268, -64], [236, -108], [186, -94], [160, -98], [108, -90], [88, -70], [98, -46], [86, -30], [98, -14], [86, 2]].map((p) => rk(p[0], p[1]));
// 各边类型：0 平地陆界 / 1-3 北界山脊 / 4-10 湾岸 / 11-15 河界
const EDGE_KIND = ["plain", "ridge", "ridge", "ridge", "coast", "coast", "coast", "coast", "coast", "coast", "coast", "river", "river", "river", "river", "river"];
// 维洛尔河（下游界河段自北向南：河滨节点 (80,10) → (86,2) → (98,-14) → (86,-30) → (98,-46) → 入湾口 (88,-70)）
export const RIVER = [[-486, -344], [-454, -244], [-432, -176], [-408, -144], [-360, -80], [-408, -16], [-360, 48], [-400, 144], [-412, 196], [-442, 262], [-486, 340]];
const RIVER_B0 = 2; // RIVER[2] = 河滨节点 (80,10)
export const RIVER_HALF = 6.4;
// 丰水渠（渠首 (82,8) → (112,-14) → (142,-46) → 尾水 (142,-60.934)）
export const CANAL = [[82, 8], [112, -14], [142, -46], [142, -60.934425]].map((p) => rk(p[0], p[1]));
export const CANAL_WATER_HALF = 6.0, CANAL_BANK_HALF = 7.0, CANAL_BED = -2.1, CANAL_BANK_Y = 1.62;
// 森哈城（REK-1 (150,-46)）
export const CITY = { x: -152, z: 48, r: 22, gateR: 3.0, gates: [30, 90, 150, 210, 270, 330], baseY: 2.45 };
// 界石：T12 (81,10) 临河，为行走计东移 2.5 公里至 (-422,-176)；余皆按 REK-1 原值换算
export const STONE_POS = { 12: [-420, -176], 13: SITES.T13, 15: SITES.T15, 16: SITES.T16, 17: SITES.T17 };
export const R14_POS = SITES.R14, C14_POS = SITES.C14, S14_POS = SITES.S14;
// 坍岸残基（肇垠三十年大水坍岸处，古河床内；无铭无载，不可据以定旧位）
export const REMNANT_POS = [-366.4, -178.6];
// 岑岭主峰岑顶 (212,-84)，海拔 2,280 公尺；缩尺后峰高约 118 公尺，高处见雪
export const PEAK = { x: 96, z: 200, y: 118 };
export const SALT_Y = 0.6;
export const SALEN = { x: -368, z: -37 };          // 萨伦渡 (92,-22) 河曲商埠，东岸
export const VILLAGE = { x: -222, z: -12 };        // 塔氏村（BIO-P1-002），丰水渠东岸
export const WAREHOUSE = { x: -156, z: 228 };      // 盐场旧仓（LEX-P1-002 残篇处）
export const SUNDIAL = { x: -146, z: 10 };         // 森哈测影台（CHR-Y0001-001 残篇处）
export const FORGE = { x: -62, z: -64 };           // 铁砂炉代办（TEC-P1-002 阔尔玛北坡炉场设于盆地北缘）

// ————————————————————————————————————————————————
// 折线与边界工具
// ————————————————————————————————————————————————
function polyLen(P) { let s = 0; for (let i = 0; i < P.length - 1; i++) s += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); return s; }
function nearestOnPoly(P, x, z) {
  let best = 1e9, bx = 0, bz = 0, bi = 0, bt = 0, bs = 0, acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const ax = P[i][0], az = P[i][1], cx = P[i + 1][0], cz = P[i + 1][1];
    const dx = cx - ax, dz = cz - az, L = Math.hypot(dx, dz) || 1, L2 = dx * dx + dz * dz;
    let t = ((x - ax) * dx + (z - az) * dz) / L2; t = clamp(t, 0, 1);
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bx = px; bz = pz; bi = i; bt = t; bs = acc + L * t; }
    acc += L;
  }
  return { d: best, x: bx, z: bz, i: bi, t: bt, s: bs };
}
const CANAL_LEN = polyLen(CANAL), RIVER_LEN = polyLen(RIVER);
function polyPointAt(P, s) {
  let acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1];
    const L = Math.hypot(bx - ax, bz - az) || 1;
    if (s <= acc + L || i === P.length - 2) {
      const t = clamp((s - acc) / L, 0, 1);
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / L, tz: (bz - az) / L, i };
    }
    acc += L;
  }
  const p = P[P.length - 1]; return { x: p[0], z: p[1], tx: 1, tz: 0, i: P.length - 2 };
}
function inPoly(P, x, z) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const xi = P[i][0], zi = P[i][1], xj = P[j][0], zj = P[j][1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function boundaryInfo(x, z) {
  const inside = inPoly(BND, x, z);
  let best = 1e9, bi = 0;
  const n = BND.length;
  for (let i = 0; i < n; i++) {
    const a = BND[i], b = BND[(i + 1) % n];
    const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    let t = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; t = clamp(t, 0, 1);
    const d = Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
    if (d < best) { best = d; bi = i; }
  }
  return { inside, d: best, edge: bi };
}
// 南岸线（自 (108,-90) 经 (160,-98)、(186,-94) 至 (236,-108) 的西段）在世界坐标中的 z
function coastZSouth(x) {
  if (x >= -112) return lerp(240, 256, clamp((-8 - x) / 104, 0, 1));
  return lerp(224, 256, clamp((x + 320) / 208, 0, 1));
}
function saltMask(x, z) {
  if (x < -266 || x > -16) return 0;
  const dzc = coastZSouth(x) - z; // 陆地在岸线以北（z 更小），dzc > 0 为陆
  return sstep(-266, -246, x) * (1 - sstep(-34, -16, x)) * sstep(-4, 1, dzc) * (1 - sstep(26, 32, dzc));
}

// —— 闸桥（沿渠 12 站，每 8 公里 = 25 里一闸，世界间距 32 公尺）——————————
function buildBridgeList() {
  const out = [];
  for (let k = 1; k <= 12; k++) {
    const p = polyPointAt(CANAL, CANAL_LEN * k / 12);
    out.push({ idx: k, x: p.x, z: p.z, tx: p.tx, tz: p.tz, nx: -p.tz, nz: p.tx, s: CANAL_LEN * k / 12 });
  }
  return out;
}
export const BRIDGES = buildBridgeList();
export const DECK_Y = 1.95, DECK_HALF_ALONG = 2.7, DECK_HALF_ACROSS = 10.4;
export function bridgeAt(x, z) {
  for (const b of BRIDGES) {
    const dx = x - b.x, dz = z - b.z;
    const along = dx * b.tx + dz * b.tz;
    if (Math.abs(along) > DECK_HALF_ALONG) continue;
    const across = dx * b.nx + dz * b.nz;
    if (Math.abs(across) <= DECK_HALF_ACROSS) return b;
  }
  return null;
}
// 桥位局部坐标（lx 跨渠，lz 顺渠向下游）→ 世界坐标
export function bridgeLocal(b, lx, lz) {
  return [b.x + lx * b.tz + lz * b.tx, b.z - lx * b.tx + lz * b.tz];
}
export function bridgeRotY(b) { return Math.atan2(b.tx, b.tz); }

// —— 地形高度函数（网格、碰撞、摆放共用）————————————————————
export function heightAt(x, z) {
  // 1) 基础平原（丰水盆地与阶地）
  let h = 2.05 + 1.05 * (fbm2(x * 0.011 + 20, z * 0.011 + 5) - 0.5) + 0.28 * (vnoise(x * 0.055, z * 0.055) - 0.5);
  // 丰水盆地：低平
  const bw = (1 - sstep(150, 250, Math.abs(x + 250))) * (1 - sstep(120, 200, Math.abs(z - 10)));
  h = lerp(h, 1.98 + 0.3 * (vnoise(x * 0.02 + 3, z * 0.02) - 0.5), bw * 0.8);
  // 2) 岑岭（主峰岑顶 + 西南—东北走向，南支入海为岑岬）
  {
    const d = Math.hypot(x - PEAK.x, z - PEAK.z);
    const t = clamp(1 - d / 142, 0, 1);
    h += PEAK.y * Math.pow(t, 1.85) * (0.8 + 0.34 * fbm2(x * 0.013 + 4, z * 0.013 + 9));
    // 南支：岑顶 → 岑岬 (192,296)
    const ca = segDist(x, z, PEAK.x, PEAK.z, 192, 296);
    h += 34 * sstep(64, 8, ca.d) * (0.7 + 0.5 * fbm2(x * 0.02, z * 0.02 + 5));
    // 东北余脉
    const cb = segDist(x, z, PEAK.x, PEAK.z, -40, 120);
    h += 20 * sstep(70, 10, cb.d) * (0.7 + 0.5 * vnoise(x * 0.025 + 2, z * 0.025));
  }
  // 小丘：森哈城西北岗、测影台小阜、北缘铁砂炉台地
  h += 4.2 * gauss(x, z, -186, 4, 17);
  h += 2.4 * gauss(x, z, SUNDIAL.x, SUNDIAL.z, 8);
  h += 2.0 * gauss(x, z, FORGE.x, FORGE.z, 22);
  // 3) 边界：湾岸 / 北界山脊 / 河界
  const bi = boundaryInfo(x, z);
  const ds = bi.inside ? bi.d : -bi.d;
  const kind = EDGE_KIND[bi.edge];
  if (kind === "coast") {
    if (ds >= 0) h = lerp(SEA_Y - 0.25, h, sstep(0, 24, ds));
    else h = SEA_Y - 0.25 - 9.5 * sstep(0, 68, -ds);
  } else if (kind === "ridge") {
    // 北界山脊（岑岭北支）：山体跨在界线上
    const amp = 24 + 46 * fbm2(x * 0.016 + 3, z * 0.016 + 8) + 16 * vnoise(x * 0.05, z * 0.05);
    h += amp * sstep(120, 4, Math.abs(ds));
  } else if (kind === "river") {
    // 科拉德一侧（河西）为平地稍起
    if (ds < -4) h += 0.7 * sstep(-4, -26, ds);
  }
  // 4) 森哈城台地
  {
    const dc = Math.hypot(x - CITY.x, z - CITY.z);
    h = lerp(h, CITY.baseY, 1 - sstep(CITY.r + 1, CITY.r + 15, dc));
  }
  // 5) 南湾盐场摊涂：沿海岸的平坦盐滩
  {
    const sf = saltMask(x, z);
    if (sf > 0) {
      const dzc = coastZSouth(x) - z;
      const sh = lerp(SEA_Y + 0.03, SALT_Y, sstep(0.5, 8, dzc)) + 0.06 * (vnoise(x * 0.09, z * 0.09) - 0.5);
      h = lerp(h, sh, sf);
    }
  }
  // 6) 古河床带（维洛尔河故道）：y ∈ [8,12] → z ∈ [-184,-168]，北堤 z=-182、南堤 z=-171.2
  if (x > -446 && x < -252) {
    const lx = sstep(-446, -432, x) * (1 - sstep(-266, -252, x));
    if (lx > 0) {
      const bed = gauss(x, z, x, -176, 3.4); // 河床中部微凹
      h = lerp(h, 1.98 - 0.28 * bed, 0.75 * lx);
      const dN = Math.abs(z + 182), dS = Math.abs(z + 171.2);
      h += lx * (0.62 * Math.exp(-(dN * dN) / (2 * 1.5 * 1.5)) + 0.52 * Math.exp(-(dS * dS) / (2 * 1.5 * 1.5)));
    }
  }
  // 7) 丰水渠走廊与渠槽
  {
    const c = nearestOnPoly(CANAL, x, z);
    const endCap = sstep(0, 5, c.s) * (1 - sstep(CANAL_LEN - 1, CANAL_LEN + 5, c.s));
    if (c.d < 34 && endCap > 0) {
      h = lerp(h, CANAL_BANK_Y + 0.14 * (vnoise(x * 0.07, z * 0.07) - 0.5), (1 - sstep(9, 28, c.d)) * endCap);
      const carve = (1 - sstep(4.8, 6.9, c.d)) * endCap;
      if (carve > 0) h = lerp(h, CANAL_BED, carve);
    }
  }
  // 8) 维洛尔河河槽
  {
    const r = nearestOnPoly(RIVER, x, z);
    if (r.d < 22) {
      const w = RIVER_HALF;
      h = lerp(h, -2.6, 1 - sstep(w * 0.55, w * 1.55, r.d));
      h = lerp(h, Math.min(h, 0.9), (1 - sstep(w * 1.3, w * 2.4, r.d)) * 0.5);
    }
  }
  h += 0.22 * (vnoise(x * 0.12, z * 0.12) - 0.5);
  return h;
}
function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  let t = ((x - ax) * dx + (z - az) * dz) / L2; t = clamp(t, 0, 1);
  const px = ax + dx * t, pz = az + dz * t;
  return { d: Math.hypot(x - px, z - pz), t };
}

// —— 行走判定（不含障碍物；障碍物以碰撞圆另行处理）——————————
export function walkable(x, z) {
  if (Math.abs(x) > 588 || Math.abs(z) > 588) return false;
  if (bridgeAt(x, z)) return true;
  const bi = boundaryInfo(x, z);
  if (!bi.inside) return false;
  if (bi.d < 2.2) return false;
  const c = nearestOnPoly(CANAL, x, z);
  if (c.d < CANAL_WATER_HALF + 0.15) return false;
  if (nearestOnPoly(RIVER, x, z).d < RIVER_HALF + 2.6) return false;
  if (Math.hypot(x - CITY.x, z - CITY.z) < CITY.r - 0.6) {
    // 城内铺石可行走，城门与民居碰撞另行处理
  }
  const h = heightAt(x, z);
  if (h < SEA_Y + 0.45) return false;
  const sx = (heightAt(x + 1.2, z) - heightAt(x - 1.2, z)) / 2.4;
  const sz = (heightAt(x, z + 1.2) - heightAt(x, z - 1.2)) / 2.4;
  if (Math.hypot(sx, sz) > 1.05) return false;
  return true;
}

// 脚下介质：water / stone / wood / sand / grass（给脚步声与落点）
export function footOf(x, z) {
  const b = bridgeAt(x, z);
  if (b) return Math.abs(Math.abs((x - b.x) * b.nx + (z - b.z) * b.nz) - 7.4) < 0.8 ? "wood" : "stone";
  if (Math.hypot(x - CITY.x, z - CITY.z) < CITY.r - 1.2) return "stone";
  if (saltMask(x, z) > 0.5) return "sand";
  const bi = boundaryInfo(x, z);
  if (bi.inside && bi.d < 9 && EDGE_KIND[bi.edge] === "coast") return "sand";
  return "grass";
}

export function groundY(x, z) {
  const b = bridgeAt(x, z);
  if (b) return DECK_Y;
  return heightAt(x, z);
}

// ————————————————————————————————————————————————
// 环境：地形网格 / 水面 / 天空穹顶 / 星空 / 双月 / 光照
// ————————————————————————————————————————————————
const SUN_DIR = new THREE.Vector3(-0.55, 0.36, 0.75).normalize();

const _ca = new THREE.Color(), _cb = new THREE.Color(), _cc = new THREE.Color(), _col = new THREE.Color();
function terrainColor(x, z, h, out) {
  const e = 1.6;
  const sx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), sz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  const slope = Math.hypot(sx, sz);
  const n = vnoise(x * 0.02 + 5, z * 0.02 + 9), n2 = vnoise(x * 0.085 + 1, z * 0.085 + 4);
  _ca.setHex(0x6d9046); _cb.setHex(0x47662f);
  out.copy(_ca).lerp(_cb, n);
  // 田中草黄
  _cc.setHex(0xa79d57); out.lerp(_cc, sstep(0.56, 0.86, n2) * 0.42);
  // 河谷平原更浓绿
  _cc.setHex(0x5a8a3a); out.lerp(_cc, 0.32 * (1 - sstep(150, 260, Math.abs(x + 250))) * (1 - sstep(120, 210, Math.abs(z - 10))));
  // 古河床带：干涸河床，草夹沙砾
  if (x > -446 && x < -252 && Math.abs(z + 176) < 11) {
    const band = (1 - sstep(6, 10, Math.abs(z + 176))) * sstep(-446, -430, x) * (1 - sstep(-266, -252, x));
    _cc.setHex(0x8d8a5f); out.lerp(_cc, 0.55 * band);
    _cc.setHex(0xb3a37c); out.lerp(_cc, 0.3 * band * sstep(0.45, 0.8, n2));
  }
  // 盐滩：灰白
  const sf = saltMask(x, z);
  if (sf > 0) { _cc.setHex(0xcfc9b4); out.lerp(_cc, 0.62 * sf); }
  // 高海拔：土 → 岩 → 雪（雪线约当 h = 96，即 2,000 公尺雪线按峰高比例）
  _cc.setHex(0x7d6a52); out.lerp(_cc, sstep(16, 36, h) * 0.7);
  _cc.setHex(0x7a746a); out.lerp(_cc, sstep(34, 72, h));
  _cc.setHex(0x655f57); out.lerp(_cc, sstep(0.55, 1.15, slope) * 0.8 * sstep(8, 24, h));
  _cc.setHex(0xf2f6fb); out.lerp(_cc, sstep(94, 108, h + (n2 - 0.5) * 10));
  // 渠岸湿土
  {
    const c = nearestOnPoly(CANAL, x, z);
    if (c.s > 0 && c.s < CANAL_LEN && c.d > 5.4 && c.d < 9.5) { _cc.setHex(0x6f6046); out.lerp(_cc, 0.45 * (1 - sstep(7.2, 9.5, c.d))); }
  }
  // 沙、水下
  _cc.setHex(0xcbb389); out.lerp(_cc, sstep(1.1, 0.1, h) * 0.85);
  _cc.setHex(0x4c5d55); out.lerp(_cc, sstep(-0.5, -3.0, h));
  return out;
}

function buildTerrain(scene, groundTex) {
  const SEG = 300, SIZE = WORLD_META.worldSize;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    terrainColor(x, z, h, _col);
    col[i * 3] = _col.r; col[i * 3 + 1] = _col.g; col[i * 3 + 2] = _col.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: groundTex, roughness: 0.96, metalness: 0.0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = "terrain";
  scene.add(mesh);
  return mesh;
}

function makeWaterMat(texs, color, opacity, normalRepeat, scale) {
  const nm = texs.waterNormal.clone();
  nm.repeat.set(normalRepeat[0], normalRepeat[1]); nm.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    color, roughness: 0.14, metalness: 0.22, transparent: true, opacity,
    normalMap: nm, normalScale: new THREE.Vector2(scale, scale)
  });
}

// 沿折线生成水面带（ROK：河/渠通用）
function ribbonGeo(P, halfW, y, uvScale = 30, wJitter = 0) {
  const pts = [], uvs = [], idx = [];
  let dist = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const nx = -tz, nz = tx;
    if (i > 0) dist += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
    const w = halfW * (1 + wJitter * (vnoise(i * 1.7, 3.1) - 0.5));
    pts.push(p[0] + nx * w, y, p[1] + nz * w, p[0] - nx * w, y, p[1] - nz * w);
    uvs.push(0, dist / uvScale, 1, dist / uvScale);
    if (i > 0) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildSky(scene) {
  const group = new THREE.Group();
  group.name = "celestial";
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: {
      cTop: { value: new THREE.Color(0x0e1e45) }, cMid: { value: new THREE.Color(0x4a6aa6) },
      cHor: { value: new THREE.Color(0xf3b57c) }, cGnd: { value: new THREE.Color(0x6f6658) },
      sunDir: { value: SUN_DIR.clone() }, sunCol: { value: new THREE.Color(0xffd9a2) }
    },
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: [
      "varying vec3 vDir; uniform vec3 cTop, cMid, cHor, cGnd, sunDir, sunCol;",
      "void main(){",
      "  vec3 d = normalize(vDir); float h = d.y;",
      "  vec3 col = mix(cHor, cMid, smoothstep(0.0, 0.24, h));",
      "  col = mix(col, cTop, smoothstep(0.2, 0.78, h));",
      "  col = mix(col, cGnd, smoothstep(0.0, -0.14, h));",
      "  float sd = max(dot(d, normalize(sunDir)), 0.0);",
      "  col += sunCol * (pow(sd, 420.0) * 1.6 + pow(sd, 26.0) * 0.38 + pow(sd, 4.0) * 0.14);",
      "  col += vec3(0.42, 0.2, 0.06) * exp(-abs(h) * 15.0) * (0.45 + 0.55 * sd);",
      "  gl_FragColor = vec4(col, 1.0);",
      "}"
    ].join("\n")
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1900, 40, 24), skyMat);
  dome.renderOrder = -10;
  group.add(dome);

  // 星
  const starTex = TX.makeStarTexture();
  const N = 1100, sp = new Float32Array(N * 3), sc = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = hash2i(i, 17) * Math.PI * 2, y = 0.02 + Math.pow(hash2i(i, 31), 0.8) * 0.98, r = Math.sqrt(1 - y * y);
    sp[i * 3] = Math.cos(a) * r * 1800; sp[i * 3 + 1] = y * 1800; sp[i * 3 + 2] = Math.sin(a) * r * 1800;
    const b = 0.45 + hash2i(i, 53) * 0.55, w = hash2i(i, 71);
    sc[i * 3] = b * (0.85 + w * 0.15); sc[i * 3 + 1] = b * 0.92; sc[i * 3 + 2] = b * (1.0 - w * 0.2);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  sg.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({
    size: 5.2, map: starTex, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false,
    sizeAttenuation: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false
  }));
  group.add(stars);

  // 日晕
  const glowTex = TX.makeGlowTexture("rgba(255,244,214,1)", "rgba(255,196,120,.5)");
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.9, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  sunGlow.position.copy(SUN_DIR).multiplyScalar(1700);
  sunGlow.scale.set(520, 520, 1);
  group.add(sunGlow);

  // 双月：忒米尔（31.1 日）与索卢（17.5 日）
  const tMaps = TX.makeMoonMaps(101, [222, 206, 176], [150, 134, 112], "rgba(255,245,220,.16)");
  const sMaps = TX.makeMoonMaps(202, [206, 218, 236], [118, 134, 162], "rgba(230,240,255,.16)");
  function makeMoon(maps, radius, glowSize, glowCol) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), new THREE.MeshStandardMaterial({
      map: maps.map, bumpMap: maps.bumpMap, bumpScale: 2.2, roughness: 1, metalness: 0,
      emissive: new THREE.Color(0xffffff), emissiveMap: maps.map, emissiveIntensity: 0.62, fog: false
    }));
    g.add(m);
    const gm = new THREE.SpriteMaterial({ map: TX.makeGlowTexture(glowCol, "rgba(255,255,255,.22)"), transparent: true, opacity: 0.55, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const gl = new THREE.Sprite(gm); gl.scale.set(glowSize, glowSize, 1); g.add(gl);
    return { g, m };
  }
  const moonT = makeMoon(tMaps, 66, 430, "rgba(255,232,196,1)");
  const moonS = makeMoon(sMaps, 38, 250, "rgba(214,230,255,1)");
  group.add(moonT.g, moonS.g);

  scene.add(group);
  return { group, moonT: moonT.g, moonS: moonS.g, sunGlow };
}

function buildLights(scene) {
  const hemi = new THREE.HemisphereLight(0xa9c0ea, 0x5d4f3c, 1.02);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd7aa, 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 20; sc.far = 560;
  sun.shadow.bias = -0.00035; sun.shadow.normalBias = 0.55;
  scene.add(sun); scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0x8fb0ff, 0.5);
  fill.position.set(-SUN_DIR.x * 100, 60, -SUN_DIR.z * 100);
  scene.add(fill);
  return { hemi, sun, fill };
}

// ————————————————————————————————————————————————
// 材质集合
// ————————————————————————————————————————————————
function rbox(w, h, d, r = 0.08, seg = 3) {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.05, h / 2.05, d / 2.05));
}

// 带朝向的矩形碰撞体（民居等）：bw / bd 为半宽 / 半深（局部 x / z，已含台基外沿），rot 为 rotation.y；
// 仍保留圆半径 r 供统计与镜头兜底。player.js 对带 bw 的碰撞体按矩形推挤与遮挡。
function boxCol(x, z, w, d, rot, r, kind, pad = 0.18) {
  return { x, z, r, kind, bw: w / 2 + pad, bd: d / 2 + pad, rot };
}

function buildMaterials() {
  const stoneBig = TX.makeStoneMaps(11, [118, 124, 120]);
  const stoneDim = TX.makeStoneMaps(23, [98, 102, 100]);
  const roof = TX.makeRoofMap();
  const wood = TX.makeWoodMap(23, false);
  const woodDark = TX.makeWoodMap(29, true);
  const brick = TX.makeBrickMap();
  const plaster = TX.makePlasterMap();
  const sand = TX.makeSandMap();
  const paper = TX.makePaperMap();
  const rock = TX.makeRockMap();
  const cloth = TX.makeClothMap();
  const field = TX.makeFieldMap();
  const waterNormal = TX.makeWaterNormal();
  const glowTex = TX.makeGlowTexture("rgba(255,226,160,1)", "rgba(255,190,90,.45)");
  const glowJade = TX.makeGlowTexture("rgba(190,255,238,1)", "rgba(110,220,200,.4)");

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const M = {
    texs: { waterNormal }, glowTex, glowJade,
    stone: std({ map: stoneBig.map, bumpMap: stoneBig.bumpMap, bumpScale: 2.0, roughness: 0.9, metalness: 0.02 }),
    stoneDark: std({ map: stoneDim.map, bumpMap: stoneDim.bumpMap, bumpScale: 2.2, roughness: 0.94 }),
    rock: std({ map: rock, bumpMap: rock, bumpScale: 2.4, roughness: 0.96 }),
    roof: std({ map: roof, roughness: 0.82, metalness: 0.05, side: THREE.DoubleSide }),
    wood: std({ map: wood, bumpMap: wood, bumpScale: 1.2, roughness: 0.78 }),
    woodDark: std({ map: woodDark, bumpMap: woodDark, bumpScale: 1.3, roughness: 0.8 }),
    brick: std({ map: brick, bumpMap: brick, bumpScale: 1.5, roughness: 0.95 }),
    plaster: std({ map: plaster, roughness: 0.92 }),
    sand: std({ map: sand, roughness: 0.97 }),
    paper: std({ map: paper, roughness: 0.85, emissive: 0xffc56b, emissiveIntensity: 0.18 }),
    cloth: std({ map: cloth, roughness: 0.95, side: THREE.DoubleSide }),
    field: std({ map: field, roughness: 0.95 }),
    salt: std({ color: 0xdedacb, roughness: 0.72, metalness: 0.0, emissive: 0x2a2820, emissiveIntensity: 0.25 }),
    brine: std({ color: 0x8fb2b8, roughness: 0.25, metalness: 0.15, transparent: true, opacity: 0.85 }),
    iron: std({ color: 0x30343a, metalness: 0.75, roughness: 0.46 }),
    gold: std({ color: 0xd9a441, metalness: 0.85, roughness: 0.32, emissive: 0x4a2f0a, emissiveIntensity: 0.5 }),
    brickRed: std({ color: 0x8a3b2a, roughness: 0.8 }),
    leaf: std({ color: 0xffffff, roughness: 0.92, flatShading: true }),
    jadeBasic: new THREE.MeshBasicMaterial({ color: 0x8ff0dc, transparent: true, opacity: 0.95, fog: false }),
    jadeSoft: new THREE.MeshBasicMaterial({ color: 0x8ff0dc, transparent: true, opacity: 0.38, fog: false, depthWrite: false }),
    amberBasic: new THREE.MeshBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0.9, fog: false }),
    darkHole: std({ color: 0x0a0a0a, roughness: 1 }),
    lampBasic: new THREE.MeshBasicMaterial({ color: 0xffd27a }),
    fireBasic: new THREE.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: 0.92, fog: false }),
    lampGlow: new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    jadeGlow: new THREE.SpriteMaterial({ map: glowJade, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    fog: std({ color: 0xe8eef2, transparent: true, opacity: 0.32, depthWrite: false, roughness: 1 })
  };
  return M;
}

function inscriptionMat(tex, emissive = 0.3) {
  return new THREE.MeshStandardMaterial({
    map: tex, transparent: true, roughness: 0.42, metalness: 0.45, color: 0xffffff,
    emissive: 0xffb347, emissiveMap: tex, emissiveIntensity: emissive, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });
}

// ————————————————————————————————————————————————
// 界石（高模：三层圆角基座 + 圆角碑身 + 覆斗顶 + 刻字 + 侧编号）
// 碑面朝东（+x）：勘界者自东侧沿古河床而来
// ————————————————————————————————————————————————
const STONE_FACE = Math.PI / 2;
function buildStone(M, info, colliders, posOverride) {
  const [sx, sz] = posOverride || STONE_POS[info.num];
  const g = new THREE.Group();
  const y0 = heightAt(sx, sz);
  g.position.set(sx, y0 - 0.15, sz);
  g.rotation.y = STONE_FACE;
  // 基座三层
  const tiers = [[3.7, 0.44, 3.7, 0.26], [3.1, 0.42, 3.1, 0.68], [2.5, 0.44, 2.5, 1.08]];
  for (const [w, h, d, y] of tiers) {
    const m = new THREE.Mesh(rbox(w, h, d, 0.12, 4), M.stoneDark);
    m.position.y = y; m.castShadow = true; m.receiveShadow = true; g.add(m);
  }
  // 碑座
  const seat = new THREE.Mesh(rbox(2.0, 0.4, 1.7, 0.1, 4), M.stone);
  seat.position.y = 1.5; seat.castShadow = seat.receiveShadow = true; g.add(seat);
  // 碑身
  const BODY_H = 3.55;
  const body = new THREE.Mesh(rbox(1.34, BODY_H, 1.02, 0.17, 7), M.stone);
  body.position.y = 1.7 + BODY_H / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
  // 覆斗顶
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.0, 0.52, 4, 1), M.stoneDark);
  cap.rotation.y = Math.PI / 4; cap.scale.set(1.1, 1, 0.9);
  cap.position.y = 1.7 + BODY_H + 0.26; cap.castShadow = true; g.add(cap);
  const knob = new THREE.Mesh(rbox(0.5, 0.24, 0.42, 0.08, 3), M.stone);
  knob.position.y = 1.7 + BODY_H + 0.58; knob.castShadow = true; g.add(knob);

  // 碑面刻字
  const isNew = info.num === 14;
  const frontLines = info.num === 12 ? ["森哈大区", "第十二号"] : (isNew ? ["森哈·科拉德", "第十四号"] : ["森哈·科拉德", "第" + info.cn + "号"]);
  const fTex = TX.makeInscriptionTexture(frontLines, { w: 192, h: 768, font: 800, size: 96, color: isNew ? "#a9f0e0" : "#d8b066" });
  const fMat = inscriptionMat(fTex, isNew ? 0.42 : 0.34);
  const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 3.0), fMat);
  fPlane.position.set(0, 1.7 + BODY_H / 2 + 0.05, 0.515);
  g.add(fPlane);
  // 阴面
  if (info.num === 12) {
    const bTex = TX.makeInscriptionTexture(["肇垠元年立"], { w: 128, h: 512, font: 800, size: 82, color: "#c9a35a" });
    const bPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 2.3), inscriptionMat(bTex, 0.26));
    bPlane.position.set(0, 1.7 + BODY_H / 2, -0.515); bPlane.rotation.y = Math.PI; g.add(bPlane);
  } else if (isNew) {
    const bTex = TX.makeInscriptionTexture(["依宪补立", "肇垠三十三年"], { w: 128, h: 640, font: 800, size: 70, color: "#a9f0e0" });
    const bPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 2.5), inscriptionMat(bTex, 0.34));
    bPlane.position.set(0, 1.7 + BODY_H / 2, -0.515); bPlane.rotation.y = Math.PI; g.add(bPlane);
  }
  // 侧面编号
  const sTex = TX.makeInscriptionTexture([info.cn], { w: 128, h: 128, font: 800, size: 110, color: "#c9a35a", pad: 0.04 });
  const sPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), inscriptionMat(sTex, 0.26));
  sPlane.position.set(0.678, 1.7 + BODY_H - 0.55, 0); sPlane.rotation.y = Math.PI / 2; g.add(sPlane);

  // 碑前石香炉（补立新石未设）
  if (!isNew) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.42, 16, 1), M.stoneDark);
    bowl.position.set(0, 1.2, 1.35); bowl.castShadow = true; g.add(bowl);
    const bowlRim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 8, 20), M.stoneDark);
    bowlRim.rotation.x = Math.PI / 2; bowlRim.position.set(0, 1.42, 1.35); g.add(bowlRim);
  }
  let halo = null;
  if (isNew) {
    halo = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.06, 8, 72), M.jadeBasic);
    halo.rotation.x = Math.PI / 2; halo.position.y = 0.55; g.add(halo);
    const gl = new THREE.Sprite(M.jadeGlow); gl.scale.set(7, 7, 1); gl.position.y = 3.4; g.add(gl);
  }
  if (!posOverride || colliders) colliders.push({ x: sx, z: sz, r: 2.1, kind: "stone" });
  return { group: g, x: sx, z: sz, y: y0, face: STONE_FACE, halo };
}

// ————————————————————————————————————————————————
// R14 法定补位基槽：方座 + 榫槽 + 标桩 + 木牌（立石后隐去）
// ————————————————————————————————————————————————
function buildBackfillBase(M, colliders) {
  const [bx, bz] = R14_POS;
  const g = new THREE.Group();
  const y0 = heightAt(bx, bz);
  g.position.set(bx, y0 - 0.08, bz);
  g.rotation.y = STONE_FACE;
  const slab = new THREE.Mesh(rbox(3.0, 0.6, 3.0, 0.14, 5), M.stoneDark);
  slab.position.y = 0.28; slab.castShadow = slab.receiveShadow = true; g.add(slab);
  const slab2 = new THREE.Mesh(rbox(2.3, 0.3, 2.3, 0.1, 4), M.stone);
  slab2.position.y = 0.72; slab2.castShadow = slab2.receiveShadow = true; g.add(slab2);
  // 榫槽
  const slotRim = new THREE.Mesh(rbox(0.9, 0.1, 0.7, 0.04, 2), M.stoneDark);
  slotRim.position.y = 0.9; g.add(slotRim);
  const slotHole = new THREE.Mesh(rbox(0.64, 0.12, 0.44, 0.04, 2), M.darkHole);
  slotHole.position.y = 0.93; g.add(slotHole);
  // 四角标桩与朱绳
  const corners = [[-2.2, -2.2], [2.2, -2.2], [2.2, 2.2], [-2.2, 2.2]];
  for (const [cx, cz] of corners) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 8), M.woodDark);
    stake.position.set(cx, 0.75, cz); stake.castShadow = true; g.add(stake);
  }
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    g.add(rope(new THREE.Vector3(a[0], 1.38, a[1]), new THREE.Vector3(b[0], 1.38, b[1]), 0.025, M.brickRed));
  }
  // 木牌
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.9, 10), M.woodDark);
  post.position.set(2.9, 0.95, -1.5); post.castShadow = true; g.add(post);
  const board = new THREE.Mesh(rbox(0.78, 1.7, 0.1, 0.04, 2), M.woodDark);
  board.position.set(2.9, 1.55, -1.5); board.castShadow = true; g.add(board);
  const tb = TX.makeInscriptionTexture(["第十四号", "法定补位", "依 CON-C-02"], { w: 128, h: 256, font: 800, size: 44, color: "#e2b866", pad: 0.06 });
  const tp = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.42), inscriptionMat(tb, 0.34));
  tp.position.set(2.9, 1.55, -1.444); g.add(tp);
  const tp2 = tp.clone(); tp2.rotation.y = Math.PI; tp2.position.z = -1.556; g.add(tp2);
  // 淡玉色光晕（标示法定位）
  const halo = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.05, 8, 72), M.jadeSoft);
  halo.rotation.x = Math.PI / 2; halo.position.y = 0.35; g.add(halo);
  colliders.push({ x: bx, z: bz, r: 2.25, kind: "base" });
  return { group: g, x: bx, z: bz, y: y0, halo };
}

// ————————————————————————————————————————————————
// 坍岸残基：无铭碎石与标识木牌（不可据以定旧位）
// ————————————————————————————————————————————————
function buildRemnant(M, colliders) {
  const [bx, bz] = REMNANT_POS;
  const g = new THREE.Group();
  const y0 = heightAt(bx, bz);
  g.position.set(bx, y0 - 0.1, bz);
  const slab = new THREE.Mesh(rbox(2.6, 0.34, 2.2, 0.12, 4), M.stoneDark);
  slab.position.y = 0.1; slab.rotation.y = 0.22; slab.receiveShadow = slab.castShadow = true; g.add(slab);
  const fr = [
    { p: [1.0, 0.2, 0.5], r: [0.2, 0.7, 0.1], s: [0.9, 0.32, 0.6] },
    { p: [-0.8, 0.16, 0.9], r: [-0.16, 1.9, 0.3], s: [0.7, 0.28, 0.5] },
    { p: [0.3, 0.14, -0.6], r: [0.12, 2.6, -0.2], s: [0.62, 0.26, 0.46] },
    { p: [-0.4, 0.2, 0.1], r: [0.05, 0.3, 0.04], s: [0.8, 0.3, 0.5] }
  ];
  for (const f of fr) {
    const m = new THREE.Mesh(rbox(f.s[0], f.s[1], f.s[2], 0.07, 3), M.stone);
    m.position.set(f.p[0], f.p[1], f.p[2]); m.rotation.set(f.r[0], f.r[1], f.r[2]);
    m.castShadow = m.receiveShadow = true; g.add(m);
  }
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.8, 10), M.woodDark);
  post.position.set(-1.9, 0.9, 1.3); post.castShadow = true; g.add(post);
  const board = new THREE.Mesh(rbox(0.74, 1.5, 0.1, 0.04, 2), M.woodDark);
  board.position.set(-1.9, 1.45, 1.3); board.castShadow = true; g.add(board);
  const tb = TX.makeInscriptionTexture(["坍岸残基", "无铭无载"], { w: 112, h: 224, font: 800, size: 54, color: "#d9b98a", pad: 0.06 });
  const tp = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.24), inscriptionMat(tb, 0.28));
  tp.position.set(-1.9, 1.45, 1.355); g.add(tp);
  const tp2 = tp.clone(); tp2.rotation.y = Math.PI; tp2.position.z = 1.245; g.add(tp2);
  colliders.push({ x: bx, z: bz, r: 1.9, kind: "remnant" });
  return { group: g, x: bx, z: bz, y: y0 };
}

// ————————————————————————————————————————————————
// 志载旧位标牌：C14（科拉德志说 · 北堤）/ S14（森哈志说 · 南堤）
// ————————————————————————————————————————————————
function buildClaimMarker(M, spot, key, colliders) {
  const g = new THREE.Group();
  const y0 = heightAt(spot.x, spot.z);
  g.position.set(spot.x, y0 - 0.05, spot.z);
  const isC = key === "C14";
  // 矮石标
  const base = new THREE.Mesh(rbox(1.3, 0.26, 1.1, 0.07, 2), M.stoneDark);
  base.position.y = 0.12; base.castShadow = base.receiveShadow = true; g.add(base);
  const st = new THREE.Mesh(rbox(0.72, 1.25, 0.3, 0.08, 3), M.stone);
  st.position.y = 0.85; st.rotation.y = STONE_FACE - Math.PI / 2; st.castShadow = true; g.add(st);
  // 木牌（朝东）
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.0, 10), M.woodDark);
  post.position.set(1.25, 1.0, 0.7); post.castShadow = true; g.add(post);
  const board = new THREE.Mesh(rbox(0.8, 1.75, 0.1, 0.04, 2), M.woodDark);
  board.position.set(1.25, 1.65, 0.7); board.castShadow = true; g.add(board);
  const lines = isC ? ["科拉德志", "载旧位", "C14 · 北堤"] : ["森哈志", "载旧位", "S14 · 南堤"];
  const tb = TX.makeInscriptionTexture(lines, { w: 128, h: 256, font: 800, size: 46, color: isC ? "#d8a07a" : "#8fd8c8", pad: 0.06 });
  const tp = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.46), inscriptionMat(tb, 0.34));
  tp.position.set(1.25, 1.65, 0.756); g.add(tp);
  const tp2 = tp.clone(); tp2.rotation.y = Math.PI; tp2.position.z = 0.644; g.add(tp2);
  // 立牌光点
  const glow = new THREE.Sprite(isC ? M.lampGlow : M.jadeGlow);
  glow.scale.set(2.2, 2.2, 1); glow.position.set(1.25, 2.65, 0.7); g.add(glow);
  // 两志旧位之间（C14—S14 3.748 公里）的虚线不可直连，仅各立一牌
  colliders.push({ x: spot.x + 0.4, z: spot.z + 0.2, r: 1.1, kind: "marker" });
  return { group: g, x: spot.x, z: spot.z, y: y0 };
}

// ————————————————————————————————————————————————
// 连线重勘标记：T13—T15 连线 + R14 中分环（初始隐藏）
// ————————————————————————————————————————————————
function buildSurvey(M) {
  const g = new THREE.Group();
  g.visible = false;
  const a = STONE_POS[13], b = STONE_POS[15];
  const ax = a[0], az = a[1], bx = b[0], bz = b[1];
  const N = 34, pts = [];
  for (let i = 0; i <= N; i++) { const t = i / N, x = lerp(ax, bx, t), z = lerp(az, bz, t); pts.push(new THREE.Vector3(x, heightAt(x, z) + 0.55, z)); }
  const lineMat = M.jadeBasic;
  for (let i = 0; i < N; i++) {
    const p = pts[i], q = pts[i + 1], d = p.distanceTo(q);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, d, 6, 1), lineMat);
    seg.position.copy(p).lerp(q, 0.5);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
    g.add(seg);
    if (i % 3 === 0) {
      const dot = new THREE.Sprite(M.jadeGlow); dot.scale.set(2.0, 2.0, 1); dot.position.copy(p).add(new THREE.Vector3(0, 0.35, 0)); g.add(dot);
    }
  }
  // 中分环（R14）
  const mx = R14_POS[0], mz = R14_POS[1], my = heightAt(mx, mz);
  const mid = new THREE.Group(); mid.position.set(mx, my, mz); g.add(mid);
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.13, 10, 84), lineMat); r1.rotation.x = Math.PI / 2; r1.position.y = 0.55; mid.add(r1);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.1, 10, 64), lineMat); r2.rotation.x = Math.PI / 2; r2.position.y = 0.55; mid.add(r2);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 12, 10, 1), M.jadeSoft); beam.position.y = 6.4; mid.add(beam);
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 1), M.jadeBasic); orb.position.y = 12.6; mid.add(orb);
  const halo = new THREE.Sprite(M.jadeGlow); halo.scale.set(9, 9, 1); halo.position.y = 12.6; mid.add(halo);
  // 垂直连线的中分刻线
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
  {
    const cx = lerp(ax, bx, 0.5), cz = lerp(az, bz, 0.5), cy = heightAt(cx, cz) + 0.55;
    const tick = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.0, 6, 1), lineMat);
    tick.position.set(cx, cy, cz);
    tick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz));
    g.add(tick);
  }
  // 端点小环（标示两邻石）
  for (const p of [a, b]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.07, 8, 48), M.jadeSoft);
    ring.rotation.x = Math.PI / 2; ring.position.set(p[0], heightAt(p[0], p[1]) + 0.6, p[1]); g.add(ring);
  }
  return { group: g, mid, orb, midPos: new THREE.Vector3(mx, my, mz) };
}

// ————————————————————————————————————————————————
// 残篇卷轴（8 处）
// ————————————————————————————————————————————————
function buildShards(M, scene) {
  const list = [];
  for (const s of SHARDS) {
    const p = WORLD_META.shardPositions[s.key];
    const x = p[0], z = p[1];
    const b = bridgeAt(x, z);
    const baseY = b ? DECK_Y : heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, baseY + 1.35, z);
    const roll = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.05, 20, 1), M.paper);
    paper.rotation.z = Math.PI / 2; paper.castShadow = true; roll.add(paper);
    const paper2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 14, 1), M.paper);
    paper2.rotation.z = Math.PI / 2; paper2.position.set(0, 0.16, 0.06); roll.add(paper2);
    for (const sx of [-0.56, 0.56]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.3, 12, 1), M.woodDark);
      rod.rotation.z = Math.PI / 2; rod.position.x = sx; roll.add(rod);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), M.gold);
      knob.position.x = sx + Math.sign(sx) * 0.62; roll.add(knob);
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.035, 8, 24), M.gold);
    band.rotation.y = Math.PI / 2; roll.add(band);
    g.add(roll);
    const glow = new THREE.Sprite(M.lampGlow); glow.scale.set(3.0, 3.0, 1); g.add(glow);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(1.3, 28), new THREE.MeshBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.rotation.x = -Math.PI / 2; halo.position.set(x, baseY + 0.14, z); halo.renderOrder = 2;
    scene.add(halo);
    list.push({ key: s.key, group: g, roll, glow, halo, x, z, baseY, taken: false, phase: list.length * 1.7 });
  }
  return list;
}

// —— 绳索 ——
function rope(a, b, r, mat) {
  const d = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 8, 1), mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

// ————————————————————————————————————————————————
// Part C：丰水渠（水面、岸桩、十二闸桥、水轮、漕船）与森哈城
// ————————————————————————————————————————————————
function rotX(dx, dz) { return Math.atan2(-dz, dx); }
function safeMat(mats, obj) {
  // 让共享材质不因单个 mesh 的重复贴图需求被改动：obj 为 { mapKey, repeat }
  return mats;
}
function meshAdd(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = shadow; m.receiveShadow = shadow;
  parent.add(m);
  return m;
}

function buildCanal(M, scene, colliders, updaters, waterMats) {
  const g = new THREE.Group(); g.name = "canal"; scene.add(g);
  const waterMat = makeWaterMat(M.texs, 0x2c6572, 0.9, [2.4, 40], 0.7);
  waterMats.push(waterMat);
  const w = new THREE.Mesh(ribbonGeo(CANAL, 6.35, CANAL_Y, 30, 0.02), waterMat);
  w.receiveShadow = true; w.renderOrder = 1; g.add(w);

  // —— 渠首引水口（维洛尔河左岸，渠首 (82,8)）与尾水节制端 ——
  const head = polyPointAt(CANAL, 2.5), tail = polyPointAt(CANAL, CANAL_LEN - 2.5);
  function sluice(p, label) {
    const s = new THREE.Group();
    s.position.set(p.x, 0, p.z); s.rotation.y = Math.atan2(p.tx, p.tz);
    // 石砌闸口：顺渠方向（局部 Z 为下游）两侧墙
    for (const sx of [-6.9, 6.9]) {
      meshAdd(s, rbox(1.5, 5.0, 3.4, 0.1, 3), M.stoneDark, sx, 1.0, 0);
      meshAdd(s, rbox(1.9, 0.5, 3.8, 0.08, 2), M.stone, sx, 3.55, 0);
    }
    meshAdd(s, rbox(15.2, 0.65, 1.5, 0.1, 3), M.stone, 0, 4.15, 0);
    const gate = meshAdd(s, rbox(12.4, 4.3, 0.3, 0.06, 2), M.woodDark, 0, 1.6, 0.1);
    for (let i = 0; i < 3; i++) meshAdd(s, rbox(12.5, 0.16, 0.36, 0.04, 2), M.iron, 0, 0.3 + i * 1.3, 0.1);
    // 闸名石碣（立在南岸）
    const [wx, wz] = [p.x + 8.6 * p.tz, p.z - 8.6 * p.tx];
    const gy = heightAt(wx, wz);
    const st = new THREE.Group(); st.position.set(8.6, gy, 0.3);
    meshAdd(st, rbox(1.5, 0.3, 1.2, 0.08, 2), M.stoneDark, 0, 0.15, 0);
    meshAdd(st, rbox(0.86, 1.9, 0.34, 0.08, 3), M.stone, 0, 1.2, 0);
    const tex = TX.makeInscriptionTexture([label], { w: 112, h: 384, font: 800, size: 74, color: "#d8b066", pad: 0.06 });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.62), inscriptionMat(tex, 0.3));
    pl.position.set(0, 1.22, 0.18); st.add(pl);
    const pl2 = pl.clone(); pl2.rotation.y = Math.PI; pl2.position.z = -0.18; st.add(pl2);
    s.add(st);
    colliders.push({ x: wx, z: wz, r: 1.2, kind: "stone" });
    g.add(s);
    return s;
  }
  sluice(head, "丰水渠首");
  sluice(tail, "尾水总闸");

  // —— 渠岸石桩（实例化）与渠岸夯土堤饰条 ——
  {
    const step = 8, n = Math.floor(CANAL_LEN / step);
    const geo = rbox(0.42, 1.0, 0.42, 0.08, 2);
    const inst = new THREE.InstancedMesh(geo, M.stoneDark, n * 2);
    const dummy = new THREE.Object3D(); let k = 0;
    for (let i = 0; i <= n; i++) {
      const s = Math.min(CANAL_LEN - 0.1, i * step + 4);
      const p = polyPointAt(CANAL, s), nx = -p.tz, nz = p.tx;
      for (const side of [-1, 1]) {
        const x = p.x + nx * side * 7.25, z = p.z + nz * side * 7.25;
        dummy.position.set(x, heightAt(x, z) + 0.32, z);
        dummy.rotation.y = Math.atan2(p.tx, p.tz) + (hash2i(i, side + 5) - 0.5) * 0.2;
        dummy.scale.set(1, 0.85 + hash2i(i * 3, side + 9) * 0.3, 1);
        dummy.updateMatrix(); inst.setMatrixAt(k++, dummy.matrix);
      }
    }
    inst.count = k; inst.castShadow = true; inst.receiveShadow = true; g.add(inst);
  }

  // —— 十二闸桥 ——
  const postGeo = rbox(0.2, 1.18, 0.2, 0.04, 2);
  const postDummy = new THREE.Object3D();
  let postTotal = 0;
  for (const b of BRIDGES) {
    // 桥面主梁与铺板
    const bg = new THREE.Group();
    bg.position.set(b.x, 0, b.z); bg.rotation.y = bridgeRotY(b);
    const deckTop = DECK_Y;
    meshAdd(bg, rbox(21.0, 0.3, 5.2, 0.07, 3), M.stone, 0, deckTop - 0.15, 0);
    // 木铺板（两端引桥段为木板）
    for (const sx of [-8.4, 8.4]) {
      meshAdd(bg, rbox(3.5, 0.1, 4.9, 0.03, 2), M.wood, sx, deckTop + 0.045, 0);
      for (let i = -1; i <= 1; i++) meshAdd(bg, rbox(0.16, 0.12, 5.0, 0.03, 2), M.woodDark, sx + i * 1.15, deckTop + 0.095, 0);
    }
    // 边梁
    for (const sz of [-2.48, 2.48]) meshAdd(bg, rbox(20.6, 0.36, 0.34, 0.06, 2), M.stoneDark, 0, deckTop - 0.34, sz);
    // 桥墩二座（入水）与分水尖
    for (const sx of [-5.7, 5.7]) {
      meshAdd(bg, rbox(1.5, 4.3, 4.5, 0.12, 3), M.stoneDark, sx, CANAL_BED + 2.15, 0);
      meshAdd(bg, rbox(1.8, 0.42, 4.9, 0.08, 2), M.stone, sx, 1.55, 0);
      for (const sz of [-2.35, 2.35]) {
        const cut = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 4.3, 4, 1), M.stone);
        cut.rotation.y = Math.PI / 4; cut.scale.set(1, 1, 0.9);
        cut.position.set(sx, CANAL_BED + 2.15, sz); cut.castShadow = true; bg.add(cut);
      }
    }
    // 栏杆立柱（实例化，每个桥单独收集后并入总 InstancedMesh 较繁；改用普通 mesh 共享几何）
    for (const sz of [-2.32, 2.32]) {
      for (let i = 0; i <= 11; i++) {
        const lx = -10.2 + i * 1.855;
        const p = meshAdd(bg, postGeo, M.woodDark, lx, deckTop + 0.59, sz);
        p.receiveShadow = false;
        if (i === 0 || i === 11) { const cap = meshAdd(bg, new THREE.SphereGeometry(0.15, 10, 8), M.gold, lx, deckTop + 1.26, sz); cap.receiveShadow = false; }
      }
      meshAdd(bg, rbox(20.8, 0.12, 0.14, 0.04, 2), M.woodDark, 0, deckTop + 1.02, sz);
      meshAdd(bg, rbox(20.8, 0.1, 0.12, 0.03, 2), M.wood, 0, deckTop + 0.56, sz);
    }
    // 闸槽与闸板（下游侧，局部 +Z）
    const gz = 3.55;
    for (const sx of [-6.75, 6.75]) {
      meshAdd(bg, rbox(0.62, 7.5, 0.95, 0.06, 2), M.stoneDark, sx, 1.25, gz);
      meshAdd(bg, rbox(0.9, 0.36, 1.25, 0.06, 2), M.stone, sx, 5.18, gz);
      // 槽内铁导条
      meshAdd(bg, rbox(0.12, 4.4, 0.2, 0.03, 2), M.iron, sx - Math.sign(sx) * 0.34, 1.7, gz);
    }
    meshAdd(bg, rbox(14.4, 0.62, 0.86, 0.08, 3), M.stoneDark, 0, 5.38, gz);
    meshAdd(bg, rbox(14.9, 0.22, 1.1, 0.05, 2), M.woodDark, 0, 5.86, gz);
    // 闸板（半启）
    meshAdd(bg, rbox(12.6, 4.2, 0.26, 0.05, 2), M.wood, 0, 2.25, gz);
    for (const x of [-5.2, -3.1, -1.0, 1.1, 3.2, 5.3]) meshAdd(bg, rbox(0.14, 4.2, 0.34, 0.03, 1), M.woodDark, x, 2.25, gz);
    for (const y of [0.55, 1.9, 3.25]) meshAdd(bg, rbox(12.66, 0.16, 0.36, 0.04, 2), M.iron, 0, y, gz);
    for (const sx of [-2.0, 2.0]) meshAdd(bg, new THREE.CylinderGeometry(0.09, 0.09, 4.4, 8), M.iron, sx, 2.5, gz, 0, 0, 0);
    // 绞盘二具（每具四人一牛）
    for (const sx of [-2.7, 2.7]) {
      const cap = new THREE.Group(); cap.position.set(sx, deckTop, 1.45); bg.add(cap);
      meshAdd(cap, new THREE.CylinderGeometry(0.62, 0.72, 0.28, 14), M.stoneDark, 0, 0.14, 0);
      meshAdd(cap, new THREE.CylinderGeometry(0.32, 0.36, 1.25, 12), M.woodDark, 0, 0.8, 0);
      for (const y of [0.35, 1.2]) meshAdd(cap, new THREE.TorusGeometry(0.36, 0.045, 6, 18), M.iron, 0, y, 0, Math.PI / 2, 0, 0);
      // 十字推杆（水平四臂）
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.4;
        const arm = meshAdd(cap, new THREE.CylinderGeometry(0.055, 0.055, 2.1, 8), M.wood, Math.cos(a) * 0.85, 1.42, Math.sin(a) * 0.85, 0, -a, Math.PI / 2);
      }
      meshAdd(cap, new THREE.SphereGeometry(0.16, 10, 8), M.iron, 0, 1.45, 0);
      // 绞索：由绞盘牵至闸板顶
      bg.add(rope(new THREE.Vector3(sx, deckTop + 1.35, 1.45), new THREE.Vector3(sx * 0.72, 4.55, gz), 0.035, M.belt || M.woodDark));
    }
    // 桥名石碣（下游岸上）
    {
      const lx = 11.8, lz = 1.0;
      const wx = b.x + lx * b.tz + lz * b.tx, wz = b.z - lx * b.tx + lz * b.tz;
      const gy = heightAt(wx, wz);
      const st = new THREE.Group(); st.position.set(lx, gy, lz); bg.add(st);
      meshAdd(st, rbox(1.35, 0.28, 1.15, 0.07, 2), M.stoneDark, 0, 0.14, 0);
      meshAdd(st, rbox(0.8, 1.7, 0.32, 0.08, 3), M.stone, 0, 1.1, 0);
      const label = "第" + cnNum(b.idx) + "闸";
      const tex = TX.makeInscriptionTexture([label], { w: 112, h: 320, font: 800, size: 78, color: "#d8b066", pad: 0.06 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 1.4), inscriptionMat(tex, 0.3));
      pl.position.set(0, 1.14, 0.17); st.add(pl);
      const pl2 = pl.clone(); pl2.rotation.y = Math.PI; pl2.position.z = -0.17; st.add(pl2);
      // 指向桥位的视线朝向：碑面朝上游偏渠心，这里让它面向来路（局部 -X）
      st.rotation.y = Math.PI / 2;
      colliders.push({ x: wx, z: wz, r: 1.15, kind: "stone" });
    }
    // 桥栏碰撞：顺桥两条矩形（局部 z=±2.42，半长 10.25、半厚 0.1）；栏杆仅高 1.2 m，不参与镜头遮挡
    {
      const railRot = bridgeRotY(b);
      for (const sz of [-2.42, 2.42]) {
        const [rx, rz] = bridgeLocal(b, 0, sz);
        const rc = boxCol(rx, rz, 20.5, 0.2, railRot, 0.6, "rail", 0);
        rc.noCam = true;
        colliders.push(rc);
      }
      // 绞盘二具（桥面局部 (±2.7, 1.45)）：底座半径 0.72，推杆在外；按圆阻挡，不参与镜头遮挡
      for (const sx of [-2.7, 2.7]) {
        const [wx2, wz2] = bridgeLocal(b, sx, 1.45);
        colliders.push({ x: wx2, z: wz2, r: 0.86, kind: "winch", noCam: true });
      }
    }
    g.add(bg);
  }

  // —— 渠首水轮二具（径 11 公尺，缩尺后轮径 2.7 m；直轴带磨盘）——
  {
    const p = polyPointAt(CANAL, 17);
    const nx = -p.tz, nz = p.tx;
    for (const side of [-1, 1]) {
      const wx = p.x + nx * side * 3.1, wz = p.z + nz * side * 3.1;
      const wg = new THREE.Group();
      wg.position.set(wx, 1.15, wz);
      wg.rotation.y = Math.atan2(nx, nz); // 轮轴（局部 Z）沿渠法线
      const R = 2.7;
      // 轮缘双环 + 内环
      const rimA = new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 10, 40), M.woodDark); rimA.position.z = 0.52; wg.add(rimA);
      const rimB = rimA.clone(); rimB.position.z = -0.52; wg.add(rimB);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(R * 0.62, 0.1, 8, 32), M.wood); inner.position.z = 0.25; wg.add(inner);
      const inner2 = inner.clone(); inner2.position.z = -0.25; wg.add(inner2);
      // 轮辐 12 根
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        for (const zz of [-0.52, 0.52]) {
          const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, R * 0.92, 8), M.woodDark);
          sp.position.set(Math.cos(a) * R * 0.48, Math.sin(a) * R * 0.48, zz);
          sp.rotation.z = a + Math.PI / 2; sp.castShadow = true; wg.add(sp);
        }
      }
      // 桨叶 18 片
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * Math.PI * 2;
        const blade = new THREE.Mesh(rbox(0.78, 0.1, 1.42, 0.03, 2), M.wood);
        blade.position.set(Math.cos(a) * (R + 0.08), Math.sin(a) * (R + 0.08), 0);
        blade.rotation.z = a; blade.castShadow = true; wg.add(blade);
      }
      // 轴与轴承支架
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 3.2, 12), M.iron);
      axle.rotation.x = Math.PI / 2; wg.add(axle);
      for (const zz of [-1.35, 1.35]) {
        const bear = new THREE.Mesh(rbox(0.5, 1.1, 0.5, 0.08, 2), M.stoneDark);
        bear.position.set(0, -0.5, zz); bear.castShadow = true; wg.add(bear);
      }
      g.add(wg);
      // 轴承座立柱与磨坊小棚（岸侧）
      const bankX = p.x + nx * side * 8.2, bankZ = p.z + nz * side * 8.2;
      const by = heightAt(bankX, bankZ);
      const hutRot = Math.atan2(p.tx, p.tz);
      const hut = new THREE.Group(); hut.position.set(bankX, by, bankZ); hut.rotation.y = hutRot;
      meshAdd(hut, rbox(4.2, 0.35, 5.4, 0.07, 2), M.stoneDark, 0, 0.17, 0);
      for (const sx of [-1.8, 1.8]) for (const sz of [-2.3, 2.3]) meshAdd(hut, rbox(0.26, 2.9, 0.26, 0.05, 2), M.woodDark, sx, 1.75, sz);
      const roof = new THREE.Mesh(hipRoof(4.2, 5.4, 1.5, 0.45, M.roof), M.roof);
      roof.position.y = 3.2; roof.castShadow = true; hut.add(roof);
      // 磨盘
      meshAdd(hut, new THREE.CylinderGeometry(0.85, 0.9, 0.28, 20), M.stone, -0.2, 1.0, 0.7);
      meshAdd(hut, new THREE.CylinderGeometry(0.82, 0.82, 0.26, 20), M.stoneDark, -0.2, 1.28, 0.7);
      meshAdd(hut, new THREE.CylinderGeometry(0.3, 0.34, 0.5, 14), M.woodDark, -0.2, 0.72, 0.7);
      g.add(hut);
      colliders.push(boxCol(bankX, bankZ, 4.2, 5.4, hutRot, 2.6, "hut"));
      updaters.push((dt) => { wg.rotation.z -= dt * 0.85 * (side > 0 ? 1 : 0.92); });
    }
    // 闸首告示碑
    {
      const sx0 = p.x - p.tz * 8.3, sz0 = p.z + p.tx * 8.3;
      const gy = heightAt(sx0, sz0);
      const st = new THREE.Group(); st.position.set(sx0, gy, sz0); st.rotation.y = Math.atan2(p.tx, p.tz) + Math.PI / 2;
      meshAdd(st, rbox(1.5, 0.3, 1.1, 0.07, 2), M.stoneDark, 0, 0.15, 0);
      meshAdd(st, rbox(0.9, 1.95, 0.34, 0.08, 3), M.stone, 0, 1.22, 0);
      const tex = TX.makeInscriptionTexture(["丰水渠首", "水轮二具"], { w: 140, h: 300, font: 800, size: 66, color: "#d8b066", pad: 0.06 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 1.62), inscriptionMat(tex, 0.3));
      pl.position.set(0, 1.24, 0.18); st.add(pl);
      const pl2 = pl.clone(); pl2.rotation.y = Math.PI; pl2.position.z = -0.18; st.add(pl2);
      g.add(st);
      colliders.push({ x: sx0, z: sz0, r: 1.1, kind: "stone" });
    }
  }

  // —— 漕船（标准载量二百斗，约 2 千公斤）——
  function buildBoat(scale = 1, canopy = true) {
    const bg = new THREE.Group();
    const hull = new THREE.Mesh(rbox(1.85, 0.72, 5.0, 0.3, 6), M.woodDark);
    hull.scale.set(1, 1, 1); hull.castShadow = true; bg.add(hull);
    const rim = new THREE.Mesh(rbox(1.98, 0.16, 4.5, 0.07, 3), M.wood); rim.position.y = 0.3; rim.castShadow = true; bg.add(rim);
    const deck = new THREE.Mesh(rbox(1.55, 0.08, 3.9, 0.04, 2), M.wood); deck.position.y = 0.33; bg.add(deck);
    // 船首尾翘起
    const bow = new THREE.Mesh(rbox(1.35, 0.5, 1.2, 0.22, 4), M.woodDark); bow.position.set(0, 0.32, 2.55); bow.rotation.x = -0.32; bow.castShadow = true; bg.add(bow);
    const stern = new THREE.Mesh(rbox(1.5, 0.5, 1.0, 0.2, 4), M.woodDark); stern.position.set(0, 0.3, -2.5); stern.rotation.x = 0.22; bg.add(stern);
    if (canopy) {
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 2.2, 18, 1, true, Math.PI / 2, Math.PI), M.cloth);
      arch.rotation.x = Math.PI / 2; arch.position.set(0, 0.42, -0.35); arch.castShadow = true; bg.add(arch);
      for (const z of [-1.45, 0.75]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.83, 0.045, 6, 18, Math.PI), M.woodDark);
        hoop.position.set(0, 0.42, z); hoop.castShadow = true; bg.add(hoop);
      }
    }
    // 桅杆与橹
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.8, 10), M.woodDark);
    mast.position.set(0, 1.7, 1.55); mast.castShadow = true; bg.add(mast);
    const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 3.4, 8), M.wood);
    oar.position.set(1.05, 0.5, -1.4); oar.rotation.x = 1.12; oar.rotation.z = -0.16; bg.add(oar);
    bg.scale.setScalar(scale);
    return bg;
  }
  {
    const stations = [
      { s: CANAL_LEN * 0.27, side: 1 }, { s: CANAL_LEN * 0.56, side: -1 }, { s: CANAL_LEN * 0.82, side: 1 }
    ];
    for (const stn of stations) {
      const p = polyPointAt(CANAL, stn.s), nx = -p.tz, nz = p.tx;
      const boat = buildBoat(1, true);
      const bx = p.x + nx * stn.side * 2.1, bz = p.z + nz * stn.side * 2.1;
      boat.position.set(bx, CANAL_Y + 0.12, bz);
      boat.rotation.y = Math.atan2(p.tx, p.tz) + (stn.side > 0 ? 0.04 : -0.05);
      g.add(boat);
      const baseY = boat.position.y, ph = stn.s * 0.13;
      updaters.push((dt, t) => { boat.position.y = baseY + Math.sin(t * 1.25 + ph) * 0.035; boat.rotation.z = Math.sin(t * 0.9 + ph) * 0.025; });
    }
  }
  return g;
}

function cnNum(n) {
  const d = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
  return d[n] || String(n);
}

// —— 四坡屋顶参数（矩形四坡；正脊沿长轴，h 为脊高，檐口 y=0）——
// 反宇（近脊陡、近檐缓的凹曲面）+ 翼角起翘（lift）+ 檐角外翘（flare）
function hipShape(w, d, h, overhang, opts = {}) {
  const alongX = w >= d;
  const A = (alongX ? w : d) / 2 + overhang, B = (alongX ? d : w) / 2 + overhang; // A 沿脊半长，B 半深
  const ridgeHalf = Math.max(0.02, A - B);
  const lift = opts.lift !== undefined ? opts.lift : Math.min(0.36, B * 0.44);
  const flare = opts.flare !== undefined ? opts.flare : Math.min(0.22, B * 0.26);
  return { alongX, A, B, ridgeHalf, lift, flare, Q: 1.42, h };
}
// 屋顶面上一点：face 0 前(+z) / 1 后(-z) / 2 右(+x) / 3 左(-x)；s∈[-1,1]，t∈[0,1]（0 脊 → 1 檐）
function hipPoint(sh, face, s, t) {
  const { A, B, ridgeHalf, lift, flare, Q, h } = sh;
  const c = Math.pow(Math.abs(s) * t, 2.4);
  const y = h * Math.pow(1 - t, Q) + lift * c;
  let x, z;
  if (face <= 1) {
    const sz = face === 0 ? 1 : -1;
    const x0 = s * A, xr = clamp(x0, -ridgeHalf, ridgeHalf);
    x = xr + t * (x0 - xr) + s * flare * c;
    z = sz * (t * B + flare * 0.78 * c);
  } else {
    const sx = face === 2 ? 1 : -1;
    z = s * (t * B + flare * 0.78 * c);
    x = sx * (ridgeHalf + t * (A - ridgeHalf) + flare * c);
  }
  return [x, y, z];
}
function hipRoof(w, d, h, overhang, mat, opts = {}) {
  const sh = hipShape(w, d, h, overhang, opts);
  const pos = [], uv = [], idx = [];
  const P = (x, y, z, u, v) => { pos.push(x, y, z); uv.push(u, v); return pos.length / 3 - 1; };
  const addFace = (face, NU, NT, uvFn, flip) => {
    const base = pos.length / 3;
    for (let j = 0; j <= NT; j++) for (let i = 0; i <= NU; i++) {
      const s = -1 + (2 * i) / NU, t = j / NT;
      const p = hipPoint(sh, face, s, t), q = uvFn(s, t);
      P(p[0], p[1], p[2], q[0], q[1]);
    }
    const at = (i, j) => base + j * (NU + 1) + i;
    for (let j = 0; j < NT; j++) for (let i = 0; i < NU; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), e = at(i, j + 1);
      if (!flip) idx.push(a, e, c, a, c, b); else idx.push(a, b, c, a, c, e);
    }
  };
  // 前后坡：u 沿 x；前坡 v 檐 0 → 脊 0.5，后坡 v 檐 1 → 脊 0.5
  addFace(0, 10, 4, (s, t) => [(s + 1) / 2, 0.5 * (1 - t)], false);
  addFace(1, 10, 4, (s, t) => [(s + 1) / 2, 0.5 + 0.5 * t], true);
  // 左右山坡：u 脊 → 檐；v 沿 z
  addFace(2, 6, 4, (s, t) => [0.75 + 0.25 * t, (s + 1) / 2], true);
  addFace(3, 6, 4, (s, t) => [0.25 * (1 - t), (s + 1) / 2], false);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (!sh.alongX) g.rotateY(Math.PI / 2);
  g.computeBoundingSphere();
  return g;
}
// 戗脊（垂脊）路径：自正脊端至檐角，与 hipRoof 同参数（含起翘、外翘），返回世界局部坐标折线
function hipRidgePaths(w, d, h, overhang, opts = {}, n = 7) {
  const sh = hipShape(w, d, h, overhang, opts);
  const paths = [];
  for (const face of [0, 1]) for (const s of [-1, 1]) {
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const p = hipPoint(sh, face, s, k / n);
      pts.push(new THREE.Vector3(sh.alongX ? p[0] : p[2], p[1], sh.alongX ? p[2] : -p[0]));
    }
    paths.push(pts);
  }
  return { paths, sh };
}

// 合并同材质小件：parts = [geo, x, y, z, rx?, ry?, rz?]（geo 直接消耗，调用方无需复用），返回单个 BufferGeometry
function mergeParts(parts) {
  const geos = parts.map((p) => {
    const geo = p[0];
    if (p[4] || p[5] || p[6]) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(p[4] || 0, p[5] || 0, p[6] || 0)));
    geo.translate(p[1] || 0, p[2] || 0, p[3] || 0);
    return geo;
  });
  const out = mergeGeometries(geos, false);
  for (const geo of geos) geo.dispose();
  return out;
}
// 墙顶挑檐木（斗拱式样托木）：沿一面墙等距排开，返回 [x, z, ry] 列表
function eaveBrackets(arr, w, d, top, nx, nz) {
  for (const sz of [-1, 1]) for (let i = 0; i < nx; i++) {
    const x = nx === 1 ? 0 : -w / 2 + 0.3 + ((w - 0.6) * i) / (nx - 1);
    arr.push([new THREE.BoxGeometry(0.15, 0.2, 0.26), x, top - 0.25, sz * (d / 2 + 0.12)]);
    arr.push([new THREE.BoxGeometry(0.3, 0.09, 0.34), x, top - 0.125, sz * (d / 2 + 0.16)]);
  }
  for (const sx of [-1, 1]) for (let i = 0; i < nz; i++) {
    const z = nz === 1 ? 0 : -d / 2 + 0.3 + ((d - 0.6) * i) / (nz - 1);
    arr.push([new THREE.BoxGeometry(0.26, 0.2, 0.15), sx * (w / 2 + 0.12), top - 0.25, z]);
    arr.push([new THREE.BoxGeometry(0.34, 0.09, 0.3), sx * (w / 2 + 0.16), top - 0.125, z]);
  }
}

function buildHouse(M, w, d, wallH, wallMat = M.plaster, opts = {}) {
  const g = new THREE.Group();
  const ph = 0.42;
  const dark = [], wood = [], stone = [], gold = [], ridges = []; // 合并件桶（暗窗洞 / 木构 / 石作 / 铜金饰 / 屋顶戗脊）
  const bx = (arr, bw, bh, bd, x, y, z, rx = 0, ry = 0, rz = 0) => arr.push([new THREE.BoxGeometry(bw, bh, bd), x, y, z, rx, ry, rz]);
  // 石基（台基 + 阶条石压顶）
  meshAdd(g, rbox(w + 0.36, ph, d + 0.36, 0.08, 3), M.stoneDark, 0, ph / 2, 0);
  meshAdd(g, rbox(w + 0.1, 0.1, d + 0.1, 0.03, 2), M.stone, 0, ph + 0.03, 0);
  // 墙身
  meshAdd(g, rbox(w, wallH, d, 0.06, 3), wallMat, 0, ph + wallH / 2, 0);
  // 木构架：角柱 + 柱础 + 柱头箍 + 檐枋
  const top = ph + wallH;
  for (const sx of [-w / 2, w / 2]) for (const sz of [-d / 2, d / 2]) {
    meshAdd(g, rbox(0.26, wallH, 0.26, 0.04, 2), M.woodDark, sx, ph + wallH / 2, sz);
    bx(stone, 0.38, 0.16, 0.38, sx, ph + 0.08, sz);
    bx(wood, 0.32, 0.1, 0.32, sx, top - 0.36, sz);
  }
  meshAdd(g, rbox(w + 0.24, 0.24, 0.24, 0.05, 2), M.woodDark, 0, top - 0.12, d / 2 + 0.01);
  meshAdd(g, rbox(w + 0.24, 0.24, 0.24, 0.05, 2), M.woodDark, 0, top - 0.12, -d / 2 - 0.01);
  meshAdd(g, rbox(0.24, 0.22, d + 0.24, 0.05, 2), M.woodDark, w / 2 + 0.01, top - 0.12, 0);
  meshAdd(g, rbox(0.24, 0.22, d + 0.24, 0.05, 2), M.woodDark, -w / 2 - 0.01, top - 0.12, 0);
  // 檐下托木（斗拱式样）
  eaveBrackets(wood, w, d, top, Math.max(3, Math.round(w / 1.05)), 3);
  // —— 门（正面 +z）：石门套 + 木门框 + 门楣 + 门槛 + 双门环 + 石阶 ——
  const fz = d / 2;
  const doorX = 0.1;
  const doorW = Math.min(1.25, w * 0.3), doorH = Math.min(2.25, wallH * 0.72);
  meshAdd(g, rbox(doorW + 0.28, doorH + 0.2, 0.14, 0.04, 2), M.stone, doorX, ph + (doorH + 0.2) / 2, fz + 0.06);
  meshAdd(g, rbox(doorW, doorH, 0.1, 0.03, 2), M.woodDark, doorX, ph + doorH / 2, fz + 0.11);
  for (const s of [-1, 1]) {
    bx(wood, 0.1, doorH + 0.3, 0.22, doorX + s * (doorW / 2 + 0.15), ph + (doorH + 0.3) / 2, fz + 0.08);
    bx(wood, 0.085, 0.085, 0.04, doorX + s * doorW * 0.22, ph + doorH * 0.52, fz + 0.185); // 铺首
    wood.push([new THREE.TorusGeometry(0.058, 0.015, 5, 12), doorX + s * doorW * 0.22, ph + doorH * 0.52 - 0.05, fz + 0.2]);
  }
  bx(wood, doorW + 0.72, 0.13, 0.26, doorX, ph + doorH + 0.25, fz + 0.1);   // 门楣
  bx(wood, doorW + 0.9, 0.07, 0.34, doorX, ph + doorH + 0.38, fz + 0.14);   // 门楣上小披檐
  bx(wood, doorW, 0.12, 0.22, doorX, ph + 0.06, fz + 0.13);                  // 门槛
  bx(wood, 0.035, doorH - 0.04, 0.03, doorX, ph + doorH / 2, fz + 0.17);     // 门扇中缝
  bx(wood, doorW + 0.1, 0.09, 0.04, doorX, ph + doorH * 0.82, fz + 0.165);   // 门簪枋
  bx(stone, doorW + 0.64, 0.16, 0.3, doorX, 0.16, fz + 0.33);                // 石阶（上）
  bx(stone, doorW + 0.86, 0.08, 0.32, doorX, 0.04, fz + 0.62);               // 石阶（下）
  // —— 格棂窗：orient 0 前(+z) / 1 后(-z) / 2 右(+x) / 3 左(-x) ——
  const latWindow = (orient, c0, cy, size = 0.86) => {
    const half = size / 2;
    if (orient <= 1) {
      const sgn = orient === 0 ? 1 : -1, z0 = sgn * fz;
      bx(dark, size, size, 0.06, c0, cy, z0 + sgn * 0.02);
      bx(wood, size + 0.18, 0.08, 0.14, c0, cy + half + 0.05, z0 + sgn * 0.05);
      bx(wood, size + 0.18, 0.08, 0.14, c0, cy - half - 0.05, z0 + sgn * 0.05);
      for (const s2 of [-1, 1]) bx(wood, 0.08, size + 0.18, 0.14, c0 + s2 * (half + 0.05), cy, z0 + sgn * 0.05);
      for (const k of [-0.31, -0.105, 0.105, 0.31]) bx(wood, 0.04, size - 0.02, 0.1, c0 + k * size, cy, z0 + sgn * 0.075);
      for (const k of [-0.19, 0.19]) bx(wood, size - 0.02, 0.04, 0.1, c0, cy + k * size, z0 + sgn * 0.075);
      bx(stone, size + 0.36, 0.09, 0.24, c0, cy - half - 0.14, z0 + sgn * 0.1);
      bx(wood, size + 0.44, 0.07, 0.28, c0, cy + half + 0.17, z0 + sgn * 0.13, 0.24 * sgn);
    } else {
      const s3 = orient === 2 ? 1 : -1, x0 = s3 * (w / 2);
      bx(dark, 0.06, size, size, x0 + s3 * 0.02, cy, c0);
      bx(wood, 0.14, 0.08, size + 0.18, x0 + s3 * 0.05, cy + half + 0.05, c0);
      bx(wood, 0.14, 0.08, size + 0.18, x0 + s3 * 0.05, cy - half - 0.05, c0);
      for (const s2 of [-1, 1]) bx(wood, 0.14, size + 0.18, 0.08, x0 + s3 * 0.05, cy, c0 + s2 * (half + 0.05));
      for (const k of [-0.31, -0.105, 0.105, 0.31]) bx(wood, 0.1, size - 0.02, 0.04, x0 + s3 * 0.075, cy, c0 + k * size);
      for (const k of [-0.19, 0.19]) bx(wood, 0.1, 0.04, size - 0.02, x0 + s3 * 0.075, cy + k * size, c0);
      bx(stone, 0.24, 0.09, size + 0.36, x0 + s3 * 0.1, cy - half - 0.14, c0);
      bx(wood, 0.28, 0.07, size + 0.44, x0 + s3 * 0.13, cy + half + 0.17, c0, 0, 0, -0.24 * s3);
    }
  };
  const wy = ph + wallH * 0.58;
  for (const sx of [-(w * 0.34), w * 0.34]) {
    if (Math.abs(sx - doorX) < doorW * 0.5 + 0.55) continue;
    latWindow(0, sx, wy, 0.86);
  }
  latWindow(1, 0, wy, Math.min(0.8, w * 0.18));           // 后墙小窗
  for (const s of [-1, 1]) { if (opts.withWing && s > 0) continue; latWindow(s > 0 ? 2 : 3, 0, wy, Math.min(0.76, d * 0.24)); } // 山墙窗
  // —— 屋顶（反宇凹曲 + 翼角起翘 + 檐角外翘）——
  const roofH = opts.roofH || (Math.min(w, d) * 0.34 + 0.7);
  const overhang = opts.overhang || 0.62;
  const roofOpts = {};
  const roof = new THREE.Mesh(hipRoof(w, d, roofH, overhang, M.roof, roofOpts), M.roof);
  roof.position.y = top; roof.castShadow = true; roof.receiveShadow = true; g.add(roof);
  // 戗脊（自正脊端顺曲坡下至翘角）+ 檐角宝珠
  const { paths } = hipRidgePaths(w, d, roofH, overhang, roofOpts, 7);
  for (const pts of paths) {
    ridges.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.06, 5, false), 0, top + 0.015, 0]);
    const pe = pts[pts.length - 1];
    gold.push([new THREE.SphereGeometry(0.078, 6, 4), pe.x * 1.035, top + pe.y + 0.085, pe.z * 1.035]);
  }
  // 正脊：脊座 + 脊身 + 翘角金饰
  const along = w >= d;
  const ridgeLen = Math.abs(w - d) + 0.4;
  meshAdd(g, rbox(along ? ridgeLen : 0.34, 0.1, along ? 0.34 : ridgeLen, 0.03, 1), M.roof, 0, top + roofH - 0.02, 0);
  meshAdd(g, rbox(along ? ridgeLen : 0.24, 0.24, along ? 0.24 : ridgeLen, 0.06, 2), M.woodDark, 0, top + roofH + 0.05, 0);
  for (const s of [-1, 1]) {
    meshAdd(g, rbox(0.34, 0.4, 0.34, 0.07, 2), M.gold, along ? s * ridgeLen * 0.5 : 0, top + roofH + 0.18, along ? 0 : s * ridgeLen * 0.5);
    bx(gold, 0.1, 0.32, 0.13, along ? s * ridgeLen * 0.5 : 0.09, top + roofH + 0.42, along ? 0.09 : s * ridgeLen * 0.5, 0, 0, 0); // 脊端翘饰
  }
  // 侧翼小披檐
  if (opts.withWing) {
    const side = meshAdd(g, rbox(1.1, 0.14, d * 0.62, 0.04, 2), M.woodDark, w / 2 + 0.55, top - 0.55, 0);
    side.rotation.z = -0.28;
    for (const sz of [-d * 0.27, d * 0.27]) meshAdd(g, rbox(0.14, 1.2, 0.14, 0.03, 2), M.woodDark, w / 2 + 0.95, top - 1.05, sz);
  }
  // 合并小件：每桶只占 1 个 draw call
  const addMerged = (arr, mat) => {
    if (!arr.length) return;
    const m = new THREE.Mesh(mergeParts(arr), mat);
    m.castShadow = true; m.receiveShadow = true; g.add(m);
  };
  addMerged(dark, M.darkHole); addMerged(wood, M.woodDark); addMerged(stone, M.stone);
  addMerged(gold, M.gold); addMerged(ridges, M.roof);
  return g;
}

// —— 森哈城（城周 3,200 公尺、墙高 9 公尺；缩尺后半径 22 m、墙高约 5.4 m，横向放大便于行走）——
function buildCity(M, scene, colliders, updaters) {
  const g = new THREE.Group(); g.name = "senha_city"; scene.add(g);
  const { x: cx, z: cz, r: R, baseY } = CITY;
  const WALL_H = 5.4, WALL_T = 2.1, GATE_HALF = 0.122;
  // 城内石铺地（专用贴图重复）
  const paveTex = M.stone.map.clone(); paveTex.repeat.set(13, 13); paveTex.needsUpdate = true;
  const paveBump = M.stone.bumpMap.clone(); paveBump.repeat.set(13, 13); paveBump.needsUpdate = true;
  const paveMat = new THREE.MeshStandardMaterial({ map: paveTex, bumpMap: paveBump, bumpScale: 1.3, roughness: 0.9, metalness: 0.02 });
  const paveEdgeMat = new THREE.MeshStandardMaterial({ map: paveTex, bumpMap: paveBump, bumpScale: 1.1, roughness: 0.86, color: 0xb9b4a8 });
  {
    const cg = new THREE.CircleGeometry(R - 0.8, 96); cg.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(cg, paveMat); m.position.set(cx, baseY + 0.04, cz); m.receiveShadow = true; g.add(m);
    // 环街与六条放射街
    const ring = new THREE.Mesh(new THREE.RingGeometry(8.3, 11.0, 84), paveEdgeMat); ring.rotation.x = -Math.PI / 2; ring.position.set(cx, baseY + 0.065, cz); ring.receiveShadow = true; g.add(ring);
    for (const deg of CITY.gates) {
      const a = deg * Math.PI / 180;
      const len = R - 11.2;
      const sg = new THREE.PlaneGeometry(3.3, len); sg.rotateX(-Math.PI / 2);
      const strip = new THREE.Mesh(sg, paveEdgeMat);
      strip.rotation.y = rotX(Math.cos(a), Math.sin(a));
      const rr = 11.0 + len / 2;
      strip.position.set(cx + Math.cos(a) * rr, baseY + 0.07, cz + Math.sin(a) * rr);
      strip.receiveShadow = true; g.add(strip);
    }
  }

  // —— 城墙分六段（门在 30°+60°k）——
  const merlonGeo = rbox(0.95, 0.68, 0.52, 0.06, 2);
  for (let gi = 0; gi < 6; gi++) {
    const a0 = (CITY.gates[gi] + 14) * Math.PI / 180, a1 = (CITY.gates[gi] + 60 - 14) * Math.PI / 180;
    const mid = (a0 + a1) / 2, half = (a1 - a0) / 2;
    const chord = 2 * R * Math.sin(half);
    const wx = cx + Math.cos(mid) * R * Math.cos(half), wz = cz + Math.sin(mid) * R * Math.cos(half);
    const T = [-Math.sin(mid), Math.cos(mid)];
    const seg = new THREE.Group(); seg.position.set(wx, baseY, wz); seg.rotation.y = rotX(T[0], T[1]);
    meshAdd(seg, rbox(chord + 0.5, WALL_H, WALL_T, 0.1, 3), M.brick, 0, WALL_H / 2, 0);
    meshAdd(seg, rbox(chord + 0.6, 0.26, WALL_T + 0.36, 0.07, 2), M.stone, 0, WALL_H + 0.08, 0);
    // 外墙面石基
    meshAdd(seg, rbox(chord + 0.5, 0.9, WALL_T + 0.55, 0.12, 3), M.stoneDark, 0, 0.45, 0);
    // 垛口（外侧 + 内侧，仅外侧出挑）
    const nM = Math.max(3, Math.floor(chord / 1.75));
    for (let i = 0; i < nM; i++) {
      const lx = -chord / 2 + (i + 0.5) * chord / nM;
      const m1 = meshAdd(seg, merlonGeo, M.brick, lx, WALL_H + 0.62, WALL_T / 2 + 0.06);
      const m2 = meshAdd(seg, merlonGeo, M.brick, lx, WALL_H + 0.5, -WALL_T / 2 - 0.06); m2.scale.y = 0.72;
    }
    g.add(seg);
    // 墙体碰撞圆：沿弧采样
    const arcLen = 2 * R * Math.sin(half) * 2 / Math.max(1, Math.round(chord / 2));
    const nc = Math.max(2, Math.round(chord / 1.9));
    for (let i = 0; i <= nc; i++) {
      const a = mid - half + (2 * half) * (i / nc);
      colliders.push({ x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R, r: 1.75, kind: "wall" });
    }
  }

  // —— 六门：双墩 + 门楣 + 城楼 + 匾 ——
  const plaqueTexMain = TX.makeInscriptionTexture(["森哈城"], { w: 256, h: 128, font: 900, size: 92, color: "#f0cc7c", pad: 0.06 });
  for (const deg of CITY.gates) {
    const a = deg * Math.PI / 180;
    const T = [-Math.sin(a), Math.cos(a)];
    const gg = new THREE.Group();
    gg.position.set(cx + Math.cos(a) * R, baseY, cz + Math.sin(a) * R);
    gg.rotation.y = rotX(-Math.cos(a), -Math.sin(a)); // 局部 +X 沿径向向内；局部 Z 沿切线
    // 半径方向厚度 2.7，切线宽度：门洞 5.4，两侧墩各 2.1
    const opening = 5.5, pierW = 2.2, D = 3.0;
    for (const sx of [-(opening / 2 + pierW / 2), opening / 2 + pierW / 2]) {
      meshAdd(gg, rbox(D, WALL_H + 1.15, pierW, 0.1, 3), M.brick, 0, (WALL_H + 1.15) / 2, sx);
      meshAdd(gg, rbox(D + 0.4, 0.8, pierW + 0.34, 0.1, 3), M.stoneDark, 0, 0.4, sx);
      meshAdd(gg, rbox(D + 0.3, 0.26, pierW + 0.26, 0.07, 2), M.stone, 0, WALL_H + 1.2, sx);
      // 侧柱碰撞
      const pT = [Math.cos(a) * (-Math.sin(a) * 0), 0];
      const along = sx;
      const pxw = cx + Math.cos(a) * (R) + T[0] * along, pzw = cz + Math.sin(a) * R + T[1] * along;
      colliders.push({ x: pxw, z: pzw, r: 1.45, kind: "wall" });
      // 墩顶垛口
      for (const dz of [-1.4, -0.45, 0.45, 1.4]) meshAdd(gg, merlonGeo, M.brick, 0, WALL_H + 1.85, sx + dz);
    }
    // 门楣
    meshAdd(gg, rbox(D + 0.15, 1.05, opening + 0.5, 0.1, 3), M.stone, 0, 4.55, 0);
    meshAdd(gg, rbox(D + 0.3, 0.26, opening + 0.9, 0.07, 2), M.stoneDark, 0, 5.16, 0);
    // 门洞内木梁
    meshAdd(gg, rbox(0.5, 0.42, opening + 1.4, 0.08, 2), M.woodDark, 0, 4.84, 0);
    // 城楼（仅南门 90° 与北门 270° 设重檐小楼，余四门设单檐）
    const mainGate = (deg === 90 || deg === 270);
    const tw = mainGate ? 8.2 : 6.6, td = 4.2;
    const ty = WALL_H + 1.38;
    meshAdd(gg, rbox(td, 0.35, tw, 0.08, 3), M.woodDark, 0, ty + 0.1, 0);
    for (const lx of [-td / 2 + 0.45, td / 2 - 0.45]) for (const lz of [-tw / 2 + 0.5, -tw / 6, tw / 6, tw / 2 - 0.5]) {
      meshAdd(gg, rbox(0.24, 2.0, 0.24, 0.04, 2), M.woodDark, lx, ty + 1.2, lz);
    }
    // 楼身板壁
    meshAdd(gg, rbox(td - 1.0, 1.5, tw - 1.4, 0.05, 2), M.wood, 0, ty + 1.12, 0);
    // 屋顶（正脊沿切线，即局部 Z 向）
    const roof = new THREE.Mesh(hipRoof(td + 0.5, tw + 0.6, mainGate ? 1.5 : 1.3, 0.55, M.roof), M.roof);
    roof.position.y = ty + 2.15; roof.castShadow = true; gg.add(roof);
    if (mainGate) {
      // 重檐：在上层加小阁与第二重檐
      meshAdd(gg, rbox(td - 1.8, 1.1, tw - 2.6, 0.05, 2), M.wood, 0, ty + 3.55, 0);
      const roof2 = new THREE.Mesh(hipRoof(td - 0.9, tw - 1.5, 1.15, 0.5, M.roof), M.roof);
      roof2.position.y = ty + 4.1; roof2.castShadow = true; gg.add(roof2);
    }
    // 匾额：朝城外（局部 -X 面）
    const pm = new THREE.MeshStandardMaterial({ map: plaqueTexMain, transparent: true, roughness: 0.5, metalness: 0.2, emissive: 0xffc56b, emissiveMap: plaqueTexMain, emissiveIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const face of [-1, 1]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(mainGate ? 4.0 : 3.2, mainGate ? 1.5 : 1.2), pm);
      pl.position.set(face * (D / 2 + 0.14), 4.55, 0);
      pl.rotation.y = face > 0 ? Math.PI / 2 : -Math.PI / 2;
      gg.add(pl);
    }
    // 门侧石灯
    for (const sz of [-(opening / 2 + pierW + 0.4), opening / 2 + pierW + 0.4]) {
      const base = meshAdd(gg, new THREE.CylinderGeometry(0.14, 0.2, 1.5, 10), M.stoneDark, 0, 0.75, sz);
      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), M.lampBasic); lamp.position.set(0, 1.78, sz); gg.add(lamp);
      const gl = new THREE.Sprite(M.lampGlow); gl.scale.set(2.2, 2.2, 1); gl.position.set(0, 1.8, sz); gg.add(gl);
    }
    g.add(gg);
  }

  // —— 中央测影坛 / 祭台（城心）——
  {
    const ys = [baseY, baseY + 0.0];
    meshAdd(g, new THREE.CylinderGeometry(6.4, 6.9, 0.42, 56, 1), M.stoneDark, cx, baseY + 0.2, cz);
    meshAdd(g, new THREE.CylinderGeometry(5.2, 5.6, 0.42, 48, 1), M.stone, cx, baseY + 0.6, cz);
    meshAdd(g, new THREE.CylinderGeometry(4.0, 4.3, 0.44, 40, 1), M.stoneDark, cx, baseY + 1.0, cz);
    // 台阶（向南）
    for (let i = 0; i < 3; i++) meshAdd(g, rbox(2.4, 0.22, 0.95, 0.05, 2), M.stone, cx, baseY + 0.45 + i * 0.36, cz + 5.9 + i * 0.78 * 0 + (2 - i) * 0.52 - 0.2);
    // 中心圭表
    const gy = baseY + 1.22;
    meshAdd(g, rbox(1.7, 0.36, 1.7, 0.08, 3), M.stoneDark, cx, gy + 0.18, cz);
    meshAdd(g, new THREE.CylinderGeometry(0.38, 0.56, 6.2, 8, 1), M.stone, cx, gy + 3.2, cz);
    meshAdd(g, new THREE.TorusGeometry(0.62, 0.1, 8, 24), M.gold, cx, gy + 2.2, cz, Math.PI / 2, 0, 0);
    meshAdd(g, new THREE.OctahedronGeometry(0.46, 1), M.gold, cx, gy + 6.6, cz);
    const glow = new THREE.Sprite(M.jadeGlow); glow.scale.set(4.2, 4.2, 1); glow.position.set(cx, gy + 6.6, cz); g.add(glow);
    // 十二根小石柱（观象台十二人）
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + Math.PI / 12;
      const px = cx + Math.cos(a) * 3.25, pz = cz + Math.sin(a) * 3.25;
      meshAdd(g, new THREE.CylinderGeometry(0.12, 0.16, 1.05, 8), M.stone, px, gy + 0.5, pz);
      meshAdd(g, new THREE.SphereGeometry(0.13, 8, 6), M.gold, px, gy + 1.1, pz);
    }
    // 四角铜炉
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      const px = cx + Math.cos(a) * 5.8, pz = cz + Math.sin(a) * 5.8;
      const by = baseY + 0.42;
      const stand = meshAdd(g, new THREE.CylinderGeometry(0.14, 0.2, 0.8, 10), M.iron, px, by + 0.4, pz);
      const bowl = meshAdd(g, new THREE.CylinderGeometry(0.45, 0.3, 0.36, 14, 1, true), M.iron, px, by + 0.98, pz);
      const rim = meshAdd(g, new THREE.TorusGeometry(0.45, 0.05, 8, 20), M.iron, px, by + 1.16, pz, Math.PI / 2, 0, 0);
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 8, 1, true), M.fireBasic); fire.position.set(px, by + 1.5, pz); g.add(fire);
      const gl = new THREE.Sprite(M.lampGlow); gl.scale.set(2.6, 2.6, 1); gl.position.set(px, by + 1.6, pz); g.add(gl);
      const ph = i * 1.3;
      updaters.push((dt, t) => { const s = 0.85 + 0.25 * Math.sin(t * 9 + ph); fire.scale.set(s, 0.8 + 0.35 * Math.abs(Math.sin(t * 7 + ph * 2)), s); gl.material.opacity = 0.75; });
    }
    colliders.push({ x: cx, z: cz, r: 6.7, kind: "altar" });
  }

  // —— 鼓楼（城西北，避开出生点）——
  {
    const bx = cx - 10.6, bz = cz - 7.2, by = baseY;
    meshAdd(g, rbox(4.6, 0.5, 4.6, 0.1, 3), M.stoneDark, bx, by + 0.25, bz);
    for (const sx of [-1.6, 1.6]) for (const sz of [-1.6, 1.6]) meshAdd(g, rbox(0.3, 3.3, 0.3, 0.06, 2), M.woodDark, bx + sx, by + 2.15, bz + sz);
    meshAdd(g, rbox(3.7, 1.4, 3.7, 0.06, 2), M.wood, bx, by + 2.5, bz);
    const dr = meshAdd(g, new THREE.CylinderGeometry(0.72, 0.72, 0.38, 22), M.brickRed, bx, by + 2.5, bz + 2.0, Math.PI / 2, 0, 0);
    const drumFace = meshAdd(g, new THREE.CircleGeometry(0.62, 24), M.paper, bx, by + 2.5, bz + 2.2);
    const roof = new THREE.Mesh(hipRoof(4.9, 4.9, 1.5, 0.55, M.roof), M.roof); roof.position.set(bx, by + 3.25, bz); roof.castShadow = true; g.add(roof);
    meshAdd(g, rbox(0.5, 0.34, 0.5, 0.08, 2), M.gold, bx, by + 4.85, bz);
    meshAdd(g, rbox(4.0, 0.22, 0.3, 0.06, 2), M.woodDark, bx, by + 3.22, bz + 1.85);
    for (const sx of [-1.85, 1.85]) meshAdd(g, rbox(0.26, 1.15, 0.26, 0.06, 2), M.woodDark, bx + sx, by + 3.8, bz + 1.85);
    colliders.push({ x: bx, z: bz, r: 3.4, kind: "drumtower" });
  }

  // —— 城内民居（环街外侧两圈，避开门道、出生点与 ins 残篇）——
  const spawn = WORLD_META.spawn, insPos = WORLD_META.shardPositions.ins;
  const placed = [];
  for (let ringI = 0; ringI < 2; ringI++) {
    // 内圈 13.1 m、外圈 18.0 m，径向净距 4.9 m；外圈角位整体错开 15°（25+30k），
    // 以保证两圈台基净距 ≥0.9 m、屋檐互不叠压，外圈屋檐与城墙内皮亦留有余量
    const rr = ringI === 0 ? 13.1 : 18.0;
    for (let k = 0; k < 12; k++) {
      const deg = (ringI === 0 ? 10 : 25) + k * 30; // 内圈 10+30k，外圈 25+30k，与 30+60k 城门错开
      const a = deg * Math.PI / 180;
      const hx = cx + Math.cos(a) * rr, hz = cz + Math.sin(a) * rr;
      if (Math.hypot(hx - spawn[0], hz - spawn[1]) < 5.6) continue;
      if (Math.hypot(hx - insPos[0], hz - insPos[1]) < 5.2) continue;
      if (Math.hypot(hx - (cx - 10.6), hz - (cz - 7.2)) < 6.2) continue;
      // 门道净距（门心 30°+60°k，两侧 20° 余量已由角度保证；再按切向距离滤一次）
      let gateBlock = false;
      for (const gd of CITY.gates) {
        const ga = gd * Math.PI / 180;
        const tx = -Math.sin(ga), tz = Math.cos(ga);
        if (Math.abs((hx - cx) * tx + (hz - cz) * tz) < 4.0 && (hx - cx) * Math.cos(ga) + (hz - cz) * Math.sin(ga) > 0) { gateBlock = true; break; }
      }
      if (gateBlock) continue;
      const seed = ringI * 31 + k * 7 + 3;
      const w = 4.2 + hash2i(seed, 1) * 1.0, d = 3.0 + hash2i(seed, 2) * 0.5;
      const wallH = 2.5 + hash2i(seed, 3) * 0.55;
      const wallMat = hash2i(seed, 4) > 0.45 ? M.plaster : M.brick;
      const h = buildHouse(M, w, d, wallH, wallMat, { withWing: hash2i(seed, 5) > 0.7 });
      h.position.set(hx, baseY, hz);
      const rotY = Math.atan2(-Math.cos(a), -Math.sin(a)); // 门面朝城心
      h.rotation.y = rotY;
      g.add(h);
      placed.push([hx, hz]);
      colliders.push(boxCol(hx, hz, w, d, rotY, Math.max(w, d) * 0.56, "house"));
    }
  }

  // —— 关外郭厢：南门外与东门外散布农舍 —— 
  // 角度 / 半径 / 偏移：南门外三宅分列 56°、80°、102° 并略外移，避开门楼与彼此屋檐；东门 330° 一宅移至 338° 并外移；
  // 原 210° 一宅挡在十号桥桥头出口，移至 228°（含偏置后约 229.6°、半径 29 m），腾出桥头与进门走廊
  const outer = [
    [56, 29.5, 0.3], [80, 28.5, 0.4], [102, 28.5, -0.4], [30, 27.5, -0.2], [0, 29.0, 0.5],
    [150, 28.0, 0.3], [228, 29.0, 0.2], [338, 29.5, 0.3], [270, 30.5, 0.2]
  ];
  for (let i = 0; i < outer.length; i++) {
    const [deg, rr, off] = outer[i];
    const a = (deg + off * 8) * Math.PI / 180;
    const hx = cx + Math.cos(a) * rr, hz = cz + Math.sin(a) * rr;
    if (Math.hypot(hx - spawn[0], hz - spawn[1]) < 5.5) continue;
    // 避让渠槽/河槽/水边与不可行走处
    if (!walkable(hx, hz)) continue;
    const seed = 300 + i * 7;
    const w = 4.4 + hash2i(seed, 1) * 1.2, d = 3.7 + hash2i(seed, 2) * 0.9;
    const h = buildHouse(M, w, d, 2.4 + hash2i(seed, 3) * 0.4, hash2i(seed, 4) > 0.5 ? M.plaster : M.brick, {});
    h.position.set(hx, heightAt(hx, hz) - 0.05, hz);
    const rotY = Math.atan2(-Math.cos(a), -Math.sin(a)) + Math.PI;
    h.rotation.y = rotY;
    g.add(h);
    colliders.push(boxCol(hx, hz, w, d, rotY, Math.max(w, d) * 0.58, "house"));
  }
  return g;
}

// ————————————————————————————————————————————————
// Part D：塔氏村 / 萨伦渡 / 测影台 / 盐场旧仓与盐田 / 铁砂炉 / 田畴 / 树石 / 沙洲
// ————————————————————————————————————————————————
function addPlaque(parent, tex, w, h, x, y, z, ry = 0) {
  const mat = inscriptionMat(tex, 0.3);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  pl.position.set(x, y, z); pl.rotation.y = ry; parent.add(pl);
  return pl;
}

function buildVillage(M, scene, colliders) {
  const g = new THREE.Group(); g.name = "village"; scene.add(g);
  const V = VILLAGE;
  const bio = WORLD_META.shardPositions.bio;
  // 塔氏宗祠（承祀田三房，BIO-P1-002）
  {
    const hx = V.x - 1.0, hz = V.z - 6.2, gy = heightAt(hx, hz);
    const hall = buildHouse(M, 8.8, 5.6, 3.25, M.plaster, { roofH: 2.25, overhang: 0.95, withWing: false });
    hall.position.set(hx, gy - 0.05, hz); hall.rotation.y = 0; // 塔氏宗祠（8.8 × 5.6，檐出 0.95）
    // 廊柱四根
    for (const sx of [-3.7, -1.25, 1.25, 3.7]) meshAdd(hall, new THREE.CylinderGeometry(0.16, 0.18, 2.9, 10), M.brickRed, sx, 1.85, 3.35);
    meshAdd(hall, rbox(8.6, 0.24, 1.3, 0.06, 2), M.woodDark, 0, 3.42, 3.3);
    const tex = TX.makeInscriptionTexture(["塔氏宗祠"], { w: 288, h: 104, font: 900, size: 82, color: "#f0cc7c", pad: 0.06 });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.1), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, emissive: 0xffc56b, emissiveMap: tex, emissiveIntensity: 0.22, polygonOffset: true, polygonOffsetFactor: -2 }));
    pl.position.set(0, 4.95, 2.95); hall.add(pl);
    // 祠前香炉
    meshAdd(hall, new THREE.CylinderGeometry(0.42, 0.32, 0.52, 14), M.iron, 0, 0.72, 4.25);
    meshAdd(hall, new THREE.CylinderGeometry(0.1, 0.16, 0.46, 8), M.iron, 0, 0.23, 4.25);
    g.add(hall);
    colliders.push(boxCol(hx, hz, 8.8, 5.6, 0, 5.1, "house"));
  }
  // 民居
  // 宗祠（V.x-1, V.z-6.2，8.8×5.6）两侧与祠前留出净距：东侧一宅外移至 (8.8,-4.8)，南侧一宅退至 (1.6,-14.0)，避免与宗祠台基、屋檐相压
  const spots = [
    [-9.0, 4.6, 5.6, 4.3, 2.7, 0.5], [8.8, -4.8, 5.2, 4.0, 2.6, -0.45], [8.4, 4.2, 5.6, 4.3, 2.75, 0.7],
    [-8.8, -5.2, 4.9, 4.0, 2.55, -0.3], [1.6, -14.0, 5.0, 4.0, 2.6, 0.15], [-15.0, -1.6, 5.2, 4.2, 2.6, 1.1]
  ];
  for (let i = 0; i < spots.length; i++) {
    const [dx, dz, w, d, wallH, ry] = spots[i];
    const hx = V.x + dx, hz = V.z + dz;
    if (Math.hypot(hx - bio[0], hz - bio[1]) < 4.6) continue;
    if (!walkable(hx, hz)) continue;
    if (nearestOnPoly(CANAL, hx, hz).d < 11.5) continue;
    const gy = heightAt(hx, hz);
    const h = buildHouse(M, w, d, wallH, i % 3 === 0 ? M.brick : M.plaster, { withWing: i % 2 === 0 });
    h.position.set(hx, gy - 0.05, hz); h.rotation.y = ry; g.add(h);
    colliders.push(boxCol(hx, hz, w, d, ry, Math.max(w, d) * 0.57, "house"));
  }
  // 祠前小场（石板圆坪）与水井
  {
    const px = V.x + 0.3, pz = V.z + 0.6, gy = heightAt(px, pz);
    const cg = new THREE.CircleGeometry(4.3, 40); cg.rotateX(-Math.PI / 2);
    const disc = new THREE.Mesh(cg, paveMaterialFor(M, 5, 0xb7b1a4)); disc.position.set(px, gy + 0.06, pz); disc.receiveShadow = true; g.add(disc);
    // 井
    const wx = px + 2.9, wz = pz + 0.8;
    meshAdd(g, new THREE.CylinderGeometry(0.85, 0.95, 0.72, 16, 1, true), M.stoneDark, wx, gy + 0.36, wz);
    const water = meshAdd(g, new THREE.CircleGeometry(0.74, 18), M.brine, wx, gy + 0.6, wz, -Math.PI / 2, 0, 0, false);
    meshAdd(g, new THREE.TorusGeometry(0.86, 0.09, 8, 22), M.stone, wx, gy + 0.74, wz, Math.PI / 2, 0, 0);
    for (const sx of [-0.82, 0.82]) meshAdd(g, rbox(0.14, 1.9, 0.14, 0.03, 2), M.woodDark, wx + sx, gy + 1.0, wz);
    meshAdd(g, rbox(2.0, 0.14, 0.14, 0.03, 2), M.woodDark, wx, gy + 1.95, wz);
    meshAdd(g, new THREE.CylinderGeometry(0.09, 0.09, 1.7, 10), M.wood, wx, gy + 1.96, wz, 0, 0, Math.PI / 2);
    colliders.push({ x: wx, z: wz, r: 1.15, kind: "well" });
  }
  // 村口木牌坊（南侧来路）
  {
    const ax = V.x + 1.0, az = V.z + 12.0, gy = heightAt(ax, az);
    for (const sx of [-2.3, 2.3]) {
      meshAdd(g, rbox(0.34, 4.3, 0.34, 0.07, 2), M.woodDark, ax + sx, gy + 2.15, az);
      meshAdd(g, rbox(0.8, 0.4, 0.8, 0.08, 2), M.stoneDark, ax + sx, gy + 0.2, az);
    }
    meshAdd(g, rbox(5.6, 0.34, 0.46, 0.08, 2), M.woodDark, ax, gy + 4.05, az);
    const rg = hipRoof(5.9, 1.3, 0.65, 0.3, M.roof);
    const roof = new THREE.Mesh(rg, M.roof); roof.position.set(ax, gy + 4.25, az); roof.castShadow = true; g.add(roof);
    const tex = TX.makeInscriptionTexture(["塔氏村"], { w: 240, h: 100, font: 900, size: 84, color: "#f0cc7c", pad: 0.06 });
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.55, side: THREE.DoubleSide, emissive: 0xffc56b, emissiveMap: tex, emissiveIntensity: 0.22, polygonOffset: true, polygonOffsetFactor: -2 });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.95), mat); pl.position.set(ax, gy + 3.4, az + 0.2); g.add(pl);
    colliders.push({ x: ax - 2.3, z: az, r: 0.6, kind: "post" }, { x: ax + 2.3, z: az, r: 0.6, kind: "post" });
  }
  return g;
}

// 带独立重复贴图的铺地材质（每格约 2 m）
function paveMaterialFor(M, repeat, tint = 0xffffff) {
  const tex = M.stone.map.clone(); tex.repeat.set(repeat, repeat); tex.needsUpdate = true;
  const bump = M.stone.bumpMap.clone(); bump.repeat.set(repeat, repeat); bump.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: tex, bumpMap: bump, bumpScale: 1.2, roughness: 0.9, color: tint });
}

function buildBoatMesh(M) {
  const bg = new THREE.Group();
  const hull = new THREE.Mesh(rbox(1.85, 0.72, 5.0, 0.3, 6), M.woodDark); hull.castShadow = true; bg.add(hull);
  const rim = new THREE.Mesh(rbox(1.98, 0.16, 4.5, 0.07, 3), M.wood); rim.position.y = 0.3; rim.castShadow = true; bg.add(rim);
  const deck = new THREE.Mesh(rbox(1.55, 0.08, 3.9, 0.04, 2), M.wood); deck.position.y = 0.33; bg.add(deck);
  const bow = new THREE.Mesh(rbox(1.35, 0.5, 1.2, 0.22, 4), M.woodDark); bow.position.set(0, 0.32, 2.55); bow.rotation.x = -0.32; bow.castShadow = true; bg.add(bow);
  const stern = new THREE.Mesh(rbox(1.5, 0.5, 1.0, 0.2, 4), M.woodDark); stern.position.set(0, 0.3, -2.5); stern.rotation.x = 0.22; bg.add(stern);
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 2.0, 18, 1, true, Math.PI / 2, Math.PI), M.cloth);
  arch.rotation.x = Math.PI / 2; arch.position.set(0, 0.42, -0.35); arch.castShadow = true; bg.add(arch);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.8, 10), M.woodDark); mast.position.set(0, 1.7, 1.55); mast.castShadow = true; bg.add(mast);
  const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 3.4, 8), M.wood); oar.position.set(1.05, 0.5, -1.4); oar.rotation.x = 1.12; oar.rotation.z = -0.16; bg.add(oar);
  return bg;
}

function buildSalen(M, scene, colliders, updaters) {
  const g = new THREE.Group(); g.name = "salen"; scene.add(g);
  const S = SALEN;
  // 埠舍（避开 fol2 残篇 (-372,-39)）
  {
    const hx = S.x + 4.6, hz = S.z + 4.8, gy = heightAt(hx, hz);
    const h = buildHouse(M, 7.0, 4.9, 2.95, M.plaster, { roofH: 1.95, overhang: 0.85, withWing: false });
    h.position.set(hx, gy - 0.05, hz); h.rotation.y = 2.15;
    const tex = TX.makeInscriptionTexture(["萨伦渡"], { w: 224, h: 100, font: 900, size: 84, color: "#f0cc7c", pad: 0.06 });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.0), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.55, emissive: 0xffc56b, emissiveMap: tex, emissiveIntensity: 0.22, polygonOffset: true, polygonOffsetFactor: -2 }));
    pl.position.set(0, 3.95, 2.62); h.add(pl);
    g.add(h);
    colliders.push(boxCol(hx, hz, 7.0, 4.9, 2.15, 4.2, "house"));
    // 货箱、木桶、盐袋
    const crates = [[S.x + 0.2, S.z + 4.1, 1.1, 0.6], [S.x - 1.0, S.z + 4.7, 0.9, 1.4], [S.x + 1.2, S.z + 5.0, 0.85, 0.2]];
    for (const [cx0, cz0, s, ry] of crates) {
      const cy = heightAt(cx0, cz0);
      meshAdd(g, rbox(s, s, s, 0.06, 2), M.wood, cx0, cy + s / 2, cz0, 0, ry, 0);
      meshAdd(g, rbox(s + 0.04, 0.1, s + 0.04, 0.03, 1), M.woodDark, cx0, cy + s - 0.14, cz0, 0, ry, 0);
    }
    colliders.push({ x: S.x + 0.1, z: S.z + 4.5, r: 1.7, kind: "cargo" });
  }
  // 栈桥（自岸伸入河，仅作观景；河槽不可行走）
  const nn = nearestOnPoly(RIVER, S.x, S.z);
  const dx = (S.x - nn.x) / nn.d, dz = (S.z - nn.z) / nn.d; // 自河心指向岸
  const px = -dz, pz = dx; // 沿岸切向（与 dir 垂直）
  const deckY = RIVER_Y + 0.78;
  const d0 = 10.6, d1 = 3.8, nP = Math.round((d0 - d1) / 0.62);
  for (let i = 0; i < nP; i++) {
    const tt = d0 - (i + 0.5) * (d0 - d1) / nP;
    const x = nn.x + dx * tt, z = nn.z + dz * tt;
    const pl = meshAdd(g, rbox(2.5, 0.13, 0.56, 0.04, 2), i % 3 === 0 ? M.woodDark : M.wood, x, deckY + (hash2i(i, 9) - 0.5) * 0.03, z, 0, rotX(px, pz), 0);
  }
  // 栈桥纵梁与桥桩
  for (const side of [-0.95, 0.95]) {
    const len = d0 - d1 + 0.6, tm = (d0 + d1) / 2;
    meshAdd(g, rbox(0.24, 0.26, len, 0.05, 2), M.woodDark, nn.x + dx * tm + px * side, deckY - 0.19, nn.z + dz * tm + pz * side, 0, Math.atan2(dx, dz), 0);
    for (const td of [3.6, 5.4, 7.2, 9.0, 10.6]) {
      const fan = 0.5 + hash2i(Math.round(td * 10), side + 4) * 0.2;
      meshAdd(g, new THREE.CylinderGeometry(0.16, 0.2, 4.4, 8), M.woodDark, nn.x + dx * td + px * side * 1.05, deckY - 2.0 + fan * 0.3, nn.z + dz * td + pz * side * 1.05, fan * 0.06, 0, (hash2i(Math.round(td * 10), 2) - 0.5) * 0.12);
    }
  }
  // 桥头立柱与“萨伦渡”木牌
  {
    const sx = nn.x + dx * (d0 + 1.2) + px * 1.9, sz = nn.z + dz * (d0 + 1.2) + pz * 1.9;
    const gy = heightAt(sx, sz);
    if (walkable(sx, sz)) {
      meshAdd(g, new THREE.CylinderGeometry(0.08, 0.11, 2.2, 10), M.woodDark, sx, gy + 1.1, sz);
      const board = meshAdd(g, rbox(0.92, 0.5, 0.1, 0.04, 2), M.woodDark, sx, gy + 2.0, sz, 0, Math.atan2(px, pz), 0);
      const tex = TX.makeInscriptionTexture(["萨伦渡"], { w: 256, h: 116, font: 900, size: 88, color: "#e6c076", pad: 0.05 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.42), inscriptionMat(tex, 0.3));
      pl.position.set(0, 0, 0.06); board.add(pl);
      const pl2 = pl.clone(); pl2.rotation.y = Math.PI; pl2.position.z = -0.06; board.add(pl2);
      colliders.push({ x: sx, z: sz, r: 0.55, kind: "post" });
    }
  }
  // 系泊渡舟
  {
    const bx = nn.x + dx * 2.4 + px * 2.3, bz = nn.z + dz * 2.4 + pz * 2.3;
    const boat = buildBoatMesh(M);
    boat.position.set(bx, RIVER_Y + 0.1, bz); boat.rotation.y = Math.atan2(dx, dz) + 0.35; g.add(boat);
    const byBase = boat.position.y;
    updaters.push((dt, t) => { boat.position.y = byBase + Math.sin(t * 1.1 + 1.2) * 0.05; boat.rotation.z = Math.sin(t * 0.8) * 0.03; });
  }
  return g;
}

function buildSundial(M, scene, colliders) {
  const g = new THREE.Group(); g.name = "sundial"; scene.add(g);
  const cx = SUNDIAL.x, cz = SUNDIAL.z - 1.5;
  const gy = heightAt(cx, cz);
  // 三层圆台
  meshAdd(g, new THREE.CylinderGeometry(5.0, 5.3, 0.26, 44), M.stoneDark, cx, gy + 0.06, cz);
  meshAdd(g, new THREE.CylinderGeometry(4.25, 4.5, 0.24, 40), M.stone, cx, gy + 0.3, cz);
  meshAdd(g, new THREE.CylinderGeometry(3.5, 3.7, 0.16, 36), M.stoneDark, cx, gy + 0.5, cz);
  const topY = gy + 0.58;
  // 八棱石标（圭表之“表”）与石座
  meshAdd(g, rbox(1.8, 0.42, 1.8, 0.08, 3), M.stoneDark, cx, topY + 0.21, cz);
  meshAdd(g, new THREE.CylinderGeometry(0.36, 0.56, 6.4, 8, 1), M.stone, cx, topY + 3.55, cz);
  meshAdd(g, new THREE.TorusGeometry(0.56, 0.09, 8, 24), M.gold, cx, topY + 2.55, cz, Math.PI / 2, 0, 0);
  meshAdd(g, new THREE.OctahedronGeometry(0.42, 1), M.gold, cx, topY + 7.05, cz);
  const gl = new THREE.Sprite(M.jadeGlow); gl.scale.set(4.4, 4.4, 1); gl.position.set(cx, topY + 7.05, cz); g.add(gl);
  colliders.push({ x: cx, z: cz, r: 1.55, kind: "gnomon" });
  // 圭尺（自表座向北延伸，刻度）
  {
    const gl0 = 7.2;
    meshAdd(g, rbox(0.86, 0.2, gl0, 0.05, 2), M.stone, cx, topY + 0.1, cz - gl0 / 2 - 1.0);
    for (let i = 1; i <= 14; i++) {
      const z = cz - 1.0 - i * 0.48;
      meshAdd(g, rbox(i % 2 === 0 ? 0.62 : 0.36, 0.05, 0.07, 0.02, 1), M.darkHole, cx, topY + 0.22, z, 0, 0, 0, false);
    }
    // 铜圭端
    meshAdd(g, rbox(0.96, 0.24, 0.3, 0.05, 2), M.gold, cx, topY + 0.12, cz - gl0 - 1.0);
  }
  // 十二石人位（观象台十二人）与四铜环
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 - Math.PI / 2 + Math.PI / 12;
    const x = cx + Math.cos(a) * 3.05, z = cz + Math.sin(a) * 3.05;
    if (Math.abs(x - cx) < 0.6 && z > cz && z < cz + 2.6) continue; // 南侧正对表座
    meshAdd(g, new THREE.CylinderGeometry(0.13, 0.18, 0.95, 8), M.stone, x, topY + 0.45, z);
    meshAdd(g, new THREE.SphereGeometry(0.14, 8, 6), M.gold, x, topY + 0.98, z);
  }
  // 铜香炉二具
  for (const sx of [-2.1, 2.1]) {
    const x = cx + sx, z = cz + 3.0, y = topY;
    meshAdd(g, new THREE.CylinderGeometry(0.12, 0.18, 0.7, 10), M.iron, x, y + 0.35, z);
    meshAdd(g, new THREE.CylinderGeometry(0.42, 0.28, 0.34, 14, 1, true), M.iron, x, y + 0.88, z);
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 8, 1, true), M.fireBasic); fire.position.set(x, y + 1.25, z); g.add(fire);
    const sgl = new THREE.Sprite(M.lampGlow); sgl.scale.set(2.2, 2.2, 1); sgl.position.set(x, y + 1.35, z); g.add(sgl);
  }
  // 石碣“森哈测影台”（面向城来路，东侧）
  {
    const sx = cx + 5.6, sz = cz - 0.6, sy = heightAt(sx, sz);
    const st = new THREE.Group(); st.position.set(sx, sy, sz); st.rotation.y = Math.PI / 2;
    meshAdd(st, rbox(1.7, 0.32, 1.2, 0.08, 2), M.stoneDark, 0, 0.16, 0);
    meshAdd(st, rbox(0.95, 2.2, 0.36, 0.08, 3), M.stone, 0, 1.35, 0);
    const tex = TX.makeInscriptionTexture(["森哈测影台", "观象台十二人"], { w: 150, h: 320, font: 800, size: 64, color: "#d8b066", pad: 0.06 });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.86), inscriptionMat(tex, 0.3)); pl.position.set(0, 1.38, 0.19); st.add(pl);
    const pl2 = pl.clone(); pl2.rotation.y = Math.PI; pl2.position.z = -0.19; st.add(pl2);
    g.add(st);
    colliders.push({ x: sx, z: sz, r: 1.15, kind: "stone" });
  }
  return g;
}

function buildSaltworks(M, scene, colliders, updaters) {
  const g = new THREE.Group(); g.name = "saltworks"; scene.add(g);
  // —— 盐场旧仓（LEX-P1-002 残篇旁）——
  const W = WAREHOUSE, hx = W.x - 3.2, hz = W.z - 2.6, gy = heightAt(hx, hz);
  {
    const wh = new THREE.Group(); wh.position.set(hx, gy - 0.05, hz); wh.rotation.y = -0.16; g.add(wh);
    const w = 12.2, d = 7.4, wallH = 4.6, ph = 0.5;
    meshAdd(wh, rbox(w + 0.6, ph, d + 0.6, 0.1, 3), M.stoneDark, 0, ph / 2, 0);
    meshAdd(wh, rbox(w, wallH, d, 0.08, 3), M.brick, 0, ph + wallH / 2, 0);
    // 石基墙裙
    meshAdd(wh, rbox(w + 0.08, 0.9, d + 0.08, 0.08, 2), M.stone, 0, ph + 0.45, 0);
    // 木构架
    for (const sx of [-w / 2, -w / 6, w / 6, w / 2]) for (const sz of [-d / 2, d / 2]) {
      meshAdd(wh, rbox(0.34, wallH, 0.34, 0.06, 2), M.woodDark, sx, ph + wallH / 2, sz);
    }
    for (const sx of [-w / 2, w / 2]) for (const sz of [-d / 6, d / 6]) meshAdd(wh, rbox(0.34, wallH, 0.34, 0.06, 2), M.woodDark, sx, ph + wallH / 2, sz);
    meshAdd(wh, rbox(w + 1.0, 0.34, 0.36, 0.07, 2), M.woodDark, 0, ph + wallH - 0.17, d / 2 + 0.16);
    meshAdd(wh, rbox(w + 1.0, 0.34, 0.36, 0.07, 2), M.woodDark, 0, ph + wallH - 0.17, -d / 2 - 0.16);
    // 大门（双扇厚木门，半开）
    const doorH = 3.2, doorW = 2.6;
    meshAdd(wh, rbox(doorW + 0.6, doorH + 0.4, 0.22, 0.06, 2), M.stone, 2.6, ph + (doorH + 0.4) / 2, d / 2 + 0.1);
    meshAdd(wh, rbox(doorW, doorH, 0.16, 0.04, 2), M.darkHole, 2.6, ph + doorH / 2, d / 2 + 0.14);
    const dl = meshAdd(wh, rbox(doorW * 0.5, doorH - 0.1, 0.14, 0.04, 2), M.woodDark, 2.6 - doorW * 0.36, ph + doorH / 2, d / 2 + 0.42, 0, 0.55, 0);
    // 匾额
    const tex = TX.makeInscriptionTexture(["盐场旧仓"], { w: 300, h: 110, font: 900, size: 86, color: "#f0cc7c", pad: 0.06 });
    const pm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.55, emissive: 0xffc56b, emissiveMap: tex, emissiveIntensity: 0.22, polygonOffset: true, polygonOffsetFactor: -2 });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.15), pm); pl.position.set(2.6, ph + doorH + 0.95, d / 2 + 0.26); wh.add(pl);
    // 残破仓顶：左坡完整，右坡中段塌落露出椽条
    const rh = 2.9, slopeLen = Math.hypot(d / 2 + 0.85, rh);
    const ang = Math.atan2(rh, d / 2 + 0.85);
    const leftSlope = meshAdd(wh, rbox(w + 1.4, 0.24, slopeLen, 0.06, 2), M.roof, 0, ph + wallH + rh / 2 + 0.02, -(d / 4 + 0.42), ang, 0, 0);
    // 右坡分三段：西段与东段尚存，中段塌
    for (const [cx0, len] of [[-4.1, 4.3], [4.1, 4.3]]) {
      meshAdd(wh, rbox(len, 0.24, slopeLen, 0.06, 2), M.roof, cx0, ph + wallH + rh / 2 + 0.02, d / 4 + 0.42, -ang, 0, 0);
    }
    // 残椽（细木条）与塌落的瓦砾
    for (let i = 0; i < 7; i++) {
      const rx = -2.0 + i * 0.66;
      meshAdd(wh, rbox(0.1, 0.12, slopeLen - 0.3, 0.03, 1), M.woodDark, rx, ph + wallH + rh / 2 - 0.04, d / 4 + 0.42, -ang + (hash2i(i, 5) - 0.5) * 0.1, 0, 0);
    }
    // 山墙三角
    for (const sx of [-w / 2, w / 2]) {
      meshAdd(wh, rbox(0.3, rh * 0.92, d * 0.82, 0.06, 2), M.brick, sx, ph + wallH + rh * 0.44, 0);
    }
    meshAdd(wh, rbox(w + 1.5, 0.3, 0.38, 0.07, 2), M.woodDark, 0, ph + wallH + rh + 0.05, 0);
    // 塌落瓦砾堆（仓前东侧）
    for (let i = 0; i < 6; i++) {
      const rx = 3.2 + hash2i(i, 21) * 2.2, rz = 4.3 + hash2i(i, 23) * 1.1, rs = 0.35 + hash2i(i, 25) * 0.3;
      const y0 = heightAt(hx + rx, hz + rz);
      meshAdd(wh, new THREE.DodecahedronGeometry(rs, 0), M.roof, rx, (y0 - gy) + rs * 0.5, rz, hash2i(i, 3) * 2, hash2i(i, 7) * 3, 0);
    }
    // 仓外盐袋堆与木桶
    for (let i = 0; i < 5; i++) {
      const sx = -4.6 + (i % 3) * 0.95, sz = d / 2 + 1.25 + Math.floor(i / 3) * 0.85;
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 9), M.cloth); sack.scale.set(1.25, 0.62, 0.85);
      sack.position.set(sx, ph * 0 + 0.3 + Math.floor(i / 3) * 0.05, sz); sack.rotation.y = hash2i(i, 13) * 2; sack.castShadow = true; wh.add(sack);
    }
    // 旧仓碰撞：三个圆沿长轴
    const c0 = Math.cos(-0.16), s0 = Math.sin(-0.16);
    for (const lx of [-3.6, 0, 3.6]) {
      colliders.push({ x: hx + lx * c0, z: hz - lx * s0, r: 4.4, kind: "warehouse" });
    }
  }

  // —— 盐田（南湾盐场：x ∈ [-256,-26]，海岸线以北 8..22 m）——
  const lex = WORLD_META.shardPositions.lex;
  let panCount = 0;
  for (let col = 0; col < 10; col++) {
    const x = -246 + col * 23.5;
    const zc = coastZSouth(x);
    for (let row = 0; row < 2; row++) {
      const dzc = row === 0 ? 22.5 : 11.5;
      const z = zc - dzc;
      if (saltMask(x, z) < 0.5) continue;
      if (Math.hypot(x - lex[0], z - lex[1]) < 13.5) continue;
      if (Math.hypot(x - hx, z - hz) < 17.5) continue;
      const y0 = heightAt(x, z);
      const e = heightAt(x + 7, z) - heightAt(x - 7, z);
      const isBrine = hash2i(col, row + 31) > 0.34;
      const hw = 7.2, hd = 3.6;
      // 盐池底板
      meshAdd(g, rbox(hw * 2, 0.2, hd * 2, 0.06, 2), isBrine ? M.brine : M.salt, x, y0 + 0.12, z, 0, 0, 0, false).receiveShadow = true;
      // 四边土埂
      for (const sz of [-hd, hd]) meshAdd(g, rbox(hw * 2 + 0.9, 0.34, 0.5, 0.09, 2), M.sand, x, y0 + 0.16, z + sz);
      for (const sx of [-hw, hw]) meshAdd(g, rbox(0.5, 0.34, hd * 2 + 0.4, 0.09, 2), M.sand, x + sx, y0 + 0.16, z);
      // 盐水浅面（高光）或结晶盐面
      if (isBrine) {
        meshAdd(g, rbox(hw * 2 - 1.0, 0.06, hd * 2 - 1.0, 0.02, 1), M.brine, x, y0 + 0.24, z, 0, 0, 0, false).receiveShadow = true;
      } else {
        for (let k = 0; k < 3; k++) {
          const px = x - hw + 2.4 + k * 4.3 + hash2i(col * 7 + k, row) * 0.8;
          const heap = new THREE.Mesh(new THREE.ConeGeometry(1.15 + hash2i(k, col) * 0.3, 0.7 + hash2i(k, col + 5) * 0.25, 12), M.salt);
          heap.position.set(px, y0 + 0.52, z + (hash2i(k, col + 9) - 0.5) * 1.2); heap.castShadow = true; g.add(heap);
        }
      }
      panCount++;
    }
  }
  // 旧仓旁盐堆三座
  for (let i = 0; i < 3; i++) {
    const sx = W.x + 4.3 + i * 1.5, sz = W.z + 3.6 - i * 0.8, sy = heightAt(sx, sz);
    const heap = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.15 + i * 0.15, 16), M.salt);
    heap.position.set(sx, sy + 0.58, sz); heap.castShadow = true; g.add(heap);
  }
  return { group: g, panCount };
}

function buildForge(M, scene, colliders, updaters) {
  const g = new THREE.Group(); g.name = "forge"; scene.add(g);
  const F = FORGE, gy = heightAt(F.x, F.z);
  // 炉体（上窄下宽石砌）
  const fx = F.x, fz = F.z;
  meshAdd(g, new THREE.CylinderGeometry(2.3, 2.75, 0.6, 16), M.stoneDark, fx, gy + 0.3, fz);
  const body = meshAdd(g, new THREE.CylinderGeometry(1.5, 2.15, 4.0, 16, 5), M.stoneDark, fx, gy + 2.4, fz);
  meshAdd(g, new THREE.TorusGeometry(1.95, 0.2, 8, 22), M.iron, fx, gy + 2.0, fz, Math.PI / 2, 0, 0);
  meshAdd(g, new THREE.TorusGeometry(1.62, 0.15, 8, 22), M.iron, fx, gy + 3.7, fz, Math.PI / 2, 0, 0);
  // 炉口（朝南 +z）
  meshAdd(g, rbox(1.1, 1.35, 0.5, 0.16, 3), M.darkHole, fx, gy + 1.5, fz + 2.02);
  meshAdd(g, rbox(1.5, 0.26, 0.66, 0.08, 2), M.stone, fx, gy + 2.32, fz + 2.08);
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.9), M.fireBasic); fire.position.set(fx, gy + 1.42, fz + 2.29); g.add(fire);
  const fireGlow = new THREE.Sprite(M.lampGlow); fireGlow.scale.set(5.2, 5.2, 1); fireGlow.position.set(fx, gy + 1.7, fz + 2.7); g.add(fireGlow);
  // 烟囱与烟
  meshAdd(g, new THREE.CylinderGeometry(0.72, 1.0, 2.8, 12), M.brick, fx, gy + 5.6, fz - 0.2);
  meshAdd(g, new THREE.TorusGeometry(0.8, 0.12, 8, 20), M.iron, fx, gy + 7.0, fz - 0.2, Math.PI / 2, 0, 0);
  const smokeMat = M.lampGlow.clone(); smokeMat.color.setHex(0x5a5e64); smokeMat.opacity = 0.34; smokeMat.blending = THREE.NormalBlending;
  for (let i = 0; i < 8; i++) {
    const sm = new THREE.Sprite(smokeMat); sm.scale.set(2.2, 2.2, 1); sm.position.set(fx, gy + 7.6, fz - 0.2); g.add(sm);
    updaters.push((dt, t) => {
      const ph = (t * 0.36 + i / 8) % 1;
      sm.position.set(fx + Math.sin(ph * 4.2 + i) * 0.55 + ph * 1.6, gy + 7.4 + ph * 8.5, fz - 0.2 + Math.cos(ph * 3.1 + i) * 0.4 - ph * 0.8);
      const s = 1.7 + ph * 3.6; sm.scale.set(s, s, 1);
      sm.material.opacity = smokeMat.opacity;
    });
  }
  // 火苗跳动
  updaters.push((dt, t) => { const s = 0.85 + 0.2 * Math.sin(t * 11) + 0.1 * Math.sin(t * 17 + 1); fire.scale.set(s, 0.9 + 0.22 * Math.sin(t * 8), 1); });
  colliders.push({ x: fx, z: fz, r: 3.3, kind: "furnace" });
  // 工棚：四柱 + 单坡屋顶（炉西侧）
  const sx0 = fx - 6.6, sz0 = fz + 1.4, sy0 = heightAt(sx0, sz0);
  for (const dx of [-2.4, 2.4]) for (const dz of [-2.2, 2.2]) {
    const yy = heightAt(sx0 + dx, sz0 + dz);
    meshAdd(g, rbox(0.26, 3.3, 0.26, 0.05, 2), M.woodDark, sx0 + dx, yy + 1.65, sz0 + dz);
  }
  const shedRoof = meshAdd(g, rbox(6.2, 0.2, 5.6, 0.06, 2), M.roof, sx0, sy0 + 3.45, sz0, 0.14, 0, 0.05);
  // 风箱（皮囊鼓风，豁免禁技）
  {
    const bx = fx - 2.2, bz = fz + 2.6, by = heightAt(bx, bz);
    meshAdd(g, rbox(1.7, 0.5, 0.9, 0.08, 2), M.wood, bx, by + 0.55, bz);
    meshAdd(g, rbox(0.24, 0.12, 2.2, 0.04, 2), M.woodDark, bx, by + 0.86, bz - 0.7, 0.2, 0, 0);
    const bag = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), M.cloth); bag.scale.set(1.2, 0.6, 0.9); bag.position.set(bx + 0.2, by + 0.98, bz + 0.2); bag.castShadow = true; g.add(bag);
    // 喷嘴接炉
    meshAdd(g, new THREE.CylinderGeometry(0.14, 0.18, 1.8, 10), M.iron, fx - 0.8, by + 1.25, fz + 2.35, 0.5, 0, Math.PI / 2);
    colliders.push({ x: bx, z: bz, r: 1.3, kind: "bellows" });
  }
  // 铁砧 + 砧墩，淬火槽，矿堆，成品铁锭
  {
    const ax = sx0 - 0.6, az = sz0 + 0.4, ay = heightAt(ax, az);
    meshAdd(g, new THREE.CylinderGeometry(0.62, 0.72, 0.72, 12), M.woodDark, ax, ay + 0.36, az);
    meshAdd(g, rbox(1.15, 0.24, 0.46, 0.06, 2), M.iron, ax, ay + 0.88, az);
    meshAdd(g, rbox(0.5, 0.3, 0.36, 0.05, 2), M.iron, ax - 0.68, ay + 0.9, az);
    meshAdd(g, new THREE.ConeGeometry(0.15, 0.56, 8), M.iron, ax + 0.72, ay + 0.92, az, 0, 0, -Math.PI / 2);
    meshAdd(g, rbox(0.09, 0.72, 0.09, 0.02, 1), M.wood, ax + 0.55, ay + 1.42, az + 0.05, 0, 0, -0.5);
    meshAdd(g, rbox(0.34, 0.16, 0.24, 0.04, 2), M.iron, ax + 0.74, ay + 1.68, az + 0.05, 0, 0, -0.5);
    colliders.push({ x: ax, z: az, r: 1.1, kind: "anvil" });
    // 淬火槽
    meshAdd(g, rbox(2.0, 0.62, 0.9, 0.08, 2), M.stoneDark, ax + 1.3, ay + 0.31, az - 1.6);
    meshAdd(g, rbox(1.7, 0.06, 0.62, 0.02, 1), M.brine, ax + 1.3, ay + 0.63, az - 1.6, 0, 0, 0, false);
    // 铁锭堆
    for (let i = 0; i < 5; i++) {
      const ix = ax + 0.4 + (i % 2) * 0.72, iz = az - 2.6 + Math.floor(i / 2) * 0.4, iy = heightAt(ix, iz);
      meshAdd(g, rbox(0.62, 0.16, 0.26, 0.04, 2), M.iron, ix, iy + 0.12 + (i > 2 ? 0.16 : 0), iz, 0, (hash2i(i, 33) - 0.5) * 0.3, 0);
    }
    // 铁砂矿堆
    for (let i = 0; i < 4; i++) {
      const ox = fx + 3.4 + hash2i(i, 41) * 1.6, oz = fz + 1.6 + hash2i(i, 43) * 2.2, oy = heightAt(ox, oz);
      const rock = meshAdd(g, new THREE.DodecahedronGeometry(0.62 + hash2i(i, 45) * 0.45, 0), M.rock, ox, oy + 0.35, oz, hash2i(i, 1) * 2, hash2i(i, 2) * 3, 0);
      rock.material = M.rock;
    }
    colliders.push({ x: fx + 4.0, z: fz + 2.6, r: 1.9, kind: "ore" });
  }
  // 铁砂炉告示碑
  {
    const px = fx - 4.9, pz = fz + 6.0, py = heightAt(px, pz);
    const st = new THREE.Group(); st.position.set(px, py, pz); st.rotation.y = 0.4;
    meshAdd(st, rbox(1.5, 0.3, 1.1, 0.07, 2), M.stoneDark, 0, 0.15, 0);
    meshAdd(st, rbox(0.9, 1.9, 0.34, 0.08, 3), M.stone, 0, 1.2, 0);
    const tex = TX.makeInscriptionTexture(["铁砂炉", "炉温有禁"], { w: 128, h: 300, font: 800, size: 66, color: "#d8a066", pad: 0.06 });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 1.58), inscriptionMat(tex, 0.3)); pl.position.set(0, 1.22, 0.18); st.add(pl);
    const pl2 = pl.clone(); pl2.rotation.y = Math.PI; pl2.position.z = -0.18; st.add(pl2);
    g.add(st); colliders.push({ x: px, z: pz, r: 1.1, kind: "stone" });
  }
  return g;
}

function buildFields(M, colliders) {
  const pos = [], uvs = [], idx = []; const spots = [];
  let v = 0;
  const shards = Object.values(WORLD_META.shardPositions);
  for (let ix = 0; ix < 10; ix++) {
    for (let iz = 0; iz < 12; iz++) {
      const jx = (hash2i(ix * 3 + 1, iz * 5 + 2) - 0.5) * 5.5;
      const jz = (hash2i(ix * 7 + 3, iz * 11 + 4) - 0.5) * 4.0;
      const x = -294 + ix * 23.2 + jx, z = -66 + iz * 17.6 + jz;
      if (hash2i(ix * 13 + 7, iz * 17 + 9) < 0.26) continue;
      if (saltMask(x, z) > 0.08) continue;
      const h = heightAt(x, z);
      if (h < 1.3 || h > 4.6) continue;
      const sx = (heightAt(x + 3, z) - heightAt(x - 3, z)) / 6, sz = (heightAt(x, z + 3) - heightAt(x, z - 3)) / 6;
      if (Math.hypot(sx, sz) > 0.16) continue;
      if (nearestOnPoly(CANAL, x, z).d < 14.5) continue;
      if (nearestOnPoly(RIVER, x, z).d < 24) continue;
      if (Math.hypot(x - CITY.x, z - CITY.z) < 30) continue;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 22) continue;
      if (Math.hypot(x - FORGE.x, z - FORGE.z) < 14) continue;
      if (Math.hypot(x - SUNDIAL.x, z - SUNDIAL.z) < 11) continue;
      let bad = false;
      for (const sp of shards) if (Math.hypot(x - sp[0], z - sp[1]) < 6.2) { bad = true; break; }
      if (bad) continue;
      for (const c of colliders) if (Math.hypot(x - c.x, z - c.z) < c.r + 6.0) { bad = true; break; }
      if (bad) continue;
      // 避让已有田块
      for (const sp of spots) if (Math.abs(x - sp[0]) < 17 && Math.abs(z - sp[1]) < 12) { bad = true; break; }
      if (bad) continue;
      const hw = 7.4 + hash2i(ix + 21, iz + 3) * 1.6, hd = 4.6 + hash2i(ix + 31, iz + 5) * 1.1;
      const rot = (hash2i(ix + 41, iz + 7) - 0.5) * 0.42, cr = Math.cos(rot), sr = Math.sin(rot);
      const corners = [[-hw, -hd, 0, 0], [-hw, hd, 0, 1], [hw, hd, 1, 1], [hw, -hd, 1, 0]];
      for (const [lx, lz, u, w] of corners) {
        const wx = x + lx * cr - lz * sr, wz = z + lx * sr + lz * cr;
        pos.push(wx, heightAt(wx, wz) + 0.07, wz); uvs.push(u, w);
      }
      idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
      v += 4; spots.push([x, z]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, M.field); mesh.receiveShadow = true; mesh.name = "fields";
  return { mesh, spots };
}

function buildTrees(M, scene, colliders, fieldSpots) {
  const g = new THREE.Group(); g.name = "flora"; scene.add(g);
  const shards = Object.values(WORLD_META.shardPositions).concat([SITES.R14, SITES.C14, SITES.S14, REMNANT_POS]);
  function clearOf(x, z, pad) {
    for (const s of shards) if (Math.hypot(x - s[0], z - s[1]) < pad) return false;
    for (const c of colliders) if (Math.hypot(x - c.x, z - c.z) < c.r + pad * 0.62) return false;
    for (const f of fieldSpots) if (Math.hypot(x - f[0], z - f[1]) < 9.2) return false;
    return true;
  }
  function slopeAt(x, z) {
    const sx = (heightAt(x + 2, z) - heightAt(x - 2, z)) / 4, sz = (heightAt(x, z + 2) - heightAt(x, z - 2)) / 4;
    return Math.hypot(sx, sz);
  }
  const trees = []; // {x,z,y,sc,kind,tint}
  const tintList = [0x4f7a36, 0x5f8a3c, 0x6f9445, 0x7f9a48, 0x4a6f35];
  // 1) 渠岸柳（偏黄绿）
  for (let s = 9, k = 0; s < CANAL_LEN - 8 && trees.length < 46; s += 10.5, k++) {
    const p = polyPointAt(CANAL, s), nx = -p.tz, nz = p.tx;
    const side = k % 2 === 0 ? 1 : -1;
    const off = 9.6 + hash2i(k, 5) * 2.0;
    const x = p.x + nx * side * off + (hash2i(k, 7) - 0.5) * 1.6, z = p.z + nz * side * off + (hash2i(k, 9) - 0.5) * 1.6;
    if (bridgeAt(x, z)) continue;
    if (!walkable(x, z)) continue;
    if (nearestOnPoly(CANAL, x, z).d < 9.2) continue;
    if (!clearOf(x, z, 3.6)) continue;
    trees.push({ x, z, y: heightAt(x, z), sc: 0.95 + hash2i(k, 11) * 0.34, tint: 0x8c9a45, willow: true });
  }
  // 2) 村口与城郊
  const ringSpots = [
    [VILLAGE.x + 11, VILLAGE.z + 9], [VILLAGE.x - 12, VILLAGE.z + 9], [VILLAGE.x - 13, VILLAGE.z - 9], [VILLAGE.x + 11, VILLAGE.z - 10],
    [CITY.x - 27, CITY.z + 4], [CITY.x + 26, CITY.z - 12], [CITY.x - 4, CITY.z - 30], [CITY.x + 9, CITY.z + 30], [CITY.x + 29, CITY.z + 12], [CITY.x - 24, CITY.z + 24]
  ];
  for (let i = 0; i < ringSpots.length; i++) {
    const [x, z] = ringSpots[i];
    if (walkable(x, z) && clearOf(x, z, 3.4) && nearestOnPoly(CANAL, x, z).d > 9.5) trees.push({ x, z, y: heightAt(x, z), sc: 1.0 + hash2i(i, 51) * 0.35, tint: tintList[i % tintList.length] });
  }
  // 3) 盆地散树（拒绝采样）
  let tries = 0;
  while (trees.length < 128 && tries < 2200) {
    tries++;
    const x = -340 + hash2i(tries, 3) * 430, z = -120 + hash2i(tries, 17) * 300;
    if (!walkable(x, z)) continue;
    if (saltMask(x, z) > 0.05) continue;
    if (nearestOnPoly(CANAL, x, z).d < 10.4) continue;
    if (nearestOnPoly(RIVER, x, z).d < 14.5) continue;
    if (Math.hypot(x - CITY.x, z - CITY.z) < 25.5) continue;
    const h = heightAt(x, z); if (h > 8.5 || h < 1.2) continue;
    if (slopeAt(x, z) > 0.32) continue;
    if (!clearOf(x, z, 4.2)) continue;
    let near = false;
    for (const t of trees) if (Math.hypot(x - t.x, z - t.z) < 5.2) { near = true; break; }
    if (near) continue;
    trees.push({ x, z, y: h, sc: 0.85 + hash2i(tries, 29) * 0.55, tint: tintList[Math.floor(hash2i(tries, 37) * tintList.length)] });
  }
  const N = trees.length;
  // 树干：根部外扩的旋成体（12 段 × 6 环）
  const trunkPts = [
    new THREE.Vector2(0.46, 0.0), new THREE.Vector2(0.37, 0.12), new THREE.Vector2(0.26, 0.4),
    new THREE.Vector2(0.205, 0.95), new THREE.Vector2(0.17, 1.7), new THREE.Vector2(0.12, 2.45), new THREE.Vector2(0.05, 2.92)
  ];
  const trunkGeo = new THREE.LatheGeometry(trunkPts, 12);
  // 主枝：自干顶斜出的圆柱，实例化 N×3
  const branchGeo = new THREE.CylinderGeometry(0.035, 0.085, 1.25, 5, 1);
  branchGeo.translate(0, 0.625, 0);
  const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
  // 柳条：细长下垂锥（仅柳树），实例化
  const strandGeo = new THREE.ConeGeometry(0.17, 1.9, 5, 1, true);
  strandGeo.translate(0, -0.95, 0);
  const willows = trees.reduce((n, t) => n + (t.willow ? 1 : 0), 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, M.woodDark, N);
  const branches = new THREE.InstancedMesh(branchGeo, M.woodDark, N * 3);
  const canopies = new THREE.InstancedMesh(canopyGeo, M.leaf, N * 5);
  const strands = new THREE.InstancedMesh(strandGeo, M.leaf, Math.max(1, willows * 5));
  for (const m of [trunks, branches, canopies, strands]) { m.castShadow = true; m.receiveShadow = true; }
  const dummy = new THREE.Object3D(); const col = new THREE.Color();
  let ci = 0, bi = 0, si = 0;
  const blobsNor = [
    [0, 3.3, 0, 1.62, 1.42, 1.62], [0.88, 2.82, 0.3, 1.22, 1.06, 1.22], [-0.74, 2.96, -0.4, 1.18, 1.06, 1.16],
    [0.18, 2.72, -0.86, 1.08, 0.95, 1.1], [-0.3, 3.78, 0.42, 1.05, 0.95, 1.05]
  ];
  const blobsWil = [
    [0, 3.42, 0, 1.5, 1.52, 1.5], [0.84, 2.86, 0.26, 1.18, 1.36, 1.18], [-0.8, 2.98, -0.32, 1.16, 1.3, 1.12],
    [0.22, 2.68, -0.86, 1.06, 1.22, 1.06], [-0.26, 3.92, 0.36, 1.02, 1.08, 1.0]
  ];
  for (let i = 0; i < N; i++) {
    const t = trees[i];
    const hs = t.sc * (t.willow ? 1.14 : 1);
    dummy.position.set(t.x, t.y - 0.06, t.z);
    dummy.rotation.set(0, hash2i(i, 61) * 6.28, 0);
    dummy.scale.set(t.sc * (t.willow ? 0.96 : 1), hs, t.sc * (t.willow ? 0.96 : 1));
    dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    // 三支主枝：绕干顶斜出，承接各树冠团
    for (let b = 0; b < 3; b++) {
      const ang = hash2i(i, b + 41) * 6.28 + b * 2.094;
      const tilt = 0.55 + hash2i(i, b + 47) * 0.42;
      dummy.position.set(t.x, t.y + (1.86 + b * 0.2) * hs, t.z);
      dummy.rotation.set(0, ang, tilt);
      dummy.scale.set(t.sc * (t.willow ? 0.85 : 1), (0.95 + hash2i(i, b + 53) * 0.5) * t.sc, t.sc * (t.willow ? 0.85 : 1));
      dummy.updateMatrix(); branches.setMatrixAt(bi++, dummy.matrix);
    }
    const base = new THREE.Color(t.tint);
    const blobs = t.willow ? blobsWil : blobsNor;
    for (let b = 0; b < 5; b++) {
      const bl = blobs[b];
      const jx = (hash2i(i, b + 111) - 0.5) * 0.3, jy = (hash2i(i, b + 127) - 0.5) * 0.24, jz = (hash2i(i, b + 131) - 0.5) * 0.3;
      dummy.position.set(t.x + (bl[0] + jx) * t.sc, t.y + (bl[1] + jy) * hs / (t.willow ? 1.14 : 1) * (t.willow ? 1.14 : 1), t.z + (bl[2] + jz) * t.sc);
      dummy.rotation.set(hash2i(i, b + 71) * 3, hash2i(i, b + 83) * 6.28, 0);
      dummy.scale.set(bl[3] * t.sc, bl[4] * t.sc, bl[5] * t.sc);
      dummy.updateMatrix(); canopies.setMatrixAt(ci, dummy.matrix);
      col.copy(base).offsetHSL((hash2i(i, b + 91) - 0.5) * 0.04, (hash2i(i, b + 97) - 0.5) * 0.09, ((b === 4 ? 0.05 : 0) + hash2i(i, b + 101) - 0.5) * 0.09);
      canopies.setColorAt(ci, col);
      ci++;
    }
    // 柳条：冠缘下垂
    if (t.willow) {
      for (let b = 0; b < 5; b++) {
        const ang = b * 1.2566 + hash2i(i, b + 151) * 0.9, rr = (0.78 + hash2i(i, b + 157) * 0.42) * t.sc;
        dummy.position.set(t.x + Math.cos(ang) * rr, t.y + (3.05 + hash2i(i, b + 163) * 0.3) * hs, t.z + Math.sin(ang) * rr);
        dummy.rotation.set(Math.sin(ang) * 0.12, hash2i(i, b + 167) * 6.28, -Math.cos(ang) * 0.12);
        dummy.scale.set(t.sc, t.sc * (0.85 + hash2i(i, b + 173) * 0.45), t.sc);
        dummy.updateMatrix(); strands.setMatrixAt(si, dummy.matrix);
        col.copy(base).offsetHSL(0.012, 0.03, -0.05 + (hash2i(i, b + 179) - 0.5) * 0.08);
        strands.setColorAt(si, col);
        si++;
      }
    }
    colliders.push({ x: t.x, z: t.z, r: 0.55 + 0.2 * t.sc, kind: "tree" });
  }
  canopies.count = ci; branches.count = bi; strands.count = Math.max(1, si);
  for (const m of [trunks, branches, canopies, strands]) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }
  g.add(trunks, branches, canopies, strands);
  return trees.length;
}

function buildRocks(M, scene, colliders) {
  const g = new THREE.Group(); g.name = "rocks"; scene.add(g);
  const pts = [];
  const shards = Object.values(WORLD_META.shardPositions).concat([SITES.R14, SITES.C14, SITES.S14, REMNANT_POS]);
  function ok(x, z, pad) {
    for (const s of shards) if (Math.hypot(x - s[0], z - s[1]) < pad) return false;
    for (const c of colliders) if (Math.hypot(x - c.x, z - c.z) < c.r + pad * 0.7) return false;
    return true;
  }
  // 沿河岸（两侧外缘）
  for (let i = 0; i < RIVER.length - 1; i++) {
    const a = RIVER[i], b = RIVER[i + 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
    const n = Math.floor(L / 21);
    for (let k = 0; k < n; k++) {
      const s = ((k + hash2i(i, k + 5)) / n) * L, side = hash2i(i * 3 + k, 7) > 0.5 ? 1 : -1;
      const off = RIVER_HALF + 3.2 + hash2i(i + k * 3, 11) * 4.5;
      const x = a[0] + tx * s - tz * off * side, z = a[1] + tz * s + tx * off * side;
      if (Math.abs(x) > 560 || Math.abs(z) > 560) continue;
      if (!ok(x, z, 3.2)) continue;
      const sc = 0.55 + hash2i(i * 5 + k, 13) * 0.95;
      pts.push([x, z, sc]);
    }
  }
  // 盆地零星
  let tries = 0;
  while (pts.length < 86 && tries < 500) {
    tries++;
    const x = -360 + hash2i(tries, 121) * 470, z = -130 + hash2i(tries, 133) * 330;
    if (!walkable(x, z)) continue;
    if (nearestOnPoly(RIVER, x, z).d < RIVER_HALF + 3) continue;
    if (nearestOnPoly(CANAL, x, z).d < 10.5) continue;
    if (Math.hypot(x - CITY.x, z - CITY.z) < 26) continue;
    if (!ok(x, z, 3.8)) continue;
    const sc = 0.35 + hash2i(tries, 127) * 0.85;
    pts.push([x, z, sc]);
  }
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const inst = new THREE.InstancedMesh(geo, M.rock, pts.length);
  inst.castShadow = true; inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < pts.length; i++) {
    const [x, z, sc] = pts[i];
    const y = heightAt(x, z);
    dummy.position.set(x, y + sc * 0.32, z);
    dummy.rotation.set(hash2i(i, 141) * 3.1, hash2i(i, 143) * 6.28, hash2i(i, 147) * 3.1);
    dummy.scale.set(sc * (0.8 + hash2i(i, 149) * 0.5), sc * (0.55 + hash2i(i, 151) * 0.35), sc * (0.8 + hash2i(i, 157) * 0.5));
    dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
    if (sc > 0.62) colliders.push({ x, z, r: sc * 0.72, kind: "rock" });
  }
  inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere();
  g.add(inst);
  return pts.length;
}

function buildSandbars(M, scene) {
  const g = new THREE.Group(); g.name = "sandbars"; scene.add(g);
  const bars = [
    { name: "沙头洲", km: [91.7, -5.6] }, { name: "中泓洲", km: [87.2, -29.2] }, { name: "南尾洲", km: [95, -53.2] }
  ];
  const items = [];
  for (const b of bars) {
    const [x, z] = rk(b.km[0], b.km[1]);
    const nn = nearestOnPoly(RIVER, x, z);
    const a = RIVER[nn.i], c = RIVER[nn.i + 1];
    const tx = c[0] - a[0], tz = c[1] - a[1], tl = Math.hypot(tx, tz) || 1;
    // 低矮沙洲：椭圆丘，外缘没入水面
    const sg = new THREE.CircleGeometry(1, 40, 0, Math.PI * 2);
    sg.rotateX(-Math.PI / 2);
    const p = sg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i), lz = p.getZ(i); // 单位圆
      const r2 = Math.min(1, lx * lx + lz * lz);
      const hgt = -0.85 + 1.28 * Math.pow(1 - r2, 0.7);
      p.setY(i, hgt + (hash2i(Math.round((lx + 1) * 40), Math.round((lz + 1) * 40)) - 0.5) * 0.09 * (1 - r2));
    }
    sg.computeVertexNormals();
    const mesh = new THREE.Mesh(sg, M.sand);
    mesh.scale.set(9.4, 1, 3.5);
    mesh.position.set(x, RIVER_Y, z);
    mesh.rotation.y = rotX(tx / tl, tz / tl);
    mesh.receiveShadow = true; mesh.castShadow = false;
    g.add(mesh);
    // 洲上警示牌（归属存疑 · 禁垦禁筑 · 禁引陆界连线）与芦苇
    const sig = new THREE.Group();
    sig.position.set(x, RIVER_Y + 0.44, z);
    sig.add(rope(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.4, 0), 0.05, M.woodDark));
    const board = new THREE.Mesh(rbox(0.72, 0.5, 0.08, 0.03, 2), M.woodDark); board.position.y = 1.25; sig.add(board);
    const tex = TX.makeInscriptionTexture(["禁垦禁筑"], { w: 256, h: 120, font: 900, size: 82, color: "#f0cc7c", pad: 0.05 });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.42), inscriptionMat(tex, 0.3)); pl.position.set(0, 1.25, 0.05); sig.add(pl);
    const pl2 = pl.clone(); pl2.rotation.y = Math.PI; pl2.position.z = -0.05; sig.add(pl2);
    sig.rotation.y = 0.5;
    g.add(sig);
    // 芦苇丛（实例化短杆 + 褐色穗）
    for (let i = 0; i < 14; i++) {
      const ang = hash2i(i + Math.round(x), 5) * 6.28, rr = 2.2 + hash2i(i + Math.round(z), 7) * 1.0;
      const rx = Math.cos(ang) * rr * 2.4, rz = Math.sin(ang) * rr * 0.8;
      const stem = meshAdd(g, new THREE.CylinderGeometry(0.025, 0.035, 1.5 + hash2i(i, 9) * 0.5, 5), M.leaf, x + Math.cos(ang) * rr, RIVER_Y + 0.55, z + Math.sin(ang) * rr * 0.36, (hash2i(i, 11) - 0.5) * 0.25, 0, (hash2i(i, 13) - 0.5) * 0.25, false);
      stem.material = new THREE.MeshStandardMaterial({ color: 0x7f8f4c, roughness: 0.9 });
      // 用共享材质避免过多材质实例
      stem.material = M.leaf;
      const top = meshAdd(g, new THREE.CylinderGeometry(0.055, 0.05, 0.36, 6), M.woodDark, x + Math.cos(ang) * rr, RIVER_Y + 1.4, z + Math.sin(ang) * rr * 0.36, 0, 0, 0, false);
    }
    items.push({ x, z, name: b.name });
  }
  return items;
}

// ————————————————————————————————————————————————
// 总装：createWorld(scene, opts)
// ————————————————————————————————————————————————
export function createWorld(scene, opts = {}) {
  const M = buildMaterials();
  const colliders = [], updaters = [], waterMats = [];
  // 地形
  const groundTex = TX.makeGroundDetail();
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(110, 110); groundTex.needsUpdate = true;
  const terrain = buildTerrain(scene, groundTex);
  // 天空、双月、光照
  const sky = buildSky(scene);
  const lights = buildLights(scene);
  scene.fog = new THREE.FogExp2(0xb8c2cc, 0.00115);

  // 海面（阿舒恩湾）与河、渠水面
  {
    const seaMat = makeWaterMat(M.texs, 0x1e4d68, 0.94, [110, 110], 0.55);
    waterMats.push(seaMat);
    const sg = new THREE.PlaneGeometry(4200, 4200, 1, 1); sg.rotateX(-Math.PI / 2);
    const sea = new THREE.Mesh(sg, seaMat); sea.position.set(0, SEA_Y, 0); sea.receiveShadow = false; sea.renderOrder = 0; sea.name = "sea";
    scene.add(sea);
    const riverMat = makeWaterMat(M.texs, 0x2a5f74, 0.92, [2.2, 46], 0.8);
    waterMats.push(riverMat);
    const river = new THREE.Mesh(ribbonGeo(RIVER, RIVER_HALF + 0.45, RIVER_Y, 26, 0.13), riverMat);
    river.receiveShadow = true; river.renderOrder = 1; river.name = "river"; scene.add(river);
  }
  // 渠系
  buildCanal(M, scene, colliders, updaters, waterMats);

  // 界石：五座存石 + R14 法定补位基槽（新石预建隐藏）+ 坍岸残基 + 两志旧位牌
  const stones = [];
  for (const info of STONES) {
    const st = buildStone(M, info, colliders);
    scene.add(st.group);
    stones.push({ ...st, num: info.num, info, inspected: false, isR14: false });
  }
  const base = buildBackfillBase(M, colliders); scene.add(base.group);
  const newStone = buildStone(M, { num: 14, cn: "十四" }, colliders, R14_POS);
  newStone.group.visible = false; scene.add(newStone.group);
  stones.push({ group: base.group, x: base.x, z: base.z, y: base.y, num: 14, info: null, inspected: false, isR14: true, newStone });
  const remnant = buildRemnant(M, colliders); scene.add(remnant.group);
  const c14 = buildClaimMarker(M, DISPUTE_SPOTS.C14, "C14", colliders); scene.add(c14.group);
  const s14 = buildClaimMarker(M, DISPUTE_SPOTS.S14, "S14", colliders); scene.add(s14.group);

  // 连线重勘
  const survey = buildSurvey(M); scene.add(survey.group);
  let surveyOn = false;

  // 残篇
  const shards = buildShards(M, scene);
  for (const s of shards) scene.add(s.group);

  // 城池与各场所
  buildCity(M, scene, colliders, updaters);
  buildVillage(M, scene, colliders);
  buildSalen(M, scene, colliders, updaters);
  buildSundial(M, scene, colliders);
  buildSaltworks(M, scene, colliders, updaters);
  buildForge(M, scene, colliders, updaters);
  const fields = buildFields(M, colliders); scene.add(fields.mesh);
  const nTrees = buildTrees(M, scene, colliders, fields.spots);
  const nRocks = buildRocks(M, scene, colliders);
  const sandbars = buildSandbars(M, scene);

  // 水面法线随时间的滚动基准
  for (const m of waterMats) { m.userData._nm = m.normalMap; }

  const _focus = new THREE.Vector3();
  function update(dt, t, camera) {
    for (const fn of updaters) fn(dt, t);
    // 天体：穹顶随镜头平移；双月缓行
    if (camera) {
      sky.group.position.set(camera.position.x, 0, camera.position.z);
      _focus.set(camera.position.x, 0, camera.position.z);
    }
    const aT = t * 0.008 + 0.7, aS = t * 0.013 + 2.3;
    sky.moonT.position.set(Math.cos(aT) * 980, 520 + Math.sin(aT * 1.7) * 130, Math.sin(aT) * 900);
    sky.moonS.position.set(Math.cos(aS) * 760, 430 + Math.sin(aS * 2.1) * 90, Math.sin(aS) * 720);
    sky.moonT.lookAt(camera ? camera.position.x : 0, 0, camera ? camera.position.z : 0);
    sky.moonS.lookAt(camera ? camera.position.x : 0, 0, camera ? camera.position.z : 0);
    // 残篇浮动
    for (const s of shards) {
      if (s.taken) continue;
      s.group.position.y = s.baseY + 1.35 + Math.sin(t * 1.7 + s.phase) * 0.16;
      s.roll.rotation.y = t * 0.85 + s.phase;
      const gs = 2.8 + 0.55 * Math.sin(t * 3.1 + s.phase);
      s.glow.scale.set(gs, gs, 1);
      if (s.halo) s.halo.material.opacity = 0.14 + 0.07 * Math.sin(t * 2.4 + s.phase);
    }
    // 重勘标记动效
    if (surveyOn) {
      survey.orb.rotation.y = t * 1.3;
      survey.orb.position.y = 12.6 + Math.sin(t * 1.8) * 0.35;
    }
    // 水面流动
    for (let i = 0; i < waterMats.length; i++) {
      const m = waterMats[i], nm = m.normalMap;
      if (!nm) continue;
      nm.offset.x = (t * (0.018 + i * 0.004)) % 1;
      nm.offset.y = (t * (0.03 + i * 0.006)) % 1;
    }
    // 阴影跟随镜头焦点
    const fx = _focus.x, fz = _focus.z;
    lights.sun.position.set(fx + SUN_DIR.x * 240, SUN_DIR.y * 240, fz + SUN_DIR.z * 240);
    lights.sun.target.position.set(fx, 0, fz);
    lights.sun.target.updateMatrixWorld();
  }

  function setSurvey(on = true) {
    surveyOn = !!on;
    survey.group.visible = surveyOn;
    base.group.visible = !surveyOn;
    newStone.group.visible = surveyOn;
    if (surveyOn) {
      const r14 = stones.find((s) => s.isR14);
      if (r14) r14.inspected = true;
    }
    return surveyOn;
  }

  return {
    M, terrain, sky, lights, colliders, updaters, waterMats, stones, base, newStone, remnant, c14, s14,
    survey, shards, sandbars, fields,
    stats: { trees: nTrees, rocks: nRocks, colliders: colliders.length },
    update, setSurvey,
    get surveyOn() { return surveyOn; },
    mapData: { river: RIVER, canal: CANAL, bounds: BND, bridges: BRIDGES, city: CITY, riverHalf: RIVER_HALF, canalHalf: CANAL_WATER_HALF }
  };
}