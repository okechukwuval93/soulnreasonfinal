'use strict';
// Happy New Year 2027: dated announcement + one-time email. Real handlers, a stand-in Upstash and a stand-in Resend.
const test = require('node:test');
const assert = require('node:assert');
const upstash = require('./mock-upstash');
const C = require('../lib/campaign');
const word = require('../lib/word');
const { handleAdmin } = require('../lib/admin');
const sendDaily = require('../api/send-daily');

const NY = C.NY2027;
const START = Date.parse('2027-01-01T00:00:00+01:00'), END = Date.parse('2028-01-01T00:00:00+01:00');
const ENV = { RESEND_API_KEY: 're_test', MAIL_FROM: 'Soul and Reason <hello@example.test>', UNSUBSCRIBE_SECRET: 'u'.repeat(32), CRON_SECRET: 'cron-secret', SITE_URL: 'https://site.test', CAMPAIGN_PAUSE_MS: '0' };
const CRON = { authorization: 'Bearer cron-secret' };

function resend(opts = {}) {
  const r = { calls: [], delivered: [], fail: opts.fail || (() => null) };
  r.fetch = async (url, init) => {
    url = String(url);
    if (!url.startsWith('https://api.resend.com')) throw new Error('unexpected ' + url);
    const msgs = JSON.parse(init.body); r.calls.push({ key: init.headers['idempotency-key'], msgs });
    const f = r.fail(msgs, r.calls.length);
    if (f) return { ok: false, status: f.status, json: async () => ({ name: f.name || 'error' }) };
    msgs.forEach((m) => r.delivered.push(m.to[0]));
    return { ok: true, status: 200, json: async () => ({ data: msgs.map(() => ({ id: 'x' })) }) };
  };
  return r;
}
async function rig(emails) {
  const up = await upstash.start();
  const env = { ...ENV, UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', CLARITY_HASH_SALT: 's' };
  const run = C.makeRun(env, fetch);
  const now = new Date().toISOString();
  for (const [e, lists] of emails) await run([['HSET', 'sr:subs', e, JSON.stringify({ lists, t: now, u: now })]]);
  return { up, env, run, close: () => up.close() };
}
const cron = (r, rs, now, extra = {}) => C.handleCron({ method: 'GET', headers: CRON }, { env: r.env, run: r.run, fetchImpl: rs.fetch, now: () => now, sleep: async () => {}, ...extra });

test('the dates: 1 January 2027 00:00 Lagos is 31 December 2026 23:00 UTC; on show through 2027 only', () => {
  assert.strictEqual(NY.start, START); assert.strictEqual(new Date(NY.start).toISOString(), '2026-12-31T23:00:00.000Z');
  assert.strictEqual(NY.end, END);
  assert.strictEqual(C.phase(NY, START - 1), 'before');
  assert.strictEqual(C.phase(NY, START), 'live');
  assert.strictEqual(C.phase(NY, Date.parse('2027-07-01T12:00:00Z')), 'live');
  assert.strictEqual(C.phase(NY, Date.parse('2027-12-31T23:59:59+01:00')), 'live');
  assert.strictEqual(C.phase(NY, END), 'after');
  assert.ok(require('../vercel.json').crons.some((c) => c.path === '/api/send-daily' && c.schedule === '0 23 31 12 *'), 'the midnight-in-Lagos cron is scheduled');
});

test('the public status is decided by the server clock; nothing about it before the start; caching never crosses midnight', () => {
  const at = (t, q = {}, env = { VERCEL_ENV: 'production' }) => C.handlePublic({ method: 'GET', query: { campaign: 'status', ...q } }, { env, now: () => t });
  const before = at(START - 5000);
  assert.deepStrictEqual(before.json, { ok: true, live: false }); assert.match(before.headers['cache-control'], /s-maxage=5\b/);
  const pre = at(START - 3 * 86400000); assert.match(pre.headers['cache-control'], /s-maxage=300\b/);
  const live = at(START);
  assert.strictEqual(live.json.live, true); assert.strictEqual(live.json.campaign.id, 'ny2027'); assert.match(live.json.campaign.image, /campaign=image/);
  assert.match(at(END - 10000).headers['cache-control'], /s-maxage=10\b/);
  assert.deepStrictEqual(at(END).json, { ok: true, live: false });
  // A visitor's clock or time zone is not an input at all; and on production a ?clock= is ignored.
  assert.strictEqual(at(START - 60000, { clock: '2027-06-01T00:00:00Z' }).json.live, false);
  // Off production (preview / local), the simulated clock works and is never cached.
  const sim = at(START - 60000, { clock: '2027-01-01T00:00:00+01:00' }, { VERCEL_ENV: 'preview' });
  assert.strictEqual(sim.json.live, true); assert.strictEqual(sim.headers['cache-control'], 'no-store'); assert.ok(sim.json.simulated);
  assert.strictEqual(at(START - 60000, {}, { CAMPAIGN_CLOCK: '2027-03-01T10:00:00Z' }).json.live, true);
  assert.strictEqual(at(START - 60000, { clock: 'nonsense' }, {}).json.live, false);
});

test('the flyer is not served before the start, and is the exact supplied file afterwards', () => {
  const img = (t, f) => C.handlePublic({ method: 'GET', query: { campaign: 'image', f } }, { env: { VERCEL_ENV: 'production' }, now: () => t });
  assert.strictEqual(img(START - 1, 'webp').status, 404); assert.strictEqual(img(START - 1, 'jpg').status, 404);
  const w = img(START, 'webp'); assert.strictEqual(w.status, 200); assert.strictEqual(w.headers['content-type'], 'image/webp');
  assert.ok(w.body.equals(require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'campaign', 'ny2027.webp'))));
  assert.strictEqual(img(START, 'jpg').headers['content-type'], 'image/jpeg');
  assert.strictEqual(img(END + 86400000, 'jpg').status, 200, 'kept after the end, so old emails still show it');
});

