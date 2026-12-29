// Crisp pixel-art league crest (48x54) and 7 club shields (32x36 + 16x18 mini).
// Always render at integer CSS multiples (32x36, 64x72, 16x18, 48x54, 96x108) for sharp pixels.

function renderGrid(rows, map, w, h, cls) {
  const byColor = new Map();
  for (let y = 0; y < rows.length; y++) {
    const r = rows[y];
    let x = 0;
    while (x < r.length) {
      const ch = r[x];
      if (ch === '.' || ch === ' ') { x++; continue; }
      let x2 = x + 1;
      while (x2 < r.length && r[x2] === ch) x2++;
      const col = map[ch];
      if (col) {
        if (!byColor.has(col)) byColor.set(col, []);
        byColor.get(col).push(`M${x} ${y}h${x2 - x}v1h${x - x2}z`);
      }
      x = x2;
    }
  }
  const paths = [...byColor.entries()].map(([col, d]) => `<path fill="${col}" d="${d.join('')}"/>`).join('');
  return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${paths}</svg>`;
}

// 32x36 heater shield mask: '.' outside, 'K' ink border, 'G' gold rim, ' ' inner field
const SHIELD32 = [
  '....KKKKKKKKKKKKKKKKKKKKKKKK....',
  '..KKGGGGGGGGGGGGGGGGGGGGGGGGKK..',
  '.KGGKKKKKKKKKKKKKKKKKKKKKKKKGGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '.KGK                        KGK.',
  '..KGK                      KGK..',
  '..KGK                      KGK..',
  '..KKGK                    KGKK..',
  '...KGK                    KGK...',
  '...KKGK                  KGKK...',
  '....KGK                  KGK....',
  '....KKGK                KGKK....',
  '.....KGKK              KKGK.....',
  '......KGKK            KKGK......',
  '.......KGKK          KKGK.......',
  '........KGKK        KKGK........',
  '.........KGKK      KKGK.........',
  '..........KGKK    KKGK..........',
  '...........KGGK  KGGK...........',
  '............KKGKKGKK............',
  '..............KGGK..............',
  '...............KK...............',
];

// 16x18 compact shield mask for the scoreboard
const SHIELD16 = [
  '..KKKKKKKKKKKK..',
  '.KGGGGGGGGGGGGK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '.KG          GK.',
  '..KG        GK..',
  '..KG        GK..',
  '...KG      GK...',
  '....KG    GK....',
  '.....KG  GK.....',
  '......KGGK......',
  '.......KK.......',
  '................',
];

// Draw club heraldry cleanly inside the shield mask.
// Palette keys: K ink, G gold, C primary club colour, D dark club accent, W cream, S highlight
function paintShield(mask, drawFn) {
  const h = mask.length, w = mask[0].length;
  return mask.map((row, y) => {
    let out = '';
    for (let x = 0; x < w; x++) {
      const m = row[x];
      if (m !== ' ') { out += m; continue; }
      out += drawFn(x, y, w, h) || 'C';
    }
    return out;
  });
}

// Club-specific pixel heraldry (reads clearly at both 32x36 and 16x18!)
const PATTERNS = {
  // Van United: bold white/accent stripe + central wrench/ladder bar
  van(x, y, w, h) {
    const cx = w / 2 - .5, dx = Math.abs(x - cx);
    if (w > 20) {
      if (y >= 13 && y <= 19) return (y === 13 || y === 19) ? 'G' : 'D';
      if (dx <= 1.4 && y >= 7 && y <= 26) return 'D';
      if (dx <= 3.4 && (y === 10 || y === 22)) return 'K';
      return 'C';
    }
    if (y >= 6 && y <= 9) return 'D';
    return 'C';
  },
  // Double Deckers: classic London roundel ring across red field
  bus(x, y, w, h) {
    const cx = w / 2 - .5, cy = h * .46, r = Math.hypot(x - cx, y - cy);
    if (w > 20) {
      if (Math.abs(y - cy) <= 1.8 && Math.abs(x - cx) <= 9.5) return 'D';
      if (r >= 4.2 && r <= 7.2) return 'W';
      if (r < 4.2) return 'C';
      return 'C';
    }
    if (Math.abs(y - cy) <= 1 && Math.abs(x - cx) <= 4.5) return 'D';
    if (r >= 2 && r <= 3.6) return 'W';
    return 'C';
  },
  // Black Cabs: bold black/yellow taxi chequered band across charcoal shield
  cab(x, y, w, h) {
    if (w > 20) {
      if (y >= 13 && y <= 19) return (((Math.floor(x / 3) + Math.floor((y - 13) / 3)) & 1) ? 'G' : 'K');
      if (y === 12 || y === 20) return 'W';
      return x < 16 ? 'C' : 'D';
    }
    if (y >= 6 && y <= 9) return (((Math.floor(x / 2) + y) & 1) ? 'G' : 'K');
    return 'C';
  },
  // 4x4x2s: vertical split + bold cream twin peaks + gold sun
  fourby(x, y, w, h) {
    if (w > 20) {
      if (Math.hypot(x - 15.5, y - 8.5) <= 2.6) return 'G';
      const p1 = 23 - Math.abs(x - 11) * 1.1, p2 = 21 - Math.abs(x - 20) * 1.05;
      const ridge = Math.min(p1, p2);
      if (y >= ridge && y <= ridge + 2.5) return 'W';
      if (y > ridge + 2.5) return 'D';
      return x < 16 ? 'C' : 'D';
    }
    const ridge = Math.min(11 - Math.abs(x - 5.5), 10 - Math.abs(x - 10.5));
    if (y >= ridge && y <= ridge + 1.6) return 'W';
    if (y > ridge + 1.6) return 'D';
    return x < 8 ? 'C' : 'D';
  },
  // The Minis: crisp Union-inspired cross + white contrast band
  mini(x, y, w, h) {
    const cx = w / 2 - .5, cy = h * .47, dx = Math.abs(x - cx), dy = Math.abs(y - cy);
    if (w > 20) {
      if (dx <= 2.2 || dy <= 2.2) return 'W';
      if (dx <= 3.6 || dy <= 3.6) return 'D';
      return 'C';
    }
    if (dx <= 1.1 || dy <= 1.1) return 'W';
    return 'C';
  },
  // Tractor Boys: chunky tractor tyre treads + gold hub emblem
  tractor(x, y, w, h) {
    const cx = w / 2 - .5, cy = h * .48, r = Math.hypot(x - cx, y - cy);
    if (w > 20) {
      if (r >= 5.2 && r <= 7.8) return 'K';
      if (r < 5.2 && r >= 2.2) return 'D';
      if (r < 2.2) return 'K';
      if (Math.abs(y - cy) <= 1.2 && r <= 9.2) return 'K';
      if (Math.abs(x - cx) <= 1.2 && r <= 9.2) return 'K';
      return 'C';
    }
    if (r >= 2.2 && r <= 4.0) return 'K';
    if (r < 2.2) return 'D';
    return 'C';
  },
  // The Boy Racers: diagonal rally flash + gold stars
  rally(x, y, w, h) {
    const u = x / w, v = y / h;
    const diag = (u - v * .85);
    if (Math.abs(diag - .04) < .13) return 'D';
    if (Math.abs(diag - .04) < .19) return 'W';
    if (w > 20 && ((x === 22 && y >= 7 && y <= 11) || (y === 9 && x >= 20 && x <= 24))) return 'G';
    return 'C';
  },
  // Muscle Soccer Club: twin bold vertical racing stripes + gold star
  muscle(x, y, w, h) {
    const cx = w / 2 - .5, dx = Math.abs(x - cx);
    if (w > 20) {
      if (dx >= 1.5 && dx <= 4.5) return 'W';
      if (dx < 1.5 && y >= 8 && y <= 12) return 'G';
      return 'C';
    }
    if (dx >= .8 && dx <= 2.4) return 'W';
    return 'C';
  },
  // The Campers: two-tone horizontal split + classic V front motif
  camper(x, y, w, h) {
    const cx = w / 2 - .5, dx = Math.abs(x - cx);
    if (w > 20) {
      const vY = 20 - dx * .75;
      if (y < vY - 1.5) return 'W';
      if (y <= vY + 1.2) return 'D';
      return 'C';
    }
    const vY = 10 - dx * .7;
    return y < vY ? 'W' : 'C';
  },
  // Flatbed FC: bold cream double chevron
  pickup(x, y, w, h) {
    const cx = w / 2 - .5, dx = Math.abs(x - cx);
    if (w > 20) {
      const v1 = 19 - dx * .72, v2 = 25 - dx * .72;
      if ((y >= v1 && y <= v1 + 2.8) || (y >= v2 && y <= v2 + 2.5)) return 'W';
      if (dx < 2.2 && y >= 6 && y <= 10 && dx + Math.abs(y - 8) <= 2.6) return 'G';
      return y < 14 ? 'C' : 'D';
    }
    const v1 = 9.5 - dx * .7;
    if (y >= v1 && y <= v1 + 2) return 'W';
    return y < 8 ? 'C' : 'D';
  },
  // Scuderia Veloce: bold racing stripe + gold star crest
  gt(x, y, w, h) {
    const cx = w / 2 - .5, dx = Math.abs(x - cx);
    if (w > 20) {
      if (dx <= 2.4) return 'D';
      if (dx <= 4.2 && y >= 7 && y <= 26) return 'W';
      if (y <= 11 && (((x >> 1) + (y >> 1)) & 1)) return 'K';
      return 'C';
    }
    if (dx <= 1.2) return 'D';
    return 'C';
  },
  // Gaffer United: gold crown band over dark executive shield
  limo(x, y, w, h) {
    const cx = w / 2 - .5, dx = Math.abs(x - cx);
    if (w > 20) {
      if (y >= 11 && y <= 14 && dx <= 7) return 'G';
      if (y >= 8 && y < 11 && (dx < 1.5 || Math.abs(dx - 5) < 1.5)) return 'G';
      if (y >= 19 && y <= 21) return 'D';
      return 'C';
    }
    if (y >= 5 && y <= 7 && dx <= 3.5) return 'G';
    return 'C';
  },
};

const badgeCache = {};
export function clubBadge(kind, c, d, mini = false) {
  const key = `${kind}|${c}|${d}|${mini ? 1 : 0}`;
  if (badgeCache[key]) return badgeCache[key];
  const mask = mini ? SHIELD16 : SHIELD32;
  const rows = paintShield(mask, PATTERNS[kind] || PATTERNS.van);
  const map = { K: '#14181c', G: '#d8ad4c', C: c, D: d, W: '#f0ead8' };
  const svg = renderGrid(rows, map, mask[0].length, mask.length, mini ? 'badge mini' : 'badge');
  return badgeCache[key] = svg;
}

// 48x54 pixel-art league crest: dark shield, brass border, chequered racing band, crisp car silhouette, classic ball.
const CREST_ROWS = (() => {
  const w = 48, h = 54, g = Array.from({ length: h }, () => Array(w).fill('.'));
  const set = (x, y, ch) => { if (x >= 0 && x < w && y >= 0 && y < h) g[y][x] = ch; };
  const fill = (x0, y0, x1, y1, ch) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, ch); };
  const halfW = y => {
    if (y < 2 || y > 51) return 0;
    if (y <= 26) return 21;
    const t = (y - 26) / 25;
    return Math.max(1, Math.round(21 * (1 - t * t * .95)));
  };
  for (let y = 2; y <= 51; y++) {
    const hw = halfW(y), x0 = 24 - hw, x1 = 23 + hw;
    for (let x = x0; x <= x1; x++) {
      const edge = (x - x0 < 2) || (x1 - x < 2) || y <= 3 || y >= 50;
      const rim = (x - x0 < 4) || (x1 - x < 4) || y <= 5 || y >= 48;
      const inEdge = (x - x0 < 5) || (x1 - x < 5) || y === 6;
      if (edge) g[y][x] = 'K';
      else if (rim) g[y][x] = 'G';
      else if (inEdge) g[y][x] = 'K';
      else g[y][x] = ((x >= 13 && x <= 18) || (x >= 29 && x <= 34)) ? 'F' : 'E';
    }
  }
  // Red league header + chequered flag strip + gold rule
  for (let y = 7; y <= 11; y++) for (let x = 8; x <= 39; x++) if (g[y][x] === 'E' || g[y][x] === 'F') g[y][x] = 'R';
  for (let y = 12; y <= 15; y++) for (let x = 8; x <= 39; x++) if (g[y][x] === 'E' || g[y][x] === 'F') g[y][x] = (((x >> 2) + (y >> 1)) & 1) ? 'W' : 'K';
  for (let x = 8; x <= 39; x++) if (g[16][x] === 'E' || g[16][x] === 'F') g[16][x] = 'G';
  // Crisp stylised fastback car silhouette (facing right)
  fill(14, 21, 31, 22, 'W');
  fill(12, 23, 33, 25, 'W');
  fill(10, 26, 37, 30, 'W');
  fill(15, 22, 22, 25, 'B'); // rear glass
  fill(24, 22, 31, 25, 'B'); // windscreen
  fill(10, 27, 11, 28, 'R'); // taillight
  fill(36, 27, 37, 28, 'G'); // headlight
  // Wheels
  fill(13, 29, 18, 33, 'K'); fill(15, 30, 16, 32, 'W');
  fill(29, 29, 34, 33, 'K'); fill(31, 30, 32, 32, 'W');
  // Classic ball below car
  for (let y = 36; y <= 45; y++) for (let x = 19; x <= 28; x++) {
    const d = Math.hypot(x - 23.5, y - 40.5);
    if (d <= 4.6) g[y][x] = d > 3.7 ? 'K' : 'W';
  }
  fill(22, 39, 25, 42, 'K');
  set(20, 37, 'K'); set(27, 37, 'K'); set(20, 44, 'K'); set(27, 44, 'K');
  // Flanking gold stars
  for (const sx of [13, 34]) {
    set(sx, 39, 'G'); set(sx, 40, 'G'); set(sx, 41, 'G'); set(sx - 1, 40, 'G'); set(sx + 1, 40, 'G');
  }
  return g.map(r => r.join(''));
})();

export const CREST = renderGrid(
  CREST_ROWS,
  { K: '#14181c', G: '#d8ad4c', E: '#1b3324', F: '#244631', R: '#a53030', W: '#f0ead8', B: '#345472' },
  48, 54, 'crest'
);
