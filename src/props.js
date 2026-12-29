// Pitch items, the supply crate, and the corner bumpers. Sizes come from the rules so looks match hitboxes.
import { ROUND, PIECE, padOf } from './rules.js';
import { THREE, bake, solid, box, drum, PAINT } from './toon.js';

const C = { steel: '#87939a', dark: '#3c444f', brass: '#cfa34a', dull: '#8a6a30', red: '#b8483a', cream: '#efe8d5', wood: '#a8743c', pale: '#c08a4c', deep: '#5e3c22', black: '#14181c' };
const TAU = Math.PI * 2, QUARTER = Math.PI / 2;

// An outline of [x, y] points pushed out by h along +Z.
const slab = (pts, h) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: h, bevelEnabled: false });
// The same, lying down: the points become (x, -z) and h goes up.
const flat = (pts, h) => slab(pts, h).rotateX(-QUARTER);
// A chevron centred on the origin, pointing along +X: arm reach w, bar thickness t, tip depth d.
const chevron = (w, t, d) => [[0, -w], [t, -w], [t + d, 0], [t, w], [0, w], [d, 0]].map(([x, y]) => [x - (t + d) / 2, y]);
const BOLT = [[4, 8], [-6.5, -1.2], [-.8, -1.2], [-4, -8], [6.5, 1.8], [.8, 1.8]];

const cache = {};
const once = (key, make) => cache[key] ??= make();
// Outlined main shapes, then flat details without ink. Unified thin outline matching cars and ball.
const model = (key, make) => { const [main, trim] = once(key, () => make().map(bake)), g = new THREE.Group(); g.add(solid(main, PAINT, .62), solid(trim, PAINT, 0)); return g; };

const GLOW = new THREE.MeshBasicMaterial({ color: '#ffd21f' }), PALE = new THREE.MeshBasicMaterial({ color: '#fff3a0' }), WHITE = '#f4f1e6', CONE = '#f26a1b', YELLOW = '#f5c518';
const SPARKS = 7, LANES = 3; // boost pad: rising sparks, sliding chevrons
// Purple-green-gold bands on a slick, as see-through puddles.
const SHEEN = ['#7a3fd0', '#2f9fb0', '#c79a2c'].map(color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .34, depthWrite: false }));
const FLASH = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const lit = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = false; return m; };
// A flat arc from angle a to b (pitch angles, so growing means clockwise from above) between radii r0 and r1.
const arc = (r0, r1, a, b, h) => { const n = 12, at = (r, i) => { const t = a + (b - a) * i / n; return [Math.cos(t) * r, -Math.sin(t) * r]; }; return flat([...Array.from({ length: n + 1 }, (_, i) => at(r1, i)), ...Array.from({ length: n + 1 }, (_, i) => at(r0, n - i))], h); };
const BLOBS = [[15, 9, 5.4], [-14, 11, 6.2], [-8, -15, 4.8], [13, -11, 4], [1, 2, 3.4]]; // x, z, radius
// A wobbly puddle edge, r wide at its widest.
const puddle = r => Array.from({ length: 28 }, (_, i) => { const a = i / 28 * TAU, k = r * (.91 + .055 * Math.sin(a * 3 + 1) + .035 * Math.sin(a * 5 + 2)); return [Math.cos(a) * k, Math.sin(a) * k]; });

