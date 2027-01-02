// The 3D stage: camera, pitch, stands, goals, ball, decals, and particles. Pitch (x, y, height) is world (x, height, z).
import { AX, AY, GOAL_W, SMALL_W, GOAL_H, DEEP, ROUND, TRIM, CORNERS, HALF, PIECE, padOf } from './rules.js';
import { TAU, hex, hash, vn, BAY } from './bots.js';
import { THREE, INK, toon, bake, solid, box, drum, hull, fade, lamps } from './toon.js';
import { makeCar, updateCar, dentCar } from './cars.js';
import { Crowd, canvasOf, texture, free } from './crowd.js';
import { paintPark, parkGrass, parkScenery, lampPost, PLANKS } from './park.js';
import { hallFloor, paintHall, hallScenery, cageFloor, paintCage, cageScenery, stanchion, winterFloor, paintWinter, winterScenery } from './venues.js';
import { makePiece, makeCone, updatePiece, makeCrate, updateCrate, makeBumper, updateBumper } from './props.js';

export let W = 10, H = 10, rot = 0;
export const DARK = INK, CHALK = '#ebede9', RISE = 50 * Math.PI / 180;
const cam = new THREE.PerspectiveCamera(26, 1, 60, 4000), V = new THREE.Vector3(), ray = new THREE.Raycaster(), Z = new THREE.Matrix4();
// 2D helpers for the debug overlay. P gives overlay pixels for a point on the pitch.
export const flat = (x, y) => rot ? [y, -x] : [x, y];
export const P = (x, y, z = 0) => { V.set(x, z, y).project(cam); return [Math.round((V.x + 1) / 2 * W), Math.round((1 - V.y) / 2 * H)]; };
export const px = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
export function line(g, a, b, w, c) { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))), o = (w - 1) / 2; g.fillStyle = c; for (let i = 0; i <= n; i++) g.fillRect(Math.round(a[0] + (b[0] - a[0]) * i / n - o), Math.round(a[1] + (b[1] - a[1]) * i / n - o), w, w); }

const past = (x, y) => { const u = Math.abs(x) - AX + ROUND, w = Math.abs(y) - AY + ROUND; return (u > 0 && w > 0 ? Math.hypot(u, w) : Math.max(u, w)) - ROUND; };
const GX = AX + DEEP + 10, GY = AY + 10;

// One texel per pitch unit: mown stripes every 55 units, mud where the play is, chalk on top.
function paintGround() {
  const w = GX * 2, h = GY * 2, img = new ImageData(w, h), D = img.data, C = {}, col = c => C[c] ??= hex(c);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i + .5 - GX, y = j + .5 - GY, ax = Math.abs(x), ay = Math.abs(y), r = Math.hypot(x, y), d = (BAY[(j & 3) * 4 + (i & 3)] + .5) / 16, on = (a, b) => Math.abs(a - b) < 1.7, e = -past(x, y); let c, m = 1;
    if (e > 0 || ax < AX + DEEP && ay < GOAL_W) {
      const mouth = ay < GOAL_W && ax > AX - 30, trim = e < TRIM && !mouth;
      const white = ax < AX && (on(x, 0) && !trim || on(r, 71) || r < 5) || on(ax, AX - 1) && ay < GOAL_W || !mouth && on(e, TRIM) || on(ax, 235) && ay < 136 || on(ay, 136) && ax > 235 && ax < AX || on(Math.hypot(x, ay - AY + TRIM), 29) && !trim;
      const n = vn(x * .05 + 40, y * .05 + 9) * .55 + vn(x * .3, y * .3) * .45, big = vn(x * .018 + 7, y * .018 + 3);
      const worn = Math.max(1 - Math.hypot((ax - AX + 14) / 56, y / 92), .68 - r / 58, .35 - Math.abs(r - 71) / 36, (big - .68) * 1.4, 0);
      c = col(Math.floor((x + AX) / 55) & 1 ? '#36612e' : '#417036'); m = 1 + (Math.floor((n - .5) * 4 + d) - .5) * .05; if (trim) m *= .84;
      if (worn * (n + .32) > .38 + d * .14) c = col('#6c5c38'); if (worn * (n + .28) > .64 + d * .12) { c = col('#52432b'); m = 1 + (n - .5) * .24; }
      if (ax > AX) { c = col('#5a4d32'); m = .8 + n * .2; }
      if (white && hash(i * 7.3 + j * 3.1) > .05 + worn * .35) { c = col('#ede9d8'); m = 1; }
    } else { c = col('#4a4238'); m = .85 + .15 * d; }
    const q = (j * w + i) * 4; D[q] = c[0] * m; D[q + 1] = c[1] * m; D[q + 2] = c[2] * m; D[q + 3] = 255;
  }
  return img;
}

// The line round the pitch and both goals, pushed out by o.
function edge(o) {
  const R = ROUND + o, l = []; const arc = (sx, sy, a) => { for (let i = 0; i <= 8; i++) { const t = a + i / 8 * TAU / 4; l.push([sx * (AX - ROUND) + Math.cos(t) * R, sy * (AY - ROUND) + Math.sin(t) * R]); } };
  const goal = s => l.push([s * (AX + o), -s * (GOAL_W + o)], [s * (AX + DEEP + o), -s * (GOAL_W + o)], [s * (AX + DEEP + o), s * (GOAL_W + o)], [s * (AX + o), s * (GOAL_W + o)]);
  arc(1, -1, -TAU / 4); goal(1); arc(1, 1, 0); arc(-1, 1, TAU / 4); goal(-1); arc(-1, -1, TAU / 2); return l;
}
// Crisp painted text texture for a stadium advertising board panel.
function adTex(bg, fg, text) {
  const c = canvasOf(256, 48); c.fillStyle = bg; c.fillRect(0, 0, 256, 48);
  c.fillStyle = fg; c.font = '800 30px "Barlow Condensed", "Arial Narrow", Impact, sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 25, 236);
  const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// The solid wall round the pitch. tones: the panels; top and back: its lid and its outside; ads: optional { [toneIndex]: { text, fg } }.
function boards(tones, corner, top = '#2a2d33', back = '#14181c', ads = null) {
  const A = edge(0), B = edge(4), pos = [], col = [], c = new THREE.Color(), H0 = 8, signs = [];
  const quad = (p, q, r, s, k) => { c.set(k); for (const v of [p, q, r, p, r, s]) { pos.push(...v); col.push(c.r, c.g, c.b); } }; let n = 0;
  A.forEach((a, i) => { const a2 = A[(i + 1) % A.length], b = B[i], b2 = B[(i + 1) % B.length], cuts = Math.max(1, Math.round(Math.hypot(a2[0] - a[0], a2[1] - a[1]) / 48)), mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let k = 0; k < cuts; k++) { const [p, q, r, s] = [mix(a, a2, k / cuts), mix(a, a2, (k + 1) / cuts), mix(b, b2, k / cuts), mix(b, b2, (k + 1) / cuts)], idx = cuts > 1 ? n++ % 6 : -1, tone = idx >= 0 ? tones[idx] : corner; quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], H0, q[1]], [p[0], H0, p[1]], tone); quad([p[0], H0, p[1]], [q[0], H0, q[1]], [s[0], H0, s[1]], [r[0], H0, r[1]], top); quad([r[0], H0, r[1]], [s[0], H0, s[1]], [s[0], -2, s[1]], [r[0], -2, r[1]], back);
      if (ads && ads[idx]) { const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len > 24) signs.push({ p, q, len, tone, ad: ads[idx] }); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: '#c9c9c9' }));
  if (!signs.length) return mesh;
  const grp = new THREE.Group(); grp.add(mesh);
  const mats = {};
  for (const { p, q, len, tone, ad } of signs) {
    const k = `${tone}|${ad.fg}|${ad.text}`;
    mats[k] ??= new THREE.MeshBasicMaterial({ map: adTex(tone, ad.fg, ad.text), color: '#c9c9c9' });
    const dx = q[0] - p[0], dz = q[1] - p[1], nx = -dz / len, nz = dx / len;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(len - 2, H0 - .8), mats[k]);
    pl.position.set((p[0] + q[0]) / 2 + nx * .2, H0 / 2, (p[1] + q[1]) / 2 + nz * .2);
    pl.rotation.y = Math.atan2(nx, nz);
    grp.add(pl);
  }
  return grp;
}

