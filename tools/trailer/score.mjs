// score.mjs —— 《肇垠纪事 · 第十四号界石》48s 配乐合成（纯 Node，无依赖）输出 score.wav
import fs from "node:fs";
const SR = 44100, DUR = 48.0, N = Math.round(SR * DUR);
const L = new Float64Array(N), R = new Float64Array(N);     // 干声
const WL = new Float64Array(N), WR = new Float64Array(N);   // 混响送出
const TAU = Math.PI * 2;
const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
let seed = 987654321;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const nz = () => rnd() * 2 - 1;

function put(t, v, pan, send) {
  const i = Math.round(t * SR); if (i < 0 || i >= N) return;
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  L[i] += v * gl; R[i] += v * gr;
  if (send) { WL[i] += v * gl * send; WR[i] += v * gr * send; }
}

// ———— 铺底和声 pad：多泛音 + 两路失谐 + 慢呼吸 ————
function pad(t0, t1, freqs, amp, o = {}) {
  const att = o.att ?? 1.6, rel = o.rel ?? 2.2, bright = o.bright ?? 0.5, send = o.send ?? 0.5;
  const i0 = Math.max(0, Math.round((t0 - 0.02) * SR)), i1 = Math.min(N - 1, Math.round((t1 + rel) * SR));
  for (const f of freqs) {
    const nh = Math.max(2, Math.min(9, Math.floor(5200 / f)));
    for (const [det, pan] of [[-0.0031, -0.55], [0.0027, 0.55]]) {
      const fr = f * (1 + det), gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
      const lfoP = rnd() * TAU, lfoF = 0.09 + rnd() * 0.08, ph0 = rnd() * TAU;
      for (let i = i0; i <= i1; i++) {
        const t = i / SR; if (t < t0 || t > t1 + rel) continue;
        let env = 1; if (t < t0 + att) env = smooth((t - t0) / att); if (t > t1) env = Math.min(env, 1 - smooth((t - t1) / rel));
        env *= 0.86 + 0.14 * Math.sin(TAU * lfoF * t + lfoP);
        const w = TAU * fr * t + ph0; let s = 0;
        for (let k = 1; k <= nh; k++) { const a = 1 / Math.pow(k, 1.5 - bright * 0.55); s += a * Math.sin(k * w + k * 0.7); }
        s *= amp * env * 0.5;
        L[i] += s * gl; R[i] += s * gr; WL[i] += s * gl * send; WR[i] += s * gr * send;
      }
    }
  }
}

// ———— 拨弦 pluck（筝/阮意）：泛音列指数衰减 + 起音噪声 ————
function pluck(t0, f, amp, pan = 0, decay = 2.0, send = 0.5, bright = 1) {
  const len = Math.min(N - 1, Math.round((t0 + decay * 3.4) * SR)); const i0 = Math.round(t0 * SR);
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  const K = 7, ph = rnd() * TAU;
  for (let i = i0; i < len; i++) {
    const t = (i - i0) / SR;
    let s = 0;
    for (let k = 1; k <= K; k++) {
      const fk = f * k * Math.sqrt(1 + 0.00035 * k * k);
      if (fk > 9000) break;
      const a = (k === 1 ? 1 : Math.pow(k, -1.35 + bright * 0.15)) * Math.exp(-t * (1 + 0.42 * k) / decay);
      s += a * Math.sin(TAU * fk * t + k * ph);
    }
    s += nz() * Math.exp(-t / 0.0035) * 0.45 * bright;
    s *= amp * Math.min(1, t / 0.003);
    L[i] += s * gl; R[i] += s * gr; WL[i] += s * gl * send; WR[i] += s * gr * send;
  }
}