const build = {
  // Flat, on the Ramp's footprint. The chevrons and sparks are added in makePiece because they move.
  boost() {
    const { hx, hy } = PIECE.boost;
    return [
      [{ geo: box(hx * 2, 1.4, hy * 2), color: C.steel, at: [0, .7, 0] }],
      [{ geo: box(hx * 2 - 3, .8, hy * 2 - 6), color: '#23262d', at: [0, 1.2, 0] },
        ...[-1, 1].map(s => ({ geo: box(hx * 2 - 3, .9, 1.3), color: YELLOW, at: [0, 1.4, s * (hy - 1.6)] })),
        ...[-1, 1].flatMap(x => [-1, 1].map(z => ({ geo: drum(1, 1, 6), color: C.cream, at: [x * (hx - 1.9), 1.5, z * (hy - 1.6)] })))],
    ];
  },
  oil() {
    const { r } = PIECE.oil;
    return [
      [{ geo: flat(puddle(r), .7), color: '#0b0c12' }],
      [{ geo: flat(puddle(r * .93), .9), color: '#15141f' }, ...[[-24, 14, 4.5], [22, 17, 3.4], [15, -23, 3]].map(([x, z, q]) => ({ geo: flat(puddle(q), .8), color: '#0b0c12', at: [x, 0, z] }))],
    ];
  },
  // Painted lines on the turf, with the camera on its pole beside them. Only the lines do anything.
  camera() {
    const { hx, hy } = PIECE.camera, z = hy + 6, lines = [-1, -.5, 0, .5, 1];
    return [
      [{ geo: drum(1.1, 15, 8), color: C.dark, at: [0, 7.5, z] }, { geo: box(3.8, 1.4, 5), color: C.steel, at: [0, .7, z] },
        { geo: box(11, 12.4, 10), color: YELLOW, at: [0, 20, z] }],
      [...lines.map(n => ({ geo: box(2, .5, hy * (n ? 1.72 : 2)), color: WHITE, at: [n * (hx - 1), .45, 0] })),
        ...[-1, 1].map(s => ({ geo: box(hx * 2, .5, 1.6), color: WHITE, at: [0, .45, s * (hy - .8)] })),
        // Lens and flash windows on the pitch side, hazard tape round the foot of the box.
        { geo: box(4.4, 4.6, .8), color: C.black, at: [-2.4, 21.8, z - 5.1] }, { geo: box(3.2, 4.6, .8), color: WHITE, at: [2.9, 21.8, z - 5.1] },
        { geo: box(11.3, 2, 10.3), color: C.black, at: [0, 15.6, z] }, { geo: box(11.8, 1, 10.8), color: C.dark, at: [0, 26.6, z] }],
    ];
  },
  cones() { return [[], []]; }, // three separate cones, see makePiece
  // The strip is as wide as its hitbox; its hump is low enough for the ball to ignore.
  bump() {
    const { hx, hy } = PIECE.bump, n = 8, w = hy * 2 / n, hump = [[-hx, 0], [hx, 0], [hx * .55, 2.4], [-hx * .55, 2.4]];
    return [
      [{ geo: slab(hump, hy * 2), color: C.black, at: [0, 0, -hy] }],
      Array.from({ length: n / 2 }, (_, i) => ({ geo: slab(hump.map(([x, y]) => [x * 1.01, y * 1.12]), w), color: YELLOW, at: [0, 0, -hy + w * (i * 2 + .5)] })),
    ];
  },
  // UK mini-roundabout: a white blob, three arrows clockwise, and a broken outer line. All paint.
  roundabout() {
    const { r, lane } = PIECE.roundabout, third = TAU / 3;
    return [[], [
      { geo: drum(r - .5, .3, 40), color: '#3b3e45', at: [0, .25, 0] },
      { geo: drum(9.5, .8, 28), color: WHITE, at: [0, .4, 0] },
      ...Array.from({ length: 14 }, (_, i) => ({ geo: arc(r - 2.6, r - .5, i / 14 * TAU, (i + .55) / 14 * TAU, .8), color: WHITE })),
      ...[0, 1, 2].flatMap(i => { const a = i * third, b = a + third * .56, tip = b + .34, at = (q, t) => [Math.cos(t) * q, -Math.sin(t) * q]; return [
        { geo: arc(lane - 5.6, lane - 2, a, b, .8), color: WHITE },
        { geo: flat([at(lane - 9, b), at(lane - 3.6, tip), at(lane + 1.6, b)].reverse(), .8), color: WHITE }]; }),
    ]];
  },
  goo() {
    const { r } = PIECE.goo;
    return [
      [{ geo: flat(puddle(r), 1.4), color: '#3f5a22' }],
      [{ geo: flat(puddle(r * .85), 2), color: '#6d8f35' },
        { geo: flat(puddle(6.5), 2.5), color: '#a3bf55', at: [-6, 0, -5], scale: [1.5, 1, .7] }, { geo: flat(puddle(3.8), 2.5), color: '#a3bf55', at: [7, 0, 10], scale: [1.5, 1, .7] }],
    ];
  },
  ramp() {
    const { hx, hy, h } = PIECE.ramp, top = h - 1.4, tilt = Math.atan2(top, hx * 2), long = Math.hypot(top, hx * 2);
    const up = s => [Math.cos(tilt) * s, top / 2 + Math.sin(tilt) * s, 0], cheek = slab([[-hx, 0], [hx, 0], [hx, h], [-hx, 1.4]], 2.6);
    return [
      [{ geo: slab([[-hx, 0], [hx, 0], [hx, top]], hy * 2 - 5.2), color: C.steel, at: [0, 0, 2.6 - hy] },
        { geo: cheek, color: C.dark, at: [0, 0, -hy] }, { geo: cheek, color: C.dark, at: [0, 0, hy - 2.6] }],
      [{ geo: box(long - 4, .8, hy * 2 - 8.5), color: C.cream, at: up(0), rot: [0, 0, tilt] },
        ...[-.58, 0, .58].map(n => n * hx).map(s => ({ geo: flat(chevron(hy - 4.8, 6.5, 7.5), .9), color: C.red, at: up(s), rot: [0, 0, tilt] })),
        { geo: box(1, h * .5, hy * 1.4), color: C.dark, at: [hx, h * .45, 0] }],
    ];
  },
  block() {
    const { hx, hy, h } = PIECE.block, row = (h - 4.5) / 3, wide = hy * 2 / 3;
    return [
      [{ geo: box(hx * 2 - 1.2, h - 2.6, hy * 2 - 1.2), color: C.deep, at: [0, (h - 2.6) / 2, 0] },
        ...[0, 1, 2].map(i => ({ geo: box(hx * 2, row, hy * 2), color: i % 2 ? C.pale : C.wood, at: [0, row / 2 + i * (row + 1), 0] })),
        ...[-1, 0, 1].map(i => ({ geo: box(hx * 2, 1.8, wide - .8), color: i ? C.wood : C.pale, at: [0, h - 1.8, i * wide] })),
        ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ geo: box(4.8, h - .6, 4.8), color: C.dark, at: [x * (hx - 2.2), (h - .6) / 2, z * (hy - 2.2)] }))],
      [-1, 1].map(s => ({ geo: box(Math.hypot(hx, hy) * 2 - 6.5, 1.3, 4.2), color: C.steel, at: [0, h - .65 + s * .2, 0], rot: [0, s * Math.atan2(hy, hx), 0] })),
    ];
  },
  crate() {
    const e = 11.2, w = 4.2, bars = [];
    for (const a of [-e, e]) for (const b of [-e, e]) bars.push({ geo: box(w, 25, w), at: [a, 12.5, b] }, { geo: box(e * 2, w, w), at: [0, 12.5 + a * .93, b] }, { geo: box(w, w, e * 2), at: [b, 12.5 + a * .93, 0] });
    return [
      [{ geo: box(24.4, 23.6, 24.4), color: '#7a4c28', at: [0, 12.2, 0] }, ...bars.map(b => ({ ...b, color: C.brass }))],
      [{ geo: flat(BOLT, 1.4), color: C.cream, at: [0, 23.8, 0], scale: [1.1, 1, 1.1] },
        ...[0, 1, 2, 3].map(k => ({ geo: slab(BOLT, 1.2), color: C.cream, at: [Math.sin(k * QUARTER) * 12, 12.5, Math.cos(k * QUARTER) * 12], rot: [0, k * QUARTER, 0], scale: [1, .95, 1] }))],
    ];
  },
};