test('the email: artwork, message, site link, working unsubscribe-from-all link, plain text', () => {
  const r = C.renderEmail(NY, { site: 'https://site.test', unsubUrl: 'https://site.test/api/unsubscribe?e=a&t=b&l=all' });
  assert.match(r.html, /<img src="https:\/\/site\.test\/api\/send-daily\?campaign=image&amp;id=ny2027&amp;f=jpg"/);
  assert.match(r.html, /Grace and peace be multiplied unto you through the knowledge of God, and of Jesus our Lord\./);
  assert.match(r.html, /href="https:\/\/site\.test\/"/); assert.match(r.html, /Unsubscribe from all emails/);
  assert.match(r.text, /Unsubscribe from all emails: https:\/\/site\.test\/api\/unsubscribe/);
  assert.ok(!/tax|donat/i.test(r.text));
});

test('nothing is sent before the start; at the start everyone on The Letter list gets exactly one email, nobody else', async () => {
  const r = await rig([['a@example.test', ['word']], ['b@example.test', ['carousel', 'letter']], ['c@example.test', ['letter']], ['d@example.test', ['carousel', 'letter', 'word']], ['bad-address', ['letter']], ['gone@example.test', []]]);
  const rs = resend();
  const early = await cron(r, rs, START - 1000);
  assert.strictEqual(early.json.skipped, true); assert.strictEqual(rs.calls.length, 0);
  const first = await cron(r, rs, START + 60000);
  assert.strictEqual(first.json.status, 'completed'); assert.strictEqual(first.json.sent, 3);
  assert.deepStrictEqual(rs.delivered.sort(), ['b@example.test', 'c@example.test', 'd@example.test'], 'Word-only subscribers are not sent a greeting they did not sign up for');
  const m = rs.calls[0].msgs[0];
  assert.strictEqual(m.subject, NY.subject); assert.match(m.headers['List-Unsubscribe'], /l=all/); assert.strictEqual(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.ok(rs.calls[0].key.startsWith('ny2027-'));
  // Repeated, as Vercel may deliver a cron twice, and by the daily follow-up: nobody gets a second one.
  const again = await cron(r, rs, START + 120000);
  const daily = await cron(r, rs, START + 5 * 3600000, { trigger: 'daily' });
  assert.strictEqual(again.json.sent, 0); assert.strictEqual(daily.json.sent, 0); assert.strictEqual(rs.delivered.length, 3);
  // Someone who signs up later in the week gets it on the next run; nobody else does.
  await r.run([['HSET', 'sr:subs', 'late@example.test', JSON.stringify({ lists: ['letter'] })]]);
  await cron(r, rs, START + 86400000, { trigger: 'daily' });
  assert.deepStrictEqual(rs.delivered.slice(3), ['late@example.test']);
  const [log] = await r.run([['LRANGE', 'cp:ny2027:log', 0, -1]]); assert.ok(log.length >= 4);
  await r.close();
});

test('a run in progress blocks a second one (no overlap); the cron needs the secret', async () => {
  const r = await rig([['a@example.test', ['letter']]]);
  const rs = resend();
  await r.run([['SET', 'cp:ny2027:lock', 'other', 'EX', 120]]);
  const busy = await cron(r, rs, START + 1000);
  assert.strictEqual(busy.json.code, 'busy'); assert.strictEqual(rs.calls.length, 0);
  await r.run([['DEL', 'cp:ny2027:lock']]);
  const bad = await C.handleCron({ method: 'GET', headers: { authorization: 'Bearer nope' } }, { env: r.env, run: r.run, fetchImpl: rs.fetch, now: () => START + 1000 });
  assert.strictEqual(bad.status, 401); assert.strictEqual(rs.calls.length, 0);
  await r.close();
});

test('temporary failures are retried; a quota stop keeps the rest for later; a refused address is isolated and given up after 3 tries', async () => {
  const subs = []; for (let i = 0; i < 5; i++) subs.push([`p${i}@example.test`, ['letter']]);
  subs.push(['broken@example.test', ['letter']]);
  const r = await rig(subs);
  r.env.CAMPAIGN_BATCH = '3';
  // Call 1 fails with 503, then works; a batch containing broken@ is refused (422) by the provider.
  let quotaLeft = 0;
  const rs = resend({ fail: (msgs, n) => {
    if (n === 1) return { status: 503 };
    if (quotaLeft > 0) { quotaLeft -= 1; return { status: 429, name: 'daily_quota_exceeded' }; }
    if (msgs.some((m) => m.to[0] === 'broken@example.test')) return { status: 422, name: 'validation_error' };
    return null;
  } });
  const one = await cron(r, rs, START + 1000);
  assert.strictEqual(one.json.status, 'partial'); assert.strictEqual(one.json.sent, 5); assert.strictEqual(one.json.rejected, 1);
  assert.strictEqual(new Set(rs.delivered).size, 5, 'the five good addresses, each once, despite the 503 and the refused batch');
  // Quota: nothing is marked failed; the address is simply still waiting.
  quotaLeft = 5;
  const two = await cron(r, rs, START + 86400000, { trigger: 'daily' });
  assert.strictEqual(two.json.stopped, 'quota'); assert.strictEqual(two.json.remaining, 1);
  const [f1] = await r.run([['HGET', 'cp:ny2027:failed', 'broken@example.test']]); assert.strictEqual(JSON.parse(f1).tries, 1);
  quotaLeft = 0;
  await cron(r, rs, START + 2 * 86400000, { trigger: 'daily' });
  const three = await cron(r, rs, START + 3 * 86400000, { trigger: 'daily' });
  assert.strictEqual(three.json.status, 'completed', 'given up after 3 refusals');
  const four = await cron(r, rs, START + 4 * 86400000, { trigger: 'daily' });
  assert.strictEqual(four.json.sent, 0); assert.strictEqual(new Set(rs.delivered).size, 5);
  assert.ok(!rs.delivered.includes('broken@example.test'));
  await r.close();
});

test('email not set up: nothing sent, the reason recorded', async () => {
  const r = await rig([['a@example.test', ['letter']]]);
  delete r.env.RESEND_API_KEY;
  const rs = resend();
  const out = await cron(r, rs, START + 1000);
  assert.strictEqual(out.json.code, 'not_configured'); assert.deepStrictEqual(out.json.missing, ['RESEND_API_KEY']); assert.strictEqual(rs.calls.length, 0);
  await r.close();
});

test('the campaign unsubscribe link removes the address from every list; a Word link cannot be turned into it', async () => {
  const store = { subs: { 'a@example.test': ['carousel', 'letter', 'word'] }, async subRemove(e, l) { this.subs[e] = (this.subs[e] || []).filter((x) => x !== l); return true; } };
  const env = { UNSUBSCRIBE_SECRET: ENV.UNSUBSCRIBE_SECRET };
  const link = new URL(word.unsubLink('https://site.test', 'a@example.test', env.UNSUBSCRIBE_SECRET, 'all'));
  const q = Object.fromEntries(link.searchParams);
  const page = await word.handleUnsubscribe({ method: 'GET', query: q }, { env, store });
  assert.match(page.html, /Stop all emails from Soul and Reason\?/); assert.match(page.html, /name="l" value="all"/);
  const wordTok = word.unsubToken('a@example.test', env.UNSUBSCRIBE_SECRET);
  const forged = await word.handleUnsubscribe({ method: 'POST', query: { e: 'a@example.test', t: wordTok, l: 'all' } }, { env, store });
  assert.strictEqual(forged.status, 400); assert.strictEqual(store.subs['a@example.test'].length, 3);
  const done = await word.handleUnsubscribe({ method: 'POST', query: q }, { env, store, log: () => {} });
  assert.strictEqual(done.status, 200); assert.deepStrictEqual(store.subs['a@example.test'], []);
  // The original Word links still work, and only remove The Word.
  store.subs['b@example.test'] = ['carousel', 'word'];
  await word.handleUnsubscribe({ method: 'POST', query: { e: 'b@example.test', t: word.unsubToken('b@example.test', env.UNSUBSCRIBE_SECRET) } }, { env, store, log: () => {} });
  assert.deepStrictEqual(store.subs['b@example.test'], ['carousel']);
});

test('admin: status before and after, a test send that does not count, resume, and history', async () => {
  const r = await rig([['a@example.test', ['letter']], ['b@example.test', ['letter']]]);
  const env = { ...r.env, ADMIN_KEY: 'admin-key-for-tests-0123456789-abcdef', TEARING_ROOM_OPEN: '1' };
  const rs = resend();
  const H = { 'x-clarity-client': '1', host: 'x', origin: 'http://x', 'x-admin-key': env.ADMIN_KEY };
  const adm = (body, now) => handleAdmin({ method: 'POST', headers: H, body, ip: '1.1.1.1' }, { env, fetchImpl: (u, i) => (String(u).startsWith(r.up.url) ? fetch(u, i) : rs.fetch(u, i)), now: () => now, log: () => {}, sleep: async () => {} });
  const s0 = await adm({ action: 'campaign_summary', id: 'ny2027' }, START - 86400000);
  assert.strictEqual(s0.status, 200, JSON.stringify(s0.json));
  assert.strictEqual(s0.json.website.phase, 'before'); assert.strictEqual(s0.json.email.status, 'scheduled'); assert.strictEqual(s0.json.email.eligible, 2);
  assert.strictEqual(s0.json.campaign.name, 'Happy New Year 2027'); assert.match(s0.json.preview.image, /^data:image\/jpeg;base64,/);
  const early = await adm({ action: 'campaign_resume', id: 'ny2027' }, START - 1000);
  assert.strictEqual(early.status, 409); assert.strictEqual(rs.calls.length, 0);
  const t = await adm({ action: 'campaign_test', id: 'ny2027', to: 'owner@example.test' }, START - 1000);
  assert.strictEqual(t.status, 200); assert.match(rs.calls[0].msgs[0].subject, /^\[Test\]/);
  const go = await adm({ action: 'campaign_resume', id: 'ny2027' }, START + 1000);
  assert.strictEqual(go.status, 200); assert.strictEqual(go.json.result.sent, 2);
  const s1 = await adm({ action: 'campaign_summary', id: 'ny2027' }, START + 2000);
  assert.strictEqual(s1.json.website.phase, 'live'); assert.strictEqual(s1.json.email.status, 'completed'); assert.strictEqual(s1.json.email.sent, 2);
  assert.ok(s1.json.history.some((h) => h.trigger === 'test') && s1.json.history.some((h) => h.trigger === 'admin'));
  assert.ok(!rs.delivered.filter((e) => e === 'owner@example.test').length || rs.delivered.filter((e) => e === 'owner@example.test').length === 1);
  await r.close();
});

test('the function routes: public status and image, the midnight cron by its schedule header', async () => {
  const call = (query, headers = {}) => new Promise((resolve) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { resolve({ status: this.statusCode, headers: this.headers, body: b }); } };
    sendDaily({ method: 'GET', query, headers }, res);
  });
  const st = await call({ campaign: 'status' });
  assert.strictEqual(st.status, 200); assert.ok(typeof JSON.parse(st.body).live === 'boolean');
  const im = await call({ campaign: 'image', f: 'webp' });
  assert.ok([200, 404].includes(im.status));
  const cr = await call({}, { 'x-vercel-cron-schedule': '0 23 31 12 *' });
  assert.ok([401, 503].includes(cr.status), 'the campaign cron path, refused without the secret');
});
