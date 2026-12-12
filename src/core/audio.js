// Fully synthesized sound design — no audio files needed.
export class Sfx {
  constructor() { this.ctx = null; this.muted = false; this.loops = {}; this.voices = []; }

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.master = ctx.createGain(); this.master.gain.value = 0.7;
    this.master.connect(this.comp).connect(ctx.destination);
    // convolution-ish reverb from noise
    this.verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.6, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb.buffer = buf;
    this.verbGain = ctx.createGain(); this.verbGain.gain.value = 0.35;
    this.verb.connect(this.verbGain).connect(this.master);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    if (window.speechSynthesis) speechSynthesis.getVoices();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.1);
    if (m && window.speechSynthesis) speechSynthesis.cancel();
  }

  out(wet = 0.3) {
    const g = this.ctx.createGain();
    g.connect(this.master);
    if (wet > 0) { const s = this.ctx.createGain(); s.gain.value = wet; g.connect(s).connect(this.verb); }
    return g;
  }

  osc(type, freq, t0, dur, gain, dest, { attack = 0.01, release = 0.2, detune = 0 } = {}) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.setValueAtTime(gain, t0 + Math.max(attack, dur - release));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }

  noise(t0, dur, gain, dest, { type = 'lowpass', f0 = 800, f1 = 200, q = 1, attack = 0.005 } = {}) {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(dest); s.start(t0); s.stop(t0 + dur + 0.05);
  }

  get ok() { return this.ctx && !this.muted; }
  get now() { return this.ctx.currentTime; }

  // ---- ambience ----
  drone(name, { base = 55, color = 400, gain = 0.12 } = {}) {
    if (!this.ctx || this.loops[name]) return;
    const ctx = this.ctx, g = ctx.createGain(), f = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = color; f.Q.value = 3;
    lfo.frequency.value = 0.07; lg.gain.value = color * 0.5; lfo.connect(lg).connect(f.frequency); lfo.start();
    g.gain.value = 0; g.gain.setTargetAtTime(gain, ctx.currentTime, 1.5);
    const oscs = [1, 1.5, 2.003, 0.5].map((m, i) => { const o = ctx.createOscillator(); o.type = i % 2 ? 'sawtooth' : 'triangle'; o.frequency.value = base * m; o.detune.value = (i - 1.5) * 7; o.connect(f); o.start(); return o; });
    f.connect(g); g.connect(this.master); const s = ctx.createGain(); s.gain.value = 0.4; g.connect(s).connect(this.verb);
    this.loops[name] = { g, oscs, lfo };
  }
  stopDrone(name, fade = 1.5) {
    const l = this.loops[name]; if (!l) return;
    l.g.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3);
    setTimeout(() => { l.oscs.forEach((o) => o.stop()); l.lfo.stop(); }, fade * 1000 + 200);
    delete this.loops[name];
  }

  // ---- one-shots ----
  whoosh(dur = 1.4, gain = 0.5) { if (!this.ctx) return; const t = this.now; this.noise(t, dur, gain, this.out(0.5), { type: 'bandpass', f0: 200, f1: 4000, q: 0.8, attack: dur * 0.6 }); }
  boom(gain = 0.9) {
    if (!this.ctx) return; const t = this.now, o = this.out(0.6);
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(90, t); osc.frequency.exponentialRampToValueAtTime(28, t + 1.6);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2); osc.connect(g).connect(o); osc.start(t); osc.stop(t + 2.3);
    this.noise(t, 1.8, gain * 0.6, o, { f0: 1800, f1: 60 });
  }
  slam() { if (!this.ctx) return; const t = this.now, o = this.out(0.5); this.noise(t, 0.9, 0.9, o, { f0: 900, f1: 50, q: 2 }); this.osc('square', 48, t, 0.6, 0.35, o, { release: 0.5 }); this.osc('sine', 36, t, 1.2, 0.6, o, { release: 1 }); }
  beep(f = 880, d = 0.08, g = 0.08) { if (!this.ctx) return; this.osc('square', f, this.now, d, g, this.out(0.1)); }
  blip() { if (!this.ctx) return; const t = this.now, o = this.out(0.2); this.osc('sine', 660, t, 0.07, 0.08, o); this.osc('sine', 990, t + 0.07, 0.09, 0.07, o); }
  ring(times = 2) {
    if (!this.ctx) return; const o = this.out(0.25); let t = this.now;
    for (let k = 0; k < times; k++) { for (let i = 0; i < 14; i++) { this.osc('triangle', 440, t + i * 0.05, 0.05, 0.09, o, { attack: 0.003, release: 0.02 }); this.osc('triangle', 480, t + i * 0.05, 0.05, 0.07, o, { attack: 0.003, release: 0.02 }); } t += 1.0; }
  }
  pickup() { if (!this.ctx) return; const t = this.now, o = this.out(0.1); this.noise(t, 0.12, 0.3, o, { type: 'highpass', f0: 3000, f1: 1500 }); this.osc('sine', 350, t + 0.15, 0.4, 0.04, o); }
  siren(on) {
    if (!this.ctx) return;
    if (on && !this.loops.siren) {
      const ctx = this.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = 620; o2.frequency.value = 622;
      lfo.type = 'triangle'; lfo.frequency.value = 0.55; lg.gain.value = 260; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
      f.type = 'lowpass'; f.frequency.value = 2200; g.gain.value = 0; g.gain.setTargetAtTime(0.09, ctx.currentTime, 0.1);
      o.connect(f); o2.connect(f); f.connect(g); g.connect(this.master); const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s).connect(this.verb);
      [o, o2, lfo].forEach((x) => x.start());
      this.loops.siren = { g, oscs: [o, o2], lfo };
    } else if (!on) this.stopDrone('siren', 0.8);
  }
  sparkle() {
    if (!this.ctx) return; const o = this.out(0.7); const t = this.now;
    [1318, 1760, 2093, 2637, 3136, 2349, 2794].forEach((f, i) => this.osc('sine', f, t + i * 0.07, 0.5, 0.05, o, { release: 0.45 }));
  }
  crackle(d = 1.5) { if (!this.ctx) return; const t = this.now, o = this.out(0.3); for (let i = 0; i < 30; i++) this.noise(t + Math.random() * d, 0.04, 0.25 * Math.random(), o, { type: 'highpass', f0: 2000 + Math.random() * 4000, f1: 1500 }); }
  thunder() { if (!this.ctx) return; const t = this.now, o = this.out(0.8); this.noise(t, 0.25, 0.6, o, { type: 'highpass', f0: 1200, f1: 400 }); this.noise(t + 0.1, 3.5, 0.6, o, { f0: 400, f1: 40, attack: 0.3 }); }
  glitch() { if (!this.ctx) return; const t = this.now, o = this.out(0); for (let i = 0; i < 6; i++) this.osc('square', 100 + Math.random() * 1600, t + i * 0.025, 0.03, 0.04, o, { attack: 0.002, release: 0.01 }); }

  // ---- the title slam / first-day-first-show cheer ----
  // the trailer "braam": detuned low brass made of saws through an opening filter and a little grit
  braam(gain = 0.85) {
    if (!this.ctx) return; const ctx = this.ctx, t = this.now, o = this.out(0.7);
    const f = ctx.createBiquadFilter(), sh = ctx.createWaveShaper(), g = ctx.createGain();
    const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.2); } sh.curve = curve;
    f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(160, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.18); f.frequency.exponentialRampToValueAtTime(260, t + 3.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.04); g.gain.setValueAtTime(gain, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.6);
    sh.connect(f).connect(g).connect(o);
    [[55, 0], [55, 9], [82.4, -6], [110, 4], [110, -11], [27.5, 0]].forEach(([fr, dt], i) => { const x = ctx.createOscillator(); x.type = i === 5 ? 'sine' : 'sawtooth';
      x.frequency.value = fr; x.detune.value = dt; const xg = ctx.createGain(); xg.gain.value = i === 5 ? 0.5 : 0.22; x.connect(xg).connect(sh); x.start(t); x.stop(t + 4.8); });
  }
  // a packed theatre at the hero's entry: crowd roar, finger whistles, claps
  crowd(dur = 5, gain = 0.32) {
    if (!this.ctx) return; const ctx = this.ctx, t = this.now, o = this.out(0.6);
    const env = ctx.createGain(); env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(gain, t + 0.5); env.gain.setValueAtTime(gain, t + dur * 0.45); env.gain.exponentialRampToValueAtTime(0.0001, t + dur); env.connect(o);
    for (let i = 0; i < 7; i++) {   // a roar is many voices: band-passed noise layers, each swelling on its own
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = this.noiseBuf; s.loop = true; s.loopStart = Math.random(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.value = 350 + i * 320;
      g.gain.setValueAtTime(0.3, t); for (let k = 0.15; k < dur; k += 0.15) g.gain.linearRampToValueAtTime(0.15 + Math.random() * 0.4, t + k);
      s.connect(f).connect(g).connect(env); s.start(t, Math.random()); s.stop(t + dur + 0.1);
    }
    for (let i = 0; i < 5; i++) {   // finger whistles: up, hold, down
      const w = t + 0.2 + Math.random() * dur * 0.55, x = ctx.createOscillator(), g = ctx.createGain(), base = 1900 + Math.random() * 700;
      x.type = 'sine'; x.frequency.setValueAtTime(base, w); x.frequency.exponentialRampToValueAtTime(base * 1.45, w + 0.18); x.frequency.setValueAtTime(base * 1.45, w + 0.5); x.frequency.exponentialRampToValueAtTime(base * 0.8, w + 0.85);
      g.gain.setValueAtTime(0, w); g.gain.linearRampToValueAtTime(gain * 0.16, w + 0.05); g.gain.setValueAtTime(gain * 0.16, w + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, w + 0.9);
      x.connect(g).connect(o); x.start(w); x.stop(w + 1);
    }
    for (let i = 0; i < 70; i++) this.noise(t + Math.random() * dur * 0.7, 0.035, gain * 0.35 * Math.random(), o, { type: 'highpass', f0: 1500 + Math.random() * 2500, f1: 1200 });
  }

  // a recorded line (Miss Minutes' ElevenLabs voice); resolves when it finishes
  clip(url) {
    return new Promise((resolve) => {
      this.stopClip();
      if (this.muted) return resolve();
      const a = (this.clipEl = new Audio(url)); a.volume = 0.95;
      const fin = () => resolve(); a.onended = fin; a.onerror = fin;
      a.play().catch(fin);
    });
  }
  stopClip() { if (this.clipEl) { this.clipEl.pause(); this.clipEl = null; } }

  speak(text, { pitch = 1, rate = 1, prefer = [] } = {}) {
    return new Promise((resolve) => {
      if (!window.speechSynthesis || this.muted || !this.ctx) return resolve();
      const u = new SpeechSynthesisUtterance(text);
      const voices = speechSynthesis.getVoices();
      const v = prefer.map((n) => voices.find((x) => x.name.includes(n))).find(Boolean) || voices.find((x) => /en[-_](US|GB)/.test(x.lang));
      if (v) u.voice = v;
      u.pitch = pitch; u.rate = rate; u.volume = 0.9;
      let done = false; const fin = () => { if (!done) { done = true; resolve(); } };
      u.onend = fin; u.onerror = fin;
      setTimeout(fin, 2500 + text.length * 90);
      speechSynthesis.speak(u);
    });
  }
}