// One traffic cone, foot on y = 0, as wide as its hitbox.
export function makeCone() {
  const { cone: r, h } = PIECE.cones, side = y => r * .8 * (1 - y / h) + .8 * y / h; // cone radius at a height
  const [main, trim] = once('cone', () => [
    bake([{ geo: box(r * 1.9, 1.6, r * 1.9), color: '#23262d', at: [0, .8, 0] }, { geo: drum(r * .8, h - 1.4, 14, .8), color: CONE, at: [0, 1.4 + (h - 1.4) / 2, 0] }]),
    bake([[.34, .2], [.66, .14]].map(([at, tall]) => ({ geo: drum(side(h * at) + .35, h * tall, 14, side(h * (at + tall)) + .35), color: WHITE, at: [0, 1.4 + h * (at + tall / 2) - h * .04, 0] }))),
  ]);
  const g = new THREE.Group(); g.add(solid(main, PAINT, .62), solid(trim, PAINT, 0)); return g;
}
const place = (g, m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };

// Built on y = 0, centred on the origin, pointing along +X.
export function makePiece(kind) {
  const g = kind === 'cones' ? new THREE.Group() : model(kind, build[kind]), u = g.userData; u.kind = kind;
  if (kind === 'boost') {
    u.glow = Array.from({ length: LANES }, () => place(g, lit(once('glow', () => flat(chevron(PIECE.boost.hy - 4.6, 5, 7), .8)), GLOW), 0, 1.7, 0));
    u.sparks = Array.from({ length: SPARKS }, () => place(g, lit(once('spark', () => box(1, 1, 1)), PALE), 0, 2, 0));
  }
  if (kind === 'oil') u.sheen = SHEEN.map((mat, i) => { const m = place(g, lit(once('sheen' + i, () => flat(puddle(PIECE.oil.r * (.8 - i * .2)), .1)), mat), 0, 1 + i * .12, 0); m.renderOrder = 1; return m; });
  if (kind === 'camera') u.flash = [[0, 21, PIECE.camera.hy + 1.4, 13], [0, 1.2, 0, 34]].map(([x, y, z, r], i) => { const m = place(g, lit(once('flash' + i, () => i ? new THREE.CircleGeometry(1, 24).rotateX(-QUARTER) : new THREE.SphereGeometry(1, 12, 8)), FLASH.clone()), x, y, z); m.scale.setScalar(r); m.visible = false; m.renderOrder = 3; return m; });
  if (kind === 'cones') u.cones = [-1, 0, 1].map(i => place(g, makeCone(), 0, 0, i * PIECE.cones.gap));
  if (kind === 'goo') g.userData.blobs = BLOBS.map(([x, z, r]) => { const m = solid(once('blob', () => bake([{ geo: new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, QUARTER), color: '#84a83f' }])), PAINT, .55); m.position.set(x, 1.6, z); m.scale.set(r, r * .7, r); g.add(m); return m; });
  return g;
}
// `now` is 0 for reduced motion: chevrons parked, blobs at mid size. f is the piece in the match and t the match time.
export function updatePiece(g, now, f = null, t = 0) {
  const { glow, blobs, sparks, sheen, flash, cones } = g.userData;
  glow?.forEach((m, i) => { // slide towards the front edge, shrinking in and out at the ends
    const k = (now * 1.5 + (i + .5) / LANES) % 1, reach = PIECE.boost.hx - 7; m.position.x = (k * 2 - 1) * reach; m.scale.setScalar(now ? Math.min(1, Math.min(k, 1 - k) * 7) || .01 : 1);
  });
  sparks?.forEach((m, i) => { const k = (now * (.8 + i * .07) + i * .37) % 1, s = now ? 1.5 * (1 - k) : 0; m.visible = s > .05; m.scale.setScalar(s || .01); m.position.set(Math.sin(i * 5.1) * 15 + k * 5, 2 + k * 17, Math.cos(i * 3.7) * 12); });
  sheen?.forEach((m, i) => { m.rotation.y = now * (.12 + i * .05) * (i % 2 ? -1 : 1) + i * 2; });
  if (flash) { const age = f?.shot === undefined ? 9 : t - f.shot, on = age >= 0 && (age < .07 || age > .13 && age < .22); for (const m of flash) { m.visible = on; m.material.opacity = m === flash[0] ? .95 : .4; } }
  cones?.forEach((m, i) => { m.visible = !((f?.down || 0) >> i & 1); });
  blobs?.forEach((m, i) => { const r = BLOBS[i][2], s = now ? .5 + .5 * Math.sin(now * (1.3 + i * .23) + i * 2.1) : .6; m.scale.set(r * (.7 + s * .3), r * (.2 + s * .6), r * (.7 + s * .3)); });
}

