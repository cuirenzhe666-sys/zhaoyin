// ————————————————————————————————————————————————
// 程序化音效（WebAudio，无外部音频文件）
// ————————————————————————————————————————————————
export function createAudio() {
  let ctx = null, master = null, amb = null, ambGain = null, windGain = null, started = false;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.7;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 4;
      master.connect(comp); comp.connect(ctx.destination);
      buildAmbient();
      return true;
    } catch (e) { ctx = null; return false; }
  }

  function buildAmbient() {
    // 噪声源：风 + 水，低通缓慢调制
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;   // 棕噪声
      d[i] = last * 3.2 + w * 0.05;
    }
    amb = ctx.createBufferSource(); amb.buffer = buf; amb.loop = true;

    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420; lp.Q.value = 0.4;
    ambGain = ctx.createGain(); ambGain.gain.value = 0.0;
    amb.connect(lp); lp.connect(ambGain); ambGain.connect(master);

    // 风：带通噪声，LFO 调制
    const wsrc = ctx.createBufferSource(); wsrc.buffer = buf; wsrc.loop = true;
    wsrc.playbackRate.value = 1.7;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 0.7;
    windGain = ctx.createGain(); windGain.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    const lfoG = ctx.createGain(); lfoG.gain.value = 380;
    lfo.connect(lfoG); lfoG.connect(bp.frequency);
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.13;
    const lfo2G = ctx.createGain(); lfo2G.gain.value = 0.035;
    lfo2.connect(lfo2G); lfo2G.connect(windGain.gain);
    wsrc.connect(bp); bp.connect(windGain); windGain.connect(master);

    // 低音持续音（两把失谐正弦 + 五度泛音），极轻
    const o1 = ctx.createOscillator(); o1.type = "sine"; o1.frequency.value = 55;
    const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.value = 82.41;
    const o3 = ctx.createOscillator(); o3.type = "triangle"; o3.frequency.value = 110.3;
    const dg = ctx.createGain(); dg.gain.value = 0.028;
    const dlp = ctx.createBiquadFilter(); dlp.type = "lowpass"; dlp.frequency.value = 260;
    o1.connect(dlp); o2.connect(dlp); o3.connect(dlp); dlp.connect(dg); dg.connect(master);
    o1.start(); o2.start(); o3.start(); lfo.start(); lfo2.start(); wsrc.start(); amb.start();
  }

  function resume() {
    if (!ensure()) return;
    if (ctx.state === "suspended") ctx.resume();
    if (!started) {
      started = true;
      ambGain.gain.setTargetAtTime(0.16, ctx.currentTime, 1.2);
    }
  }

  function env(g, t0, a, peak, d, sustain = 0.0001) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(sustain, t0 + a + d);
  }

  function tone(freq, { type = "sine", a = 0.008, d = 0.5, peak = 0.2, detune = 0, to = null, delay = 0 } = {}) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0); o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + a + d);
    env(g, t0, a, peak, d);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + a + d + 0.05);
  }

  function noiseBurst({ dur = 0.12, peak = 0.1, freq = 800, q = 1, type = "bandpass", delay = 0, rate = 1 } = {}) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.ceil(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); env(g, t0, 0.004, peak, dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t0);
  }

  function bell(freq, { peak = 0.22, dur = 2.4, delay = 0 } = {}) {
    // 钟：基频 + 非谐泛音
    const parts = [[1, 1], [2.76, 0.45], [5.4, 0.22], [8.93, 0.1]];
    for (const [k, v] of parts) tone(freq * k, { a: 0.006, d: dur / Math.sqrt(k), peak: peak * v, delay });
  }

  // 页面切到后台（标签页隐藏 / 窗口最小化）时挂起音频上下文，回到前台再恢复；
  // 不销毁任何节点，因此环境音的调制相位不会重置。
  function setActive(on) {
    if (!ctx) return;
    if (!on) {
      if (ctx.state === "running") ctx.suspend();
    } else if (!muted && ctx.state === "suspended") {
      ctx.resume();
    }
  }

  return {
    resume,
    setActive,
    get state() { return ctx ? ctx.state : "none"; },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05);
      // 曾在静音状态下切过后台：取消静音时若上下文仍挂起且页面在前台，则恢复
      if (!muted && started && ctx.state === "suspended" && !document.hidden) ctx.resume();
      return muted;
    },
    step(ground = 0) {
      // ground: 0 草土 / 1 石桥 / 2 木板 / 3 沙
      const f = [520, 1300, 320, 2400][ground % 4] || 520;
      noiseBurst({ dur: 0.09, peak: 0.06, freq: f, q: 0.8 });
      tone(ground === 1 ? 110 : 72, { a: 0.004, d: 0.08, peak: 0.05, to: 45 });
    },
    jump() { noiseBurst({ dur: 0.14, peak: 0.05, freq: 600, q: 0.6 }); },
    land() { tone(85, { a: 0.004, d: 0.14, peak: 0.12, to: 42 }); noiseBurst({ dur: 0.1, peak: 0.06, freq: 420 }); },
    ui() { tone(880, { type: "triangle", a: 0.004, d: 0.09, peak: 0.05 }); },
    open() { noiseBurst({ dur: 0.22, peak: 0.05, freq: 1400, q: 0.5, type: "highpass" }); tone(392, { type: "triangle", a: 0.02, d: 0.35, peak: 0.08 }); tone(587.33, { type: "triangle", a: 0.02, d: 0.4, peak: 0.06, delay: 0.06 }); },
    close() { tone(392, { type: "triangle", a: 0.01, d: 0.2, peak: 0.06 }); },
    pickup() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, { type: "triangle", a: 0.01, d: 0.7, peak: 0.14, delay: i * 0.075 }));
      noiseBurst({ dur: 0.3, peak: 0.035, freq: 5200, q: 1.4, type: "bandpass" });
    },
    inspect() { tone(196, { type: "sine", a: 0.03, d: 0.5, peak: 0.16 }); tone(293.66, { type: "sine", a: 0.03, d: 0.5, peak: 0.1, delay: 0.05 }); noiseBurst({ dur: 0.16, peak: 0.05, freq: 1900, q: 0.7 }); },
    survey() {
      // 重勘：低鸣起，两记定音
      tone(146.83, { type: "sawtooth", a: 0.4, d: 1.6, peak: 0.05, to: 293.66 });
      bell(392, { peak: 0.16, dur: 2.6, delay: 0.25 });
      bell(587.33, { peak: 0.14, dur: 2.8, delay: 0.95 });
    },
    verdict(ok) {
      if (ok) {
        bell(261.63, { peak: 0.2, dur: 3.4 });
        bell(392, { peak: 0.13, dur: 3.2, delay: 0.5 });
        bell(523.25, { peak: 0.1, dur: 3.6, delay: 1.0 });
      } else {
        tone(155.56, { type: "sawtooth", a: 0.01, d: 1.1, peak: 0.13, to: 110 });
        tone(116.54, { type: "square", a: 0.01, d: 0.8, peak: 0.06, delay: 0.42, to: 82 });
        noiseBurst({ dur: 0.3, peak: 0.07, freq: 240 });
      }
    }
  };
}
