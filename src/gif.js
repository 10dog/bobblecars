// Compact zero-dependency GIF89a encoder (6x6x6 RGB cube + 2x2 Bayer dither + LZW).

const PALETTE = new Uint8Array(256 * 3);
for (let r = 0, i = 0; r < 6; r++) {
  for (let g = 0; g < 6; g++) {
    for (let b = 0; b < 6; b++, i++) {
      PALETTE[i * 3] = r * 51;
      PALETTE[i * 3 + 1] = g * 51;
      PALETTE[i * 3 + 2] = b * 51;
    }
  }
}
for (let k = 0; k < 40; k++) {
  const v = Math.round(k * 255 / 39), i = 216 + k;
  PALETTE[i * 3] = PALETTE[i * 3 + 1] = PALETTE[i * 3 + 2] = v;
}

const BAYER = [-16, 16, 24, -8];

function quantize(rgba, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0, p = 0; y < h; y++) {
    const row = (y & 1) << 1;
    for (let x = 0; x < w; x++, p++) {
      const o = p << 2, d = BAYER[row | (x & 1)];
      let r = rgba[o] + d, g = rgba[o + 1] + d, b = rgba[o + 2] + d;
      r = r < 0 ? 0 : r > 255 ? 255 : r;
      g = g < 0 ? 0 : g > 255 ? 255 : g;
      b = b < 0 ? 0 : b > 255 ? 255 : b;
      const ri = (r * 5 + 127) / 255 | 0;
      const gi = (g * 5 + 127) / 255 | 0;
      const bi = (b * 5 + 127) / 255 | 0;
      out[p] = ri * 36 + gi * 6 + bi;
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
  const out = [];
  const u16 = n => { out.push(n & 255, (n >> 8) & 255); };
  // Header: GIF89a
  out.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
  // Logical Screen Descriptor (256-color Global Color Table)
  u16(w); u16(h);
  out.push(0xF7, 0x00, 0x00);
  for (let i = 0; i < PALETTE.length; i++) out.push(PALETTE[i]);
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
    lzwEncode(quantize(frame.rgba, w, h), out);
  }
  // Trailer
  out.push(0x3B);
  return new Uint8Array(out);
}
