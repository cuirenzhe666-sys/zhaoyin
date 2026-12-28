// 肇垠纪事 · 世界框架 v1.1 —— 原创概念片配乐 v2（128 s · 44.1 kHz · 立体声）
// 全部由程序合成：铺底 pad、拨弦 pluck（Karplus-Strong）、钟磬 bell、鼓 drum、气声噪声 riser、海潮。
// 章节节拍：0 / 8 / 19 / 31 / 42 / 53 / 64 / 78 / 92 / 102 / 114 / 128；「存疑」印 97.24 s；片尾 122.6 s。
import fs from "node:fs";

const SR = 44100, DUR = 128.0, N = Math.round(SR * DUR);
const TAU = Math.PI * 2;
const L = new Float32Array(N), R = new Float32Array(N);     // 干声总线
const SL = new Float32Array(N), SRv = new Float32Array(N);  // 混响发送

// 音名 → 频率（A4 = 440）
const NOTE = {};
{
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  for (let o = 0; o <= 8; o++) names.forEach((n, i) => { NOTE[n + o] = 440 * Math.pow(2, (i - 9) / 12 + (o - 4)); });
}
const FLAT = { Bb: "A#", Eb: "D#", Ab: "G#", Db: "C#", Gb: "F#" };
const F = (n) => {
  if (typeof n === "number") return n;
  const s = n.replace(/^([A-G]b)/, (m) => FLAT[m]);
  const v = NOTE[s];
  if (v === undefined) throw new Error("bad note " + n);
  return v;
};

