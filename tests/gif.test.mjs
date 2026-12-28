import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeGif } from '../src/gif.js';

test('encodeGif produces a valid looping GIF89a stream', () => {
  const w = 16, h = 12;
  const f1 = new Uint8ClampedArray(w * h * 4);
  const f2 = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    f1[i * 4] = 54; f1[i * 4 + 1] = 97; f1[i * 4 + 2] = 46; f1[i * 4 + 3] = 255;
    f2[i * 4] = 235; f2[i * 4 + 1] = 237; f2[i * 4 + 2] = 233; f2[i * 4 + 3] = 255;
  }
  const bytes = encodeGif(w, h, [{ rgba: f1, delayCs: 6 }, { rgba: f2, delayCs: 6 }]);
  const header = String.fromCharCode(...bytes.slice(0, 6));
  assert.equal(header, 'GIF89a');
  assert.equal(bytes[6] | (bytes[7] << 8), w);
  assert.equal(bytes[8] | (bytes[9] << 8), h);
  assert.equal(bytes[bytes.length - 1], 0x3B);
  assert.ok(bytes.length > 800);
});