// ———— 钟磬 bell：非谐泛音 + 慢拍频 ————
function bell(t0, f, amp, pan = 0, decay = 3.4, send = 0.65) {
  const P = [[1, 1, 1], [2.01, 0.5, 0.72], [2.76, 0.34, 0.52], [4.07, 0.2, 0.36], [5.43, 0.13, 0.26], [6.8, 0.08, 0.2]];
  const len = Math.min(N - 1, Math.round((t0 + decay * 3.2) * SR)); const i0 = Math.round(t0 * SR);
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  for (let i = i0; i < len; i++) {
    const t = (i - i0) / SR; let s = 0;
    for (const [r, a, d] of P) {
      const fk = f * r; if (fk > 11000) continue;
      s += a * Math.exp(-t / (decay * d)) * (Math.sin(TAU * fk * t + r) + 0.35 * Math.sin(TAU * (fk + 0.9) * t + 2 * r));
    }
    s *= amp * Math.min(1, t / 0.0025);
    L[i] += s * gl; R[i] += s * gr; WL[i] += s * gl * send; WR[i] += s * gr * send;
  }
}

// ———— 低鼓 boom：下扫正弦 + 低通噪声 ————
function boom(t0, amp, send = 0.32, tone = 1) {
  const len = Math.min(N - 1, Math.round((t0 + 2.2) * SR)); const i0 = Math.round(t0 * SR);
  let lp = 0;
  for (let i = i0; i < len; i++) {
    const t = (i - i0) / SR;
    const f = (38 + 60 * Math.exp(-t / 0.075)) * tone;
    const ph = TAU * (38 * t + 60 * 0.075 * (1 - Math.exp(-t / 0.075))) * tone;
    let s = Math.sin(ph) * Math.exp(-t / 0.42) + 0.35 * Math.sin(1.5 * ph) * Math.exp(-t / 0.2);
    lp += 0.06 * (nz() - lp); s += lp * Math.exp(-t / 0.045) * 1.1;
    s *= amp * Math.min(1, t / 0.004);
    L[i] += s * 0.78; R[i] += s * 0.78; WL[i] += s * send * 0.7; WR[i] += s * send * 0.7;
  }
}

// ———— 风 wind：低通噪声 + 慢呼吸 ————
function wind(t0, t1, amp, send = 0.2) {
  const i0 = Math.round(t0 * SR), i1 = Math.min(N - 1, Math.round(t1 * SR));
  const a = [rnd() * TAU, rnd() * TAU, rnd() * TAU, rnd() * TAU], b = [rnd() * TAU, rnd() * TAU];
  let lpL = 0, lp2L = 0, lpR = 0, lp2R = 0;
  for (let i = i0; i <= i1; i++) {
    const t = i / SR;
    const env = smooth((t - t0) / 1.2) * (1 - smooth((t - t1) / 1.6));
    const m = 0.5 + 0.28 * Math.sin(TAU * 0.061 * t + a[0]) + 0.18 * Math.sin(TAU * 0.173 * t + a[1]) + 0.08 * Math.sin(TAU * 0.41 * t + a[2]);
    lpL += 0.022 * (nz() - lpL); lp2L += 0.005 * (nz() - lp2L);
    lpR += 0.022 * (nz() - lpR); lp2R += 0.005 * (nz() - lpR);
    const sl = (lpL * 0.9 + lp2L * 1.4) * amp * env * m, sr = (lpR * 0.9 + lp2R * 1.4) * amp * env * m;
    L[i] += sl; R[i] += sr; WL[i] += sl * send; WR[i] += sr * send;
  }
}

// ———— 水声 water：带通噪声，细碎涌动（丰水渠段） ————
function water(t0, t1, amp, send = 0.18) {
  const i0 = Math.round(t0 * SR), i1 = Math.min(N - 1, Math.round(t1 * SR));
  let a1L = 0, a2L = 0, a1R = 0, a2R = 0; const p1 = rnd() * TAU, p2 = rnd() * TAU;
  for (let i = i0; i <= i1; i++) {
    const t = i / SR;
    const env = smooth((t - t0) / 0.7) * (1 - smooth((t - t1) / 0.9));
    a1L += 0.32 * (nz() - a1L); a2L += 0.07 * (nz() - a2L);
    a1R += 0.32 * (nz() - a1R); a2R += 0.07 * (nz() - a2R);
    const sw = 0.6 + 0.25 * Math.sin(TAU * 0.9 * t + p1) + 0.15 * Math.sin(TAU * 2.3 * t + p2);
    const sl = (a1L - a2L) * amp * env * sw, sr = (a1R - a2R) * amp * env * sw;
    L[i] += sl; R[i] += sr; WL[i] += sl * send; WR[i] += sr * send;
  }
}