// 可复现随机
let seed = 20261228;
function rnd() { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

const clampI = (x, a, b) => (x < a ? a : x > b ? b : x);
const panGains = (pan) => { const p = (clampI(pan, -1, 1) + 1) * Math.PI / 4; return [Math.cos(p), Math.sin(p)]; };

// ———— 铺底 pad：每音 2 个微失谐振荡器 + 中央，缓起缓落 ————
function pad(t0, t1, notes, gain, opt = {}) {
  const a = opt.a ?? 2.6, r = opt.r ?? 3.0, snd = opt.snd ?? 0.6, bright = opt.bright ?? 0.28;
  const i0 = Math.max(0, Math.round(t0 * SR)), i1 = Math.min(N, Math.round((t1 + r) * SR));
  const span = (t1 - t0) + r;
  for (const it of notes) {
    const f = F(it[0]), amp = it[1] ?? 1, pan = it[2] ?? 0;
    const wL = TAU * f * 0.9982 / SR, wR = TAU * f * 1.0018 / SR, wC = TAU * f / SR;
    let pL = rnd() * TAU, pR = rnd() * TAU, pC = rnd() * TAU, p2 = rnd() * TAU, p3 = rnd() * TAU;
    const lfoW = TAU * (0.06 + f * 0.00004), lfoP = rnd() * TAU;
    const [gL0, gR0] = panGains(pan), cb = amp * gain * 0.5;
    for (let i = i0; i < i1; i++) {
      const t = (i - i0) / SR, td = span - t;
      let e = t < a ? t / a : 1; if (td < r) { const e2 = Math.max(0, td) / r; if (e2 < e) e = e2; }
      e = e * e * (3 - 2 * e);
      pL += wL; pR += wR; pC += wC;
      const x = Math.sin(pL) + bright * Math.sin(2 * pL + 0.4) + bright * 0.32 * Math.sin(3 * pL + 1.1);
      const y = Math.sin(pR) + bright * Math.sin(2 * pR + 1.7) + bright * 0.32 * Math.sin(3 * pR + 0.3);
      const c = Math.sin(pC);
      const am = (1 + 0.17 * Math.sin(lfoW * (i - i0) + lfoP)) * cb * e;
      const vL = (x * 0.6 + c * 0.4) * gL0 * am, vR = (y * 0.6 + c * 0.4) * gR0 * am;
      L[i] += vL; R[i] += vR; SL[i] += vL * snd; SRv[i] += vR * snd;
    }
  }
}

// ———— 拨弦 pluck：Karplus-Strong，带回声乒乓 ————
const KS = new Float32Array(SR * 3);
function pluck(t, note, gain = 0.2, pan = 0, opt = {}) {
  const f = F(note), damp = opt.damp ?? 0.9962, dur = opt.dur ?? 2.4, snd = opt.snd ?? 0.5, echo = opt.echo ?? 1;
  const P = Math.max(2, Math.round(SR / f));
  const buf = new Float32Array(P);
  let lp = 0;
  for (let k = 0; k < P; k++) { const n = rnd() * 2 - 1; lp = lp * 0.55 + n * 0.45; buf[k] = lp; }
  // 一周期均值归零，去直流
  let mean = 0; for (let k = 0; k < P; k++) mean += buf[k]; mean /= P; for (let k = 0; k < P; k++) buf[k] -= mean;
  let idx = 0, prev = 0;
  const len = Math.round(dur * SR) + P;
  let e = 0;
  for (let n = 0; n < len; n++) {
    const cur = buf[idx];
    const v = cur * 0.5 + prev * 0.5; prev = cur;
    buf[idx] = v * (damp + (opt.bright ?? 0) * 0.02);
    idx = (idx + 1) % P;
    const tAbs = t + n / SR; const i = Math.round(tAbs * SR); if (i >= N) break;
    // 起音包络与尾部淡出
    const rel = Math.min(1, (len - n) / (SR * 0.25));
    const a = Math.min(1, 0.25 + n / (SR * 0.004));
    const val = cur * gain * a * rel * 1.35;
    // 乒乓回声
    let gl = 0, gr = 0;
    for (let k = 0; k <= 3; k++) {
      const d = [0, 0.33, 0.66, 1.32][k], g = [1, 0.42, 0.24, 0.13][k] * echo;
      if (g < 0.005) continue;
      const ii = i + Math.round(d * SR * 0.98); if (ii >= N) continue;
      const pn = pan + (k % 2 ? 0.45 : -0.45) * (k ? 1 : 0);
      const [a1, a2] = panGains(pn);
      L[ii] += val * g * a1; R[ii] += val * g * a2; SL[ii] += val * g * a1 * snd; SRv[ii] += val * g * a2 * snd;
    }
    void e;
  }
}

// ———— 钟磬 bell：非谐分音 + 指数衰减 ————
function bell(t, note, gain = 0.2, pan = 0, decay = 2.2, snd = 0.9) {
  const f = F(note), i0 = Math.round(t * SR), len = Math.round(decay * 3.2 * SR);
  const parts = [[1, 1, 1], [2.01, 0.5, 0.72], [2.76, 0.34, 0.55], [4.07, 0.22, 0.4], [5.43, 0.13, 0.3], [0.5, 0.3, 1.3]];
  const [gL, gR] = panGains(pan);
  for (const [r, a, dsc] of parts) {
    const w = TAU * f * r / SR, wd = 1 / (decay * dsc * SR);
    let env = 1, ph = rnd() * 0.3;
    const i1 = Math.min(N, i0 + len);
    for (let i = Math.max(0, i0); i < i1; i++) {
      const n = i - i0;
      const at = Math.min(1, n / (SR * 0.006));
      const v = Math.sin(w * n + ph) * a * gain * at * env;
      L[i] += v * gL; R[i] += v * gR; SL[i] += v * gL * snd; SRv[i] += v * gR * snd;
      env *= wd < 0.0001 ? 0.9999 : (1 - wd); if (env < 0.0002) break;
    }
  }
}

// ———— 鼓 drum：下滑正弦 + 噪声瞬态 ————
function drum(t, gain = 0.5, opt = {}) {
  const f0 = opt.f0 ?? 95, f1 = opt.f1 ?? 42, dec = opt.dec ?? 0.28, i0 = Math.round(t * SR), len = Math.round((dec * 5 + 0.1) * SR);
  const i1 = Math.min(N, i0 + len);
  let ph = 0, nlp = 0, nenv = 1;
  for (let i = Math.max(0, i0); i < i1; i++) {
    const n = i - i0, tt = n / SR;
    const f = f1 + (f0 - f1) * Math.exp(-tt / (dec * 0.45));
    ph += TAU * f / SR;
    const env = Math.exp(-tt / dec) * Math.min(1, n / (SR * 0.003));
    const nz = (rnd() * 2 - 1); nlp = nlp * 0.86 + nz * 0.14;
    const body = Math.sin(ph) * env + nlp * nenv * 0.9;
    nenv *= 0.9992;
    const v = body * gain;
    L[i] += v * 0.707 + nlp * nenv * gain * 0.1; R[i] += v * 0.707 - nlp * nenv * gain * 0.1; SL[i] += v * 0.3; SRv[i] += v * 0.3;
  }
}

// ———— 气声 riser：带通噪声渐强 ————
function riser(t0, t1, gain = 0.07, opt = {}) {
  const i0 = Math.round(t0 * SR), i1 = Math.min(N, Math.round(t1 * SR));
  let b1 = 0, b2 = 0;
  for (let i = i0; i < i1; i++) {
    const u = (i - i0) / (i1 - i0);
    const fc = (opt.fc0 ?? 300) + ((opt.fc1 ?? 2600) - (opt.fc0 ?? 300)) * u * u;
    const w = TAU * fc / SR, q = 0.6;
    const nz = rnd() * 2 - 1;
    // 状态变量带通
    const hp = nz - b2 - q * b1; b1 += w * hp; b2 += w * b1;
    const e = u * u * u * (1 - Math.pow(1 - Math.min(1, (i1 - i) / (SR * 0.05)), 2));
    const v = b1 * gain * e * 2.2;
    L[i] += v * 0.75; R[i] += v * 0.6; SL[i] += v * 0.6; SRv[i] += v * 0.5;
  }
}

// ———— 海潮：低通噪声，慢呼吸式起伏 ————
function sea(t0, t1, gain = 0.05) {
  const i0 = Math.round(t0 * SR), i1 = Math.min(N, Math.round(t1 * SR));
  let lp1 = 0, lp2 = 0, hp = 0, prev = 0;
  for (let i = i0; i < i1; i++) {
    const tt = i / SR;
    const nz = rnd() * 2 - 1;
    lp1 += 0.035 * (nz - lp1); lp2 += 0.02 * (lp1 - lp2); hp = lp2 - prev * 0.995; prev = lp2;
    const edge = Math.min(1, (i - i0) / (SR * 2.5), (i1 - i) / (SR * 2.5));
    const swell = 0.55 + 0.45 * Math.sin(TAU * tt / 5.6 + 1.0) * Math.sin(TAU * tt / 17 + 0.4);
    const v = (hp * 0.75 + lp2 * 0.5) * gain * edge * swell * 2.2;
    L[i] += v * 0.86; R[i] += v * 0.7; SL[i] += v * 0.3; SRv[i] += v * 0.25;
  }
}

// ———— 高天微光：极轻的高频簇 ————
function shimmer(t0, t1, gain = 0.012, opt = {}) {
  const i0 = Math.round(t0 * SR), i1 = Math.min(N, Math.round(t1 * SR));
  const fs2 = opt.fs ?? [NOTE.A5, NOTE.D6, NOTE.F6, NOTE.A6];
  for (const f of fs2) {
    let p = rnd() * TAU, p2 = rnd() * TAU; const w = TAU * f / SR, w2 = TAU * f * 1.004 / SR, lfo = TAU * (0.11 + rnd() * 0.12), lp = rnd() * TAU;
    for (let i = i0; i < i1; i++) {
      const tt = i / SR, edge = Math.min(1, (i - i0) / (SR * 2.5), (i1 - i) / (SR * 2.5));
      p += w; p2 += w2;
      const v = (Math.sin(p) * 0.6 + Math.sin(p2) * 0.4) * gain * edge * (0.5 + 0.5 * Math.sin(lfo * tt + lp));
      L[i] += v * (0.8 + 0.2 * Math.sin(p)); R[i] += v * (0.8 + 0.2 * Math.sin(p2));
      SL[i] += v * 0.8; SRv[i] += v * 0.8;
    }
  }
}

// ====================================================================
//  乐谱
// ====================================================================
const CH = { Dm: [["D2", 1], ["A2", 0.8], ["D3", 0.62], ["F3", 0.42], ["A3", 0.26]], Bb: [["Bb1", 0.9], ["F2", 0.8], ["Bb2", 0.62], ["D3", 0.46], ["F3", 0.3]], F: [["F1", 0.85], ["C2", 0.8], ["F2", 0.62], ["A2", 0.46], ["C3", 0.26]], Gm: [["G1", 0.85], ["D2", 0.8], ["G2", 0.62], ["Bb2", 0.46], ["D3", 0.26]], C: [["C2", 0.9], ["G2", 0.8], ["C3", 0.6], ["E3", 0.36]], DM: [["D2", 1], ["A2", 0.8], ["D3", 0.62], ["F#3", 0.44], ["A3", 0.28]], Dt: [["D2", 0.95], ["A2", 0.8], ["D3", 0.6], ["Eb3", 0.22]] };
const PADV = 0.2; // 铺底基准
const chord = (name, g = 1) => CH[name].map(([n, a]) => [n, a * g]);

// —— 序 0–8 ——
pad(0.15, 8.2, chord("Dm", 0.85), PADV * 0.95, { a: 2.0, r: 3.2 });
bell(0.7, "D4", 0.22, -0.1, 2.6); bell(3.3, "A4", 0.14, 0.25, 2.2);
pluck(1.9, "D3", 0.2, -0.2, { echo: 0.8 }); pluck(4.9, "A3", 0.14, 0.2, { echo: 0.7 });
drum(6.9, 0.24, { dec: 0.4 }); riser(6.4, 8.0, 0.06); bell(8.0, "D4", 0.26, 0, 2.8);

// —— 01 宇宙 8–19 ——
pad(8.0, 14.0, chord("Dm", 0.8), PADV * 0.9, { a: 1.6, r: 2.6 });
pad(13.6, 19.6, chord("Bb", 0.8), PADV * 0.9, { a: 2.0, r: 2.8 });
shimmer(8.6, 19.0, 0.011);
[[8.4, "D4"], [9.6, "A4"], [10.8, "C5"], [11.8, "D5"], [13.0, "A4"], [14.2, "F4"], [15.2, "G4"], [16.4, "D5"], [17.4, "C5"], [18.3, "A4"]].forEach(([t, n], i) => pluck(t, n, 0.13 + (i % 3) * 0.02, i % 2 ? 0.32 : -0.32, { dur: 2.8 }));
drum(11.4, 0.16, { dec: 0.45 }); riser(17.8, 19.0, 0.055); bell(19.0, "G4", 0.2, 0.1, 2.4);

// —— 02 历法 19–31：十二月名各一击 ——
pad(19.0, 25.4, chord("Gm", 0.85), PADV * 0.88, { a: 1.4, r: 2.4 });
pad(24.8, 31.6, chord("Dm", 0.85), PADV * 0.88, { a: 1.8, r: 2.8 });
const MON = ["D4", "A4", "C5", "D5", "F4", "G4", "A4", "C5", "D5", "F5", "D5", "A4"];
MON.forEach((n, i) => { const t = 19.35 + i * 0.93; pluck(t, n, 0.17, i % 2 ? 0.35 : -0.35, { dur: 2.2 }); if (i % 3 === 0) bell(t, n.replace(4, 5), 0.05, 0, 1.6, 0.6); });
drum(19.0, 0.28, { dec: 0.36 }); drum(25.0, 0.18, { dec: 0.42 }); riser(30.0, 31.0, 0.05); bell(31.0, "D4", 0.24, -0.05, 2.6);

// —— 03 法度 31–42 ——
pad(31.0, 36.6, chord("Dm", 0.95), PADV * 0.85, { a: 1.4, r: 2.3 });
pad(36.2, 42.4, chord("Dt", 0.9), PADV * 0.85, { a: 1.6, r: 2.6 });
[[31.5, "D3"], [32.4, "A3"], [33.3, "D4"], [34.2, "C4"], [35.1, "A3"], [36.0, "D3"], [37.0, "F3"], [38.0, "A3"], [39.0, "D4"], [40.0, "C4"], [41.0, "A3"]].forEach(([t, n], i) => pluck(t, n, 0.16, i % 2 ? 0.3 : -0.3, { dur: 2.0, bright: 0.4 }));
drum(31.0, 0.34, { dec: 0.36 }); drum(34.6, 0.2, { dec: 0.3 }); drum(38.2, 0.24, { dec: 0.32 });
bell(39.4, "Eb4", 0.09, 0.2, 1.4, 0.7); riser(41.0, 42.0, 0.055); bell(42.0, "F4", 0.24, 0, 2.6);

// —— 04 疆域 42–53 ——
pad(42.0, 47.8, chord("Bb", 0.9), PADV * 0.9, { a: 1.5, r: 2.4 });
pad(47.2, 53.4, chord("F", 0.9), PADV * 0.9, { a: 1.7, r: 2.8 });
[["D4", 42.3], ["F4", 42.75], ["G4", 43.2], ["A4", 43.65], ["D5", 44.1]].forEach(([n, t], i) => pluck(t, n, 0.2, -0.45 + i * 0.22, { dur: 2.6, echo: 0.8 }));
[[44.9, "Bb3"], [45.8, "F4"], [46.7, "D4"], [47.6, "C4"], [48.5, "F4"], [49.4, "A4"], [50.3, "G4"], [51.2, "F4"], [52.0, "C5"]].forEach(([t, n], i) => pluck(t, n, 0.15, i % 2 ? 0.34 : -0.34, { dur: 2.4 }));
drum(42.0, 0.3, { dec: 0.38 }); drum(47.2, 0.2, { dec: 0.4 }); riser(51.8, 53.0, 0.055); bell(53.0, "D4", 0.25, 0, 2.8);

// —— 05 城郭 53–64 ——
pad(53.0, 58.8, chord("Dm", 0.82), PADV * 0.82, { a: 1.5, r: 2.4 });
pad(58.4, 64.3, chord("Bb", 0.86), PADV * 0.82, { a: 1.7, r: 2.6 });
[[53.5, "A4"], [54.4, "D5"], [55.2, "C5"], [56.0, "A4"], [57.1, "F4"], [58.2, "G4"], [59.2, "A4"], [60.1, "D5"], [61.0, "C5"], [61.9, "A4"], [62.7, "G4"]].forEach(([t, n], i) => pluck(t, n, 0.15, i % 2 ? 0.34 : -0.34, { dur: 2.6 }));
drum(53.0, 0.3, { dec: 0.4 }); bell(58.8, "D5", 0.1, 0.25, 1.8, 0.8); riser(62.9, 64.0, 0.05); bell(64.0, "D4", 0.2, 0, 2.6);

// —— 06 人物 A《界石书》64–78：让位于对白，极轻 ——
pad(64.0, 71.0, chord("Dm", 0.5), PADV * 0.62, { a: 1.8, r: 2.6, bright: 0.16 });
pad(70.4, 78.3, chord("Gm", 0.5), PADV * 0.62, { a: 2.0, r: 3.0, bright: 0.16 });
[[65.05, "D4"], [67.75, "A4"], [70.45, "F4"], [73.45, "G4"], [76.5, "D4"]].forEach(([t, n], i) => pluck(t, n, 0.085, i % 2 ? 0.3 : -0.3, { dur: 2.2, echo: 0.6 }));
bell(64.6, "D5", 0.045, -0.2, 1.6, 0.8); bell(78.0, "F4", 0.16, 0, 2.4);

// —— 06 人物 B《穆拉港》78–92：海潮与渔港夜色 ——
sea(78.0, 93.0, 0.055);
pad(78.0, 85.0, chord("Bb", 0.55), PADV * 0.64, { a: 2.0, r: 2.8, bright: 0.2 });
pad(84.4, 92.4, chord("F", 0.55), PADV * 0.64, { a: 2.0, r: 3.0, bright: 0.2 });
[[79.05, "F4"], [81.75, "D4"], [84.45, "C5"], [87.45, "A4"], [90.0, "F4"]].forEach(([t, n], i) => pluck(t, n, 0.095, i % 2 ? 0.34 : -0.34, { dur: 2.4, echo: 0.65 }));
// 三枚朱批提示音：官册 / 私记 / 定疑
bell(87.62, "A5", 0.05, 0.2, 1.2, 0.8); bell(88.64, "D5", 0.055, -0.15, 1.2, 0.8); bell(89.66, "D6", 0.045, 0.1, 1.4, 0.9);
riser(90.9, 92.0, 0.05); drum(92.0, 0.34, { dec: 0.42 }); bell(92.0, "D4", 0.24, 0, 2.8);

// —— 07 史料 92–102：三序裁决，一印定疑（印章 97.24 s）——
pad(92.0, 97.4, chord("Dt", 0.95), PADV * 0.86, { a: 1.4, r: 2.4 });
pad(97.0, 102.4, chord("Dm", 0.95), PADV * 0.86, { a: 1.6, r: 2.8 });
for (let k = 0; k < 10; k++) { const t = 92.55 + k * 0.91; if (t > 96.9 && t < 97.9) continue; pluck(t, k % 4 === 2 ? "D4" : "A3", 0.12, k % 2 ? 0.28 : -0.28, { dur: 1.6, bright: 0.5, echo: 0.6 }); }
// 印章落点：低鼓 + 不协和钟
drum(97.22, 0.62, { dec: 0.5, f0: 84, f1: 38 }); bell(97.26, "D3", 0.2, -0.15, 2.6, 0.9); bell(97.26, "G#3", 0.13, 0.2, 2.2, 0.9);
bell(93.6, "D4", 0.07, 0, 1.6, 0.8); bell(96.2, "A4", 0.07, 0.1, 1.6, 0.8);
drum(100.9, 0.2, { dec: 0.36 }); riser(100.9, 102.0, 0.055); bell(102.0, "F4", 0.24, 0, 2.6);

// —— 08 案例 102–114 ——
pad(102.0, 108.0, chord("F", 0.9), PADV * 0.88, { a: 1.5, r: 2.4 });
pad(107.4, 114.3, chord("C", 0.86), PADV * 0.86, { a: 1.7, r: 2.6 });
[[102.5, "F4"], [103.3, "A4"], [104.1, "C5"], [104.9, "F4"], [105.7, "G4"], [106.5, "A4"], [107.3, "C5"], [108.1, "D5"], [108.9, "C5"], [109.6, "A4"], [110.4, "G4"], [111.1, "F4"], [111.8, "C5"], [112.5, "A4"]].forEach(([t, n], i) => pluck(t, n, 0.15, i % 2 ? 0.34 : -0.34, { dur: 2.3 }));
drum(102.0, 0.3, { dec: 0.38 }); drum(107.4, 0.18, { dec: 0.4 }); bell(110.1, "D5", 0.1, 0.2, 2.0, 0.8);
drum(113.9, 0.3, { dec: 0.42 }); riser(112.6, 114.0, 0.065); bell(114.0, "D4", 0.28, 0, 3.0);

// —— 09 校验 114–128：四卡、复算、收束、片尾 ——
pad(114.0, 119.6, chord("Dm", 0.95), PADV * 0.9, { a: 1.3, r: 2.4 });
pad(119.2, 122.8, chord("F", 0.95), PADV * 0.92, { a: 1.4, r: 2.2 });
pad(122.3, 129.6, chord("DM", 1.12), PADV * 1.02, { a: 1.2, r: 4.2 });
// 四卡上弹
[["D4", 114.95], ["F4", 115.12], ["A4", 115.29], ["D5", 115.46]].forEach(([n, t], i) => pluck(t, n, 0.2, -0.4 + i * 0.27, { dur: 2.8, echo: 0.85 }));
drum(114.0, 0.3, { dec: 0.4 });
// 复算段轻脉冲
for (let k = 0; k < 8; k++) pluck(116.6 + k * 0.36, k % 2 ? "A4" : "D5", 0.085, k % 2 ? 0.4 : -0.4, { dur: 1.2, bright: 0.6, echo: 0.5 });
bell(119.3, "A4", 0.13, -0.2, 2.4, 0.9); bell(120.6, "D5", 0.16, 0.15, 2.8, 0.9);
// 片尾
bell(122.62, "D5", 0.24, 0, 3.2, 1.0); bell(122.9, "A5", 0.1, 0.3, 2.6, 1.0);
[["D4", 122.8], ["F#4", 123.05], ["A4", 123.3], ["D5", 123.55], ["A4", 123.9], ["F#4", 124.3], ["D4", 124.9], ["A3", 125.6]].forEach(([n, t], i) => pluck(t, n, 0.16 - i * 0.008, i % 2 ? 0.36 : -0.36, { dur: 3.2, echo: 1.0 }));
drum(122.4, 0.34, { dec: 0.55 });
shimmer(122.4, 128.0, 0.009, { fs: [NOTE.D5 * 2, NOTE.A5, NOTE.Fs6 || 1479.98, NOTE.D6 * 2] });

// ====================================================================
//  混响（梳状 + 全通）与母带
// ====================================================================
function reverb(inL, inR, outL, outR) {
  const combsL = [1557, 1617, 1491, 1422, 1277, 1356], combsR = [1580, 1640, 1514, 1445, 1300, 1379], ap = [225, 556, 441, 341];
  const fb = 0.86, damp = 0.25;
  for (const ch of [0, 1]) {
    const inp = ch ? inR : inL, out = ch ? outR : outL, cs = ch ? combsR : combsL;
    const bufs = cs.map((d) => ({ b: new Float32Array(d), i: 0, lp: 0 }));
    const aps = ap.map((d) => ({ b: new Float32Array(d), i: 0 }));
    for (let n = 0; n < N; n++) {
      const x = inp[n] * 0.22;
      let acc = 0;
      for (const c of bufs) {
        const y = c.b[c.i]; c.lp = y * (1 - damp) + c.lp * damp; c.b[c.i] = x + c.lp * fb; c.i = (c.i + 1) % c.b.length; acc += y;
      }
      let y = acc;
      for (const a of aps) { const b = a.b[a.i]; const o = -y + b; a.b[a.i] = y + b * 0.5; a.i = (a.i + 1) % a.b.length; y = o; }
      out[n] = y;
    }
  }
}
const rvL = new Float32Array(N), rvR = new Float32Array(N);
reverb(SL, SRv, rvL, rvR);

// 混合、淡入淡出、软限幅、归一化
const outL = new Float32Array(N), outR = new Float32Array(N);
let peak = 0, rms = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  let g = 1; if (t < 0.35) g = t / 0.35; if (t > 126.0) g = Math.max(0, 1 - (t - 126.0) / 1.9); g = g * g * (3 - 2 * g);
  let a = (L[i] + rvL[i] * 0.36) * g, b = (R[i] + rvR[i] * 0.36) * g;
  outL[i] = a; outR[i] = b;
  const m = Math.max(Math.abs(a), Math.abs(b)); if (m > peak) peak = m; rms += a * a + b * b;
}
rms = Math.sqrt(rms / (2 * N));
const drive = 1.9, norm = 0.9 / Math.tanh(drive * 0.82);
for (let i = 0; i < N; i++) {
  outL[i] = Math.tanh(outL[i] / peak * drive * 0.86) / Math.tanh(drive * 0.86) * 0.9;
  outR[i] = Math.tanh(outR[i] / peak * drive * 0.86) / Math.tanh(drive * 0.86) * 0.9;
}
void norm;
console.log("peak raw", peak.toFixed(4), "rms raw", rms.toFixed(4));

// 写 WAV（16-bit PCM 立体声）
const data = Buffer.alloc(N * 4);
for (let i = 0; i < N; i++) {
  data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(outL[i] * 32767))), i * 4);
  data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(outR[i] * 32767))), i * 4 + 2);
}
const hdr = Buffer.alloc(44);
hdr.write("RIFF", 0); hdr.writeUInt32LE(36 + data.length, 4); hdr.write("WAVE", 8); hdr.write("fmt ", 12);
hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22); hdr.writeUInt32LE(SR, 24);
hdr.writeUInt32LE(SR * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34); hdr.write("data", 36); hdr.writeUInt32LE(data.length, 40);
const outPath = process.argv[2] || "score-v2.wav";
fs.writeFileSync(outPath, Buffer.concat([hdr, data]));
console.log("wrote", outPath, (data.length / 1048576).toFixed(1) + " MB", DUR + "s");