// Everything that stretches with the mouth sits in `wide`; posts keep their thickness and just slide.
function goal(s) {
  const root = new THREE.Group(), g = new THREE.Group(), h = GOAL_H, x = s * AX, b = s * (AX + DEEP), pole = (at, len, r, rot = [0, 0, 0], color = CHALK) => ({ geo: drum(r, len, 8), color, at, rot });
  g.add(solid(bake([pole([x, h, 0], GOAL_W * 2 + 2, 3.4, [Math.PI / 2, 0, 0])]), undefined, .7));
  const posts = [-1, 1].map(() => solid(bake([pole([x, h / 2 + 1, 0], h + 2, 4), pole([b, h * .4, 0], h * .8, 1.8, [0, 0, 0], '#8b9290')]), undefined, .7));
  // Hoardings that slide out behind the posts to fill the gap when the goal shrinks.
  const fills = [-1, 1].map(() => { const m = solid(box(3, 8, 1), toon('#efe8d5'), 0); m.position.set(x + s * 1.5, 4, 0); return m; });
  const L = [], seg = (...p) => L.push(...p), top = h * .8; for (let y = -GOAL_W; y <= GOAL_W + .1; y += 10.5) seg(x, h, y, b, top, y, b, top, y, b, 0, y); for (let k = 0; k <= 4; k++) seg(b, top * k / 4, -GOAL_W, b, top * k / 4, GOAL_W); for (let k = 1; k < 5; k++) { const u = x + (b - x) * k / 5, v = h + (top - h) * k / 5; seg(u, v, -GOAL_W, u, v, GOAL_W); for (const e of [-1, 1]) seg(u, 0, e * GOAL_W, u, v, e * GOAL_W); } for (const e of [-1, 1]) for (let k = 1; k < 4; k++) seg(x, h * k / 4, e * GOAL_W, b, top * k / 4, e * GOAL_W);
  const net = new THREE.BufferGeometry(); net.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); g.add(new THREE.LineSegments(net, new THREE.LineBasicMaterial({ color: '#efe8d5', transparent: true, opacity: .38, depthWrite: false })));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(DEEP - 3, GOAL_W * 2 - 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: .4, depthWrite: false })); floor.rotation.x = -Math.PI / 2; floor.position.set(s * (AX + DEEP / 2 + 1), .5, 0); floor.renderOrder = -1;
  const tag = solid(box(5, 5, GOAL_W * 1.1), toon('#ffffff'), .65); tag.position.set(x, h + 4, 0); g.add(floor, tag); root.add(g, ...posts, ...fills); root.userData = { floor, tag, wide: g, posts, fills }; return root;
}
function goalWidth(g, w) {
  const { wide, posts, fills } = g.userData, gap = GOAL_W - w; wide.scale.z = w / GOAL_W;
  [-1, 1].forEach((k, i) => { posts[i].position.z = k * w; fills[i].visible = gap > .5; fills[i].scale.z = Math.max(.01, gap); fills[i].position.z = k * (w + gap / 2); });
}
// Through Ball's red hologram across a goal mouth.
function barrier(s) {
  const c = canvasOf(32, 32); c.strokeStyle = '#ffffff'; c.lineWidth = 5; for (const o of [-32, 0, 32]) { c.beginPath(); c.moveTo(o, 0); c.lineTo(o + 32, 32); c.moveTo(o + 32, 0); c.lineTo(o, 32); c.stroke(); }
  const t = texture(c.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; const g = new THREE.Group(), mat = o => new THREE.MeshBasicMaterial({ color: '#ff2a2a', transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, GOAL_H).rotateY(Math.PI / 2).translate(0, GOAL_H / 2, 0), mat({ map: t, opacity: .75, color: '#ff9c90' })), glow = new THREE.Mesh(sheet.geometry, mat({ opacity: .2, color: '#ff4a3a' }));
  const bars = [0, GOAL_H].map(y => { const m = new THREE.Mesh(box(1.6, 1.6, 2), mat({ opacity: .95 })); m.position.y = y + (y ? -.8 : .8); return m; });
  g.add(glow, sheet, ...bars); g.children.forEach(m => { m.renderOrder = 3; }); g.position.x = s * AX; g.visible = false; g.userData = { map: t, sheet, glow }; return g;
}

export const BALLS = {
  classic: { name: 'Classic', note: '32-panel' },
  leather: { name: 'Leather', note: 'Retro brown' },
  hivis: { name: 'Hi-Vis', note: 'Winter yellow' },
  pro: { name: 'Match Pro', note: 'Teal & gold' },
};

const ICO_V = (() => {
  const a = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, a), v = [];
  for (const s of [-1, 1]) for (const t of [-1, 1]) v.push([0, s / l, t * a / l], [s / l, t * a / l, 0], [t * a / l, 0, s / l]);
  return v;
})();
const ICO_F = (() => {
  const f = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) {
    const a = ICO_V[i], b = ICO_V[j];
    if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < .4) continue;
    for (let k = j + 1; k < 12; k++) {
      const c = ICO_V[k];
      if (a[0] * c[0] + a[1] * c[1] + a[2] * c[2] < .4 || b[0] * c[0] + b[1] * c[1] + b[2] * c[2] < .4) continue;
      const x = a[0] + b[0] + c[0], y = a[1] + b[1] + c[1], z = a[2] + b[2] + c[2], l = Math.hypot(x, y, z);
      f.push([x / l, y / l, z / l]);
    }
  }
  return f;
})();
const TET_V = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(v => v.map(n => n / Math.SQRT3));

