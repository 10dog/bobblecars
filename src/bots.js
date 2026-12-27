// Small maths helpers and hybrid WebAudio engine (clean UI/synth + compact stadium WAV samples).
export const TAU = Math.PI * 2;
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), s = v => v * v * (3 - 2 * v), fx = s(x - i), fy = s(y - j), q = (a, b) => hash(a * 57.3 + b * 131.7); return (q(i, j) * (1 - fx) + q(i + 1, j) * fx) * (1 - fy) + (q(i, j + 1) * (1 - fx) + q(i + 1, j + 1) * fx) * fy; };
export const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const CLIPS = ['whistle', 'post', 'crunch', 'horn', 'roar', 'gasp', 'ambient'];

export class Noise {
  constructor() {
    this.on = true;
    this._vol = .75;
    this.clips = {};
    this.loading = false;
    this.ambSrc = null;
    this.ambGain = null;
    this.ambTarget = 0;
  }

  get volume() { return this._vol; }
  set volume(v) {
    this._vol = Math.max(0, Math.min(1, v));
    if (this.out) this.out.gain.value = this.on ? this._vol * .72 : 0;
  }

  setMute(muted) {
    this.on = !muted;
    if (this.out) this.out.gain.value = this.on ? this._vol * .72 : 0;
  }

  wake() {
    if (!this.ctx) {
      const C = this.ctx = new AudioContext(), comp = C.createDynamicsCompressor();
      comp.threshold.value = -10; comp.ratio.value = 6;
      this.out = C.createGain();
      this.out.gain.value = this.on ? this._vol * .72 : 0;
      this.out.connect(comp).connect(C.destination);
      const b = this.buf = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.loadClips();
    }
    this.ctx.resume();
  }

  loadClips() {
    if (this.loading || !this.ctx) return;
    this.loading = true;
    for (const name of CLIPS) {
      fetch(new URL(`./sfx/${name}.wav`, import.meta.url))
        .then(r => r.ok ? r.arrayBuffer() : null)
        .then(buf => buf ? this.ctx.decodeAudioData(buf) : null)
        .then(decoded => {
          if (!decoded) return;
          this.clips[name] = decoded;
          if (name === 'ambient' && this.ambTarget > 0) this.startAmbient();
        })
        .catch(() => {});
    }
  }

  startAmbient() {
    if (!this.ctx || !this.clips.ambient || this.ambSrc) return;
    const C = this.ctx, src = C.createBufferSource(), g = C.createGain();
    src.buffer = this.clips.ambient; src.loop = true;
    g.gain.setValueAtTime(.0001, C.currentTime);
    g.gain.linearRampToValueAtTime(this.ambTarget, C.currentTime + .8);
    src.connect(g).connect(this.out);
    src.start();
    this.ambSrc = src; this.ambGain = g;
  }

  setAmbient(active) {
    this.ambTarget = active ? .07 : 0;
    if (!this.ctx) return;
    if (active && !this.ambSrc && this.clips.ambient) { this.startAmbient(); return; }
    if (this.ambGain) {
      const t = this.ctx.currentTime;
      this.ambGain.gain.cancelScheduledValues(t);
      this.ambGain.gain.setTargetAtTime(this.ambTarget, t, .25);
    }
  }

  get live() { return this.ctx && this.on && this._vol > .001; }

