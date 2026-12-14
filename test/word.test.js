'use strict';
const test = require('node:test'); const assert = require('node:assert');
const W = require('../lib/word'); const { createMemoryStore } = require('../lib/clarity-core');
const SECRET = 'u'.repeat(32);
const ENV = { CRON_SECRET: 'cron-secret-123', RESEND_API_KEY: 're_test', MAIL_FROM: 'The Word <word@example.org>', UNSUBSCRIBE_SECRET: SECRET, SITE_URL: 'https://site.test', MAIL_ADDRESS: '1 Test Street', WORD_SEND_PAUSE_MS: '0' };
const authed = { method: 'GET', headers: { authorization: 'Bearer cron-secret-123' }, query: {} };
const mkFetch = (log, fail) => async (url, init) => { const body = JSON.parse(init.body); log.push({ url, init, body }); return fail ? { ok: false, status: 500 } : { ok: true, status: 200 }; };
async function withSubs(emails) { const s = createMemoryStore(); for (const e of emails) await s.subUpsert(e, ['word']); return s; }
const T = Date.UTC(2027, 0, 9, 3, 0, 0);   // 04:00 Lagos on 9 January 2027

test('1,096 readings (the full three years), each with a title, reference and prayer', () => {
  assert.equal(W.N, 1096);
  for (let n = 1; n <= 1096; n++) { const r = W.readingByDay(n); assert.ok(r, 'day ' + n); for (const k of ['title', 'ref', 'prayer']) assert.ok(r[k] && String(r[k]).length > 2, `day ${n} ${k}`); }
});
test('reading rule: exact date; preview before, live while a volume exists, gap after the last volume', () => {
  assert.equal(W.readingFor('2027-01-01').day, 1); assert.equal(W.readingFor('2027-03-05').slug, 'march'); assert.equal(W.readingFor('2027-12-31').day, 365);
  assert.equal(W.periodNote('2026-12-31'), 'preview'); assert.equal(W.periodNote('2027-01-15'), 'live'); assert.equal(W.periodNote('2028-03-01'), 'live'); assert.equal(W.periodNote('2029-03-31'), 'live'); assert.equal(W.periodNote('2029-04-01'), 'live'); assert.equal(W.periodNote('2028-12-31'), 'live'); assert.equal(W.readingFor('2029-01-01').day, 732); assert.equal(W.readingFor('2029-01-01').slug, 'january-2029'); assert.equal(W.readingFor('2029-02-28').lastOfMonth, true); assert.equal(W.readingFor('2029-03-31').day, 821); assert.equal(W.readingFor('2029-04-01').day, 822); assert.equal(W.readingFor('2028-01-01').day, 366); assert.equal(W.readingFor('2028-01-01').slug, 'january-2028'); assert.equal(W.readingFor('2028-02-29').day, 425); assert.equal(W.readingFor('2028-05-31').day, 517); assert.equal(W.readingFor('2028-05-31').lastOfMonth, true); assert.equal(W.readingFor('2028-10-31').day, 670); assert.equal(W.readingFor('2028-11-01').day, 671); assert.equal(W.periodNote('2027-09-10'), 'live'); assert.equal(W.readingFor('2027-09-10').slug, 'september');
});
test('every reading carries its KJV text, so the email has the passage and no "open your Bible" note; links to month page', () => {
  for (let n = 1; n <= 1096; n++) assert.ok(W.readingByDay(n).verse.length > 20, 'day ' + n);
  const r = W.readingFor('2027-03-05'); const m = W.renderDailyEmail({ reading: r, iso: '2027-03-05', siteUrl: 'https://site.test', unsubUrl: 'https://site.test/u', address: 'x' });
  assert.ok(!/Open your Bible/i.test(m.html)); assert.ok(m.html.includes(r.verse.slice(0, 30).replace(/'/g, '&#39;')) || m.html.includes(r.verse.slice(0, 30))); assert.ok(m.html.includes('the-word-march.html#day-' + r.day));
});
test('month-end day carries the examination review', () => { const r = W.readingFor('2027-03-31'); assert.ok(r.lastOfMonth && r.review); });
test('send: pre-launch and post-2027 dates are skipped with 200', async () => {
  for (const d of [Date.UTC(2030, 0, 10, 3), Date.UTC(2026, 10, 30, 3)]) { const r = await W.handleSendDaily(authed, { env: ENV, store: await withSubs(['a@x.org']), fetchImpl: mkFetch([]), now: () => d, sleep: async () => {} }); assert.equal(r.status, 200); assert.equal(r.json.skipped, true); }
});
test('Lagos date: 23:30 UTC is already the next day', () => { assert.equal(W.isoDateLagos(Date.UTC(2027, 0, 8, 23, 30)), '2027-01-09'); });
test('email: subject, unsubscribe link, escaped, plain text twin', () => {
  const r = W.readingFor('2027-01-09'); const m = W.renderDailyEmail({ reading: r, iso: '2027-01-09', siteUrl: 'https://site.test', unsubUrl: 'https://site.test/api/unsubscribe?e=a&t=b', address: '1 Test Street' });
  assert.match(m.subject, /^The Word · Day 9: /); assert.ok(m.html.includes('/api/unsubscribe')); assert.ok(m.text.includes('/api/unsubscribe')); assert.ok(m.html.includes('1 Test Street'));
  assert.ok(!/<script/i.test(m.html)); assert.ok(m.html.includes(r.title.replace(/&/g, '&amp;')) || m.html.includes(r.title));
  const evil = W.renderDailyEmail({ reading: { ...r, title: '<img src=x onerror=1>' }, iso: '2027-01-09', siteUrl: 'https://site.test', unsubUrl: 'https://site.test/u' });
  assert.ok(!evil.html.includes('<img src=x'));
});
test('unsubscribe tokens: bound to the address, case-insensitive, tamper-proof', () => {
  const t = W.unsubToken('A@b.co', SECRET); assert.ok(W.verifyToken('a@b.co', t, SECRET)); assert.ok(!W.verifyToken('c@b.co', t, SECRET)); assert.ok(!W.verifyToken('a@b.co', t + 'x', SECRET));
});
test('send: refuses without cron auth, and says what is missing', async () => {
  assert.equal((await W.handleSendDaily({ method: 'GET', headers: {}, query: {} }, { env: ENV, now: () => T })).status, 401);
  assert.equal((await W.handleSendDaily({ method: 'GET', headers: { authorization: 'Bearer nope' }, query: {} }, { env: ENV, now: () => T })).status, 401);
  const r = await W.handleSendDaily(authed, { env: { CRON_SECRET: 'cron-secret-123' }, now: () => T });
  assert.equal(r.status, 503); assert.deepEqual(r.json.missing, ['RESEND_API_KEY', 'MAIL_FROM', 'UNSUBSCRIBE_SECRET']);
});
test('send: only the "word" list, with one-click headers, then never twice the same day', async () => {
  const s = await withSubs(['a@x.org', 'b@x.org']); await s.subUpsert('c@x.org', ['letter']); const log = [];
  const r = await W.handleSendDaily(authed, { env: ENV, store: s, fetchImpl: mkFetch(log), now: () => T, sleep: async () => {} });
  assert.equal(r.status, 200); assert.equal(r.json.sent, 2); assert.equal(r.json.day, 9);
  const msgs = log[0].body; assert.deepEqual(msgs.map((m) => m.to[0]).sort(), ['a@x.org', 'b@x.org']);
  assert.ok(msgs[0].headers['List-Unsubscribe'].includes('/api/unsubscribe')); assert.equal(msgs[0].headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.ok(log[0].init.headers['idempotency-key']);
  const again = await W.handleSendDaily(authed, { env: ENV, store: s, fetchImpl: mkFetch(log), now: () => T, sleep: async () => {} });
  assert.equal(again.json.sent, 0); assert.equal(log.length, 1);
});
test('send: a provider failure marks nothing as sent, so the retry sends it', async () => {
  const s = await withSubs(['a@x.org']); const log = [];
  const bad = await W.handleSendDaily(authed, { env: ENV, store: s, fetchImpl: mkFetch(log, true), now: () => T, sleep: async () => {} });
  assert.equal(bad.status, 502);
  const ok = await W.handleSendDaily(authed, { env: ENV, store: s, fetchImpl: mkFetch(log), now: () => T, sleep: async () => {} });
  assert.equal(ok.json.sent, 1);
});
test('send: large lists go in batches of 100 and stop on the time budget, then resume', async () => {
  const s = await withSubs(Array.from({ length: 250 }, (_, i) => `u${i}@x.org`)); const log = []; let t = 0;
  const r1 = await W.handleSendDaily(authed, { env: { ...ENV, WORD_SEND_BUDGET_MS: '1000' }, store: s, fetchImpl: mkFetch(log), now: () => T, sleep: async () => {}, clock: () => (t += 600) });
  assert.ok(r1.json.partial && r1.json.remaining > 0 && r1.json.sent < 250);
  const r2 = await W.handleSendDaily(authed, { env: ENV, store: s, fetchImpl: mkFetch(log), now: () => T, sleep: async () => {} });
  assert.equal(r1.json.sent + r2.json.sent, 250); assert.ok(log.every((c) => c.body.length <= 100));
  const all = log.flatMap((c) => c.body.map((m) => m.to[0])); assert.equal(new Set(all).size, 250);
});
test('test send: one address, nobody marked, bad dates refused', async () => {
  const s = await withSubs(['a@x.org']); const log = [];
  const r = await W.handleSendDaily({ ...authed, query: { to: 'me@x.org', date: '2027-01-20' } }, { env: ENV, store: s, fetchImpl: mkFetch(log), now: () => T });
  assert.equal(r.json.test, true); assert.equal(r.json.day, 20); assert.equal(log[0].body.length, 1);
  assert.equal((await W.handleSendDaily({ ...authed, query: { date: '2027-01-20' } }, { env: ENV, store: s, fetchImpl: mkFetch(log), now: () => T })).status, 400);
  assert.equal((await W.handleSendDaily({ ...authed, query: { to: 'nope' } }, { env: ENV, store: s, fetchImpl: mkFetch(log), now: () => T })).status, 400);
});
test('unsubscribe: viewing the page changes nothing; the button removes; bad link refused', async () => {
  const s = await withSubs(['a@x.org']); const t = W.unsubToken('a@x.org', SECRET);
  const g = await W.handleUnsubscribe({ method: 'GET', query: { e: 'a@x.org', t } }, { env: ENV, store: s }); assert.equal(g.status, 200);
  assert.equal((await s.subList('word')).length, 1);
  assert.equal((await W.handleUnsubscribe({ method: 'POST', query: { e: 'a@x.org', t: 'bad' } }, { env: ENV, store: s })).status, 400);
  assert.equal((await W.handleUnsubscribe({ method: 'POST', query: { e: 'a@x.org', t } }, { env: ENV, store: s })).status, 200);
  assert.equal((await s.subList('word')).length, 0);
});
test('2028 email: Day 366 and the leap day, link to the 2028 month page, KJV text, month-end questions', () => {
  const a = W.renderDailyEmail({ reading: W.readingFor('2028-01-01'), iso: '2028-01-01', siteUrl: 'https://x.test', unsubUrl: 'https://x.test/u', address: '' });
  assert.ok(a.subject.startsWith('The Word · Day 366:')); assert.ok(a.html.includes('https://x.test/the-word-january-2028.html#day-366')); assert.ok(a.html.includes('Saturday, 1 January 2028'));
  const b = W.renderDailyEmail({ reading: W.readingFor('2028-02-29'), iso: '2028-02-29', siteUrl: 'https://x.test', unsubUrl: 'https://x.test/u', address: '' });
  assert.ok(b.subject.includes('Day 425')); assert.ok(b.html.includes('MONTH-END EXAMINATION')); assert.ok(b.html.includes('the-word-february-2028.html#day-425'));
  assert.ok(W.readingFor('2028-02-29').verse.length > 50);
});
test('email carries the designer line, html and plain text', () => {
  const a = W.renderDailyEmail({ reading: W.readingFor('2027-03-05'), iso: '2027-03-05', siteUrl: 'https://x.test', unsubUrl: 'https://x.test/u', address: '' });
  assert.ok(a.html.includes('Designed by') && a.html.includes('Okechukwu Valentine')); assert.ok(a.text.includes('Designed by Okechukwu Valentine'));
});

test('Sunday email adds a week look-back and a look-ahead; other days do not', () => {
  const mk = (iso) => W.renderDailyEmail({ reading: W.readingFor(iso), iso, siteUrl: 'https://x.test', unsubUrl: 'https://x.test/u', address: '' });
  const sun = mk('2029-03-25'), mon = mk('2029-03-26');
  assert.ok(sun.html.includes('THIS WEEK IN THE WORD') && sun.text.includes('Tomorrow:') && sun.html.includes('the-word-march-2029.html#day-814'));
  assert.ok(!mon.html.includes('THIS WEEK IN THE WORD'));
  assert.match(sun.subject, /^The Word · Day 815: .+\(Romans 12:9–13\)$/);
});

test('the journey is complete: April 2029 present, 31 December 2029 is Day 1096, then nothing repeats', () => {
  assert.equal(W.readingFor('2029-04-15').day, 836); assert.equal(W.readingFor('2029-05-01').day, 852);
  assert.equal(W.readingFor('2029-12-31').day, 1096); assert.equal(W.periodNote('2029-12-31'), 'live');
  assert.equal(W.periodNote('2030-01-01'), 'gap'); assert.equal(W.readingFor('2030-01-01'), null);
  const e = W.renderDailyEmail({ reading: W.readingFor('2029-12-31'), iso: '2029-12-31', siteUrl: 'https://x.test', unsubUrl: 'https://x.test/u', address: '' });
  assert.match(e.subject, /^The Word · Day 1096:/); assert.ok(e.html.includes('THIS WEEK IN THE WORD') === (new Date('2029-12-31T00:00:00Z').getUTCDay() === 0));
});