function ballSkin(kind) {
  const W0 = 256, H0 = 128, g = canvasOf(W0, H0), img = g.createImageData(W0, H0), D = img.data, C = {}, col = c => C[c] ??= hex(c);
  for (let j = 0; j < H0; j++) for (let i = 0; i < W0; i++) {
    const u = i / W0 * TAU, v = (j + .5) / H0 * Math.PI, px = -Math.cos(u) * Math.sin(v), py = Math.cos(v), pz = Math.sin(u) * Math.sin(v);
    let c;
    if (kind === 'beach') {
      c = Math.abs(py) > .91 ? '#f2ede0' : ['#f2ede0', '#c4523f', '#f2ede0', '#4f8fba', '#f2ede0', '#dba945'][Math.floor(i / W0 * 6)];
    } else if (kind === 'leather') {
      const ax = Math.abs(px), ay = Math.abs(py), az = Math.abs(pz);
      let s, t, face;
      if (ax >= ay && ax >= az) { s = py / ax; t = pz / ax; face = px > 0 ? 0 : 1; }
      else if (ay >= ax && ay >= az) { s = pz / ay; t = px / ay; face = py > 0 ? 2 : 3; }
      else { s = px / az; t = py / az; face = pz > 0 ? 4 : 5; }
      const seam = Math.abs(Math.abs(s) - 1) < .055 || Math.abs(Math.abs(t) - 1) < .055 || Math.abs(Math.abs(s) - .333) < .042;
      const lace = face === 0 && Math.abs(s) < .16 && Math.abs(t) < .42 && (Math.abs(s) < .03 || Math.abs(((t + .42) * 8) % 1 - .5) < .16);
      const strip = s < -.333 ? 0 : s > .333 ? 2 : 1;
      c = lace ? '#e8dcc0' : seam ? '#3c210e' : ['#9e5f32', '#8c5127', '#ab6a3a'][(strip + face) % 3];
    } else if (kind === 'hivis') {
      let d1 = -2, f1 = -2, f2 = -2;
      for (const q of ICO_V) { const d = q[0] * px + q[1] * py + q[2] * pz; if (d > d1) d1 = d; }
      for (const q of ICO_F) { const d = q[0] * px + q[1] * py + q[2] * pz; if (d > f1) { f2 = f1; f1 = d; } else if (d > f2) f2 = d; }
      const gap = d1 - (f1 + .018);
      if (gap > .016) c = '#1c2b44';
      else if (gap > -.018) c = '#c93b2f';
      else if (f1 - f2 < .024) c = '#b5a828';
      else c = '#f2dc38';
    } else if (kind === 'pro') {
      let t1 = -2, t2 = -2;
      for (const q of TET_V) { const d = q[0] * px + q[1] * py + q[2] * pz; if (d > t1) { t2 = t1; t1 = d; } else if (d > t2) t2 = d; }
      if (t1 > .62) c = '#256b5d';
      else if (t1 > .55) c = '#d8a440';
      else if (t1 - t2 < .045) c = '#1c2228';
      else c = '#f4f5f0';
    } else {
      let d1 = -2, f1 = -2, f2 = -2;
      for (const q of ICO_V) { const d = q[0] * px + q[1] * py + q[2] * pz; if (d > d1) d1 = d; }
      for (const q of ICO_F) { const d = q[0] * px + q[1] * py + q[2] * pz; if (d > f1) { f2 = f1; f1 = d; } else if (d > f2) f2 = d; }
      const gap = d1 - (f1 + .016);
      if (gap > .012) c = '#1d2128';
      else if (gap > -.012) c = '#4a4e54';
      else if (f1 - f2 < .022) c = '#c2beb0';
      else c = '#f3f0e5';
    }
    const rgb = col(c), q = (j * W0 + i) * 4;
    D[q] = rgb[0]; D[q + 1] = rgb[1]; D[q + 2] = rgb[2]; D[q + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return texture(g.canvas);
}

const rings = {}, ringGeo = (thin, dash) => rings[thin + '/' + dash] ??= (() => { const g = dash ? bake(Array.from({ length: dash }, (_, i) => ({ geo: new THREE.RingGeometry(1 - thin, 1, 3, 1, i / dash * TAU, TAU / dash / 2) }))) : new THREE.RingGeometry(1 - thin, 1, 40); return g.rotateX(-Math.PI / 2); })();
const FLAT = new THREE.PlaneGeometry(1, 1).translate(.5, 0, 0).rotateX(-Math.PI / 2), HEAD = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, -.5), new THREE.Vector2(1, 0), new THREE.Vector2(0, .5)])).rotateX(-Math.PI / 2);
const decal = (geo, o = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o })); m.renderOrder = -1; return m; };
const MAX_BITS = 220, MAX_FIRE = 260, SPOTS = 4, FIRE = ['#fff2a8', '#ffc53a', '#ff7a1a', '#d13a12'];