  env(v, dur, at = .003) {
    const g = this.ctx.createGain(), t = this.ctx.currentTime;
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), t + at);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    g.connect(this.out);
    return g;
  }

  clip(name, vol = .7, rate = 1, delay = 0) {
    if (!this.live || !this.clips[name]) return false;
    const C = this.ctx, s = C.createBufferSource(), g = C.createGain();
    s.buffer = this.clips[name];
    s.playbackRate.value = rate;
    g.gain.value = vol;
    s.connect(g).connect(this.out);
    s.start(C.currentTime + delay);
    return true;
  }

  tone(f, to, v, dur, type = 'sine', delay = 0) {
    if (!this.live) return;
    const C = this.ctx, o = C.createOscillator(), t = C.currentTime + delay;
    const g = C.createGain();
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), t + .004);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + .01);
  }

  hiss(f, q, v, dur, type = 'bandpass', at = .003) {
    if (!this.live) return;
    const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter();
    s.buffer = this.buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q;
    s.connect(b).connect(this.env(v, dur, at));
    s.start(0, Math.random()); s.stop(this.ctx.currentTime + dur);
  }

  // Clean UI feedback channel (never distorted)
  ui(kind) {
    if (!this.live) return;
    if (kind === 'click') { this.tone(540, 620, .09, .045, 'triangle'); }
    else if (kind === 'select') { this.tone(440, 580, .1, .055, 'triangle'); }
    else if (kind === 'lock') { this.tone(440, 440, .12, .06, 'triangle'); this.tone(660, 660, .14, .09, 'triangle', .05); }
    else if (kind === 'cancel') { this.tone(360, 220, .12, .09, 'triangle'); }
    else if (kind === 'tick') { this.tone(860, 820, .11, .045, 'sine'); }
    else if (kind === 'box') { [523, 659, 784].forEach((f, i) => this.tone(f, f, .14, .11, 'triangle', i * .06)); }
    else if (kind === 'drop') { this.tone(680, 260, .1, .22, 'sine'); }
    else if (kind === 'power') { this.tone(420, 840, .14, .14, 'triangle'); }
  }

  // Match referee whistle & goal horn
  whistle(kind = 'kickoff') {
    if (!this.live) return;
    if (kind === 'fulltime') {
      if (this.clip('whistle', .55, .98, 0)) {
        this.clip('whistle', .45, 1.04, .34);
        this.clip('whistle', .62, .94, .62);
        return;
      }
      this.tone(2650, 2750, .14, .22, 'sine', 0);
      this.tone(2700, 2750, .12, .14, 'sine', .28);
      this.tone(2600, 2550, .15, .42, 'sine', .48);
      return;
    }
    if (!this.clip('whistle', .52, rnd(.97, 1.04))) this.tone(2720, 2820, .14, .26, 'sine');
  }

  horn() {
    if (!this.live) return;
    if (!this.clip('horn', .55, rnd(.98, 1.02))) {
      this.tone(233, 233, .18, .55, 'sawtooth');
      this.tone(349, 349, .14, .55, 'sawtooth');
    }
  }

  whoosh() {
    if (!this.live) return;
    this.hiss(700, .9, .16, .28, 'bandpass', .06);
    this.tone(180, 90, .09, .24, 'sine');
  }

  // Distinct leather ball kick vs metallic car crunch vs hollow steel post
  kick(p = .7) {
    if (!this.live) return;
    this.tone(195, 58, .58 * p, .11 + .08 * p, 'sine');
    this.hiss(680, 1.1, .24 * p, .055, 'bandpass');
  }

  clang(p = .7) {
    if (!this.live) return;
    if (this.clip('crunch', Math.min(.75, .22 + p * .55), rnd(.88, 1.14))) return;
    const f = rnd(130, 210);
    [1, 1.48, 2.12, 3.25].forEach((m, i) => this.tone(f * m, f * m * .95, .12 * p / (i + 1), .1 + .22 * p / (i + 1), 'triangle'));
    this.hiss(rnd(1400, 2400), .6, .35 * p, .08);
    this.thud(p * .9);
  }

  post(p = .8) {
    if (!this.live) return;
    if (this.clip('post', Math.min(.85, .3 + p * .55), rnd(.96, 1.05))) return;
    this.tone(540, 535, .28 * p, .45, 'sine');
    this.tone(1488, 1480, .15 * p, .28, 'sine');
  }

  thud(p = .5) {
    if (!this.live) return;
    this.tone(155, 42, .52 * p, .13 + .11 * p, 'sine');
    this.hiss(280, .7, .26 * p, .08, 'lowpass');
  }

  bumper(p = .8) {
    if (!this.live) return;
    this.tone(320, 740, .2 * p, .14, 'triangle');
    this.tone(580, 960, .12 * p, .1, 'sine');
    this.thud(.45 * p);
  }

  boost() {
    if (!this.live) return;
    this.tone(190, 760, .18, .28, 'sawtooth');
    this.hiss(1400, 1.0, .14, .22, 'bandpass', .02);
  }

  goo() {
    if (!this.live) return;
    this.tone(210, 75, .24, .22, 'sine');
    this.hiss(420, 2.2, .16, .16, 'bandpass');
  }

  ramp() {
    if (!this.live) return;
    this.tone(160, 440, .2, .24, 'triangle');
  }

  rev(p = 1) {
    if (!this.live) return;
    const C = this.ctx, t = C.currentTime, low = C.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(190, t);
    low.frequency.linearRampToValueAtTime(540, t + .18);
    low.frequency.linearRampToValueAtTime(150, t + .6);
    low.connect(this.env(.38 * p, .62, .04));
    for (const [type, k] of [['sawtooth', 1], ['triangle', .5], ['sawtooth', 1.51]]) {
      const o = C.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(54 * k, t);
      o.frequency.exponentialRampToValueAtTime(132 * k, t + .2);
      o.frequency.exponentialRampToValueAtTime(68 * k, t + .62);
      o.connect(low); o.start(t); o.stop(t + .64);
    }
  }

  crowd(p = .8) {
    if (!this.live) return;
    if (this.clip('roar', Math.min(.85, .18 + p * .62), rnd(.95, 1.05))) return;
    this.hiss(880, .7, .22 * p, 1.4, 'bandpass', .2);
  }

  gasp(p = .7) {
    if (!this.live) return;
    if (this.clip('gasp', Math.min(.75, .22 + p * .5), rnd(.96, 1.04))) return;
    this.hiss(680, 1.8, .18 * p, .7, 'bandpass', .08);
  }
}
