// Writes public/assets/desk-vectors.json: the "meaning numbers" for everything in desk-index.json.
// Run by tools/build_site.py. Does nothing when the index has not changed.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), assets = path.join(root, 'public', 'assets'), dir = path.join(assets, 'meaning') + path.sep;
const M = require(path.join(root, 'lib', 'meaning.js'));
const raw = fs.readFileSync(path.join(assets, 'desk-index.json'));
const out = path.join(assets, 'desk-vectors.json');
const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
(async () => {
  const daily = require(path.join(root, 'lib', 'daily.js')), wordOut = path.join(root, 'lib', 'word-vectors.json'), stamp = daily.stamp();
  const have = (f, k, v) => { try { return JSON.parse(fs.readFileSync(f, 'utf8'))[k] === v; } catch (_) { return false; } };
  const needDesk = !have(out, 'index', hash), needWord = !have(wordOut, 'stamp', stamp);
  if (!needDesk && !needWord) return;
  const ort = require(dir + 'ort.wasm.min.js');
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = require('url').pathToFileURL(dir).href;
  const session = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(dir + 'model.onnx')));
  const embed = M.embedder(ort, session, fs.readFileSync(dir + 'vocab.txt', 'utf8'));
  if (needWord) {
    const days = [];
    for (const d of daily.DAYS) days.push(await embed(daily.meaningText(d.r)));
    fs.writeFileSync(wordOut, JSON.stringify({ stamp, days }));
    console.log('daily reading vectors written: ' + days.length);
  }
  if (!needDesk) return;
  const j = JSON.parse(raw), result = { index: hash };
  for (const [name, text] of [['docs', (d) => d.t + '. ' + d.x], ['scriptures', (d) => d.x], ['paths', (d) => d.title + '. ' + d.x]]) {
    result[name] = [];
    for (const d of j[name]) result[name].push(await embed(text(d)));
  }
  fs.writeFileSync(out, JSON.stringify(result));
  console.log('meaning vectors written: ' + (result.docs.length + result.scriptures.length + result.paths.length));
})().catch((e) => { console.error(e); process.exit(1); });