// Hanging cloth goal net that bulges when the ball or cars hit it.
const NET_COLS = 23, NET_ROWS = 11, NET_LINE = new THREE.LineBasicMaterial({ color: '#f4eedd', transparent: true, opacity: .55, depthWrite: false });
class Net {
  constructor(s) {
    const home = this.home = [], top = GOAL_H * .8, ix = []; this.s = s;
    for (let r = 0; r < NET_ROWS; r++) for (let c = 0; c < NET_COLS; c++) { const t = r / (NET_ROWS - 1), y = -GOAL_W + c / (NET_COLS - 1) * GOAL_W * 2, k = Math.min(1, t * 1.9), d = Math.max(0, (t - 1 / 1.9) / (1 - 1 / 1.9)); home.push(s * (AX + DEEP * k), d ? top * (1 - d) : GOAL_H + (top - GOAL_H) * k - Math.sin(k * Math.PI) * 4, y); const i = r * NET_COLS + c; if (c) ix.push(i - 1, i); if (r) ix.push(i - NET_COLS, i); }
    this.k = 1; this.pos = Float32Array.from(home); this.vel = new Float32Array(home.length); this.live = 0; const g = new THREE.BufferGeometry(); g.setAttribute('position', this.attr = new THREE.BufferAttribute(this.pos, 3)); g.setIndex(ix); this.mesh = new THREE.LineSegments(g, NET_LINE); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  width(k) { this.k = k; this.mesh.scale.z = k; }
  step(dt, all) {
    const bodies = this.k === 1 ? all : all.map(b => ({ ...b, y: b.y / this.k })), near = bodies.filter(b => b.x * this.s > AX - 5 && Math.abs(b.y) < GOAL_W + 20); if (near.some(b => Math.hypot(b.vx, b.vy) > 8)) this.live = 2.5; if ((this.live -= dt) <= 0) return;
    const { pos: P, vel: V, home: H } = this, N = Math.min(4, Math.ceil(dt / .012)), h = Math.min(dt, .048) / N;
    for (let n = 0; n < N; n++) {
      for (let r = 1; r < NET_ROWS - 1; r++) for (let c = 1; c < NET_COLS - 1; c++) { const i = (r * NET_COLS + c) * 3; for (let a = 0; a < 3; a++) { const j = i + a, off = P[j] - H[j], pull = (P[j - 3] - H[j - 3] + P[j + 3] - H[j + 3] + P[j - NET_COLS * 3] - H[j - NET_COLS * 3] + P[j + NET_COLS * 3] - H[j + NET_COLS * 3]) / 4 - off; V[j] = (V[j] + (pull * 900 - off * 45) * h) * (1 - 2.6 * h); } }
      for (const b of near) { const R = b.r + 9, bz = b.z + b.r; for (let i = 0; i < P.length; i += 3) { const dx = P[i] - b.x, dy = P[i + 1] - bz, dz = P[i + 2] - b.y, l = Math.hypot(dx, dy, dz) || 1; if (l >= R) continue; const k = (R - l) / l * 30; V[i] += dx * k * .5 + b.vx * .22; V[i + 1] += dy * k * .3; V[i + 2] += dz * k * .4 + b.vy * .12; } }
      for (let r = 1; r < NET_ROWS - 1; r++) for (let c = 1; c < NET_COLS - 1; c++) { const i = (r * NET_COLS + c) * 3; for (let a = 0; a < 3; a++) { const j = i + a; V[j] = Math.max(-420, Math.min(420, V[j])); P[j] = Math.max(H[j] - 26, Math.min(H[j] + 26, P[j] + V[j] * h)); } }
    }
    this.attr.needsUpdate = true;
  }
}

const PYLON = [470, 330, 250];
function tower(sx, sz) {
  const g = new THREE.Group(), [x, z, h] = PYLON; g.add(solid(bake([...[-1, 1].map(k => ({ geo: box(5, h, 5), color: '#3c4148', at: [k * 11, h / 2, 0] })), ...[.2, .4, .6, .8].map(k => ({ geo: box(24, 3, 3), color: '#3c4148', at: [0, h * k, 0] })), { geo: box(74, 40, 6), color: '#23272d', at: [0, h + 14, 0] }]), undefined, 1.2));
  const lampMat = new THREE.MeshBasicMaterial({ color: '#c8ccd0' });
  const l = new THREE.Mesh(bake([0, 1, 2].flatMap(j => [0, 1, 2, 3, 4].map(i => ({ geo: box(10, 9, 3), at: [(i - 2) * 14, h + 2 + j * 12, 4] })))), lampMat); g.add(l); g.children.forEach(m => { m.castShadow = false; }); g.position.set(sx * x, 0, sz * z); g.rotation.y = Math.atan2(-sx * x, -sz * z); g.userData.lampMat = lampMat; return g;
}

export const LIGHTS = {
  day: { name: 'Afternoon', sky: ['#b8d4ff', '#3a422b', .84], sun: ['#ffe6b8', 1.85], spots: 0, lamp: '#b6bcc2' },
  night: { name: 'Floodlit', sky: ['#8ea4cf', '#343a2e', .76], sun: ['#ede4cf', .92], spots: 1.75, lamp: '#fff2d0' },
};
// Afternoon light, from kick-off to dusk: [first colour, last colour, first strength, last strength].
const DAY = { sun: ['#ffe6b8', '#ffac62', 1.85, 1.5], sky: ['#b8d4ff', '#7c8eb8', .84, .66] };
const LAMP_OFF = new THREE.Color('#b6bcc2'), LAMP_ON = new THREE.Color('#fff2d0');

// bg: background by day, at dusk, and under lights. crowd: see Crowd. Optional: scenery(rot) gives { group, update(dt, clock) }, lamp makes one corner light,
// day replaces DAY, and light fixes the lighting whatever the setting. The pitch, walls, goals and bumpers are the same everywhere.
export const VENUES = {
  park: { name: 'Park', note: 'Muddy Sunday league', bg: ['#33482a', '#26321f', '#10180f'], paint: () => paintPark(GX, GY, past), floor: parkGrass, wall: () => boards(PLANKS, '#7d5d3a', '#b3946a', '#4a3722'), lamp: lampPost, scenery: parkScenery, crowd: { mode: 'touchline' } },
  stadium: { name: 'Stadium', note: 'Stands and floodlights', bg: ['#18242c', '#161622', '#0d0f16'], paint: paintGround, wall: () => boards(['#efe8d5', '#8f3a32', '#efe8d5', '#1b3324', '#cfa34a', '#2c4560'], '#1b3324', undefined, undefined, { 3: { text: "TERRY'S TRACTORS", fg: '#f2ecdc' }, 4: { text: 'CASH 4 GOALS', fg: '#14181c' }, 5: { text: 'VAN DIESEL', fg: '#f2ecdc' } }), lamp: tower, crowd: { mode: 'terraces' },
    floor() { const m = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2000).rotateX(-Math.PI / 2), toon('#2b2c2f')); m.position.y = -3; m.renderOrder = -3; return m; } },
  indoor: { name: 'Sports Hall', note: 'Indoor wooden court', bg: ['#15181d', '#15181d', '#15181d'], paint: () => paintHall(GX, GY, past), floor: hallFloor, wall: () => boards(['#2f5f9e', '#2f5f9e', '#e9e4d3', '#2f5f9e', '#2f5f9e', '#b8443a'], '#2a5590', '#7f9dbd', '#1f3f6b'), scenery: hallScenery, crowd: { mode: 'gallery' },
    light: { sky: ['#f4f1e6', '#8a7458', 1.5], sun: ['#fff3dc', 1.6], spots: 0, at: [-150, 760, 130] } },
  cage: { name: '5-a-Side Cage', note: 'Floodlit astro pitch', bg: ['#4a5560', '#33343d', '#14161b'], paint: () => paintCage(GX, GY, past), floor: cageFloor, wall: () => boards(['#e4e2d8', '#24543a', '#24543a', '#e4e2d8', '#24543a', '#24543a'], '#24543a', '#5d8a6c', '#16301f'), lamp: stanchion, scenery: cageScenery, crowd: { mode: 'cage' } },
  winter: { name: 'Winter Pitch', note: 'Snowy cup tie', bg: ['#b9c5cf', '#7f8899', '#1c222b'], paint: () => paintWinter(GX, GY, past), floor: winterFloor, wall: () => boards(['#2c4560', '#dcd8c8', '#2c4560', '#b8443a', '#dcd8c8', '#2c4560'], '#2c4560', '#dfe7ea', '#22303f'), lamp: lampPost, scenery: winterScenery, crowd: { mode: 'touchline', winter: true },
    day: { sun: ['#e9edf2', '#d9c3c4', 1.75, 1.35], sky: ['#cfdcec', '#8f9bbd', 1.2, .9] } },
};
for (const v of Object.values(VENUES)) { v.bg = v.bg.map(c => new THREE.Color(c)); v.day = Object.fromEntries(Object.entries({ ...DAY, ...v.day }).map(([k, [a, b, ...n]]) => [k, [new THREE.Color(a), new THREE.Color(b), ...n]])); }
const painted = {}; // ground pictures, kept because they are slow to paint

