// The Park: a muddy council pitch with a timber kickboard, and everything round it. Cosmetic only; the lines and walls are the stadium's.
import { AX, AY, GOAL_W, DEEP, TRIM } from './rules.js';
import { TAU, hash, hex, vn, BAY } from './bots.js';
import { THREE, toon, bake, solid, box, drum, PAINT } from './toon.js';
import { canvasOf, texture } from './crowd.js';

// Smooth noise that repeats every nx by ny cells.
export function loopNoise(x, y, nx, ny = nx) { const i = Math.floor(x), j = Math.floor(y), s = v => v * v * (3 - 2 * v), fx = s(x - i), fy = s(y - j), q = (a, b) => hash(a % nx * 57.3 + b % ny * 131.7 + nx); return (q(i, j) * (1 - fx) + q(i + 1, j) * fx) * (1 - fy) + (q(i, j + 1) * (1 - fx) + q(i + 1, j + 1) * fx) * fy; }

// Rough grass, one texel per pitch unit, tiling every TILE units. The pitch picture borrows it beyond the kickboard so the join is invisible.
const TILE = 512; let turf = null;
function rough() {
  if (turf) return turf; const g = canvasOf(TILE, TILE), img = g.createImageData(TILE, TILE), D = img.data, G = ['#435a2e', '#4a6432', '#526d37', '#5b7339'].map(hex);
  for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const v = loopNoise(i / 64, j / 64, 8) * .6 + loopNoise(i / 16, j / 16, 32) * .25 + loopNoise(i / 4, j / 4, 128) * .15, d = (BAY[(j & 3) * 4 + (i & 3)] + .5) / 16, c = G[Math.max(0, Math.min(3, Math.floor((v - .28) * 7 + d * .8 - .4)))], q = (j * TILE + i) * 4; D[q] = c[0]; D[q + 1] = c[1]; D[q + 2] = c[2]; D[q + 3] = 255; }
  g.putImageData(img, 0, 0); return turf = { canvas: g.canvas, D };
}

// Same markings as the stadium, put down by somebody in a hurry, then played on all winter.
export function paintPark(GX, GY, past) {
  const w = GX * 2, h = GY * 2, img = new ImageData(w, h), D = img.data, C = {}, col = c => C[c] ??= hex(c), R = rough().D, mod = v => (Math.floor(v) % TILE + TILE) % TILE;
  const RUTS = [[52, .009, 1], [-88, .012, 2.6], [120, .007, 4.4]];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i + .5 - GX, y = j + .5 - GY, ax = Math.abs(x), ay = Math.abs(y), r = Math.hypot(x, y), d = (BAY[(j & 3) * 4 + (i & 3)] + .5) / 16, e = -past(x, y); let c, m = 1;
    if (e > 0 || ax < AX + DEEP && ay < GOAL_W) {
      const mouth = ay < GOAL_W && ax > AX - 30, trim = e < TRIM && !mouth, wob = (vn(x * .025 + 3, y * .025 + 8) - .5) * 1.8 + (vn(x * .11, y * .11 + 5) - .5) * .5, thick = 1.2 + vn(x * .08 + 20, y * .08) * .5, on = (a, b) => Math.abs(a - b + wob) < thick;
      const white = ax < AX && (on(x, 0) && !trim || on(r, 71) || r + wob < 5.5) || Math.abs(ax - AX + 1) < 1.7 && ay < GOAL_W || !mouth && on(e, TRIM) || on(ax, 235) && ay < 137 || on(ay, 136) && ax > 234 && ax < AX || on(Math.hypot(x, ay - AY + TRIM), 29) && !trim;
      const n = vn(x * .05 + 40, y * .05 + 9) * .55 + vn(x * .3, y * .3) * .45, big = vn(x * .016 + 27, y * .016 + 13), dry = vn(x * .024 + 71, y * .024 + 60);
      const worn = Math.max(.95 - Math.hypot((ax - AX + 8) / 96, y / 105), .72 - r / 85, .36 - ay / 160 + (big - .5) * .45, (big - .62) * 1.1, .34 - Math.abs(e - 24) / 36 + (big - .5) * .3, 0);
      c = col(dry > .72 + d * .06 ? '#646e38' : Math.floor((x + AX) / 55) & 1 ? '#486030' : '#506a34'); m = 1 + (Math.floor((n - .5) * 4 + d) - .5) * .06;
      const mud = worn * (n + .3), wet = vn(x * .034 + 90, y * .034 + 50) + (n - .5) * .16;
      if (mud > .48 + d * .12) { c = col('#6e5c3b'); m = .94 + n * .12; } if (mud > .68 + d * .1) { c = col('#5c4a30'); m = .92 + n * .16; } if (mud > .88 + d * .1) c = col('#4e3d27');
      if (mud > .52) for (const [k, f, p] of RUTS) { const q = Math.abs(y - k - Math.sin(x * f + p) * 46), z = Math.min(q, Math.abs(q - 14)); if (z < 2.1) m *= (x + Math.floor(z)) & 2 ? .84 : .9; }
      if (mud > .65 && wet > .82) { c = col(wet > .85 && wet < .862 || wet > .88 && n > .56 ? '#8f9488' : wet < .835 ? '#43351f' : '#5d5c50'); m = 1; }
      if (ax > AX) { c = col('#57462d'); m = .84 + n * .24; }
      if (white && hash(i * 7.3 + j * 3.1) > .04 + Math.min(.32, worn * .28)) { c = col('#e4e0ce'); m = .95 + d * .05; }
    } else { const q = (mod(y) * TILE + mod(x)) * 4; c = [R[q], R[q + 1], R[q + 2]]; if (e > -7 && hash(i + j * 9.7) < .55 + e * .07) c = col('#6b5838'); }
    const q = (j * w + i) * 4; D[q] = c[0] * m; D[q + 1] = c[1] * m; D[q + 2] = c[2] * m; D[q + 3] = 255;
  }
  return img;
}
export function parkGrass() {
  const S = TILE * 10, t = texture(rough().canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10); t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), toon('#ffffff', { map: t })); m.position.y = -.8; m.receiveShadow = true; m.renderOrder = -3; return m;
}
export const PLANKS = ['#8f6c45', '#7d5d3a', '#9a774e', '#735436', '#87653f', '#94714a'];