export const makeCrate = () => model('crate', build.crate);
// The stage sets x and z only. Age is in seconds since the crate appeared: drop, squash, then bob.
export function updateCrate(g, age, now) {
  const d = Math.max(0, 1 - age / .45), s = Math.max(0, age - .45), dent = Math.exp(-s * 9) * Math.sin(s * 22) * .3;
  g.position.y = d * d * 260 + Math.min(1, s / .4) * (3 + Math.sin(now * 3) * 2);
  g.scale.set(1 + dent / 2, 1 - dent, 1 + dent / 2); g.rotation.y = Math.sin(now * .9) * .35; // sways, so the bolt stays readable
}

// Origin is the ground under the middle of the hitting face, +X points into the pitch, and the body runs back along -X by ROUND - face.
function bumperParts(p) {
  const back = ROUND - p.face, end = -Math.max(14, back * .62), R = ROUND - 1;
  // An upright oval disc from x0 to x1; radii are shares of the full width and height.
  const disc = (color, x0, x1, r, r2 = r) => ({ geo: drum(r, 1, 24, r2), color, at: [(x0 + x1) / 2, p.h / 2, 0], rot: [0, 0, -QUARTER], scale: [p.h / 2, x1 - x0, p.half] });
  // The foot follows the rounded corner wall.
  const reach = Math.asin(Math.min(.95, p.half * .94 / R)), foot = Array.from({ length: 9 }, (_, i) => { const a = (i / 4 - 1) * reach; return [p.face - Math.cos(a) * R, Math.sin(a) * R]; });
  const side = Math.sin(reach) * R;
  return {
    body: bake([{ geo: flat([[-7.5, -side], ...foot, [-7.5, side]], 7), color: C.dark },
      disc(C.steel, -11, -7, .95), disc(C.wood, end, -10.5, .62, .92), disc(C.dark, (end - 10.5) / 2 - 2, (end - 10.5) / 2 + 2, .87), disc(C.dark, end - 1.5, end + .5, .52),
      { geo: box(back * .35, p.h * .4, p.half * .5), color: C.deep, at: [-back * .77, p.h * .3, 0] }]),
    pad: bake([disc(C.red, -6, -1.8, 1), disc(C.black, -13, -5, .5)]),
    rings: bake([disc(C.cream, -3, -1.2, .78), disc(C.red, -3, -.6, .54), disc(C.brass, -3, 0, .28)]),
  };
}
let last = {}; // all four corners share one build; the debug sliders replace it
export function makeBumper(big) {
  const p = padOf(big), key = [p.half, p.face, p.h].join(); if (last.key !== key) last = { key, ...bumperParts(p) };
  const g = new THREE.Group(), pop = new THREE.Group(); pop.add(solid(last.pad, PAINT, .62), solid(last.rings, PAINT, 0)); g.add(solid(last.body, PAINT, .62), pop); g.userData.pop = pop; return g;
}
// The target springs out, swings back a touch too far, and settles within half a second.
// grow is seconds since Big Bumpers swelled up: they blow up past full size and settle.
export function updateBumper(g, age, grow = 9) {
  const k = Math.min(1, grow / .5); g.scale.setScalar(k < 1 ? 1 - .35 * (1 - k) ** 2 * Math.cos(k * 11) : 1);
  g.userData.pop.position.x = age > 0 && age < .5 ? Math.min(1, age / .03) * (1 - age / .5) ** 3 * Math.cos(age * 20) * 9.5 : 0; }