export class Stage {
  constructor(canvas) {
    this.canvas = canvas; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.prCap = 2; this.crowdStep = 2; this.quality = 'high'; r.setPixelRatio(Math.min(devicePixelRatio || 1, this.prCap)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(); this.root = new THREE.Group(); s.add(this.root); Object.assign(this, lamps(this.root, { sky: LIGHTS.day.sky, sun: LIGHTS.day.sun }));
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); Object.assign(this.sun.shadow.camera, { left: -440, right: 440, top: 440, bottom: -440, near: 100, far: 1400 }); this.sun.shadow.normalBias = 1.2;
    this.spots = Array.from({ length: SPOTS }, () => { const l = new THREE.SpotLight('#ffe4aa', 0, 0, .32, .55, 0); this.root.add(l, l.target); return l; });
    this.lightMode = 'night'; this.baseSky = LIGHTS.night.sky[2];
    this.ground = canvasOf(GX * 2, GY * 2); this.clean = canvasOf(GX * 2, GY * 2); this.map = texture(this.ground.canvas);
    const turf = new THREE.Mesh(new THREE.PlaneGeometry(GX * 2, GY * 2).rotateX(-Math.PI / 2), toon('#ffffff', { map: this.map })); turf.receiveShadow = true; turf.renderOrder = -2;
    this.actors = new THREE.Group(); this.decals = new THREE.Group(); this.goals = [-1, 1].map(goal); this.nets = [-1, 1].map(s => new Net(s)); this.towers = []; this.root.add(turf, ...this.goals, ...this.nets.map(n => n.mesh), this.actors, this.decals);
    this.skins = { beach: ballSkin('beach') }; for (const k of Object.keys(BALLS)) this.skins[k] = ballSkin(k);
    this.ballKind = 'classic';
    this.ball = solid(hull(new THREE.SphereGeometry(1, 24, 16)), toon('#ffffff', { map: this.skins.classic }), .62); this.ball.visible = false; this.turn = new THREE.Quaternion(); this.squash = { k: 0, v: 0, a: 0 }; this.holder = new THREE.Group(); this.holder.add(this.ball);
    this.crates = new Map(); this.root.add(this.holder); this.goalW = GOAL_W; this.shields = [-1, 1].map(barrier); this.root.add(...this.shields); this.flung = []; this.swell = -9;
    this.goals.forEach(g => goalWidth(g, GOAL_W));
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 260, 20, 1, true).translate(0, 130, 0), new THREE.MeshBasicMaterial({ color: '#fff0b0', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); this.beam.visible = false; this.root.add(this.beam);
    this.fire = new THREE.InstancedMesh(new THREE.ConeGeometry(.5, 1, 5).translate(0, .5, 0), new THREE.MeshBasicMaterial(), MAX_FIRE); this.fire.frustumCulled = false; this.fire.count = 0; this.root.add(this.fire);
    this.dust = new THREE.InstancedMesh(box(1, 1, 1), toon(), MAX_BITS); this.dust.frustumCulled = false; this.dust.count = 0; this.root.add(this.dust);
    this.pool = { ring: [], arrow: [], sight: [] }; this.used = { ring: 0, arrow: 0, sight: 0 }; this.pieces = []; this.pads = []; this.previews = {}; this.cars = []; this.castKey = ''; this.beat = 0; this.bodies = [];
    this.zoom = { k: 1, x: 0, z: 0, prog: 0, on: false }; this.baseCam = null; this.camAt = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.camInit = false; this.topDown = false;
    this.over = Object.assign(document.createElement('canvas'), { className: 'over' }); this.over.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;image-rendering:pixelated'; canvas.after(this.over); this.g = this.over.getContext('2d');
    const tick = canvasOf(8, 1); tick.fillStyle = '#d2d2d2'; tick.fillRect(0, 0, 8, 1); tick.fillStyle = '#fff'; tick.fillRect(0, 0, 2, 1); this.tick = tick.canvas;
    const dash = canvasOf(22, 1); dash.fillStyle = '#fff'; dash.fillRect(0, 0, 12, 1); this.dash = dash.canvas;
    this.setVenue();
  }
  // Swaps the ground picture, the wall, and everything beyond it. Safe before the first fit() and in the middle of a match (it mows the pitch).
  setVenue(kind = 'stadium') {
    if (!Object.hasOwn(VENUES, kind)) kind = 'stadium'; if (kind === this.venue) return; this.venue = kind; const v = VENUES[kind];
    if (this.set) free(this.set); this.set = new THREE.Group(); this.towers = [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(k => v.lamp ? [v.lamp(...k)] : []); this.set.add(v.floor(), v.wall(), ...this.towers); this.root.add(this.set);
    this.img = painted[kind] ??= v.paint(); this.clean.putImageData(this.img, 0, 0); this.wipe(); this.surround(); this.setLight(this.lightMode);
  }
  // The crowd and scenery depend on which way the camera looks, so they wait for the first fit().
  surround() {
    if (this.crowdRot === undefined) return; this.crowd?.dispose(); if (this.scenery) free(this.scenery.group); const v = VENUES[this.venue];
    this.crowd = new Crowd(v.crowd, this.crowdRot, this.fans); this.scenery = v.scenery?.(this.crowdRot); this.root.add(this.crowd.group); if (this.scenery) this.root.add(this.scenery.group);
  }
  setQuality(mode = 'high') {
    const q = mode === 'low' || mode === 'med' ? mode : 'high';
    if (q === this.quality) return;
    this.quality = q;
    this.prCap = q === 'low' ? 1 : q === 'med' ? 1.25 : 2;
    this.crowdStep = q === 'low' ? 6 : q === 'med' ? 3 : 2;
    const shadows = q !== 'low', size = q === 'med' ? 1024 : 2048;
    this.r.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    if (shadows && this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.r.shadowMap.needsUpdate = true;
    this.key = '';
  }
  setLight(mode) {
    const L = VENUES[this.venue].light || LIGHTS[mode] || LIGHTS.night; this.lightMode = LIGHTS[mode] ? mode : 'night';
    this.scene.background.copy(VENUES[this.venue].bg[this.lightMode === 'night' ? 2 : 0]);
    this.sky.color.set(L.sky[0]); this.sky.groundColor.set(L.sky[1]); this.baseSky = L.sky[2]; this.sky.intensity = this.baseSky;
    this.sun.color.set(L.sun[0]); this.sun.intensity = L.sun[1];
    for (const l of this.spots) l.intensity = L.spots;
    for (const t of this.towers) t.userData.lampMat.color.set(L.lamp);
  }
  // Dynamic replay camera layer on top of fit(). Always cleared outside replays.
  setZoom(k = 1, x = 0, z = 0, prog = 0) {
    const was = this.zoom.on;
    this.zoom.on = k > 1.001; this.zoom.k = Math.min(1.65, Math.max(1, k)); this.zoom.x = x; this.zoom.z = z; this.zoom.prog = prog;
    if (!this.zoom.on || !was) this.camInit = false;
  }
  // Debug replay viewer only: { at: [x, y, z], look: [x, y, z], fov } in world space takes the camera over. null hands it back exactly as it was.
  setFree(c = null) { if (this.free && !c) { this.key = ''; this.camInit = false; } this.free = c; }
  // Where the camera is and which way it points, for starting a free look from.
  eye() { return { at: cam.position.toArray(), dir: cam.getWorldDirection(new THREE.Vector3()).toArray(), fov: cam.fov }; }
  // Puts the cars and the turf wear aside for a while without losing dents or tyre tracks. Give the result to unstash().
  stash() { const { width, height } = this.ground.canvas, kept = { cars: this.cars, fans: this.fans, venue: this.venue, turn: this.turn.clone(), turf: this.ground.getImageData(0, 0, width, height) }; this.cars.forEach(g => this.actors.remove(g)); this.cars = []; return kept; }
  unstash(kept) {
    this.cars.forEach(g => { g.userData.own?.dispose(); this.actors.remove(g); }); this.cars = kept.cars; this.cars.forEach(g => this.actors.add(g));
    this.setVenue(kept.venue); this.fans = kept.fans; if (this.fans) this.crowd?.dress(this.fans); this.turn.copy(kept.turn); this.ground.putImageData(kept.turf, 0, 0); this.map.needsUpdate = true;
  }
  setTopDown(on) { const v = !!on; if (v === this.topDown) return; this.topDown = v; this.key = ''; }
  // Sizes the picture and backs the camera off until the pitch fits between the HUD bars.
  fit(turned, top, bottom, mobile = false, side = 0) {
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight; if (!cw || !ch) return; const dpr = devicePixelRatio || 1, pr = Math.min(dpr, this.prCap), key = [cw, ch, pr, turned, top, bottom, mobile, side, this.topDown].join(); if (key === this.key) return; this.key = key; rot = turned ? 1 : 0; this.mobile = mobile;
    const chunk = 1; W = Math.ceil(cw / chunk); H = Math.ceil(ch / chunk); this.r.setPixelRatio(pr); this.r.setSize(W, H, false); this.over.width = W; this.over.height = H; this.over.style.width = cw + 'px'; this.over.style.height = ch + 'px';
    const free = Math.max(80, ch - top - bottom), pad = mobile ? 4 : 14, padX = mobile ? Math.max(4, side) * 2 : 16, zCap = mobile ? 14 : 36, rise = this.topDown ? 89.2 * Math.PI / 180 : mobile ? 56 * Math.PI / 180 : RISE;
    const pts = []; for (const s of [-1, 1]) for (const t of [-1, 1]) pts.push([s * (AX + DEEP + 10), t * GOAL_W, 0], [s * (AX + DEEP), t * GOAL_W, GOAL_H * .8], [s * (AX + 14), t * (AY + 14), 0], [s * (AX + 14), t * (AY + 14), zCap], [s * AX, t * GOAL_W, GOAL_H + 8]);
    cam.aspect = cw / ch; cam.fov = 26; cam.clearViewOffset(); const span = d => { const u = Math.cos(rise) * d; cam.position.set(rot ? -u : 0, Math.sin(rise) * d, rot ? 0 : u); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); let x = 0, lo = 9, hi = -9; for (const [a, b, z] of pts) { V.set(a, z, b).project(cam); x = Math.max(x, Math.abs(V.x)); lo = Math.min(lo, V.y); hi = Math.max(hi, V.y); } return { x, lo, hi }; };
    let a = 300, b = 6000; for (let i = 0; i < 30; i++) { const d = (a + b) / 2, s = span(d); if (s.x * cw > cw - padX || (s.hi - s.lo) / 2 * ch > free - pad) a = d; else b = d; }
    const s = span(b), mid = (1 - (s.lo + s.hi) / 2) / 2 * ch, offY = mid - (top + free / 2); cam.far = b + 1500; cam.near = Math.max(20, b - 900); cam.setViewOffset(cw, ch, 0, offY, cw, ch); cam.updateProjectionMatrix();
    this.baseCam = { pos: cam.position.clone(), cw, ch, offY };
    this.scale = Math.hypot(...[0, 1].map(i => P(50, 0)[i] - P(-50, 0)[i])) / 100 * chunk; this.sun.position.set(...(rot ? [-330, 560, -260] : [-260, 560, 330]));
    if (this.crowdRot !== rot) { this.crowdRot = rot; this.surround(); }
  }
  // Pointer to pitch, at a given height above the turf.
  world(e, up = 0) { const r = this.canvas.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, cam); const { origin: o, direction: d } = ray.ray, t = (up - o.y) / d.y; return [o.x + d.x * t, o.z + d.z * t]; }
  // Pitch coordinates (x, y, height) to viewport CSS pixel coordinates.
  project(x, y, z = 0) {
    const r = this.canvas.getBoundingClientRect();
    V.set(x, z, y).project(cam);
    return [r.left + (V.x * .5 + .5) * r.width, r.top + (.5 - V.y * .5) * r.height];
  }

