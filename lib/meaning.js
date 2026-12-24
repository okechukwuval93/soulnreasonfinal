/* Search by meaning: turns text into a list of 384 numbers with a small language model, so that passages
   about the same thing sit close together. Shared by the browser, the server and tools/build_vectors.js.
   The model (public/assets/meaning) runs where the text already is: the visitor's words never leave their device. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SRMeaning = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SIZE = 384, MAX = 256, CLOSE = 0.30; // below CLOSE a passage is treated as unrelated

  // The model's own way of cutting text into pieces (BERT, lower case).
  function tokenizer(vocabText) {
    var id = new Map();
    vocabText.split('\n').forEach(function (t, i) { id.set(t, i); });
    var PUNCT = /([!-\/:-@\[-`{-~]|\p{P})/gu;
    return function (text) {
      var words = String(text).replace(/[\u0000\ufffd]|(?![\t\n\r])\p{C}/gu, '')
        .replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, ' $& ')
        .toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '')
        .replace(PUNCT, ' $1 ').split(/\s+/).filter(Boolean);
      var out = [id.get('[CLS]')];
      for (var w = 0; w < words.length && out.length < MAX - 1; w++) {
        var word = words[w], start = 0, parts = [];
        if (word.length > 100) { out.push(id.get('[UNK]')); continue; }
        while (start < word.length) {
          var end = word.length, found;
          for (; end > start; end--) { found = id.get((start ? '##' : '') + word.slice(start, end)); if (found !== undefined) break; }
          if (found === undefined) { parts = [id.get('[UNK]')]; break; }
          parts.push(found); start = end;
        }
        out = out.concat(parts);
      }
      out = out.slice(0, MAX - 1); out.push(id.get('[SEP]'));
      return out;
    };
  }

  // session: an onnxruntime session of the model. Returns the packed numbers for one text.
  function embedder(ort, session, vocabText) {
    var tokens = tokenizer(vocabText);
    return function (text) {
      var ids = tokens(text), n = ids.length, dims = [1, n];
      var feed = { input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), dims), attention_mask: new ort.Tensor('int64', new BigInt64Array(n).fill(1n), dims), token_type_ids: new ort.Tensor('int64', new BigInt64Array(n), dims) };
      return session.run(feed).then(function (res) {
        var h = res[session.outputNames[0]].data, v = new Float32Array(SIZE);
        for (var t = 0; t < n; t++) for (var k = 0; k < SIZE; k++) v[k] += h[t * SIZE + k];
        return pack(v);
      });
    };
  }
  // 384 small whole numbers, as text. Only the direction matters, so each list is scaled to use the full range.
  function pack(v) {
    var max = 0, i, s = '';
    for (i = 0; i < SIZE; i++) max = Math.max(max, Math.abs(v[i]));
    for (i = 0; i < SIZE; i++) s += String.fromCharCode((Math.round(v[i] / (max || 1) * 127) + 256) % 256);
    return btoa(s);
  }
  function valid(s) { return typeof s === 'string' && s.length === 512 && /^[A-Za-z0-9+\/]+$/.test(s); }
  function unpack(s) {
    var b = atob(s), v = new Float32Array(SIZE), sum = 0, i;
    for (i = 0; i < SIZE; i++) { v[i] = (b.charCodeAt(i) << 24) >> 24; sum += v[i] * v[i]; }
    var len = Math.sqrt(sum) || 1;
    for (i = 0; i < SIZE; i++) v[i] /= len;
    return v;
  }
  function near(a, b) { var s = 0; for (var i = 0; i < SIZE; i++) s += a[i] * b[i]; return s; }

  // Browser only: fetch the model once, keep it on the device, and return the embedder.
  var ready = null;
  function load(base, onProgress) {
    if (ready) return ready;
    var FILES = ['model.onnx', 'ort-wasm-simd-threaded.wasm', 'vocab.txt'], done = 0;
    function get(name) {
      var url = base + name;
      var net = function (cache) {
        return fetch(url).then(function (r) {
          if (!r.ok) throw new Error('download ' + r.status);
          if (cache) return cache.put(url, r.clone()).catch(function () {}).then(function () { return r; });
          return r;
        });
      };
      var from = self.caches ? caches.open('sr-meaning-1').then(function (c) { return c.match(url).then(function (hit) { return hit || net(c); }); }).catch(function () { return net(null); }) : net(null);
      return from.then(function (r) { return r.arrayBuffer(); }).then(function (b) { done++; if (onProgress) onProgress(done, FILES.length); return b; });
    }
    function runtime() {
      if (self.ort) return Promise.resolve(self.ort);
      return new Promise(function (ok, no) {
        var s = document.createElement('script'); s.src = base + 'ort.wasm.min.js';
        s.onload = function () { ok(self.ort); }; s.onerror = function () { s.remove(); no(new Error('runtime')); };
        document.head.appendChild(s);
      });
    }
    ready = Promise.all([runtime()].concat(FILES.map(get))).then(function (r) {
      var ort = r[0];
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = new URL(base, document.baseURI).href;
      ort.env.wasm.wasmBinary = r[2];
      return ort.InferenceSession.create(new Uint8Array(r[1])).then(function (session) { return embedder(ort, session, new TextDecoder().decode(r[3])); });
    }).catch(function (e) { ready = null; throw e; });
    return ready;
  }
  return { SIZE: SIZE, CLOSE: CLOSE, tokenizer: tokenizer, embedder: embedder, pack: pack, unpack: unpack, valid: valid, near: near, load: load };
});