// ———— 上行气流 riser：噪声带通 + 渐强（切镜前推） ————
function riser(t0, t1, amp, send = 0.3) {
  const i0 = Math.round(t0 * SR), i1 = Math.min(N - 1, Math.round(t1 * SR));
  let lo = 0, bp = 0, loR = 0, bpR = 0;
  for (let i = i0; i <= i1; i++) {
    const t = i / SR, u = (t - t0) / (t1 - t0);
    const k = 0.01 + 0.25 * u * u;
    bp += k * (nz() - bp - 0.35 * lo); lo += 0.02 * (bp - lo);
    bpR += k * (nz() - bpR - 0.35 * loR); loR += 0.02 * (bpR - loR);
    const env = Math.pow(u, 2.2) * (1 - smooth((t - (t1 - 0.12)) / 0.12));
    const sl = bp * amp * env * 0.8, sr = bpR * amp * env * 0.8;
    L[i] += sl; R[i] += sr; WL[i] += sl * send; WR[i] += sr * send;
  }
}

const A1 = 55, E2 = 82.41, F2 = 87.31, G2 = 98, A2 = 110, B2 = 123.47, C3 = 130.81, D3 = 146.83, E3 = 164.81, F3 = 174.61, G3 = 196, A3 = 220, B3 = 246.94;
const C4 = 261.63, D4 = 293.66, E4 = 329.63, F4 = 349.23, G4 = 392, A4 = 440, B4 = 493.88, C5 = 523.25, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880, B5 = 987.77, C6 = 1046.5, D6 = 1174.66, E6 = 1318.5, G6 = 1567.98, A6 = 1760;
const CUTS = [6.6, 15.2, 23.2, 28.4, 34.4, 39.4];

// ———————————————— 环境底噪与风 ————————————————
wind(0.0, 7.4, 0.9); wind(6.4, 15.8, 0.45); wind(15.0, 23.6, 0.3); wind(23.0, 28.8, 0.45); wind(28.2, 34.8, 0.6);
wind(34.2, 39.8, 0.5); wind(39.2, 48.0, 0.85);
water(15.0, 23.6, 0.5);
// 全片极低底噪，避免数字静音
for (let i = 0; i < N; i++) { const v = nz() * 0.0035; L[i] += v; R[i] += v; }

// ———————————————— 壹 开篇：丰水盆地（0–6.6） ————————————————
pad(0.15, 6.0, [A1, E2, A2, E3, A3, E4], 0.12, { att: 2.2, rel: 2.4, bright: 0.35 });
pad(3.4, 6.4, [C4, E4, A4], 0.045, { att: 2.0, rel: 1.6, bright: 0.55 });
boom(1.15, 0.5); boom(3.25, 0.24, 0.4, 0.92);
bell(0.95, A5, 0.07, -0.25, 3.6); bell(2.1, E5, 0.055, 0.3, 3.2); bell(3.35, D5, 0.06, -0.1, 3.2); bell(4.6, A4, 0.055, 0.2, 3.4);
pluck(4.85, A4, 0.14, -0.3, 1.4); pluck(5.2, C5, 0.14, 0.1, 1.4); pluck(5.55, D5, 0.15, 0.35, 1.5); pluck(5.9, E5, 0.16, -0.15, 1.8);
pluck(6.25, D5, 0.12, 0.25, 1.6);
riser(5.5, 6.6, 0.5, 0.35);