  // Turf wear. wipe() mows it for a new match; heal() fades old tracks a little.
  wipe() { this.ground.putImageData(this.img, 0, 0); this.map.needsUpdate = true; }
  heal(a = .1) { this.ground.globalAlpha = a; this.ground.drawImage(this.clean.canvas, 0, 0); this.ground.globalAlpha = 1; this.map.needsUpdate = true; }
  mark(x, y, s, c = '#3a3322', a = .3) { const g = this.ground; g.globalAlpha = a; g.fillStyle = c; g.fillRect(Math.round(x + GX - s / 2), Math.round(y + GY - s / 2), s, s); g.globalAlpha = 1; this.map.needsUpdate = true; }

  setBall(kind) { if (this.skins[kind]) this.ballKind = kind; }
  // Fresh, undamaged cars: kinds is [team 0, team 1], kits is [{ c, d }, { c, d }] (or club map).
  cast(kinds, kits, hats = [null, null]) { this.cars.forEach(g => g.userData.own?.dispose()); this.actors.clear(); this.cars = Array.from({ length: 8 }, (_, i) => { const team = i >> 2, k = kinds[team], kit = Array.isArray(kits) ? kits[team] : kits[k], g = makeCar(k, kit.c, kit.d, hats?.[team] || null); g.visible = false; this.actors.add(g); return g; });
    this.fans = kinds.map((k, t) => { const { c, d } = Array.isArray(kits) ? kits[t] : kits[k]; return { k, c, d }; }); this.crowd?.dress(this.fans); }
  // i is the car's slot in this.cars: team * 4 + its number in the team.
  dent(i, b, yaw, x, y, hit) { const dx = x - b.x, dy = y - b.y, c = Math.cos(yaw), s = Math.sin(yaw); dentCar(this.cars[i], dx * c + dy * s, dy * c - dx * s, hit); }
  squeeze(a, hit) { this.squash.a = a; this.squash.v = Math.min(8, this.squash.v + hit / 70); }
  sync(m, looks, shown, T, o) {
    const { dt, clock, calm, pops, boxAges, beat = null, snap = false, zap = 9 } = o; for (const g of this.cars) g.visible = false;
    this.mouth(m, snap || calm ? 9 : dt, calm ? 0 : clock, beat, zap); this.beam.visible = false; if (beat && m) this.signal(beat, m, T);
    this.ball.visible = !!m; this.actors.visible = !!m;
    this.goals.forEach((g, i) => { const own = m && m.home[1] === (i ? 1 : -1) ? 1 : m ? 0 : i, swapped = m && m.home[0] === 1; g.userData.floor.material.color.set(T(own).c); g.userData.floor.material.opacity = Math.max(swapped ? .8 : .4, this.netFlash || 0); g.userData.tag.material.color.set(T(own).c); });
    const pad = padOf(m?.fx.bumpers), key = Object.values(pad).join(); if (key !== this.padKey) { this.swell = this.padKey && m?.fx.bumpers && !snap ? clock : -9; this.padKey = key; this.pads.forEach(p => this.root.remove(p)); this.pads = CORNERS.map(([x, y]) => { const g = makeBumper(m?.fx.bumpers), d = pad.face * HALF; g.position.set(x * (AX - ROUND + d), 0, y * (AY - ROUND + d)); g.rotation.y = -Math.atan2(-y, -x); this.root.add(g); return g; }); }
    this.pads.forEach((g, i) => updateBumper(g, calm ? 9 : clock - (pops[CORNERS[i]] ?? -9), calm ? 9 : clock - this.swell));
    const activeBoxes = m?.boxes || [];
    for (const [id, g] of this.crates) {
      if (!activeBoxes.some(b => b.id === id)) { this.root.remove(g); this.crates.delete(id); }
    }
    for (const bx of activeBoxes) {
      let g = this.crates.get(bx.id);
      if (!g) { g = makeCrate(); this.root.add(g); this.crates.set(bx.id, g); }
      g.position.x = bx.x; g.position.z = bx.y;
      updateCrate(g, boxAges?.[bx.id] ?? 9, calm ? 0 : clock + bx.id * 1.1);
    }
    this.bodies = m ? [...m.bobbles.slice(0, shown), m.ball] : []; if (!m) { this.pieces.forEach(p => this.root.remove(p.g)); this.pieces = []; this.flung.forEach(q => this.root.remove(q.g)); this.flung = []; return; }
    const night = this.lightMode === 'night' && !VENUES[this.venue].light;
    m.bobbles.forEach((b, i) => { const g = this.cars[b.team * 4 + b.i], l = looks[i]; if (!g || !l) return; g.visible = i < shown; g.position.set(b.x, b.z, b.y); g.rotation.y = -l.yaw; g.scale.setScalar(b.r / 17.5); updateCar(g, { ...l, night, cam: rot }, dt); });
    const b = m.ball, beach = !!m.fx.beach, q = this.squash; for (let n = 3, h = Math.min(dt, .05) / 3; n--;) { q.v += (-520 * q.k - 12 * q.v) * h; q.k += q.v * h; }
    const flat = 1 - Math.min(.32, Math.max(-.22, q.k * .28)), wide = 1 / Math.sqrt(flat);
    this.holder.position.set(b.x, b.z + b.r, b.y); this.holder.rotation.y = -q.a; this.holder.scale.set(b.r * flat, b.r * wide, b.r * wide);
    this.ball.quaternion.setFromAxisAngle(V.set(0, 1, 0), q.a).multiply(this.turn);
    const skin = beach ? this.skins.beach : this.skins[this.ballKind] || this.skins.classic;
    if (this.ball.material.map !== skin) this.ball.material.map = skin;
    this.pieces = this.pieces.filter(p => m.fields.some(f => f.kind === p.kind && f.x === p.x && f.y === p.y && f.a === p.a) || (this.root.remove(p.g), false));
    for (const f of m.fields) { let p = this.pieces.find(p => f.kind === p.kind && f.x === p.x && f.y === p.y && f.a === p.a); if (!p) { p = { ...f, g: makePiece(f.kind) }; p.g.position.set(f.x, 0, f.y); p.g.rotation.y = -f.a; this.root.add(p.g); this.pieces.push(p); } if (f.kind === 'cones') { const now = f.down || 0, gone = now & ~(p.down || 0); p.down = now; if (gone && !calm) for (let i = 0; i < 3; i++) if (gone >> i & 1) this.fling(f, i - 1, m); } updatePiece(p.g, calm ? 0 : clock, f, m.t); }
    this.flung = this.flung.filter(q => { q.t += dt; q.up -= 420 * dt; const p = q.g.position; p.x += q.vx * dt; p.z += q.vy * dt; p.y += q.up * dt; if (p.y < 5) { p.y = 5; q.up *= -.45; q.vx *= .7; q.vy *= .7; q.rate *= .6; } q.g.rotation.x += q.rate * dt; q.g.rotation.z += q.rate * .7 * dt; q.g.scale.setScalar(Math.min(1, Math.max(.01, (1.9 - q.t) * 3))); return q.t < 1.9 || (this.root.remove(q.g), false); });
  }
  // A cone a car has just hit goes tumbling the way the car was heading. Only for show: its hitbox is already gone.
  fling(f, i, m) {
    const x = f.x - Math.sin(f.a) * i * PIECE.cones.gap, y = f.y + Math.cos(f.a) * i * PIECE.cones.gap, b = m.bobbles.reduce((p, q) => Math.hypot(q.x - x, q.y - y) < Math.hypot(p.x - x, p.y - y) ? q : p);
    const g = new THREE.Group(), c = makeCone(), v = Math.hypot(b.vx, b.vy); c.position.y = -8; g.add(c); g.position.set(x, 8, y); this.root.add(g);
    this.flung.push({ g, t: 0, vx: b.vx * .75 + (x - b.x) * 3, vy: b.vy * .75 + (y - b.y) * 3, up: 110 + v * .22, rate: (i % 2 ? -1 : 1) * (7 + v / 60) });
  }
  // Slides the goalposts to the width the rules use and shows Through Ball's barrier. zap is seconds since the barrier last stopped the ball.
  mouth(m, dt, clock, beat, zap) {
    const to = m?.goalW ?? GOAL_W, most = (GOAL_W - SMALL_W) / .5 * dt, was = this.goalW; this.goalW += Math.max(-most, Math.min(most, to - was));
    if (this.goalW !== was) { this.goals.forEach(g => goalWidth(g, this.goalW)); this.nets.forEach(n => n.width(this.goalW / GOAL_W)); }
    this.shields.forEach((g, i) => { g.visible = !!m?.shut(i ? 1 : -1) && m.scored == null; if (!g.visible) return; const { map, sheet, glow } = g.userData, hot = Math.max(0, 1 - zap / .5), up = beat?.k === 'through' ? Math.min(1, beat.t / .4) : 1;
      g.scale.set(1, up || .01, this.goalW); map.repeat.set(this.goalW / 12, GOAL_H / 24); map.offset.x = clock * .25 % 1; sheet.material.opacity = .8 + .12 * Math.sin(clock * 5) + hot * .08; glow.material.opacity = .28 + hot * .5; });
  }
  // The half-second show when an instant power-up goes off. beat is { k, t: seconds since }.
  signal({ k, t }, m, T) {
    const p = Math.min(1, t / .5), go = 1 - (1 - p) ** 3, a = Math.min(1, Math.max(0, (.95 - t) / .35)), on = Math.sin(t * 26) > 0; if (a <= 0) return;
    if (k === 'swap') { const L = AX - 34; for (const s of [-1, 1]) this.arrow(s * L, s * 58, s > 0 ? Math.PI : 0, 0, 30 + (L * 2 - 30) * go, T(s > 0 ? 1 : 0).c, t, a); }
    if (k === 'small') for (const x of [-1, 1]) for (const y of [-1, 1]) this.arrow(x * (AX - 24), y * (GOAL_W + 28), y > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 28 + (GOAL_W - SMALL_W) * go, '#efe8d5', t, a);
    if (k === 'bumpers') for (const [x, y] of CORNERS) this.ring(x * (AX - 34), y * (AY - 34), 20 + 75 * go, '#e8c170', 7, 0, a * (1 - p * .6));
    if (k === 'moveball') { const { x, y } = m.ball; this.beam.visible = true; this.beam.position.set(x, 0, y); this.beam.scale.set(8 + 20 * (1 - go), 1, 8 + 20 * (1 - go)); this.beam.material.opacity = .28 * a; this.ring(x, y, 95 - 72 * go, '#fff0b0', 6, 0, a); this.ring(x, y, 26 + 60 * go, '#e8c170', 3, 12, a * .7); }
    if (k === 'beach') this.ring(m.ball.x, m.ball.y, m.ball.r + 60 * go, '#f2ede0', 6, 8, a);
    this.netFlash = k === 'swap' || k === 'small' ? (on ? a : a * .25) : 0;
  }
  // Little ground flames: [{ x, y, t: age, life, s }].
  flames(list) {
    const d = this.fire, c = this.tmp ??= new THREE.Color(); d.count = Math.min(MAX_FIRE, list.length);
    for (let i = 0; i < d.count; i++) { const f = list[list.length - 1 - i], k = f.t / f.life, h = f.s * (1 - k) * (1.5 + .6 * Math.sin(f.t * 40 + i * 1.7)), w = f.s * (1 - k * .6); Z.makeRotationY(i).scale(V.set(w, Math.max(.1, h), w)).setPosition(f.x, .3, f.y); d.setMatrixAt(i, Z); d.setColorAt(i, c.set(FIRE[Math.min(3, Math.floor(k * 4))])); }
    d.instanceMatrix.needsUpdate = true; if (d.instanceColor) d.instanceColor.needsUpdate = true;
  }
  // Rolls the ball picture by a distance on the pitch, plus side-spin about its upright axis.
  roll(dx, dy, twist = 0) { const l = Math.hypot(dx, dy), q = new THREE.Quaternion(); if (l > .0001) { q.setFromAxisAngle(V.set(dy / l, 0, -dx / l), l / Math.max(1, this.holder.scale.y)); this.turn.premultiply(q); } if (twist) { q.setFromAxisAngle(V.set(0, 1, 0), -twist); this.turn.premultiply(q); } }
  // The see-through piece under the pointer while placing a power-up. Null hides it.
  preview(kind, x, y, a, ok) {
    for (const [k, g] of Object.entries(this.previews)) g.visible = k === kind;
    if (!kind) return;
    let g = this.previews[kind]; if (!g) { g = this.previews[kind] = makePiece(kind); this.root.add(g); }
    g.visible = true; g.position.set(x, 0, y); g.rotation.y = -a; fade(g, ok ? .85 : .32);
    this.ring(x, y, 28, ok ? '#8ef07a' : '#f24e42', 3.2, ok ? 0 : 10, .92);
  }

