'use strict';
const test = require('node:test');
const assert = require('node:assert');
const upstash = require('./mock-upstash');
const { handleAdmin } = require('../lib/admin');
const { handleUnsubscribe } = require('../lib/word');
const C = require('../lib/campaign');

const KEY = 'k'.repeat(40);
async function rig(people, provider = () => ({ ok: true, status: 200, json: async () => ({}) })) {
  const up = await upstash.start();
  const env = { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', ADMIN_KEY: KEY, RESEND_API_KEY: 'r', MAIL_FROM: 'a@b.org', UNSUBSCRIBE_SECRET: 'x'.repeat(32), WORD_SEND_BATCH: '2', WORD_SEND_PAUSE_MS: '0' };
  const run = C.makeRun(env, fetch);
  for (const [e, lists] of people) await run([['HSET', 'sr:subs', e, JSON.stringify({ lists })]]);
  const calls = [];
  const fetchImpl = async (url, init) => {
    if (!String(url).includes('resend.com')) return fetch(url, init);
    const msgs = JSON.parse(init.body); calls.push(msgs); return provider(msgs);
  };
  const api = (body, key = KEY) => handleAdmin({ method: 'POST', headers: { 'x-admin-key': key, 'x-clarity-client': '1' }, body, ip: '1.1.1.1' }, { env, fetchImpl, log: () => {}, sleep: async () => {} });
  return { up, env, run, calls, api, close: () => up.close(), sentTo: () => calls.flat().map((m) => m.to[0]).sort() };
}
const PEOPLE = [['a@x.com', ['carousel']], ['b@x.com', ['letter', 'word']], ['c@x.com', ['word']], ['d@x.com', ['carousel', 'letter']]];
const MSG = { action: 'mail_send', id: 'abcdef0123456789', subject: 'Hello', message: 'First <b>line</b>.\n\nSee https://www.soulandreason.org.', linkLabel: '', linkUrl: '' };

test('only the news and letter people get it, once, with words made safe and unsubscribe links', async () => {
  const t = await rig(PEOPLE);
  const r = await t.api(MSG);
  assert.strictEqual(r.json.status, 'sent', JSON.stringify(r.json));
  assert.deepStrictEqual(t.sentTo(), ['a@x.com', 'b@x.com', 'd@x.com']);
  const m = t.calls[0][0];
  assert.ok(m.html.includes('&lt;b&gt;line') && m.html.includes('href="https://www.soulandreason.org"') && /l=news/.test(m.headers['List-Unsubscribe']));
  await t.api(MSG);                                                   // pressed twice
  assert.strictEqual(t.sentTo().length, 3);
  assert.strictEqual((await t.api({ ...MSG, subject: 'Changed' })).status, 409);
  const s = await t.api({ action: 'mail_summary' });
  assert.strictEqual(s.json.audience, 3);
  assert.strictEqual(s.json.history[0].sent, 3);
  await t.close();
});

test('stopping news keeps The Word', async () => {
  const t = await rig(PEOPLE);
  await t.api(MSG);
  const link = new URL(/<(.+)>/.exec(t.calls.flat().find((m) => m.to[0] === 'b@x.com').headers['List-Unsubscribe'])[1]);
  const removed = [];
  const r = await handleUnsubscribe({ method: 'POST', query: Object.fromEntries(link.searchParams) }, { env: t.env, store: { subRemove: async (e, l) => removed.push(l) }, log: () => {} });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(removed, ['carousel', 'letter']);
  await t.close();
});

test('a limit reached part way can be continued without repeats', async () => {
  let fail = false;
  const t = await rig(PEOPLE, () => { if (fail) return { ok: false, status: 429, json: async () => ({ name: 'daily_quota_exceeded' }) }; fail = true; return { ok: true, status: 200, json: async () => ({}) }; });
  const r = await t.api(MSG);
  assert.strictEqual(r.json.stopped, 'quota');
  assert.strictEqual(r.json.remaining, 1);
  const first = t.calls[0].map((m) => m.to[0]);
  fail = false; t.calls.length = 0;
  const again = await t.api({ action: 'mail_continue', id: MSG.id });
  assert.strictEqual(again.json.status, 'sent', JSON.stringify(again.json));
  assert.ok(!t.sentTo().some((e) => first.includes(e)));
  await t.close();
});

test('needs the key, a subject, and an https link; a test goes to one address only', async () => {
  const t = await rig(PEOPLE);
  assert.strictEqual((await t.api(MSG, 'wrong')).status, 401);
  assert.strictEqual((await t.api({ ...MSG, subject: ' ' })).status, 400);
  assert.strictEqual((await t.api({ ...MSG, linkLabel: 'Go', linkUrl: 'javascript:alert(1)' })).status, 400);
  assert.strictEqual(t.calls.length, 0);
  await t.api({ ...MSG, action: 'mail_test', to: 'me@x.com' });
  assert.deepStrictEqual(t.sentTo(), ['me@x.com']);
  assert.strictEqual(t.calls[0][0].subject, '[Test] Hello');
  await t.close();
});

test('the Christmas email can carry the picture and, when asked, reach the daily-reading people too', async () => {
  const t = await rig(PEOPLE);
  const r = await t.api({ ...MSG, picture: 'christmas', everyone: '1' });
  assert.strictEqual(r.json.status, 'sent', JSON.stringify(r.json));
  assert.deepStrictEqual(t.sentTo(), ['a@x.com', 'b@x.com', 'c@x.com', 'd@x.com']);
  assert.ok(t.calls[0][0].html.includes('src="https://www.soulandreason.org/assets/img/christmas-2026.jpg"'));
  assert.strictEqual((await t.api({ ...MSG, id: 'abcdef0123456780', picture: 'nope' })).status, 400);
  await t.close();
});