// ———————————————— 贰 森哈城（6.6–15.2） ————————————————
boom(6.6, 0.62);
pad(6.6, 10.1, [F2, C3, F3, A3, C4, F4], 0.115, { att: 0.8, rel: 1.4, bright: 0.42 });
pad(10.1, 12.9, [G2, D3, G3, D4, G4], 0.105, { att: 0.9, rel: 1.4, bright: 0.45 });
pad(12.9, 15.5, [A2, E3, A3, C4, E4, A4], 0.115, { att: 0.8, rel: 1.6, bright: 0.5 });
boom(10.1, 0.3, 0.3, 0.95); boom(12.9, 0.34, 0.3, 1.0);
// 主题旋律（拨弦 + 钟）
const mel2 = [[7.3, A4, 0.18], [7.95, C5, 0.17], [8.6, D5, 0.18], [9.25, E5, 0.2], [9.9, D5, 0.13], [10.55, C5, 0.16], [11.2, D5, 0.16], [11.85, G4, 0.17],
  [12.5, A4, 0.17], [13.2, C5, 0.18], [13.85, E5, 0.19], [14.45, D5, 0.17], [14.95, C5, 0.13]];
for (const [t, f, a] of mel2) pluck(t, f, a, (rnd() - 0.5) * 0.7, 1.9, 0.5);
bell(7.0, A5, 0.05, 0.3, 3.4); bell(9.4, E5, 0.05, -0.35, 3.2); bell(13.0, A5, 0.06, 0.15, 3.6);

// ———————————————— 叁 丰水渠（15.2–23.2） ————————————————
boom(15.2, 0.55);
pad(15.2, 19.3, [A2, E3, A3, C4, E4], 0.1, { att: 0.6, rel: 1.2, bright: 0.48 });
pad(19.3, 21.2, [G2, D3, G3, D4, G4], 0.095, { att: 0.7, rel: 1.2, bright: 0.5 });
pad(21.2, 23.3, [F2, C3, F3, A3, C4, F4], 0.1, { att: 0.7, rel: 1.3, bright: 0.5 });
boom(19.3, 0.26, 0.3, 0.95); boom(21.2, 0.26, 0.3, 0.95);
// 流水般的十六分琶音（以 A 羽五声：A C D E G）
{
  const scale = [A3, C4, D4, E4, G4, A4, C5, D5, E5, G5, A5];
  const pat = [0, 2, 4, 3, 5, 4, 6, 5, 7, 6, 8, 7, 9, 8, 7, 6, 5, 6, 4, 5, 3, 4, 2, 3, 1, 2, 0, 2, 4, 6, 7, 8];
  const dt = 0.25; let k = 0;
  for (let t = 15.45; t < 23.05; t += dt, k++) {
    const f = scale[pat[k % pat.length] % scale.length];
    const accent = (k % 4 === 0) ? 1 : 0.62;
    pluck(t, f, 0.105 * accent, ((k % 2) ? 0.45 : -0.45) * (0.5 + 0.5 * rnd()), 1.1 + 0.3 * rnd(), 0.45, 1.1);
  }
  // 低音根音
  for (const [t, f] of [[15.2, A2], [16.87, E3], [18.53, A2], [19.3, G2], [20.53, D3], [21.2, F2], [22.03, C3], [22.87, F2]]) pluck(t, f, 0.15, 0, 1.8, 0.35, 0.6);
}
bell(15.3, E5, 0.055, 0.3, 3.2); bell(19.35, D5, 0.05, -0.3, 3.0); bell(21.3, A4, 0.05, 0.2, 3.0);

// ———————————————— 肆 塔氏村（23.2–28.4） ————————————————
boom(23.2, 0.5, 0.34, 0.9);
pad(23.2, 25.9, [F2, C3, A3, C4, F4, A4], 0.1, { att: 0.8, rel: 1.6, bright: 0.36 });
pad(25.9, 28.5, [C3, G3, C4, E4, G4], 0.095, { att: 0.8, rel: 1.6, bright: 0.38 });
bell(23.3, A5, 0.065, -0.2, 3.8); bell(26.6, C6, 0.04, 0.3, 3.4);
const mel4 = [[23.75, F4, 0.17], [24.45, A4, 0.17], [25.15, C5, 0.18], [25.85, A4, 0.16], [26.55, G4, 0.16], [27.25, E4, 0.15], [27.8, G4, 0.13]];
for (const [t, f, a] of mel4) pluck(t, f, a, (rnd() - 0.5) * 0.6, 2.2, 0.55, 0.85);
riser(27.6, 28.4, 0.35, 0.3);