  // Drawn afresh every frame, on the turf: begin(), then any number of ring() and arrow().
  begin() { for (const k in this.pool) { this.used[k] = 0; for (const d of this.pool[k]) d.visible = false; } this.g.clearRect(0, 0, W, H); }
  take(k, make) { const d = this.pool[k][this.used[k]++] ?? (() => { const d = make(); this.pool[k].push(d); this.decals.add(d); return d; })(); d.visible = true; return d; }
  ring(x, y, r, c, w = 2, dash = 0, a = 1) { const d = this.take('ring', () => decal(FLAT)); d.geometry = ringGeo(Math.min(1, Math.round(w / r * 40) / 40 || .025), dash); d.position.set(x, .6, y); d.scale.set(r, 1, r); d.material.color.set(c); d.material.opacity = a; }
  // From `from` to `to` units out from (x, y) along the angle.
  arrow(x, y, ang, from, to, c, clock = 0, a = 1) {
    const d = this.take('arrow', () => { const g = new THREE.Group(), t = texture(this.tick); t.wrapS = THREE.RepeatWrapping; g.add(decal(FLAT, { color: INK }), decal(HEAD, { color: INK }), decal(FLAT, { map: t }), decal(HEAD)); g.children.forEach((q, i) => { q.renderOrder = i < 2 ? -.6 : -.5; q.position.y = i < 2 ? .8 : 1; }); return g; });
    const k = this.mobile ? 1.25 : 1, [bs, bh, s, h] = d.children, neck = Math.max(from + 2, to - 13 * k), len = neck - from; d.position.set(x, 0, y); d.rotation.y = -ang; s.position.x = from; s.scale.set(len + 1, 1, 6.5 * k); bs.position.x = from - 2; bs.scale.set(len + 3, 1, 9.5 * k); h.position.x = neck; h.scale.set(14 * k, 1, 18 * k); bh.position.x = neck - 2; bh.scale.set(19 * k, 1, 24 * k);
    s.material.color.set(c); h.material.color.set(c); s.material.opacity = h.material.opacity = a; bs.material.opacity = bh.material.opacity = a * .9; s.material.map.repeat.x = len / 16; s.material.map.offset.x = -clock * 2.2 % 1;
  }
  // Thin dashed ground sightline extending from `from` to `to` along `ang`.
  sight(x, y, ang, from, to, c, a = .86) {
    const len = to - from; if (len <= 2) return;
    const d = this.take('sight', () => {
      const g = new THREE.Group(), t = texture(this.dash); t.wrapS = THREE.RepeatWrapping;
      const bg = decal(FLAT, { color: INK, map: t }), fg = decal(FLAT, { map: t });
      bg.renderOrder = -.72; bg.position.y = .7; fg.renderOrder = -.7; fg.position.y = .85;
      g.add(bg, fg); return g;
    });
    const k = this.mobile ? 1.2 : 1, [bg, fg] = d.children;
    d.position.set(x, 0, y); d.rotation.y = -ang;
    bg.position.x = fg.position.x = from;
    bg.scale.set(len, 1, 5.4 * k); fg.scale.set(len, 1, 3.0 * k);
    fg.material.color.set(c).lerp(this.white ??= new THREE.Color('#ffffff'), .42);
    fg.material.opacity = a; bg.material.opacity = a * .9;
    fg.material.map.repeat.x = len / 26;
  }
  bits(list) { const d = this.dust, c = this.tmp ??= new THREE.Color(); d.count = Math.min(MAX_BITS, list.length); for (let i = 0; i < d.count; i++) { const b = list[i], s = (b.s || 3) * Math.min(1, b.t * 4); Z.makeRotationY(b.t * 6).scale(V.set(s, s, s)).setPosition(b.x, Math.max(0, b.z) + s / 2, b.y); d.setMatrixAt(i, Z); d.setColorAt(i, c.set(b.c)); } d.instanceMatrix.needsUpdate = true; if (d.instanceColor) d.instanceColor.needsUpdate = true; }

