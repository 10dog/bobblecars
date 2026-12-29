// Compact zero-dependency GIF89a encoder with adaptive 256-color median-cut palette, 4x4 Bayer dither, and LZW.

const BAYER4 = [
  -7,  1, -5,  3,
   5, -3,  7, -1,
  -4,  4, -6,  2,
   8,  0,  6, -2,
];

// Build an adaptive 256-color palette via median-cut over a 5-bit RGB histogram sampled across all frames.
function buildPalette(frames, w, h) {
  const hist = new Uint32Array(32768);
  const step = Math.max(1, Math.floor(frames.length / 24));
  const pxStep = w * h > 120000 ? 2 : 1;
  for (let fi = 0; fi < frames.length; fi += step) {
    const d = frames[fi].rgba;
    for (let i = 0; i < d.length; i += 4 * pxStep) {
      const idx = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
      hist[idx]++;
    }
  }

  const colors = [];
  for (let i = 0; i < 32768; i++) {
    const count = hist[i];
    if (count > 0) {
      colors.push([
        ((i >> 10) & 31) * 8 + 4,
        ((i >> 5) & 31) * 8 + 4,
        (i & 31) * 8 + 4,
        count,
      ]);
    }
  }

  const makeBox = (start, end) => {
    let r0 = 255, r1 = 0, g0 = 255, g1 = 0, b0 = 255, b1 = 0, pop = 0;
    for (let i = start; i < end; i++) {
      const c = colors[i];
      if (c[0] < r0) r0 = c[0]; if (c[0] > r1) r1 = c[0];
      if (c[1] < g0) g0 = c[1]; if (c[1] > g1) g1 = c[1];
      if (c[2] < b0) b0 = c[2]; if (c[2] > b1) b1 = c[2];
      pop += c[3];
    }
    const dr = r1 - r0, dg = g1 - g0, db = b1 - b0;
    const axis = dg >= dr && dg >= db ? 1 : dr >= db ? 0 : 2;
    const span = Math.max(dr, dg, db);
    return { start, end, pop, axis, span };
  };

  const boxes = colors.length ? [makeBox(0, colors.length)] : [];
  while (boxes.length < 256) {
    let bestIdx = -1, bestScore = -1;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.end - b.start < 2 || b.span === 0) continue;
      const score = b.span * Math.log2(b.pop + 1);
      if (score > bestScore) { bestScore = score; bestIdx = i; }
    }
    if (bestIdx < 0) break;
    const box = boxes[bestIdx];
    const slice = colors.slice(box.start, box.end).sort((a, b) => a[box.axis] - b[box.axis]);
    for (let i = 0; i < slice.length; i++) colors[box.start + i] = slice[i];
    const half = box.pop * 0.5;
    let acc = 0, mid = box.start + 1;
    for (let i = box.start; i < box.end - 1; i++) {
      acc += colors[i][3];
      mid = i + 1;
      if (acc >= half) break;
    }
    boxes.splice(bestIdx, 1, makeBox(box.start, mid), makeBox(mid, box.end));
  }

  const palette = new Uint8Array(256 * 3);
  const used = Math.min(256, boxes.length);
  for (let i = 0; i < used; i++) {
    const b = boxes[i];
    let sr = 0, sg = 0, sb = 0, sp = 0;
    for (let j = b.start; j < b.end; j++) {
      const c = colors[j], wgt = c[3];
      sr += c[0] * wgt; sg += c[1] * wgt; sb += c[2] * wgt; sp += wgt;
    }
    palette[i * 3] = sp ? Math.round(sr / sp) : 0;
    palette[i * 3 + 1] = sp ? Math.round(sg / sp) : 0;
    palette[i * 3 + 2] = sp ? Math.round(sb / sp) : 0;
  }

  // Fast 5-bit RGB -> nearest palette index lookup cache (computed lazily per encountered color).
  const lut = new Int16Array(32768).fill(-1);
  const nearest = (r, g, b) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const cached = lut[key];
    if (cached !== -1) return cached;
    let best = 0, bestD = 1e9;
    for (let i = 0; i < used; i++) {
      const dr = r - palette[i * 3], dg = g - palette[i * 3 + 1], db = b - palette[i * 3 + 2];
      // Perceptual weighting (green matters most for grass & toon shading).
      const d = dr * dr * 2 + dg * dg * 4 + db * db;
      if (d < bestD) { bestD = d; best = i; if (d === 0) break; }
    }
    lut[key] = best;
    return best;
  };

  return { palette, nearest };
}

