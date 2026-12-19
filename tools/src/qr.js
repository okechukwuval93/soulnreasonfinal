/* A small QR code encoder (byte mode, error correction level M, versions 1 to 10), enough for any wallet address.
   No outside library: the receiving address goes into the code exactly as written, and nothing leaves the page.
   Checked by test/qr.test.js, which decodes the result independently and checks the Reed-Solomon codes. */
(function (root) {
  'use strict';
  // [total codewords, EC codewords per block, blocks] for level M
  var M = [null, [26, 10, 1], [44, 16, 1], [70, 26, 1], [100, 18, 2], [134, 24, 2], [172, 16, 4], [196, 18, 4], [242, 22, 4], [292, 22, 5], [346, 26, 5]];
  var ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  function gfMul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; }
  function rsDivisor(degree) {
    var r = []; for (var i = 0; i < degree - 1; i++) r.push(0); r.push(1);
    var root = 1;
    for (var k = 0; k < degree; k++) {
      for (var j = 0; j < r.length; j++) { r[j] = gfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
      root = gfMul(root, 2);
    }
    return r;
  }
  function rsRemainder(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= gfMul(c, f); }); });
    return r;
  }
  function utf8(s) { var out = [], e = unescape(encodeURIComponent(s)); for (var i = 0; i < e.length; i++) out.push(e.charCodeAt(i)); return out; }

  function dataCodewords(bytes, ver) {
    var p = M[ver], cap = p[0] - p[1] * p[2], bits = [];
    var put = function (v, n) { for (var i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    var out = []; for (var i = 0; i < bits.length; i += 8) { var v = 0; for (var j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; out.push(v); }
    for (var pad = 0xEC; out.length < cap; pad ^= 0xEC ^ 0x11) out.push(pad);
    return out;
  }
  function interleave(data, ver) {
    var p = M[ver], raw = p[0], ecLen = p[1], nb = p[2], nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(ecLen), blocks = [], k = 0;
    for (var i = 0; i < nb; i++) {
      var dat = data.slice(k, k + shortLen - ecLen + (i < nShort ? 0 : 1)); k += dat.length;
      var ecc = rsRemainder(dat, div); if (i < nShort) dat.push(0); blocks.push(dat.concat(ecc));
    }
    var out = [];
    for (var c = 0; c < blocks[0].length; c++) for (var b = 0; b < blocks.length; b++) if (c !== shortLen - ecLen || b >= nShort) out.push(blocks[b][c]);
    return out;
  }
  function mask(m, x, y) {
    switch (m) {
      case 0: return (x + y) % 2 === 0; case 1: return y % 2 === 0; case 2: return x % 3 === 0; case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; case 5: return x * y % 2 + x * y % 3 === 0;
      case 6: return (x * y % 2 + x * y % 3) % 2 === 0; default: return ((x + y) % 2 + x * y % 3) % 2 === 0;
    }
  }
  function build(ver, codewords, m) {
    var size = ver * 4 + 17, mod = [], fn = [];
    for (var y = 0; y < size; y++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    var set = function (x, y, d) { mod[y][x] = !!d; fn[y][x] = true; };
    for (var i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var xx = c[0] + dx, yy = c[1] + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (xx >= 0 && xx < size && yy >= 0 && yy < size) set(xx, yy, d !== 2 && d !== 4);
      }
    });
    var al = ALIGN[ver], n = al.length;
    for (var a = 0; a < n; a++) for (var b = 0; b < n; b++) {
      if ((a === 0 && b === 0) || (a === 0 && b === n - 1) || (a === n - 1 && b === 0)) continue;
      for (var dy2 = -2; dy2 <= 2; dy2++) for (var dx2 = -2; dx2 <= 2; dx2++) set(al[a] + dx2, al[b] + dy2, Math.max(Math.abs(dx2), Math.abs(dy2)) !== 1);
    }
    format(set, size, m);   // reserves the format areas (real bits written again below)
    if (ver >= 7) {
      var rem = ver; for (var r = 0; r < 12; r++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      var vb = ver << 12 | rem;
      for (var q = 0; q < 18; q++) { var bit = (vb >>> q) & 1, aa = size - 11 + q % 3, bb = Math.floor(q / 3); set(aa, bb, bit); set(bb, aa, bit); }
    }
    var idx = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var v = 0; v < size; v++) for (var j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, yy2 = up ? size - 1 - v : v;
        if (!fn[yy2][x] && idx < codewords.length * 8) { mod[yy2][x] = ((codewords[idx >>> 3] >>> (7 - (idx & 7))) & 1) === 1; idx++; }
      }
    }
    for (var y3 = 0; y3 < size; y3++) for (var x3 = 0; x3 < size; x3++) if (!fn[y3][x3] && mask(m, x3, y3)) mod[y3][x3] = !mod[y3][x3];
    format(set, size, m);
    return mod;
  }
  function format(set, size, m) {
    var data = 0 << 3 | m, rem = data;                          // level M is 00
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    var bits = (data << 10 | rem) ^ 0x5412, g = function (k) { return (bits >>> k) & 1; };
    for (var a = 0; a <= 5; a++) set(8, a, g(a));
    set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8));
    for (var b = 9; b < 15; b++) set(14 - b, 8, g(b));
    for (var c = 0; c < 8; c++) set(size - 1 - c, 8, g(c));
    for (var d = 8; d < 15; d++) set(8, size - 15 + d, g(d));
    set(8, size - 8, 1);
  }
  function penalty(mod) {
    var n = mod.length, p = 0, dark = 0, x, y;
    for (y = 0; y < n; y++) for (var pass = 0; pass < 2; pass++) {
      var run = 1;
      for (x = 1; x <= n; x++) {
        var same = x < n && (pass ? mod[x][y] === mod[x - 1][y] : mod[y][x] === mod[y][x - 1]);
        if (same) run++; else { if (run >= 5) p += run - 2; run = 1; }
      }
    }
    for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { var c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3; }
    var pat = [true, false, true, true, true, false, true];
    for (y = 0; y < n; y++) for (x = 0; x + 7 <= n; x++) {
      var h = true, v = true;
      for (var k = 0; k < 7; k++) { if (mod[y][x + k] !== pat[k]) h = false; if (mod[x + k][y] !== pat[k]) v = false; }
      var lite = function (get) { for (var q = 1; q <= 4; q++) if (get(q)) return false; return true; };
      if (h && (lite(function (q) { return x - q >= 0 && mod[y][x - q]; }) || lite(function (q) { return x + 6 + q < n && mod[y][x + 6 + q]; }))) p += 40;
      if (v && (lite(function (q) { return x - q >= 0 && mod[x - q][y]; }) || lite(function (q) { return x + 6 + q < n && mod[x + 6 + q][y]; }))) p += 40;
    }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (mod[y][x]) dark++;
    p += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    return p;
  }
  function encode(text) {
    var bytes = utf8(String(text)), ver = 1;
    while (ver <= 10 && bytes.length + (ver < 10 ? 2 : 3) > M[ver][0] - M[ver][1] * M[ver][2]) ver++;
    if (ver > 10) throw new Error('too long for this encoder');
    var cw = interleave(dataCodewords(bytes, ver), ver), best = null, bestP = Infinity, bestM = 0;
    for (var m = 0; m < 8; m++) { var t = build(ver, cw, m), p = penalty(t); if (p < bestP) { best = t; bestP = p; bestM = m; } }
    return { version: ver, mask: bestM, size: best.length, modules: best };
  }
  function svg(text, opts) {
    opts = opts || {};
    var q = encode(text), b = 4, n = q.size + b * 2, d = '';
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) if (q.modules[y][x]) d += 'M' + (x + b) + ',' + (y + b) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges" role="img" aria-label="' + (opts.label || 'QR code').replace(/"/g, '&quot;') + '">' +
      '<rect width="' + n + '" height="' + n + '" fill="#fff"/><path d="' + d + '" fill="' + (opts.color || '#0B132B') + '"/></svg>';
  }
  var api = { encode: encode, svg: svg, _codewords: function (t, v) { return interleave(dataCodewords(utf8(t), v), v); }, _rs: { rsDivisor: rsDivisor, rsRemainder: rsRemainder, gfMul: gfMul }, _M: M };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SRQR = api;
})(this);
