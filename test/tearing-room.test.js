'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const tr = require('../lib/tearing-room');
const upstash = require('./mock-upstash');

const KEY = crypto.randomBytes(32).toString('hex');
const H = { host: 'site.test', origin: 'https://site.test', 'x-forwarded-host': 'site.test', 'x-clarity-client': '1' };
const good = (o = {}) => ({ ageCategory: 'adult', consent: true, channel: 'text', email: 'Person@Example.com', name: 'Ada', description: 'I need to talk about grief.', idem: 'abcd1234-abcd-1234-abcd-123456789012', previous: 'no', ...o });
const noLog = () => {};
const post = (body, deps, ip = '1.2.3.4') => tr.handleTearingRoom({ method: 'POST', headers: H, body, ip }, { log: noLog, ...deps });
async function withStore(fn, extraEnv = {}) {
  const up = await upstash.start();
  const env = { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', TEARING_ROOM_KEY: KEY, TEARING_ROOM_OPEN: '1', CLARITY_HASH_SALT: 's', ...extraEnv };
  try { await fn(up, env); } finally { await up.close(); }
}

test('closed by default: GET says closed, POST is an honest 503 and nothing is stored', async () => {
  const g = await tr.handleTearingRoom({ method: 'GET', headers: H }, { env: {} });
  assert.strictEqual(g.json.open, false);
  const r = await post(good(), { env: {} });
  assert.strictEqual(r.status, 503); assert.strictEqual(r.json.error.code, 'not_open'); assert.match(r.json.error.message, /Nothing was sent/);
});
test('stays closed without an encryption key or without a durable store, even if OPEN=1', async () => {
  assert.strictEqual(tr.trConfig({ TEARING_ROOM_OPEN: '1', UPSTASH_REDIS_REST_URL: 'x', UPSTASH_REDIS_REST_TOKEN: 'y' }).open, false);
  assert.strictEqual(tr.trConfig({ TEARING_ROOM_OPEN: '1', TEARING_ROOM_KEY: KEY }).open, false);
  assert.strictEqual(tr.trConfig({ TEARING_ROOM_KEY: KEY, UPSTASH_REDIS_REST_URL: 'x', UPSTASH_REDIS_REST_TOKEN: 'y' }).open, false);
  assert.strictEqual(tr.parseKey('short'), null);
});
test('validation: consent, channel, email required; no age gate', () => {
  assert.strictEqual(tr.validate(good({ consent: false })).code, 'consent');
  assert.ok(tr.validate(good({ ageCategory: '' })).ok, 'age is not asked');
  assert.strictEqual(tr.validate(good({ channel: 'x' })).code, 'channel');
  assert.strictEqual(tr.validate(good({ email: 'nope' })).code, 'email');
  assert.ok(tr.validate(good({ ageCategory: 'minor' })).ok, 'an age value never blocks a request');
  assert.ok(tr.validate(good()).ok); assert.strictEqual(tr.validate(good()).rec.email, 'person@example.com');
});
test('stores encrypted: no plaintext in the store, decrypts with the key, has consent record, kept forever by default', async () => withStore(async (up, env) => {
  const r = await post(good(), { env });
  assert.strictEqual(r.status, 200); assert.match(r.json.ref, /^TR-[0-9A-F]{10}$/);
  const raw = up.kv.get(`tr:req:${r.json.ref}`);
  assert.ok(raw.startsWith('v1.')); assert.ok(!raw.includes('grief') && !raw.includes('example.com'));
  const p = tr.decrypt(raw, Buffer.from(KEY, 'hex'));
  assert.strictEqual(p.description, 'I need to talk about grief.'); assert.strictEqual(p.consent.version, tr.CONSENT_VERSION);
  assert.ok(up.calls.some((c) => c[0] === 'SET' && String(c[1]).startsWith('tr:req:') && !c.includes('EX')));
  assert.ok(!up.calls.some((c) => c[0] === 'EXPIRE' && c[1] === 'tr:queue'));
  assert.ok(![...up.lists.get('tr:queue')].join().includes('grief'));
  assert.throws(() => tr.decrypt(raw, crypto.randomBytes(32)));
}));
test('TEARING_ROOM_RETENTION_DAYS turns auto-delete back on', async () => withStore(async (up, env) => {
  const r = await post(good(), { env: { ...env, TEARING_ROOM_RETENTION_DAYS: '30' } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.json.retentionDays, 30);
  assert.ok(up.calls.some((c) => c[0] === 'SET' && String(c[1]).startsWith('tr:req:') && c.includes('EX') && c.includes(30 * 86400)));
}));
test('never logs request content', async () => withStore(async (up, env) => {
  const logs = []; await post(good({ description: 'SECRET-DISCLOSURE', name: 'SECRETNAME' }), { env, log: (e, f) => logs.push(JSON.stringify({ e, f })) });
  assert.ok(logs.length && !logs.join().match(/SECRET|example\.com/));
}));
test('duplicate submissions return the same reference and store once', async () => withStore(async (up, env) => {
  const a = await post(good(), { env }); const b = await post(good(), { env });
  assert.strictEqual(a.json.ref, b.json.ref); assert.strictEqual(b.json.duplicate, true); assert.strictEqual(up.lists.get('tr:queue').length, 1);
}));
test('rate limit: the 4th request in a minute is refused', async () => withStore(async (up, env) => {
  let last; for (let i = 0; i < 4; i++) last = await post(good({ idem: 'abcd1234-abcd-1234-abcd-12345678900' + i }), { env });
  assert.strictEqual(last.status, 429);
}));
test('store failure: honest 503 saying it was NOT received, and nothing silently kept', async () => withStore(async (up, env) => {
  up.state.fail = true; const r = await post(good(), { env });
  assert.strictEqual(r.status, 503); assert.match(r.json.error.message, /NOT been received/); assert.strictEqual(up.kv.size, 0);
}));
test('webhook gets a content-free message; webhook failure does not lose the request', async () => withStore(async (up, env) => {
  const sent = []; const real = fetch;
  const fetchImpl = async (u, o) => { if (String(u).startsWith('https://hook.test')) { sent.push(o.body); throw new Error('down'); } return real(u, o); };
  const r = await post(good({ description: 'PRIVATE' }), { env: { ...env, TEARING_ROOM_NOTIFY_WEBHOOK: 'https://hook.test/x' }, fetchImpl });
  assert.strictEqual(r.status, 200); assert.ok(sent.length === 1 && !/PRIVATE|example/.test(sent[0]) && /TR-/.test(sent[0])); assert.ok(up.kv.has(`tr:req:${r.json.ref}`));
}));
test('origin and client header are enforced; honeypot is silently accepted without storing', async () => withStore(async (up, env) => {
  const bad = await tr.handleTearingRoom({ method: 'POST', headers: { ...H, origin: 'https://evil.test' }, body: good(), ip: '9.9.9.9' }, { env, log: noLog });
  assert.strictEqual(bad.status, 403);
  const bot = await post(good({ website: 'http://spam' }), { env }); assert.strictEqual(bot.status, 200); assert.strictEqual(up.calls.length, 0);
}));
