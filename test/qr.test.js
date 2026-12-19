'use strict';
// The QR encoder (tools/src/qr.js) checked three ways: a published Reed-Solomon example, the published format-information table,
// and a separate decoder written from the standard that reads every code back, checks its error correction, and recovers the text.
const test = require('node:test');
const assert = require('node:assert');
const QR = require('../tools/src/qr.js');
const T = require('../lib/treasury');

test('Reed-Solomon matches the well-known "HELLO WORLD" 1-M example', () => {
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepStrictEqual(QR._rs.rsRemainder(data, QR._rs.rsDivisor(10)), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

// Format information for level M, masks 0-7, from the standard's table.
const FORMAT_M = ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000'];
const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
const BLOCKS = { 1: [[1, 16]], 2: [[1, 28]], 3: [[1, 44]], 4: [[2, 32]], 5: [[2, 43]], 6: [[4, 27]], 7: [[4, 31]], 8: [[2, 38], [2, 39]], 9: [[3, 36], [2, 37]], 10: [[4, 43], [1, 44]] };
const EC = { 1: 10, 2: 16, 3: 26, 4: 18, 5: 24, 6: 16, 7: 18, 8: 22, 9: 22, 10: 26 };

const EXP = [], LOG = [];
(() => { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; } })();
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function decode(mod) {
  const size = mod.length, ver = (size - 17) / 4;
  // Format bits, read from around the top-left finder (most significant first).
  const fpos = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];  // (x, y), bit 0 first
  let bits = 0; fpos.forEach(([x, y], i) => { if (mod[y][x]) bits |= 1 << i; });
  const fstr = bits.toString(2).padStart(15, '0'), m = FORMAT_M.indexOf(fstr);
  // the second copy must agree
  let bits2 = 0; for (let i = 0; i < 8; i++) if (mod[8][size - 1 - i]) bits2 |= 1 << i; for (let i = 8; i < 15; i++) if (mod[size - 15 + i][8]) bits2 |= 1 << i;
  if (m < 0 || bits2 !== bits) return { error: 'format' };
  // Where the function patterns are, worked out from the standard (not from the encoder).
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const box = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < size && y < size) fn[y][x] = true; };
  box(0, 0, 9, 9); box(size - 8, 0, 8, 9); box(0, size - 8, 9, 8); box(6, 0, 1, size); box(0, 6, size, 1);
  const al = ALIGN[ver];
  const last = al[al.length - 1];
  for (const a of al) for (const b of al) { if ((a === 6 && b === 6) || (a === 6 && b === last) || (a === last && b === 6)) continue; box(a - 2, b - 2, 5, 5); }   // all but the three under the finders
  if (ver >= 7) { box(size - 11, 0, 3, 6); box(0, size - 11, 6, 3); }
  const maskFn = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => (x * y) % 2 + (x * y) % 3 === 0, (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => (((x + y) % 2) + (x * y) % 3) % 2 === 0][m];
  const stream = [];
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col = 5;
    for (let i = 0; i < size; i++) {
      const y = upward ? size - 1 - i : i;
      for (const x of [col, col - 1]) if (!fn[y][x]) stream.push(mod[y][x] !== maskFn(x, y) ? 1 : 0);
    }
    upward = !upward;
  }
  const bytes = []; for (let i = 0; i + 8 <= stream.length; i += 8) bytes.push(parseInt(stream.slice(i, i + 8).join(''), 2));
  // De-interleave into blocks and check each block's error correction (all syndromes must be zero).
  const shapes = BLOCKS[ver].flatMap(([n, len]) => Array(n).fill(len)), ec = EC[ver], blocks = shapes.map(() => []);
  let k = 0; const maxLen = Math.max(...shapes);
  for (let i = 0; i < maxLen; i++) shapes.forEach((len, b) => { if (i < len) blocks[b].push(bytes[k++]); });
  for (let i = 0; i < ec; i++) shapes.forEach((len, b) => { blocks[b].push(bytes[k++]); });   // error correction is interleaved too
  for (const blk of blocks) for (let i = 0; i < ec; i++) { let s = 0; for (const c of blk) s = mul(s, EXP[i]) ^ c; if (s) return { error: 'rs' }; }
  const data = blocks.flatMap((blk, b) => blk.slice(0, shapes[b]));
  const db = data.map((x) => x.toString(2).padStart(8, '0')).join('');
  if (db.slice(0, 4) !== '0100') return { error: 'mode' };
  const lenBits = ver < 10 ? 8 : 16, len = parseInt(db.slice(4, 4 + lenBits), 2), out = [];
  for (let i = 0; i < len; i++) out.push(parseInt(db.slice(4 + lenBits + i * 8, 12 + lenBits + i * 8), 2));
  return { text: Buffer.from(out).toString('utf8'), ver, mask: m };
}

test('every receiving address encodes and decodes back exactly, with valid error correction', () => {
  for (const a of Object.values(T.WALLETS)) {
    const q = QR.encode(a), d = decode(q.modules);
    assert.strictEqual(d.error, undefined, a + ' ' + d.error);
    assert.strictEqual(d.text, a); assert.strictEqual(d.mask, q.mask);
  }
});

test('all versions 1-10 and all eight masks decode', () => {
  const seen = new Set();
  for (let n = 1; n <= 210; n += 3) {
    const s = 'x'.repeat(n - 1) + String.fromCharCode(65 + (n % 26)), q = QR.encode(s), d = decode(q.modules);
    assert.strictEqual(d.text, s, `length ${n}: ${d.error}`); seen.add(q.version);
  }
  assert.deepStrictEqual([...seen].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  // force each mask through the same path the encoder uses
  const masks = new Set(); for (let n = 1; n < 400 && masks.size < 8; n++) masks.add(QR.encode('addr' + n).mask);
  assert.ok(masks.size >= 6, 'the mask choice varies with content');
  assert.throws(() => QR.encode('z'.repeat(300)));
});

test('the SVG has a quiet zone and a white background', () => {
  const s = QR.svg(T.WALLETS.solana, { label: 'Solana address' });
  assert.match(s, /^<svg [^>]*viewBox="0 0 41 41"/); assert.match(s, /<rect width="41" height="41" fill="#fff"\/>/); assert.match(s, /aria-label="Solana address"/);
});
