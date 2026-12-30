// Small maths helpers and the WebAudio engine: recorded clips (src/sfx) on Effects, Engines, Crowd and UI channels.
export const TAU = Math.PI * 2;
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), s = v => v * v * (3 - 2 * v), fx = s(x - i), fy = s(y - j), q = (a, b) => hash(a * 57.3 + b * 131.7); return (q(i, j) * (1 - fx) + q(i + 1, j) * fx) * (1 - fy) + (q(i, j + 1) * (1 - fx) + q(i + 1, j + 1) * fx) * fy; };
export const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// Channel -> built-in trim. Sources for every clip are listed in src/sfx/CREDITS.md.
const TRIM = { sfx: .72, engine: .6, crowd: 1, ui: 1 };
export const CHANNELS = Object.keys(TRIM);
const many = (name, n) => Array.from({ length: n }, (_, i) => name + (i + 1));
const CLIPS = ['whistle', ...many('kick', 3), ...many('crash', 5), ...many('post', 3), 'clunk', ...many('bounce', 3), ...many('skid', 2)];
const CROWD = ['roar', ...many('goal', 3), ...many('cheer', 3), ...many('ooh', 4), 'groan', 'boo', 'applause'];
// Exact loop length in seconds. Files carry extra audio at both ends so MP3 padding never lands inside the loop.
const LOOPS = { roar: 15.23156, idle_van: 2.40401, idle_bus: 3.04948, idle_cab: 1.79467, idle_fourby: 2.03658, idle_mini: 3.32556, idle_tractor: 2.10553, idle_rally: 2.49596, idle_muscle: 1.66594, idle_camper: 2.41753, idle_pickup: 1.86832 }, LOOP_IN = .1;
// Clubs without their own horn or engine borrow one at a different pitch: [clip, rate].
const HORNS = { fourby: ['van', .84], tractor: ['bus', .8], camper: ['mini', 1.16], rally: ['mini', 1.24], gt: ['mini', 1.32], limo: ['bus', 1.14] };
const ENGINES = { gt: 'rally', limo: 'muscle' };
const engOf = club => ENGINES[club] || club;

export class Noise {
  constructor() {
    this.on = true;
    this._vol = .75;
    this.ch = Object.fromEntries(CHANNELS.map(k => [k, 1]));
    this.clips = {};
    this.asked = new Set();
    this.last = {};
    this.clubs = [];
    this.motors = [];
    this.match = false;
    this.venue = 'stadium';
    this.squeakAt = 0;
  }

