'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { handleSubscribe, createMemoryStore } = require('../lib/clarity-core');
const confirm = require('../lib/confirm');

const env = { RESEND_API_KEY: 'k', MAIL_FROM: 'a@soulandreason.org', UNSUBSCRIBE_SECRET: 'x'.repeat(32) };
const NOW = Date.UTC(2026, 11, 24);
function setup(ok = true) {
  const store = createMemoryStore(); store.durable = true;
  const sent = [];
  const fetchImpl = async (url, o) => { sent.push(JSON.parse(o.body)); return { ok, status: ok ? 200 : 403 }; };
  const post = (email, ip = '1.1.1.1', lists = ['word']) => handleSubscribe({ method: 'POST', headers: { 'x-clarity-client': '1' }, body: { email, lists, consent: true }, ip }, { env, store, fetchImpl, now: () => NOW, log: () => {} });
  const click = (method, c, now = NOW) => confirm.handleConfirm({ method, query: { c } }, { env, store, now: () => now });
  const tokenIn = (m) => /\?c=([\w.-]+)/.exec(m.text)[1];
  return { store, sent, post, click, tokenIn };
}

test('nothing is saved until the button is pressed', async () => {
  const t = setup();
  const r = await t.post('a@example.com');
  assert.strictEqual(r.json.pending, true);
  assert.strictEqual((await t.store.subList('word')).length, 0);
  const token = t.tokenIn(t.sent[0]);
  assert.strictEqual((await t.click('GET', token)).status, 200);       // opening the link alone saves nothing
  assert.strictEqual((await t.store.subList('word')).length, 0);
  assert.strictEqual((await t.click('POST', token)).status, 200);
  assert.deepStrictEqual((await t.store.subList('word')).map((s) => s.email), ['a@example.com']);
});

test('altered and expired links are refused', async () => {
  const t = setup();
  await t.post('a@example.com');
  const token = t.tokenIn(t.sent[0]);
  assert.strictEqual((await t.click('POST', token.slice(0, -2) + 'zz')).status, 400);
  assert.strictEqual((await t.click('POST', token, NOW + 8 * 86400000)).status, 400);
  assert.strictEqual((await t.store.subList('word')).length, 0);
});

test('one address cannot be flooded', async () => {
  const t = setup();
  for (let i = 0; i < 6; i++) await t.post('v@example.com', '2.2.2.' + i);
  assert.strictEqual(t.sent.length, 3);
});

test('if the provider refuses, the page is told so (it then offers email instead)', async () => {
  const t = setup(false);
  const r = await t.post('a@example.com');
  assert.strictEqual(r.status, 503);
  assert.strictEqual(r.json.error.code, 'mail_failed');
});

test('the Netlify adapter reads a posted form, so the unsubscribe button works there', async () => {
  const { wrap } = await import('../netlify/functions/_adapter.mjs');
  let got;
  await wrap(async (req, res) => { got = req.body; res.end('ok'); })(new Request('https://x.test/api/unsubscribe', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'e=a%40b.com&t=abc' }), {});
  assert.deepStrictEqual(got, { e: 'a@b.com', t: 'abc' });
});