  // fans: whose supporters are celebrating (0 home, 1 away). null lets the whole ground follow hype.
  draw({ shake = 0, flash = 0, spots, clock, hype, dt = 0, sunProg = 0, fans = null }) {
    const j = () => (Math.random() * 2 - 1) * shake; this.root.position.set(j(), 0, j());
    const v = VENUES[this.venue];
    if (v.light) {
      const [x, y, z] = v.light.at; this.sun.position.set(...(rot ? [-z, y, x] : [x, y, z]));
    } else if (this.lightMode === 'day') {
      const { sun, sky } = v.day, fade = (l, p) => l[2] + (l[3] - l[2]) * p;
      const p = Math.max(0, Math.min(1, sunProg));
      const sx = -380 - 110 * p, sy = 350 - 135 * p, sz = 340 - 120 * p;
      this.sun.position.set(...(rot ? [-sz, sy, sx] : [sx, sy, sz]));
      this.sun.color.copy(sun[0]).lerp(sun[1], p);
      this.sun.intensity = fade(sun, p);
      this.sky.color.copy(sky[0]).lerp(sky[1], p);
      this.baseSky = fade(sky, p);
      const [day, dim] = v.bg; this.scene.background.copy(day).lerp(dim, p);
      const dusk = Math.max(0, (p - .58) / .42);
      for (const l of this.spots) l.intensity = dusk * 1.15;
      for (const t of this.towers) t.userData.lampMat.color.copy(LAMP_OFF).lerp(LAMP_ON, dusk);
    } else {
      this.sun.position.set(...(rot ? [-330, 560, -260] : [-260, 560, 330]));
    }
    this.sky.intensity = this.baseSky + flash * 3.8;
    if (this.baseCam) {
      const z = this.zoom;
      if (this.free) {
        const { at, look, fov } = this.free; cam.clearViewOffset(); cam.fov = fov; cam.near = 6; cam.far = 6000;
        cam.position.set(...at); cam.lookAt(...look);
      } else if (z.on) {
        const pull = 1 - 1 / z.k, sweep = z.prog * z.prog * (3 - 2 * z.prog);
        const sideSign = z.x >= 0 ? -1 : 1;
        const tx = this.baseCam.pos.x + z.x * pull * .62 + (rot ? 0 : sideSign * 145 * sweep);
        const ty = Math.max(220, this.baseCam.pos.y * (1 - .34 * sweep));
        const tz = this.baseCam.pos.z + z.z * pull * .55 + (rot ? sideSign * 145 * sweep : -95 * sweep);
        const lx = z.x * (.65 + .25 * sweep), ly = 6 + 8 * sweep, lz = z.z * (.65 + .25 * sweep);
        if (!this.camInit || dt <= 0) {
          this.camAt.set(tx, ty, tz); this.camLook.set(lx, ly, lz); this.camInit = true;
        } else {
          const ease = Math.min(1, dt * 6.5);
          this.camAt.lerp(V.set(tx, ty, tz), ease);
          this.camLook.lerp(V.set(lx, ly, lz), ease);
        }
        cam.fov = 26 / (1 + (z.k - 1) * .78);
        cam.position.copy(this.camAt);
        cam.lookAt(this.camLook);
        cam.clearViewOffset();
      } else {
        cam.fov = 26;
        cam.position.copy(this.baseCam.pos);
        cam.lookAt(0, 0, 0);
        cam.setViewOffset(this.baseCam.cw, this.baseCam.ch, 0, this.baseCam.offY, this.baseCam.cw, this.baseCam.ch);
      }
      cam.updateProjectionMatrix();
    }
    this.spots.forEach((l, i) => { const [x, y] = spots[i]; l.position.set(x * 1.45, 390, y * 1.65); l.target.position.set(x, 0, y); });
    for (const n of this.nets) n.step(dt, this.bodies);
    NET_LINE.opacity = .55 + .45 * (this.netFlash || 0); NET_LINE.color.set(this.netFlash > .3 ? '#ffffff' : '#f4eedd'); this.netFlash = 0;
    if (this.crowd && (++this.beat % this.crowdStep === 0)) this.crowd.update(clock, hype, fans, cam); this.scenery?.update?.(dt, clock);
    this.r.render(this.scene, cam);
  }
  // Captures a crisp 16:9 still frame of the current 3D pitch for the Sunday League newspaper.
  snapshot(w = 360, h = 200) {
    try {
      this.r.render(this.scene, cam);
      const sw = this.canvas.width, sh = this.canvas.height;
      if (!sw || !sh) return null;
      const off = document.createElement('canvas'); off.width = w; off.height = h;
      const ctx = off.getContext('2d');
      const sRatio = sw / sh, dRatio = w / h;
      let sx = 0, sy = 0, cw = sw, ch = sh;
      if (sRatio > dRatio) { cw = sh * dRatio; sx = (sw - cw) / 2; }
      else { ch = sw / dRatio; sy = (sh - ch) / 2; }
      ctx.drawImage(this.canvas, sx, sy, cw, ch, 0, 0, w, h);
      return off.toDataURL('image/jpeg', 0.78);
    } catch { return null; }
  }
}