// ———————————————— 伍 古河床带（28.4–34.4） ————————————————
boom(28.4, 0.55);
pad(28.4, 31.3, [A2, E3, A3, E4, A4], 0.1, { att: 0.7, rel: 1.2, bright: 0.45 });
pad(31.3, 32.8, [C3, G3, C4, G4], 0.095, { att: 0.7, rel: 1.2, bright: 0.46 });
pad(32.8, 34.5, [G2, D3, G3, B3, D4], 0.1, { att: 0.7, rel: 1.3, bright: 0.48 });
// 行进步点
for (let k = 0; k < 8; k++) { const t = 28.4 + k * 0.8; boom(t, k === 0 ? 0 : (k % 2 ? 0.24 : 0.17), 0.26, 1.04); }
// 固定音型
{
  const ost = [A3, E4, A4, E4, A3, E4, C5, E4];
  let k = 0;
  for (let t = 28.8; t < 34.3; t += 0.4, k++) {
    const f = ost[k % ost.length]; if (k % 8 === 4) continue;
    pluck(t, f, 0.1 * (k % 4 === 0 ? 1 : 0.7), k % 2 ? 0.4 : -0.4, 1.0, 0.4, 1.0);
  }
  for (const [t, f] of [[28.4, A2], [30.8, E3], [31.3, C3], [32.8, G2], [34.0, D3]]) pluck(t, f, 0.16, 0, 1.8, 0.3, 0.6);
  const call = [[29.0, E5], [30.2, D5], [31.4, G5], [32.2, E5], [33.0, D5], [33.7, B4]];
  for (const [t, f] of call) bell(t, f, 0.055, (rnd() - 0.5) * 0.6, 2.8);
}
riser(33.6, 34.4, 0.4, 0.3);

// ———————————————— 陆 依宪重勘（34.4–39.4） ————————————————
boom(34.4, 0.62);
pad(34.4, 36.9, [F2, C3, A3, C4, F4, A4, C5], 0.105, { att: 0.7, rel: 1.4, bright: 0.55 });
pad(36.9, 37.9, [G2, D3, G3, D4, G4, B4], 0.1, { att: 0.6, rel: 1.2, bright: 0.58 });
pad(37.9, 39.5, [A2, E3, A3, C4, E4, A4, E5], 0.115, { att: 0.6, rel: 1.6, bright: 0.62 });
boom(36.9, 0.3, 0.3, 0.96); boom(37.9, 0.42, 0.32, 1.0);
// 明亮钟声琶音
const arp6 = [[34.55, A4], [34.9, C5], [35.25, E5], [35.6, A5], [35.95, G5], [36.3, E5], [36.65, C5], [37.0, D5], [37.35, G5], [37.7, B5], [38.0, A5], [38.35, E5], [38.7, C6], [39.0, B5]];
for (const [t, f] of arp6) bell(t, f, 0.06, (rnd() - 0.5) * 0.8, 2.9);
pluck(37.9, A3, 0.15, 0, 2.0, 0.35, 0.7); pluck(38.4, E4, 0.12, 0.25, 1.6, 0.4, 0.9); pluck(38.9, A4, 0.12, -0.25, 1.6, 0.45, 0.9);
riser(38.2, 39.4, 0.65, 0.4);

