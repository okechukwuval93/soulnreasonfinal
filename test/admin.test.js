'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const upstash = require('./mock-upstash');
const tr = require('../lib/tearing-room');
const { handleAdmin } = require('../lib/admin');

const KEY_HEX = crypto.randomBytes(32).toString('hex'), ADMIN = 'admin-key-for-tests-0123456789-abcdef';
const H = (k = ADMIN) => ({ 'x-clarity-client': '1', 'x-admin-key': k, host: 'x', origin: 'http://x' });
async function rig(over = {}) {
  const up = await upstash.start();
  const env = { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', TEARING_ROOM_KEY: KEY_HEX, ADMIN_KEY: ADMIN, CLARITY_HASH_SALT: 'x', ...over };
  const logs = [];
  const call = (body, h = H(), ip = '1.1.1.1') => handleAdmin({ method: 'POST', headers: h, body, ip }, { env, log: (e, f) => logs.push(JSON.stringify({ e, f })) });
  const key = Buffer.from(KEY_HEX, 'hex');
  const putRequest = (ref, rec) => { up.kv.set('tr:req:' + ref, tr.encrypt(rec, key)); up.lists.set('tr:queue', [`${ref}|2026-12-01T10:00:00.000Z|video`, ...(up.lists.get('tr:queue') || [])]); };
  return { up, env, call, logs, putRequest, key };
}

test('a short ADMIN_KEY is never accepted; no database means closed; never on GET', async () => {
  const r = await rig({ ADMIN_KEY: 'short' });
  const out = await r.call({ action: 'summary' }, H('short'));
  assert.strictEqual(out.status, 401); assert.match(out.json.error.message, /admin account/);
  assert.strictEqual((await handleAdmin({ method: 'POST', headers: H(), body: { action: 'summary' } }, { env: { ...r.env, UPSTASH_REDIS_REST_URL: '' } })).status, 503);
  assert.strictEqual((await handleAdmin({ method: 'GET', headers: H() }, { env: r.env })).status, 405);
  await r.up.close();
});

test('wrong key is refused, and ten wrong keys lock the address out', async () => {
  const r = await rig();
  assert.strictEqual((await r.call({ action: 'summary' }, H('nope'))).status, 401);
  for (let i = 0; i < 9; i++) await r.call({ action: 'summary' }, H('nope'));
  assert.strictEqual((await r.call({ action: 'summary' })).status, 429, 'even the right key waits out the lock');
  assert.strictEqual((await r.call({ action: 'summary' }, H(), '2.2.2.2')).status, 200, 'other addresses are unaffected');
  await r.up.close();
});

test('requires the site header and same origin', async () => {
  const r = await rig();
  assert.strictEqual((await r.call({ action: 'summary' }, { ...H(), 'x-clarity-client': '' })).status, 403);
  assert.strictEqual((await r.call({ action: 'summary' }, { ...H(), origin: 'https://evil.example' })).status, 403);
  await r.up.close();
});

test('requests: decrypted list, mark handled, counts, delete removes item and queue line', async () => {
  const r = await rig();
  r.putRequest('TR-AAAAAAAAAA', { name: 'Ada', email: 'ada@example.com', channel: 'video', description: 'I need to talk.' });
  r.putRequest('TR-BBBBBBBBBB', { name: 'Ben', email: 'ben@example.com', channel: 'chat', description: 'Hello' });
  let j = (await r.call({ action: 'list', kind: 'requests' })).json;
  assert.strictEqual(j.items.length, 2); assert.strictEqual(j.items[1].text, 'I need to talk.'); assert.strictEqual(j.items[1].email, 'ada@example.com');
  assert.strictEqual((await r.call({ action: 'summary' })).json.counts.requests, 2);
  assert.ok((await r.call({ action: 'handled', kind: 'requests', ref: 'TR-AAAAAAAAAA', on: true })).json.handled);
  assert.strictEqual((await r.call({ action: 'summary' })).json.counts.requests, 1);
  assert.strictEqual((await r.call({ action: 'delete', kind: 'requests', ref: 'TR-AAAAAAAAAA' })).status, 200);
  assert.ok(!r.up.kv.has('tr:req:TR-AAAAAAAAAA')); assert.strictEqual(r.up.lists.get('tr:queue').length, 1);
  assert.strictEqual((await r.call({ action: 'handled', kind: 'requests', ref: 'TR-AAAAAAAAAA', on: true })).status, 404);
  assert.strictEqual((await r.call({ action: 'delete', kind: 'requests', ref: '../etc' })).status, 400);
  assert.ok(!r.logs.join().match(/Ada|example\.com|need to talk|TR-/), 'logs carry no content or references');
  await r.up.close();
});

test('items deleted elsewhere drop out of the queue; a wrong encryption key shows as unreadable', async () => {
  const r = await rig();
  r.up.lists.set('tr:queue', ['TR-CCCCCCCCCC|2026-12-01T10:00:00.000Z|chat']);
  assert.strictEqual((await r.call({ action: 'list', kind: 'requests' })).json.items.length, 0);
  assert.strictEqual(r.up.lists.get('tr:queue').length, 0);
  r.up.kv.set('tr:req:TR-DDDDDDDDDD', tr.encrypt({ name: 'x' }, crypto.randomBytes(32))); r.up.lists.set('tr:queue', ['TR-DDDDDDDDDD|2026-12-01|chat']);
  assert.strictEqual((await r.call({ action: 'list', kind: 'requests' })).json.items[0].unreadable, true);
  await r.up.close();
});

test('testimonies carry a ready-to-publish entry that respects how the sender wants to be named', async () => {
  const r = await rig();
  r.up.kv.set('tm:item:TM-AAAAAAAAAA', tr.encrypt({ name: 'Grace Okoro', showAs: 'first', email: 'g@example.com', story: 'God kept me through it all.' }, r.key));
  r.up.lists.set('tm:queue', ['TM-AAAAAAAAAA|2026-12-02T10:00:00.000Z']);
  const it = (await r.call({ action: 'list', kind: 'testimonies' })).json.items[0];
  assert.deepStrictEqual(it.publish, { name: 'Grace', country: '', issue: '', story: 'God kept me through it all.' });
  assert.ok(!JSON.stringify(it.publish).includes('example.com'), 'the private email never goes into the publish entry');
  await r.up.close();
});

test('encrypted sections need TEARING_ROOM_KEY; the rest still work', async () => {
  const r = await rig({ TEARING_ROOM_KEY: '' });
  assert.strictEqual((await r.call({ action: 'list', kind: 'requests' })).json.error.code, 'no_key');
  r.up.hashes.set('sr:subs', new Map([['a@b.co', JSON.stringify({ lists: ['letter'], t: '2026-12-01T00:00:00Z' })]]));
  assert.deepStrictEqual((await r.call({ action: 'list', kind: 'subscribers' })).json.items, [{ email: 'a@b.co', lists: ['letter'], at: '2026-12-01T00:00:00Z' }]);
  await r.up.close();
});

test('subscribers can be removed; members show email and join date only; feedback lists newest first', async () => {
  const r = await rig();
  r.up.hashes.set('sr:subs', new Map([['a@b.co', JSON.stringify({ lists: ['letter'] })]]));
  await r.call({ action: 'delete', kind: 'subscribers', ref: 'a@b.co' });
  assert.strictEqual(r.up.hashes.get('sr:subs').size, 0);
  for (let i = 0; i < 5; i++) r.up.kv.set('sr:m:' + i, JSON.stringify({ email: `m${i}@b.co`, created: 1796000000000, data: { space: 'private reflection' } }));
  r.up.kv.set('cd:other', 'x');
  let all = [], cursor = 0;
  do { const j = (await r.call({ action: 'list', kind: 'members', cursor })).json; all = all.concat(j.items); cursor = j.next; } while (cursor);
  assert.strictEqual(all.length, 5);
  assert.ok(!JSON.stringify(all).includes('private reflection'), 'a member\'s own data never leaves the server');
  r.up.lists.set('cd:feedback', [JSON.stringify({ t: '2026-12-02', rating: 'down', topic: 'grief', comment: 'too short' }), JSON.stringify({ t: '2026-12-01', rating: 'up' })]);
  const fb = (await r.call({ action: 'list', kind: 'feedback' })).json.items;
  assert.strictEqual(fb[0].text, 'too short'); assert.strictEqual(fb[1].rating, 'up');
  await r.up.close();
});