function quantize(rgba, w, h, nearest) {
  const out = new Uint8Array(w * h);
  for (let y = 0, p = 0; y < h; y++) {
    const row = (y & 3) << 2;
    for (let x = 0; x < w; x++, p++) {
      const o = p << 2, d = BAYER4[row | (x & 3)];
      let r = rgba[o] + d, g = rgba[o + 1] + d, b = rgba[o + 2] + d;
      r = r < 0 ? 0 : r > 255 ? 255 : r;
      g = g < 0 ? 0 : g > 255 ? 255 : g;
      b = b < 0 ? 0 : b > 255 ? 255 : b;
      out[p] = nearest(r, g, b);
    }
  }
  return out;
}

function lzwEncode(indices, out) {
  const minBits = 8, clearCode = 256, endCode = 257;
  const HASH = 8192, MASK = HASH - 1;
  const keys = new Int32Array(HASH).fill(-1);
  const vals = new Int16Array(HASH);
  out.push(minBits);

  const block = [];
  let bitBuf = 0, bitCount = 0;
  const flushBlock = () => {
    if (!block.length) return;
    out.push(block.length);
    for (let i = 0; i < block.length; i++) out.push(block[i]);
    block.length = 0;
  };
  const emit = (code, size) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      block.push(bitBuf & 255);
      bitBuf >>= 8;
      bitCount -= 8;
      if (block.length === 255) flushBlock();
    }
  };

  let codeSize = minBits + 1, nextCode = endCode + 1, maxCode = 1 << codeSize;
  emit(clearCode, codeSize);

  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    let h = ((key * 2654435761) >>> 19) & MASK;
    let found = -1;
    while (keys[h] !== -1) {
      if (keys[h] === key) { found = vals[h]; break; }
      h = (h + 1) & MASK;
    }
    if (found !== -1) {
      prefix = found;
    } else {
      emit(prefix, codeSize);
      if (nextCode < 4096) {
        keys[h] = key;
        vals[h] = nextCode++;
        if (nextCode > maxCode && codeSize < 12) {
          codeSize++;
          maxCode = 1 << codeSize;
        }
      } else {
        emit(clearCode, codeSize);
        keys.fill(-1);
        codeSize = minBits + 1;
        nextCode = endCode + 1;
        maxCode = 1 << codeSize;
      }
      prefix = k;
    }
  }
  emit(prefix, codeSize);
  emit(endCode, codeSize);
  if (bitCount > 0) block.push(bitBuf & 255);
  flushBlock();
  out.push(0);
}

// Encodes an array of { rgba: Uint8ClampedArray, delayCs: number } frames into a Uint8Array GIF89a.
export function encodeGif(w, h, frames) {
  const { palette, nearest } = buildPalette(frames, w, h);
  const out = [];
  const u16 = n => { out.push(n & 255, (n >> 8) & 255); };
  // Header: GIF89a
  out.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
  // Logical Screen Descriptor (256-color Global Color Table)
  u16(w); u16(h);
  out.push(0xF7, 0x00, 0x00);
  for (let i = 0; i < palette.length; i++) out.push(palette[i]);
  // NETSCAPE2.0 looping application extension (infinite loop)
  out.push(0x21, 0xFF, 0x0B, 0x4E, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2E, 0x30, 0x03, 0x01, 0x00, 0x00, 0x00);

  for (const frame of frames) {
    const delay = Math.max(2, Math.round(frame.delayCs || 6));
    // Graphic Control Extension
    out.push(0x21, 0xF9, 0x04, 0x00);
    u16(delay);
    out.push(0x00, 0x00);
    // Image Descriptor
    out.push(0x2C);
    u16(0); u16(0); u16(w); u16(h);
    out.push(0x00);
    // Image Data
    lzwEncode(quantize(frame.rgba, w, h, nearest), out);
  }
  // Trailer
  out.push(0x3B);
  return new Uint8Array(out);
}
