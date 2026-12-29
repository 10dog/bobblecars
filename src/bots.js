// Small maths helpers and hybrid WebAudio engine (clean UI/SFX/Crowd channels + physical WAV clips).
export const TAU = Math.PI * 2;
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), s = v => v * v * (3 - 2 * v), fx = s(x - i), fy = s(y - j), q = (a, b) => hash(a * 57.3 + b * 131.7); return (q(i, j) * (1 - fx) + q(i + 1, j) * fx) * (1 - fy) + (q(i, j + 1) * (1 - fx) + q(i + 1, j + 1) * fx) * fy; };
export const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const CLIPS = ['whistle', 'post', 'crunch', 'horn'];

export class Noise {
  constructor() {
    this.on = true;
    this._vol = .75;
    this.ch = { sfx: 1, crowd: 1, ui: 1 };
    this.clips = {};
    this.loading = false;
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

  setChannels(ch) {
    if (!ch) return;
    for (const k of ['sfx', 'crowd', 'ui']) {
      if (typeof ch[k] === 'number' && Number.isFinite(ch[k])) this.ch[k] = Math.max(0, Math.min(1, ch[k]));
    }
    if (this.bus) {
      for (const k of ['sfx', 'crowd', 'ui']) this.bus[k].gain.value = this.ch[k];
    }
  }

  wake() {
    if (!this.ctx) {
      const C = this.ctx = new AudioContext(), comp = C.createDynamicsCompressor();
      comp.threshold.value = -10; comp.ratio.value = 6;
      this.out = C.createGain();
      this.out.gain.value = this.on ? this._vol * .72 : 0;
      this.out.connect(comp).connect(C.destination);
      this.bus = {};
      for (const k of ['sfx', 'crowd', 'ui']) {
        const g = C.createGain();
        g.gain.value = this.ch[k];
        g.connect(this.out);
        this.bus[k] = g;
      }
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
        .then(decoded => { if (decoded) this.clips[name] = decoded; })
        .catch(() => {});
    }
  }

  // Constant ambient noise removed — kept as a no-op for callers.
  setAmbient() {}

  get live() { return this.ctx && this.on && this._vol > .001; }
  liveBus(bus = 'sfx') { return this.live && (this.ch[bus] ?? 1) > .001; }
  dest(bus = 'sfx') { return this.bus?.[bus] || this.out; }

  env(v, dur, at = .003, bus = 'sfx') {
    const g = this.ctx.createGain(), t = this.ctx.currentTime;
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), t + at);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    g.connect(this.dest(bus));
    return g;
  }

  clip(name, vol = .7, rate = 1, delay = 0, bus = 'sfx') {
    if (!this.liveBus(bus) || !this.clips[name]) return false;
    const C = this.ctx, s = C.createBufferSource(), g = C.createGain();
    s.buffer = this.clips[name];
    s.playbackRate.value = rate;
    g.gain.value = vol;
    s.connect(g).connect(this.dest(bus));
    s.start(C.currentTime + delay);
    return true;
  }

  tone(f, to, v, dur, type = 'sine', delay = 0, bus = 'sfx') {
    if (!this.liveBus(bus)) return;
    const C = this.ctx, o = C.createOscillator(), t = C.currentTime + delay;
    const g = C.createGain();
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), t + .004);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    o.connect(g).connect(this.dest(bus));
    o.start(t); o.stop(t + dur + .01);
  }

  hiss(f, q, v, dur, type = 'bandpass', at = .003, bus = 'sfx') {
    if (!this.liveBus(bus)) return;
    const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter();
    s.buffer = this.buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q;
    s.connect(b).connect(this.env(v, dur, at, bus));
    s.start(0, Math.random()); s.stop(this.ctx.currentTime + dur);
  }

  // Clean UI feedback channel
  ui(kind) {
    if (!this.liveBus('ui')) return;
    if (kind === 'click') { this.tone(540, 620, .09, .045, 'triangle', 0, 'ui'); }
    else if (kind === 'select') { this.tone(440, 580, .1, .055, 'triangle', 0, 'ui'); }
    else if (kind === 'lock') { this.tone(440, 440, .12, .06, 'triangle', 0, 'ui'); this.tone(660, 660, .14, .09, 'triangle', .05, 'ui'); }
    else if (kind === 'cancel') { this.tone(360, 220, .12, .09, 'triangle', 0, 'ui'); }
    else if (kind === 'tick') { this.tone(860, 820, .11, .045, 'sine', 0, 'ui'); }
    else if (kind === 'box') { [523, 659, 784].forEach((f, i) => this.tone(f, f, .14, .11, 'triangle', i * .06, 'ui')); }
    else if (kind === 'drop') { this.tone(680, 260, .1, .22, 'sine', 0, 'ui'); }
    else if (kind === 'power') { this.tone(420, 840, .14, .14, 'triangle', 0, 'ui'); }
  }

  // Match referee whistle & goal horn
  whistle(kind = 'kickoff') {
    if (!this.liveBus('sfx')) return;
    if (kind === 'fulltime') {
      if (this.clip('whistle', .55, .98, 0, 'sfx')) {
        this.clip('whistle', .45, 1.04, .34, 'sfx');
        this.clip('whistle', .62, .94, .62, 'sfx');
        return;
      }
      this.tone(2650, 2750, .14, .22, 'sine', 0, 'sfx');
      this.tone(2700, 2750, .12, .14, 'sine', .28, 'sfx');
      this.tone(2600, 2550, .15, .42, 'sine', .48, 'sfx');
      return;
    }
    if (!this.clip('whistle', .52, rnd(.97, 1.04), 0, 'sfx')) this.tone(2720, 2820, .14, .26, 'sine', 0, 'sfx');
  }

  horn() {
    if (!this.liveBus('sfx')) return;
    if (!this.clip('horn', .55, rnd(.98, 1.02), 0, 'sfx')) {
      this.tone(233, 233, .18, .55, 'sawtooth', 0, 'sfx');
      this.tone(349, 349, .14, .55, 'sawtooth', 0, 'sfx');
    }
  }

  whoosh() {
    if (!this.liveBus('ui')) return;
    this.tone(220, 110, .09, .2, 'triangle', 0, 'ui');
    this.tone(330, 165, .05, .18, 'sine', .03, 'ui');
  }

  // Distinct leather ball kick vs metallic car crunch vs hollow steel post
  kick(p = .7) {
    if (!this.liveBus('sfx')) return;
    this.tone(195, 58, .58 * p, .11 + .08 * p, 'sine', 0, 'sfx');
    this.hiss(680, 1.1, .24 * p, .055, 'bandpass', .003, 'sfx');
  }

  clang(p = .7, tone = 1) {
    if (!this.liveBus('sfx')) return;
    const rate = Math.max(.68, Math.min(1.38, tone * rnd(.9, 1.1)));
    const heavy = Math.max(.35, Math.min(1.25, 1.35 - tone * .42));
    // Layer pitch-varied crunch with a weighted body thud so cars sound distinct and less tinny.
    const usedClip = this.clip('crunch', Math.min(.52, .14 + p * .38), rate, 0, 'sfx');
    if (!usedClip) {
      const f = rnd(125, 195) * tone;
      [1, 1.48, 2.12].forEach((m, i) => this.tone(f * m, f * m * .94, .1 * p / (i + 1), .08 + .16 * p / (i + 1), 'triangle', 0, 'sfx'));
      this.hiss(rnd(1200, 2100) * tone, .7, .24 * p, .065, 'bandpass', .003, 'sfx');
    }
    this.tone(145 / Math.sqrt(tone), 42, .42 * p * heavy, .09 + .09 * p, 'sine', 0, 'sfx');
  }

  post(p = .8, kind = 'post') {
    if (!this.liveBus('sfx')) return;
    if (kind === 'car') {
      // Dull bumper-on-steel clunk when a car hits the woodwork (distinct from a ball strike).
      this.tone(175 * rnd(.92, 1.08), 72, .26 * p, .09, 'triangle', 0, 'sfx');
      this.tone(310 * rnd(.92, 1.08), 190, .1 * p, .07, 'sine', 0, 'sfx');
      this.hiss(520, 1.2, .12 * p, .045, 'bandpass', .003, 'sfx');
      return;
    }
    // Crisp, pinball-like metallic woodwork ring for the ball, pitched higher on the crossbar.
    const hi = kind === 'crossbar';
    const rate = hi ? rnd(1.14, 1.24) : rnd(.92, 1.06);
    const vol = Math.min(.62, .22 + p * .38);
    if (this.clip('post', vol, rate, 0, 'sfx')) {
      this.tone((hi ? 1180 : 880) * rnd(.97, 1.03), (hi ? 1140 : 850), .09 * p, .16, 'triangle', 0, 'sfx');
      return;
    }
    const base = hi ? 640 : 520;
    this.tone(base * rnd(.96, 1.04), base * .98, .22 * p, .34, 'sine', 0, 'sfx');
    this.tone(base * 2.75, base * 2.7, .12 * p, .22, 'triangle', 0, 'sfx');
  }

  thud(p = .5) {
    if (!this.liveBus('sfx')) return;
    this.tone(155, 42, .52 * p, .13 + .11 * p, 'sine', 0, 'sfx');
    this.hiss(280, .7, .26 * p, .08, 'lowpass', .003, 'sfx');
  }

  bumper(p = .8) {
    if (!this.liveBus('sfx')) return;
    this.tone(320, 740, .2 * p, .14, 'triangle', 0, 'sfx');
    this.tone(580, 960, .12 * p, .1, 'sine', 0, 'sfx');
    this.thud(.45 * p);
  }

  boost() {
    if (!this.liveBus('sfx')) return;
    this.tone(190, 760, .18, .28, 'sawtooth', 0, 'sfx');
    this.hiss(1400, 1.0, .14, .22, 'bandpass', .02, 'sfx');
  }

  goo() {
    if (!this.liveBus('sfx')) return;
    this.tone(210, 75, .24, .22, 'sine', 0, 'sfx');
    this.hiss(420, 2.2, .16, .16, 'bandpass', .003, 'sfx');
  }

  ramp() {
    if (!this.liveBus('sfx')) return;
    this.tone(160, 440, .2, .24, 'triangle', 0, 'sfx');
  }

  // Short warm engine throttle blip when aiming a car or opponent locking ready.
  blip(power = .6, tone = 1, vol = .45) {
    if (!this.liveBus('sfx')) return;
    const C = this.ctx, t = C.currentTime, dur = .18 + power * .12;
    const low = C.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(160 * tone, t);
    low.frequency.linearRampToValueAtTime((300 + power * 240) * tone, t + dur * .42);
    low.frequency.linearRampToValueAtTime(140 * tone, t + dur);
    low.connect(this.env(.24 * vol * (.55 + power * .45), dur, .025, 'sfx'));
    for (const [type, k] of [['sawtooth', 1], ['triangle', .5]]) {
      const o = C.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(52 * tone * k, t);
      o.frequency.exponentialRampToValueAtTime((78 + power * 48) * tone * k, t + dur * .45);
      o.frequency.exponentialRampToValueAtTime(58 * tone * k, t + dur);
      o.connect(low); o.start(t); o.stop(t + dur + .02);
    }
  }

  rev(p = 1, tone = 1) {
    if (!this.liveBus('sfx')) return;
    const C = this.ctx, t = C.currentTime, low = C.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(190 * tone, t);
    low.frequency.linearRampToValueAtTime(540 * tone, t + .18);
    low.frequency.linearRampToValueAtTime(150 * tone, t + .6);
    low.connect(this.env(.38 * p, .62, .04, 'sfx'));
    for (const [type, k] of [['sawtooth', 1], ['triangle', .5], ['sawtooth', 1.51]]) {
      const o = C.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(54 * tone * k, t);
      o.frequency.exponentialRampToValueAtTime(132 * tone * k, t + .2);
      o.frequency.exponentialRampToValueAtTime(68 * tone * k, t + .62);
      o.connect(low); o.start(t); o.stop(t + .64);
    }
  }

  // Non-static formant swell for crowd cheer / groan (mutable independently via Crowd channel).
  voices(freqs, endScale, f1, f2, vol, dur, attack) {
    if (!this.liveBus('crowd')) return;
    const C = this.ctx, t = C.currentTime, out = this.env(vol, dur, attack, 'crowd');
    const b1 = C.createBiquadFilter(), b2 = C.createBiquadFilter();
    b1.type = 'bandpass'; b1.frequency.setValueAtTime(f1, t); b1.Q.value = 3.2;
    b2.type = 'bandpass'; b2.frequency.setValueAtTime(f2, t); b2.Q.value = 4.0;
    b1.connect(out); b2.connect(out);
    for (const f of freqs) {
      const o = C.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * rnd(.98, 1.02), t);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, f * endScale), t + dur);
      o.connect(b1); o.connect(b2);
      o.start(t); o.stop(t + dur + .02);
    }
  }

  crowd(p = .8) {
    if (!this.liveBus('crowd')) return;
    // Warm low-register stadium cheer swell ("Yeeeah!") — zero white noise.
    this.voices([110, 123, 138, 147, 165], 1.12, 620, 1180, .18 * p, .95, .14);
  }

  gasp(p = .7) {
    if (!this.liveBus('crowd')) return;
    // Low downward terrace "Ooooh!" on post hits and near misses — zero white noise.
    this.voices([146, 138, 128, 118], .76, 460, 880, .17 * p, .62, .06);
  }
}