  // Where the match is played. Only the Sports Hall sounds different: tyres squeak on its floor.
  setVenue(venue) { this.venue = venue; }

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
    for (const k of CHANNELS) {
      if (typeof ch[k] === 'number' && Number.isFinite(ch[k])) this.ch[k] = Math.max(0, Math.min(1, ch[k]));
    }
    if (this.bus) {
      for (const k of CHANNELS) this.bus[k].gain.value = this.ch[k] * TRIM[k];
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
      for (const k of CHANNELS) {
        const g = C.createGain();
        g.gain.value = this.ch[k] * TRIM[k];
        g.connect(this.out);
        this.bus[k] = g;
      }
      const b = this.buf = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.load([...CLIPS, ...CROWD]);
      this.setClubs(this.clubs);
      document.addEventListener('visibilitychange', () => document.hidden ? C.suspend() : C.resume());
    }
    this.ctx.resume();
  }

  load(names) {
    if (!this.ctx) return;
    for (const name of names) {
      if (this.asked.has(name)) continue;
      this.asked.add(name);
      fetch(new URL(`./sfx/${name}.mp3`, import.meta.url))
        .then(r => r.ok ? r.arrayBuffer() : Promise.reject())
        .then(buf => this.ctx.decodeAudioData(buf))
        .then(decoded => { this.clips[name] = decoded; })
        .catch(() => this.asked.delete(name));
    }
  }

  // The two clubs on the pitch: loads their engines and horns.
  setClubs(clubs) {
    if (clubs.join() !== this.clubs.join()) { this.motors.forEach(o => o?.stop()); this.motors = []; }
    this.clubs = [...clubs];
    this.load(clubs.flatMap(c => ['idle_' + engOf(c), 'rev_' + engOf(c), 'beep_' + (HORNS[c]?.[0] || c)]));
  }

  // Match sound state on or off: fades out active loops when leaving a match.
  setAmbient(on) {
    this.match = on;
    if (on) return;
    this.roar?.fade(1.5); this.roar = null;
    this.motors.forEach(o => o?.fade(.3)); this.motors = [];
  }

  loop(name, bus, pan = 0) {
    const buf = this.clips[name];
    if (!buf || !this.live) return null;
    const C = this.ctx, s = C.createBufferSource(), g = C.createGain(), p = C.createStereoPanner();
    s.buffer = buf; s.loop = true; s.loopStart = LOOP_IN; s.loopEnd = LOOP_IN + LOOPS[name];
    g.gain.value = 0; p.pan.value = pan;
    s.connect(g).connect(p).connect(this.dest(bus));
    s.start(0, LOOP_IN + Math.random() * LOOPS[name]);
    let v = 0, r = 1;
    const stop = (t = 0) => { try { s.stop(C.currentTime + t); } catch {} };
    return {
      set: (vol, rate = 1, ease = .12) => {
        if (Math.abs(vol - v) < .004 && Math.abs(rate - r) < .004) return;
        v = vol; r = rate; g.gain.setTargetAtTime(vol, C.currentTime, ease); s.playbackRate.setTargetAtTime(rate, C.currentTime, ease);
      },
      fade: t => { g.gain.setTargetAtTime(0, C.currentTime, t / 4); stop(t); }, stop,
    };
  }

  // Called every frame. danger 0-1 swells the crowd during live threats; cars is [{ speed: 0-1, on }] per team; pace is the slow-mo rate.
  update(dt, danger, cars, pace = 1) {
    if (!this.match || !this.live) return;
    if (danger > .05) this.roar ||= this.loop('roar', 'crowd');
    this.roar?.set(danger > .05 ? danger * .5 : 0, 1, danger > .4 ? .18 : .5);
    cars.forEach((c, t) => {
      const club = this.clubs[t];
      if (!club) return;
      const moving = c.on && c.speed > .04;
      if (moving) this.motors[t] ||= this.loop('idle_' + engOf(club), 'engine', t ? .3 : -.3);
      this.motors[t]?.set(moving ? c.speed * .42 : 0, (.96 + c.speed * .85) * (.72 + .28 * pace), moving ? .09 : .25);
    });
  }

  // Random pick that never repeats the previous one.
  fresh(key, names) {
    const pool = names.filter(n => this.clips[n] && n !== this.last[key]);
    return this.last[key] = pool.length ? pool[Math.floor(Math.random() * pool.length)] : names.find(n => this.clips[n]);
  }
  any(base, n, ...rest) { return this.clip(this.fresh(base, many(base, n)), ...rest); }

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

  clip(name, vol = .7, rate = 1, delay = 0, bus = 'sfx', pan = 0) {
    if (!this.liveBus(bus) || !this.clips[name]) return false;
    const C = this.ctx, s = C.createBufferSource(), g = C.createGain(), p = C.createStereoPanner();
    s.buffer = this.clips[name];
    s.playbackRate.value = rate;
    g.gain.value = vol; p.pan.value = pan;
    s.connect(g).connect(p).connect(this.dest(bus));
    s.start(C.currentTime + delay);
    return { fade: t => { g.gain.setTargetAtTime(0, C.currentTime, t / 4); try { s.stop(C.currentTime + t); } catch {} } };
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

  // Goal: the stadium erupts, then the scoring club leans on its horn.
  goal(club) {
    this.any('goal', 3, .85, rnd(.98, 1.02), 0, 'crowd') || this.crowdSynth(1);
    const [beep, rate] = HORNS[club] || [club, 1];
    this.clip('beep_' + beep, .45, rate, .7);
  }

  fulltime() {
    this.whistle('fulltime');
    this.clip('goal3', .7, 1, .5, 'crowd');
    this.clip('applause', .6, 1, 1.2, 'crowd');
  }

  whoosh() {
    if (!this.liveBus('ui')) return;
    this.tone(220, 110, .09, .2, 'triangle', 0, 'ui');
    this.tone(330, 165, .05, .18, 'sine', .03, 'ui');
  }

  kick(p = .7) {
    if (!this.liveBus('sfx')) return;
    if (!this.any('kick', 3, .3 + p * .7, rnd(.92, 1.08) * (1.06 - p * .12))) this.hiss(680, 1.1, .24 * p, .055, 'bandpass', .003, 'sfx');
    this.tone(150, 55, .3 * p, .09 + .06 * p, 'sine', 0, 'sfx');
  }

  // Car on car: heavier clubs sound lower, big hits sometimes draw a skid or a boo.
  clang(p = .7, tone = 1) {
    if (!this.liveBus('sfx')) return;
    const rate = Math.max(.7, Math.min(1.35, tone * rnd(.92, 1.08)));
    if (!this.any('crash', 5, .1 + p * .36, rate)) this.hiss(rnd(1200, 2100) * tone, .7, .24 * p, .065, 'bandpass', .003, 'sfx');
    if (p > .55 && Math.random() < .35) this.any('skid', 2, .12 * p, rnd(.95, 1.1), .05);
    if (p > .85 && Math.random() < .25) this.clip('boo', .3, rnd(.97, 1.03), .5, 'crowd', rnd(-.4, .4));
  }

  post(p = .8, kind = 'post') {
    if (!this.liveBus('sfx')) return;
    if (kind === 'car') { this.clip('clunk', .12 + p * .3, rnd(.9, 1.1)); return; }
    // Steel ring, pitched higher on the crossbar.
    const rate = kind === 'crossbar' ? rnd(1.14, 1.24) : rnd(.92, 1.05);
    if (!this.any('post', 3, .3 + p * .5, rate)) this.tone(520 * rate, 510 * rate, .2 * p, .32, 'sine', 0, 'sfx');
    this.any('kick', 3, .3 * p, rnd(.95, 1.05));
  }

  // Ball off the boards.
  bounce(p = .5) { this.any('bounce', 3, .3 + p, rnd(.9, 1.08)); }

  thud(p = .5) {
    if (!this.liveBus('sfx')) return;
    this.clip('clunk', .2 + p * .3, rnd(.72, .86));
    this.hiss(280, .7, .16 * p, .08, 'lowpass', .003, 'sfx');
  }

  bumper(p = .8) {
    if (!this.liveBus('sfx')) return;
    this.tone(300, 680, .18 * p, .12, 'triangle', 0, 'sfx');
    this.thud(.4 * p);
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

  // Speed Camera: two crisp shutter snaps with a gentle flash-cap whine.
  shutter() {
    for (const at of [0, .13]) { this.tone(1600, 680, .09, .03, 'triangle', at); this.tone(3100, 2100, .045, .035, 'sine', at + .018); }
    this.hiss(2600, 1.1, .16, .04); this.tone(1200, 2300, .018, .28, 'sine', .2);
  }
  // Tyres locking up.
  skid(p = .7) { this.squeak(p); this.any('skid', 2, .42 * p, rnd(.95, 1.08)) || this.hiss(1700, 2, .15 * p, .26); }
  // Rubber on varnished wood: a short chirp with a breath of friction. True if it made a sound; at most a few a second however many cars slide.
  squeak(p = .5) {
    if (this.venue !== 'indoor' || !this.liveBus('sfx') || this.ctx.currentTime < this.squeakAt) return false;
    this.squeakAt = this.ctx.currentTime + rnd(.22, .5);
    const f = rnd(1250, 1900), d = rnd(.05, .1), v = .03 + .035 * Math.min(1, p);
    this.tone(f, f * rnd(1.2, 1.45), v, d); this.tone(f * 2.02, f * 2.6, v * .3, d * .8); this.hiss(f * 1.5, 9, v * 1.6, d);
    return true;
  }
  // Honk power-up: the car's own horn with a punchy low thump.
  horn(club) {
    const [beep, rate] = HORNS[club] || [club, 1];
    if (!this.clip('beep_' + beep, .56, rate)) for (const f of [370, 466]) this.tone(f * rate, f * rate, .14, .42, 'sawtooth');
    this.tone(95, 42, .22, .3, 'sine');
  }
  splat() { this.hiss(520, 1.6, .14, .18, 'lowpass'); this.tone(240, 90, .11, .18, 'sine'); }
  cone(off = false) { this.tone(off ? 480 : 360, off ? 170 : 250, .18, .09, 'triangle'); this.hiss(850, 1.2, off ? .14 : .08, .06); }
  jolt() { this.thud(.45); this.tone(120, 60, .14, .11, 'sine', .08); }
  fizz() { this.tone(180, 95, .09, .22, 'sawtooth'); this.tone(900, 240, .06, .18, 'triangle'); }
  backfire(p = 1) { this.hiss(420, .9, .2 * p, .06, 'lowpass'); this.tone(160, 62, .11 * p, .065, 'triangle'); }
  nos() { this.backfire(.9); this.hiss(1350, .8, .17, .65, 'bandpass', .03); this.tone(140, 480, .11, .45, 'sawtooth'); }
  // The sound of an instant power-up going off. Each is its own half second.
  trigger(kind) {
    if (kind === 'swap') { this.tone(300, 820, .12, .36, 'triangle'); this.tone(820, 300, .12, .36, 'triangle'); this.hiss(1050, 1, .1, .35, 'bandpass', .14); }
    else if (kind === 'bumpers') { this.tone(72, 195, .2, .32, 'sine'); this.thud(.65); this.tone(105, 45, .24, .28, 'sine', .28); }
    else if (kind === 'moveball') { this.tone(1200, 300, .11, .36, 'sine'); this.tone(180, 60, .2, .18, 'sine', .34); }
    else if (kind === 'small') { this.hiss(700, 3, .1, .4, 'bandpass', .18); if (!this.clip('post1', .48, 1.1, .4)) this.tone(620, 600, .14, .26, 'sine', .4); this.clip('clunk', .38, 1.2, .4); }
    else if (kind === 'through') { this.tone(130, 460, .09, .36, 'sawtooth'); this.tone(760, 740, .045, .34, 'triangle', .1); }
    else if (kind === 'beach') { this.tone(200, 500, .15, .28, 'sine'); this.tone(500, 360, .11, .14, 'sine', .28); }
    else this.ui('power');
  }

  ramp() {
    if (!this.liveBus('sfx')) return;
    this.tone(160, 440, .2, .24, 'triangle', 0, 'sfx');
  }

  // Launch: each club's own engine, panned to its side, sometimes with a chirp of wheelspin.
  rev(p = 1, club = this.clubs[0], pan = 0) {
    if (!this.clip('rev_' + engOf(club), .55 * p, rnd(.97, 1.04), 0, 'engine', pan)) return;
    if (Math.random() < .35) this.any('skid', 2, .16 * p, rnd(.95, 1.08), .04, 'engine', pan);
  }

  // Synth stand-in for the crowd, only heard if a goal lands before the recordings have loaded.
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

  crowdSynth(p) { this.voices([110, 123, 138, 147, 165], 1.12, 620, 1180, .18 * p, .95, .14); }

  // Cheers for saves and big hits.
  crowd(p = .8) { this.any('cheer', 3, .25 + p * .5, rnd(.97, 1.03), 0, 'crowd', rnd(-.25, .25)); }

  // "Ooooh!" for the woodwork and near misses.
  gasp(p = .7) {
    this.any('ooh', 4, .2 + p * .7, rnd(.97, 1.03), .06, 'crowd', rnd(-.25, .25));
    if (Math.random() < .35) this.clip('groan', .4 * p, rnd(.92, 1), .9, 'crowd', rnd(-.4, .4));
  }
}