// ———————————————— 柒 夜 · 双月（39.4–48.0） ————————————————
boom(39.4, 0.72, 0.4, 0.9);
pad(39.4, 43.6, [A1, E2, A2, E3, A3, C4], 0.125, { att: 0.9, rel: 2.2, bright: 0.42 });
pad(40.2, 43.6, [E4, A4, B4, E5], 0.05, { att: 1.8, rel: 2.2, bright: 0.7 });
pad(43.4, 47.0, [A2, E3, A3, B3, C4, E4, E5], 0.12, { att: 1.0, rel: 2.6, bright: 0.5 });
pad(43.8, 47.0, [A5, C6, E6], 0.032, { att: 2.2, rel: 2.2, bright: 0.85, send: 0.8 });
boom(43.15, 0.4, 0.38, 0.92);
// 夜曲旋律（钟与拨弦交替）
const mel7 = [[40.3, E5, "b"], [41.05, A5, "b"], [41.8, C6, "b"], [42.55, B5, "b"], [43.3, A5, "b"], [44.1, G5, "p"], [44.7, E5, "p"], [45.3, D5, "p"], [45.9, E5, "p"], [46.55, A5, "b"]];
for (const [t, f, k] of mel7) { if (k === "b") bell(t, f, 0.062, (rnd() - 0.5) * 0.7, 4.2); else pluck(t, f, 0.11, (rnd() - 0.5) * 0.6, 2.4, 0.6, 0.8); }
pluck(39.6, A3, 0.14, -0.2, 2.4, 0.4, 0.7); pluck(42.0, E4, 0.1, 0.25, 2.0, 0.5, 0.8); pluck(44.4, A3, 0.12, 0.2, 2.4, 0.45, 0.7);
bell(47.05, A4, 0.05, 0, 4.0); bell(47.25, E5, 0.035, 0.3, 3.6);

// ———————————————— 混响（Schroeder：4 梳状 + 2 全通） ————————————————
function reverb(x, out, combs, aps, fb, damp) {
  const tmp = new Float64Array(N);
  for (const d of combs) {
    const buf = new Float64Array(d); let idx = 0, lp = 0;
    for (let i = 0; i < N; i++) { const y = buf[idx]; lp = y * (1 - damp) + lp * damp; buf[idx] = x[i] + lp * fb; idx = (idx + 1) % d; tmp[i] += y; }
  }
  for (const d of aps) {
    const buf = new Float64Array(d); let idx = 0; const g = 0.5;
    for (let i = 0; i < N; i++) { const b = buf[idx], y = -g * tmp[i] + b; buf[idx] = tmp[i] + g * y; idx = (idx + 1) % d; tmp[i] = y; }
  }
  for (let i = 0; i < N; i++) out[i] += tmp[i] * 0.26;
}
reverb(WL, L, [1116, 1188, 1277, 1356, 1433], [225, 556], 0.84, 0.32);
reverb(WR, R, [1139, 1211, 1300, 1379, 1457], [248, 579], 0.84, 0.32);

// ———————————————— 母带：高通去直流、软限幅、首尾淡入淡出 ————————————————
{
  let hpL = 0, hpR = 0, pxL = 0, pxR = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    hpL = 0.9985 * (hpL + L[i] - pxL); pxL = L[i]; hpR = 0.9985 * (hpR + R[i] - pxR); pxR = R[i];
    let fade = smooth(t / 0.04) * (1 - smooth((t - (DUR - 1.1)) / 1.0));
    // 结尾长收：最后 2.4s 再压一道
    fade *= 1 - 0.55 * smooth((t - (DUR - 2.6)) / 2.4);
    L[i] = Math.tanh(hpL * 1.15 * fade); R[i] = Math.tanh(hpR * 1.15 * fade);
  }
}
// 归一化到 -1 dBFS，写 16-bit WAV
let peak = 0; for (let i = 0; i < N; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
const g = 0.891 / (peak || 1); console.log("raw peak", peak.toFixed(3), "gain", g.toFixed(3));
const data = Buffer.alloc(44 + N * 4);
data.write("RIFF", 0); data.writeUInt32LE(36 + N * 4, 4); data.write("WAVEfmt ", 8); data.writeUInt32LE(16, 16);
data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22); data.writeUInt32LE(SR, 24); data.writeUInt32LE(SR * 4, 28); data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34);
data.write("data", 36); data.writeUInt32LE(N * 4, 40);
let rms = 0;
for (let i = 0; i < N; i++) {
  const l = Math.max(-1, Math.min(1, L[i] * g)), r = Math.max(-1, Math.min(1, R[i] * g));
  data.writeInt16LE(Math.round(l * 32767), 44 + i * 4); data.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
  rms += l * l + r * r;
}
console.log("rms dBFS", (10 * Math.log10(rms / (2 * N))).toFixed(1), "bytes", data.length);
fs.writeFileSync(process.argv[2] || "score.wav", data);
console.log("wrote score.wav");
