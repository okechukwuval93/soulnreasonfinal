'use strict';
const test = require('node:test'), assert = require('node:assert');
const crypto = require('crypto');
const upstash = require('./mock-upstash');
const { handleTestimony, validate } = require('../lib/testimony');
const { decrypt } = require('../lib/tearing-room');

async function rig(over = {}) {
  const up = await upstash.start(); const key = crypto.randomBytes(32).toString('hex');
  const env = Object.assign({ UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', TEARING_ROOM_KEY: key, TESTIMONY_OPEN: '1', CLARITY_HASH_SALT: 'x' }, over);
  const deps = { env, now: () => 1_700_000_000_000, log: () => {} };
  const H = { 'x-clarity-client': '1', origin: 'https://soulandreason.vercel.app', host: 'soulandreason.vercel.app' };
  const post = (body, ip = '1.1.1.1') => handleTestimony({ method: 'POST', headers: H, body, ip }, deps);
  return { up, env, key, deps, post };
}
let n = 0; const good = (o = {}) => ({ story: 'I came carrying a lot, and I was listened to. Things are lighter now.', consent: true, idem: 'idem-' + crypto.randomBytes(8).toString('hex') + (n++), showAs: 'first', name: 'Ada Obi', country: 'Nigeria', issue: 'grief', email: 'ada@example.com', ...o });

test('validation: consent and a real testimony are required; everything else optional', () => {
  assert.strictEqual(validate(good({ consent: false })).code, 'consent');
  assert.strictEqual(validate(good({ story: 'too short' })).code, 'story');
  assert.strictEqual(validate(good({ email: 'nope' })).code, 'email');
  assert.ok(validate(good({ name: '', country: '', issue: '', email: '' })).ok);
  assert.strictEqual(validate(good({ showAs: 'weird' })).rec.showAs, 'anonymous', 'unknown name choice falls back to anonymous');
});
test('closed by default: honest, nothing stored', async () => {
  const r = await rig({ TESTIMONY_OPEN: '' }); const g = await handleTestimony({ method: 'GET', headers: {} }, r.deps); assert.strictEqual(g.json.open, false);
  const x = await r.post(good()); assert.strictEqual(x.status, 503); assert.match(x.json.error.message, /nothing was sent/i); assert.strictEqual(r.up.kv.size, 0); await r.up.close();
});
test('stored encrypted, in a review queue, and reported as NOT published', async () => {
  const r = await rig(); const x = await r.post(good()); assert.strictEqual(x.status, 200); assert.match(x.json.ref, /^TM-[0-9A-F]{10}$/); assert.strictEqual(x.json.published, false);
  const dump = JSON.stringify([...r.up.kv.entries(), ...r.up.lists.entries()]); assert.ok(!/listened to|Ada|Nigeria|example\.com/.test(dump), 'no plaintext in the store');
  const p = decrypt(r.up.kv.get(`tm:item:${x.json.ref}`), Buffer.from(r.key, 'hex')); assert.strictEqual(p.country, 'Nigeria'); assert.strictEqual(p.showAs, 'first');
  assert.ok(r.up.lists.get('tm:queue')[0].startsWith(x.json.ref)); await r.up.close();
});
test('the same submission sent twice is stored once', async () => {
  const r = await rig(); const b = good(); const a = await r.post(b), c = await r.post(b); assert.strictEqual(a.json.ref, c.json.ref); assert.strictEqual(r.up.lists.get('tm:queue').length, 1); await r.up.close();
});
test('store failure: says NOT received', async () => {
  const r = await rig(); r.up.state.fail = true; const x = await r.post(good()); assert.strictEqual(x.status, 503); assert.match(x.json.error.message, /NOT received/); r.up.state.fail = false; await r.up.close();
});
test('rate limited per visitor; honeypot and cross-origin refused', async () => {
  const r = await rig(); const codes = []; for (let i = 0; i < 5; i++) codes.push((await r.post(good())).status); assert.deepStrictEqual(codes, [200, 200, 200, 429, 429]);
  const before = r.up.lists.get('tm:queue').length; await r.post(good({ website: 'spam' }), '9.9.9.9'); assert.strictEqual(r.up.lists.get('tm:queue').length, before);
  const bad = await handleTestimony({ method: 'POST', headers: { 'x-clarity-client': '1', origin: 'https://evil.example', host: 'soulandreason.vercel.app' }, body: good(), ip: '8.8.8.8' }, r.deps); assert.strictEqual(bad.status, 403); await r.up.close();
});
test('webhook carries no testimony content', async () => {
  const calls = []; const r = await rig({ TEARING_ROOM_NOTIFY_WEBHOOK: 'https://hooks.example/x' }); r.deps.fetchImpl = (u, o) => (String(u).startsWith('https://hooks.example') ? (calls.push(o.body), Promise.resolve({ ok: true })) : fetch(u, o));
  await r.post(good()); assert.strictEqual(calls.length, 1); assert.ok(!/listened|Ada|grief/.test(calls[0])); await r.up.close();
});