// --- Models: lists of parts for bake(), standing on y = 0, facing +Z. ---
export const lump = (r, n = 1) => new THREE.IcosahedronGeometry(r, n), prism = (w, h, d) => new THREE.ExtrudeGeometry(new THREE.Shape([[-d / 2, 0], [d / 2, 0], [0, h]].map(p => new THREE.Vector2(...p))), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
const tree = (a, b, h) => [{ geo: drum(4.4, h * .5, 7, 2.8), color: '#5a4331', at: [0, h * .25, 0] }, { geo: lump(h * .29), color: a, at: [0, h * .6, 0] }, { geo: lump(h * .22), color: b, at: [h * .17, h * .74, h * .07] }, { geo: lump(h * .2), color: b, at: [-h * .15, h * .8, -h * .05] }, { geo: lump(h * .19), color: a, at: [-h * .2, h * .5, h * .12] }];
export const bush = c => [{ geo: lump(9), color: c, at: [0, 5, 0], scale: [1.2, .8, 1] }, { geo: lump(6), color: c, at: [9, 4, 3] }];
export const hedge = c => [{ geo: box(46, 20, 15), color: c, at: [0, 9, 0] }, { geo: box(20, 5, 12), color: c, at: [-9, 20, 0] }];
export const bench = [{ geo: box(30, 1.6, 8), color: '#9a774e', at: [0, 7.5, 0] }, { geo: box(30, 5, 1.6), color: '#9a774e', at: [0, 13, -4] }, ...[-12, 12].map(x => ({ geo: box(2, 14, 8), color: '#3c4148', at: [x, 6.5, -1] }))];
export const bin = [{ geo: drum(5, 13, 10, 5.6), color: '#2f5a3c', at: [0, 6.5, 0] }, { geo: drum(6.2, 2, 10), color: '#23272d', at: [0, 13.5, 0] }];
export const bags = [['#8f3a32', 0, 0], ['#2c4560', 11, 3], ['#cfa34a', 5, 9]].map(([color, x, z], i) => ({ geo: box(10, 5, 6), color, at: [x, 2.5, z], rot: [0, i * .7, 0] }));
const goalposts = [...[-38, 38].map(x => ({ geo: drum(1.8, 38, 6), color: '#e4e2d8', at: [x, 19, 0] })), { geo: box(79, 3.4, 3.4), color: '#e4e2d8', at: [0, 38, 0] }];
export const hut = [{ geo: box(116, 34, 46), color: '#a35f45', at: [0, 17, 0] }, { geo: box(118, 6, 48), color: '#7b4634', at: [0, 3, 0] }, { geo: prism(126, 17, 58), color: '#4c5259', at: [0, 34, 0] }, { geo: box(15, 24, 2), color: '#2f5a3c', at: [-34, 12, 23.4] }, { geo: box(15, 24, 2), color: '#2f5a3c', at: [34, 12, 23.4] }, ...[-10, 10].map(x => ({ geo: box(13, 8, 2), color: '#a9c0c8', at: [x, 23, 23.4] })), { geo: box(62, 6.5, 2), color: '#ece6d2', at: [0, 32, 24] }];
const table = [{ geo: box(34, 1.6, 12), color: '#ece6d2', at: [0, 12, 0] }, { geo: box(32, 9, 10), color: '#8f3a32', at: [0, 7, 0] }, { geo: drum(3, 8, 8), color: '#b4bcc2', at: [-9, 17, 0] }, ...[0, 5, 10].map(x => ({ geo: drum(1.3, 3, 6), color: '#fffdf4', at: [x, 14.3, 2] }))];
export const motor = c => [{ geo: box(40, 8, 18), color: c, at: [0, 7, 0] }, { geo: box(22, 8, 16), color: '#33424d', at: [-2, 14, 0] }, { geo: box(19, 2, 16.4), color: c, at: [-2, 18.4, 0] }, ...[-12, 12].flatMap(x => [-8, 8].map(z => ({ geo: drum(4, 3.4, 10), color: '#1a1c21', at: [x, 4, z], rot: [Math.PI / 2, 0, 0] }))), ...[-6, 6].map(z => ({ geo: box(1.4, 2.6, 3.6), color: '#f7df99', at: [20, 8, z] }))];
const walker = [{ geo: box(5, 8, 4), color: '#2b3342', at: [0, 4, 0] }, { geo: box(6, 11, 7), color: '#c2622d', at: [0, 13, 0] }, { geo: box(5, 5, 5), color: '#e7c9a5', at: [0, 21, 0] }, { geo: box(5.6, 2, 5.6), color: '#2c4560', at: [0, 24, 0] }, { geo: box(17, .7, .7), color: '#23262d', at: [11, 11, 2], rot: [0, 0, -.3] }];
const dog = [{ geo: box(11, 5, 4.6), color: '#7a4f2c', at: [0, 6.5, 0] }, { geo: box(5, 5, 4.6), color: '#8c5d36', at: [7, 10, 0] }, { geo: box(3, 2, 2.6), color: '#3b2a1c', at: [10.4, 9, 0] }, { geo: box(5, 1.4, 1.4), color: '#7a4f2c', at: [-7, 9.6, 0], rot: [0, 0, -.7] }, ...[-4, 4].flatMap(x => [-1.5, 1.5].map(z => ({ geo: box(1.6, 5, 1.6), color: '#5e3b20', at: [x, 2.5, z] })))];

// Copies of baked models, moved, turned and scaled, in one geometry.
const KEYS = ['position', 'normal', 'color', 'hull'];
export function weld(list) {
  const out = KEYS.map(() => []);
  for (const { g, x, z, y = 0, a = 0, s = 1 } of list) { const c = Math.cos(a), n = Math.sin(a); KEYS.forEach((k, q) => { const A = g.attributes[k].array, O = out[q]; if (k === 'color') { for (const v of A) O.push(v); return; } const m = q ? 1 : s, [ox, oy, oz] = q ? [0, 0, 0] : [x, y, z]; for (let i = 0; i < A.length; i += 3) O.push((A[i] * c + A[i + 2] * n) * m + ox, A[i + 1] * m + oy, (A[i + 2] * c - A[i] * n) * m + oz); }); }
  const g = new THREE.BufferGeometry(); KEYS.forEach((k, q) => g.setAttribute(k, new THREE.Float32BufferAttribute(out[q], 3))); return g;
}

// What the scenery is made of and coloured with. The Winter Pitch swaps in its own.
export const SUMMER = { shade: '#36492a', path: ['#8b7b5b', '#9b8a68'], yard: '#7d7566', mud: ['#655335', '#564529'], greens: ['#37532b', '#40602f', '#345030'], hedge, bush, hut, motor, bench,
  trees: [['#456b33', '#557d3c', 92], ['#3b5f33', '#4a7239', 108], ['#8a7a34', '#a08a3c', 84], ['#4f6b30', '#64803a', 76]].map(k => tree(...k)) };

// Everything past the kickboard. Places are given in the camera's terms: u across the picture, out = distance beyond the far wall.
export function parkScenery(rot, look = SUMMER) {
  const group = new THREE.Group(), LX = AX + DEEP, far = [], close = [], flat = [], made = {}, model = (k, parts) => made[k] ??= bake(parts);
  const at = (u, out) => rot ? { x: LX + out, z: u, a: -Math.PI / 2 } : { x: u, z: -AY - out, a: 0 }, put = (l, g, p, o) => l.push({ g, ...p, ...o });
  const [across, deep] = rot ? [AY, LX] : [LX, AY], spread = rot ? 620 : 900;
  // Real shadows stop at the shadow camera's edge, so distant things get a painted one, thrown the way the sun throws them.
  const [sx, sz] = rot ? [.7, .7] : [.72, -.66], shade = (x, z, r, l) => flat.push({ geo: new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), color: look.shade, at: [x + sx * l, -.35, z + sz * l], rot: [0, Math.atan2(-sz, sx), 0], scale: [r + l * .7, 1, r] });
  const strip = (u, out, w, d, color, y = -.55) => { const p = at(u, out); flat.push({ geo: new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), color, at: [p.x, y, p.z], rot: [0, p.a, 0] }); };
  strip(0, 84, 3000, 24, look.path[0]); strip(0, 84, 3000, 13, look.path[1], -.5); const parkU = across * .62; strip(parkU, 164, 190, 74, look.yard); strip(parkU, 112, 30, 40, look.yard);
  const hutU = -across * .42; put(far, model('hut', look.hut), at(hutU, 150)); { const p = at(hutU, 150); flat.push({ geo: new THREE.PlaneGeometry(124, 56).rotateX(-Math.PI / 2), color: look.shade, at: [p.x + sx * 26, -.35, p.z + sz * 26], rot: [0, p.a, 0] }); } strip(hutU, 108, 24, 40, look.path[0]);
  ['#6f7f8c', '#8c3b32', '#c9c4b4'].forEach((c, i) => put(far, model('car' + i, look.motor(c)), at(parkU + (i - 1) * 46, 164), { a: at(0, 0).a + Math.PI / 2 + (hash(i) - .5) * .2 }));
  for (const [u, k] of [[across * .02, 0], [across * .3, 1]]) put(close, model('bench', look.bench), at(u, 62), { s: 1 - k * .04 }); put(close, model('bin', bin), at(across * .16, 63)); put(close, model('table', table), at(-across * .16, 66)); put(close, model('bags', bags), at(-across * .62, 62));
  // Mud where people stand and where the paths come in.
  for (let i = 0; i < 26; i++) { const s = i & 1 ? 1 : -1, end = i % 3 === 0, r = 12 + hash(i + 3) * 22, x = end ? s * (LX + 32 + hash(i) * 14) : (hash(i * 5.3) * 2 - 1) * AX, z = end ? (hash(i * 2.9) * 2 - 1) * GOAL_W : s * (AY + 30 + hash(i * 7) * 12); flat.push({ geo: new THREE.CircleGeometry(1, 11).rotateX(-Math.PI / 2), color: look.mud[i % 4 ? 0 : 1], at: [x, -.6 + i * .008, z], rot: [0, hash(i) * 6, 0], scale: [r * 1.5, 1, r * .7] }); }
  // Hedges on the three sides away from the camera, with a gap for the hut and the cars.
  const GREEN = look.greens; for (let i = 0, u = -spread; u < spread; u += 45, i++) if (Math.abs(u - hutU) > 88 && Math.abs(u - parkU) > 118) put(far, model('hedge' + i % 3, look.hedge(GREEN[i % 3])), at(u, 132 + hash(i) * 5), { s: .92 + hash(i + 9) * .22 });
  for (const s of [-1, 1]) for (let i = 0, o = 110; o > -deep * 2 - 260; o -= 45, i++) { const p = at(s * (across + 118 + hash(i * s + 3) * 5), o); put(far, model('hedge' + i % 3, look.hedge(GREEN[i % 3])), p, { a: p.a + Math.PI / 2, s: .8 + hash(i + 4) * .2 }); }
  // Trees keep off the near side: nothing tall may stand between the camera and the pitch.
  const spots = [];
  for (let i = 0; i < 420 && spots.length < 54; i++) { const u = (hash(i * 3.3) * 2 - 1) * spread, o = 520 - hash(i * 8.1 + 2) * (deep * 2 + 760), k = Math.floor(hash(i * 5.7) * 4) % 4, s = .85 + hash(i * 1.7) * .4, r = 34 * s, edge = Math.abs(u) - across; if (o < 172 && edge < 150 + r || o < -deep * 2 && edge < 230 || Math.abs(u - hutU) < 90 && o < 215 || Math.abs(u - parkU) < 118 && o < 245 || spots.some(q => Math.hypot(q[0] - u, q[1] - o) < 58)) continue;
    spots.push([u, o]); const p = at(u, o); shade(p.x, p.z, r, 34 * s); put(far, model('tree' + k, look.trees[k]), p, { a: hash(i) * TAU, s }); }
  for (let i = 0; i < 26; i++) { const near = i < 11, u = near ? (i - 5) * across * .24 + hash(i) * 30 : (i & 1 ? 1 : -1) * (across + 70 + hash(i * 2.1) * 36), o = near ? -deep * 2 - 88 - hash(i * 4.4) * 60 : -hash(i * 6.1) * deep * 2, p = at(u, o); put(far, model('bush' + i % 3, look.bush(GREEN[i % 3])), p, { a: i, s: .7 + hash(i + 2) * .5 }); }
  { const p = at((rot ? -1 : 1) * (across + 250), -deep * .9); put(far, model('goalposts', goalposts), p, { a: p.a + Math.PI / 2 }); }
  // Posts behind the kickboard, roped together except on the camera's side.
  const posts = [], post = (x, z, low) => posts.push({ geo: box(3.4, low ? 10 : 17, 3.4), color: '#dcd6c2', at: [x, low ? 5 : 8.5, z] }), rope = (x, z, w, d) => posts.push({ geo: box(w, 1.1, d), color: '#e8e2cc', at: [x, 14.5, z] });
  for (const s of [-1, 1]) { const low = !rot && s > 0, end = rot && s < 0; for (let i = -5; i <= 5; i++) { post(i * 54, s * (AY + 6), low); if (!low && i < 5) rope(i * 54 + 27, s * (AY + 6), 54, 1.1); } for (const k of [-1, 1]) { post(s * (AX + 6), k * (GOAL_W + 12), end); post(s * (AX + 6), k * (GOAL_W + 54), end); if (!end) rope(s * (AX + 6), k * (GOAL_W + 33), 1.1, 42); } }
  const ground = new THREE.Mesh(bake(flat), PAINT), back = solid(weld(far), PAINT, .9), front = solid(weld(close), PAINT, .8), fence = solid(bake(posts), PAINT, .6); ground.receiveShadow = true; ground.renderOrder = -3; back.castShadow = back.receiveShadow = false;
  const stroll = new THREE.Group(), pup = solid(bake(dog), PAINT, .7), who = solid(bake(walker), PAINT, .7); pup.position.set(24, 0, 2); stroll.add(who, pup); group.add(ground, back, front, fence, stroll);
  const reach = across + 60; // walks the path to the end and back
  const update = (dt, clock) => { const q = (clock * 17 + reach * .7) % (reach * 4), there = q < reach * 2, u = there ? q - reach : reach * 3 - q, p = at(u, 84); stroll.position.set(p.x, Math.abs(Math.sin(clock * 6)) * .8, p.z); stroll.rotation.y = p.a + (there ? 0 : Math.PI); pup.position.y = Math.abs(Math.sin(clock * 11)) * 1.2; };
  update(0, 0); return { group, update };
}

// A plain street lamp off each corner. Same shape of userData as the stadium's pylons.
export function lampPost(sx, sz) {
  const g = new THREE.Group(), h = 112, lampMat = new THREE.MeshBasicMaterial({ color: '#c8ccd0' });
  g.add(solid(bake([{ geo: drum(2.6, h, 8, 1.8), color: '#4a5450', at: [0, h / 2, 0] }, { geo: drum(4, 10, 8), color: '#3c4442', at: [0, 5, 0] }, { geo: box(3, 3, 26), color: '#4a5450', at: [0, h, 11] }, { geo: box(9, 4, 16), color: '#3c4442', at: [0, h + 1, 25] }]), PAINT, .8), new THREE.Mesh(box(12, 3.4, 19).translate(0, h - 2.4, 25), lampMat));
  g.children[0].castShadow = false; g.position.set(sx * (AX + DEEP + 60), 0, sz * (AY + 64)); g.rotation.y = Math.atan2(-sx * AX, -sz * AY); g.userData.lampMat = lampMat; return g;
}
