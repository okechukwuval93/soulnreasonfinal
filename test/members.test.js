'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { handleMember, createMemoryKv, memberConfig, mergeChanges, viewOf, emptyData } = require('../lib/members');

const ENV = { UPSTASH_REDIS_REST_URL: 'https://x.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't', SESSION_SECRET: 'a-very-long-session-secret-for-tests-123', RESEND_API_KEY: 're_test', MAIL_FROM: 'Soul and Reason <hello@example.com>', SITE_URL: 'https://example.com' };
function rig(env = ENV) {
  const store = createMemoryKv(); store.durable = true;       // stand-in for Upstash
  const sent = []; let clock = 1_800_000_000_000;
  const fetchImpl = async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return { ok: true, json: async () => ({}) }; };
  const call = (body, o = {}) => handleMember({ method: o.method || 'POST', headers: { host: 'example.com', origin: 'https://example.com', 'x-clarity-client': '1', cookie: o.cookie || '', ...(o.headers || {}) }, body, ip: o.ip || '1.2.3.4' }, { env, store, fetchImpl, now: () => clock, log: () => {} });
  return { store, sent, call, tick: (ms) => { clock += ms; } };
}
const cookieOf = (out) => (out.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
const tokenFrom = (sent) => /#t=([A-Za-z0-9_-]+)/.exec(sent[sent.length - 1].body.text)[1];
async function signIn(r, email = 'a@b.co') {
  await r.call({ action: 'link', email });
  const v = await r.call({ action: 'verify', token: tokenFrom(r.sent) });
  assert.equal(v.status, 200); return cookieOf(v);
}

test('refuses to run without durable storage or a secret', async () => {
  const mem = createMemoryKv();
  const out = await handleMember({ method: 'POST', headers: { host: 'h', 'x-clarity-client': '1' }, body: { action: 'link', email: 'a@b.co' }, ip: 'i' }, { env: { ...ENV, UPSTASH_REDIS_REST_URL: '' }, store: mem, log: () => {} });
  assert.equal(out.status, 503); assert.equal(out.json.error.code, 'unavailable');
});

test('requires the client header and a same-origin request', async () => {
  const r = rig();
  assert.equal((await r.call({ action: 'link', email: 'a@b.co' }, { headers: { 'x-clarity-client': '0' } })).status, 403);
  assert.equal((await r.call({ action: 'link', email: 'a@b.co' }, { headers: { origin: 'https://evil.example' } })).status, 403);
});

test('sign-in link: emailed once, token works once, cookies are HttpOnly and Secure', async () => {
  const r = rig();
  const l = await r.call({ action: 'link', email: ' A@B.co ' });
  assert.equal(l.status, 200);
  assert.equal(r.sent.length, 1); assert.equal(r.sent[0].body.to[0], 'a@b.co');
  assert.match(r.sent[0].body.text, /https:\/\/example\.com\/space\.html#t=/);
  const t = tokenFrom(r.sent);
  const v = await r.call({ action: 'verify', token: t });
  assert.equal(v.status, 200);
  const ck = v.headers['set-cookie']; assert.equal(ck.length, 2);
  assert.match(ck[0], /^sr_session=.+HttpOnly.+SameSite=Lax.+Secure/); assert.match(ck[1], /^sr_in=1/); assert.ok(!/HttpOnly/.test(ck[1]));
  const again = await r.call({ action: 'verify', token: t });
  assert.equal(again.status, 400); assert.equal(again.json.error.code, 'expired');
  // the plain token is never stored
  assert.ok(![...r.store._m.keys()].some((k) => k.includes(t)));
});

test('expired link is rejected', async () => {
  const r = rig(); await r.call({ action: 'link', email: 'a@b.co' });
  r.tick(16 * 60 * 1000);
  assert.equal((await r.call({ action: 'verify', token: tokenFrom(r.sent) })).status, 400);
});

test('bad emails, honeypot and rate limits', async () => {
  const r = rig();
  assert.equal((await r.call({ action: 'link', email: 'nope' })).json.error.code, 'bad_email');
  const hp = await r.call({ action: 'link', email: 'a@b.co', website: 'spam' }); assert.equal(hp.status, 200); assert.equal(r.sent.length, 0);
  for (let i = 0; i < 4; i++) assert.equal((await r.call({ action: 'link', email: 'same@b.co' })).status, 200);
  assert.equal((await r.call({ action: 'link', email: 'same@b.co' })).status, 429);
});

test('send failure answers 502 and burns the token', async () => {
  const r = rig();
  const out = await handleMember({ method: 'POST', headers: { host: 'example.com', 'x-clarity-client': '1' }, body: { action: 'link', email: 'a@b.co' }, ip: 'i' }, { env: ENV, store: r.store, fetchImpl: async () => ({ ok: false }), now: () => 1, log: () => {} });
  assert.equal(out.status, 502); assert.equal([...r.store._m.keys()].filter((k) => k.startsWith('sr:mt:')).length, 0);
});

test('me / sync need a valid session; forged cookies are rejected', async () => {
  const r = rig();
  assert.equal((await r.call({}, { method: 'GET' })).status, 401);
  assert.equal((await r.call({ action: 'sync', changes: {} }, { cookie: 'sr_session=abc.def' })).status, 401);
  const ck = await signIn(r);
  const me = await r.call({}, { method: 'GET', cookie: ck }); assert.equal(me.status, 200); assert.equal(me.json.email, 'a@b.co');
  const forged = ck.replace(/sr_session=([^.]+)\./, (m, p) => 'sr_session=' + Buffer.from(JSON.stringify({ e: 'a@b.co', x: 9e15, v: 1 })).toString('base64url') + '.');
  assert.equal((await r.call({}, { method: 'GET', cookie: forged })).status, 401);
});

test('sync merges last-write-wins per key, keeps deletions, and returns live values only', async () => {
  const r = rig(); const ck = await signIn(r);
  const s1 = await r.call({ action: 'sync', changes: {
    journal: { 3: { v: 'first line', at: 100 }, 4: { v: 'other', at: 100 } },
    sealed: { 3: { v: 1, at: 100 } },
    viewed: { 'the-crowd': { v: { s: 4, max: 6, t: 500 }, at: 500 } },
    saved: { 'the-crowd:4': { v: { c: 'the-crowd', s: 4, t: 500 }, at: 500 } },
    notes: { abc12: { v: { id: 'abc12', title: 'T', txt: 'note body', t: 1, u: 700 }, at: 700 } },
    last: { last: { v: { n: 3, s: 'january-2027', t: 'Title', at: 900 }, at: 900 } },
  } }, { cookie: ck });
  assert.equal(s1.status, 200); assert.equal(s1.json.data.journal[3], 'first line'); assert.equal(s1.json.data.last.last.n, 3);
  // an older edit from a second device loses; a newer one wins
  const s2 = await r.call({ action: 'sync', changes: { journal: { 3: { v: 'stale', at: 50 } }, notes: { abc12: { v: { id: 'abc12', title: 'T', txt: 'edited', t: 1, u: 800 }, at: 800 } } } }, { cookie: ck });
  assert.equal(s2.json.data.journal[3], 'first line'); assert.equal(s2.json.data.notes.abc12.txt, 'edited');
  // deletions propagate and an older re-add cannot resurrect them
  const s3 = await r.call({ action: 'sync', changes: { saved: { 'the-crowd:4': { d: 1, at: 1000 } }, journal: { 4: { d: 1, at: 1000 } } } }, { cookie: ck });
  assert.equal(s3.json.data.saved['the-crowd:4'], undefined); assert.equal(s3.json.data.journal[4], undefined);
  const s4 = await r.call({ action: 'sync', changes: { saved: { 'the-crowd:4': { v: { c: 'the-crowd', s: 4, t: 500 }, at: 500 } } } }, { cookie: ck });
  assert.equal(s4.json.data.saved['the-crowd:4'], undefined);
});

test('sync validates and bounds what it stores', () => {
  const now = 1000;
  const out = viewOf(mergeChanges(emptyData(), {
    journal: { 0: { v: 'x', at: 1 }, 1: { v: 'y'.repeat(9000), at: 1 }, '1097': { v: 'z', at: 1 }, abc: { v: 'q', at: 1 } },
    viewed: { 'Bad Id!': { v: { s: 1, max: 1, t: 0 }, at: 1 }, ok: { v: { s: 9999, max: 1, t: 0 }, at: 1 } },
    last: { last: { v: { n: 5, s: '<script>', t: 't', at: 1 }, at: 1 } },
    notes: { 'x y': { v: { id: 'x y', txt: 'a' }, at: 1 }, good1: { v: { id: 'good1', txt: 'a'.repeat(30000), title: 'T'.repeat(500) }, at: 1 } },
    hacked: { a: { v: 1, at: 1 } },
  }, now));
  assert.deepEqual(Object.keys(out.journal), ['1']); assert.equal(out.journal[1].length, 4000);
  assert.deepEqual(out.viewed, {}); assert.deepEqual(out.last, {});
  assert.equal(out.notes.good1.txt.length, 20000); assert.equal(out.notes.good1.title.length, 120); assert.equal(out.hacked, undefined);
  // timestamps from the future are clamped to now
  const f = mergeChanges(emptyData(), { sealed: { 7: { v: 1, at: 9e15 } } }, now); assert.equal(f.sealed[7].at, now);
});

test('sign out everywhere ends other sessions; plain sign out only clears this one', async () => {
  const r = rig(); const a = await signIn(r); const b = await signIn(r);
  assert.equal((await r.call({ action: 'logout' }, { cookie: a })).status, 200);
  assert.equal((await r.call({}, { method: 'GET', cookie: b })).status, 200);
  const out = await r.call({ action: 'logout', everywhere: true }, { cookie: b });
  assert.match(out.headers['set-cookie'][0], /Max-Age=0/);
  assert.equal((await r.call({}, { method: 'GET', cookie: a })).status, 401);
  assert.equal((await r.call({}, { method: 'GET', cookie: b })).status, 401);
});

test('export returns the data; delete needs confirmation and removes everything', async () => {
  const r = rig(); const ck = await signIn(r);
  await r.call({ action: 'sync', changes: { sealed: { 2: { v: 1, at: 5 } } } }, { cookie: ck });
  const ex = await r.call({ action: 'export' }, { cookie: ck }); assert.equal(ex.json.export.email, 'a@b.co'); assert.deepEqual(Object.keys(ex.json.export.data.sealed), ['2']);
  assert.equal((await r.call({ action: 'delete' }, { cookie: ck })).status, 400);
  const del = await r.call({ action: 'delete', confirm: true }, { cookie: ck }); assert.equal(del.status, 200);
  assert.equal((await r.call({}, { method: 'GET', cookie: ck })).status, 401);
  assert.ok(![...r.store._m.keys()].some((k) => k.startsWith('sr:m:')));
});

test('session refreshes itself when it is past half-way', async () => {
  const r = rig(); const ck = await signIn(r);
  const early = await r.call({}, { method: 'GET', cookie: ck }); assert.equal(early.headers['set-cookie'], undefined);
  r.tick(20 * 86400000);
  const late = await r.call({}, { method: 'GET', cookie: ck }); assert.equal(late.status, 200); assert.ok(late.headers['set-cookie']);
});

test('config reads the environment', () => {
  const c = memberConfig({ SESSION_SECRET: 's'.repeat(30), SITE_URL: 'https://x.org/' }); assert.equal(c.siteUrl, 'https://x.org'); assert.equal(c.secret.length, 30);
  assert.equal(memberConfig({ UNSUBSCRIBE_SECRET: 'u'.repeat(30) }).secret.length, 30);
});

/* ---------------- counsellor accounts ---------------- */
const { parseCounsellors, deskIdentity } = require('../lib/members');
const CENV = { ...ENV, COUNSELLORS: 'Promise Madu:Promise@Example.com, Ada Obi:ada@example.com' };
const deskCookieOf = (out) => (out.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
async function deskIn(r, email = 'promise@example.com') {
  await r.call({ action: 'link', email, next: 'desk' });
  const v = await r.call({ action: 'verify', token: tokenFrom(r.sent) });
  return v;
}
function crig() { const r = rig(CENV); return r; }

test('COUNSELLORS list: names and emails are validated and de-duplicated', () => {
  assert.deepEqual(parseCounsellors('Promise Madu:Promise@Example.com, bad, 1x:a@b.co, Ada:nope, Ada:ada@example.com, Ada B:ada@example.com').map((c) => [c.name, c.email]), [['Promise Madu', 'promise@example.com'], ['Ada', 'ada@example.com']]);
});

test('desk link: only listed counsellors get an email, and the answer never reveals the list', async () => {
  const r = crig();
  const stranger = await r.call({ action: 'link', email: 'stranger@example.com', next: 'desk' });
  assert.equal(stranger.status, 200); assert.equal(r.sent.length, 0);
  const real = await r.call({ action: 'link', email: ' PROMISE@example.com ', next: 'desk' });
  assert.deepEqual(real.json, stranger.json); assert.equal(r.sent.length, 1);
  assert.match(r.sent[0].body.text, /counsellor-desk\.html#t=/); assert.match(r.sent[0].body.subject, /counsellor desk/i);
});

test('desk sign-in: its own HttpOnly, SameSite=Strict, 12-hour cookie, and no reader account is created', async () => {
  const r = crig(); const v = await deskIn(r);
  assert.equal(v.status, 200); assert.equal(v.json.name, 'Promise Madu');
  const ck = v.headers['set-cookie']; assert.equal(ck.length, 1);
  assert.match(ck[0], /^sr_desk=.+HttpOnly.+SameSite=Strict.+Max-Age=43200.+Secure/);
  assert.ok(![...r.store._m.keys()].some((k) => k.startsWith('sr:m:')));
  const me = await r.call({ action: 'desk_me' }, { cookie: deskCookieOf(v) }); assert.equal(me.status, 200); assert.equal(me.json.name, 'Promise Madu');
});

test('desk and reader sessions cannot stand in for each other', async () => {
  const r = crig(); const desk = deskCookieOf(await deskIn(r)); const reader = await signIn(r, 'promise@example.com');
  assert.equal((await r.call({}, { method: 'GET', cookie: desk })).status, 401);                      // desk cookie is not a reader session
  assert.equal((await r.call({ action: 'desk_me' }, { cookie: reader })).status, 401);                // reader cookie is not a desk session
});

test('desk session ends at 12 hours, when removed from the list, and on "sign out everywhere"', async () => {
  const r = crig(); const ck = deskCookieOf(await deskIn(r)); const cfg = memberConfig(CENV);
  const id = (now) => deskIdentity({ cookie: ck }, { cfg, store: r.store, now: () => now });
  const t0 = 1_800_000_000_000;
  assert.ok(await id(t0 + 3600000)); assert.equal(await id(t0 + 13 * 3600000), null);
  assert.equal(await deskIdentity({ cookie: ck }, { cfg: { ...cfg, counsellors: [] }, store: r.store, now: () => t0 + 1000 }), null);   // removed from COUNSELLORS = locked out at once
  assert.equal((await r.call({ action: 'desk_logout', everywhere: true }, { cookie: ck })).status, 200);
  assert.equal(await id(t0 + 1000), null);
  assert.equal((await r.call({ action: 'desk_me' }, { cookie: ck })).status, 401);
});

test('a forged desk cookie is rejected', async () => {
  const r = crig(); const ck = deskCookieOf(await deskIn(r));
  const forged = 'sr_desk=' + Buffer.from(JSON.stringify({ e: 'promise@example.com', x: 9e15, v: 1 })).toString('base64url') + '.' + ck.split('.')[1];
  assert.equal((await r.call({ action: 'desk_me' }, { cookie: forged })).status, 401);
});

test('a desk link only works once and not after the person is removed from the list', async () => {
  const r = crig(); await r.call({ action: 'link', email: 'ada@example.com', next: 'desk' }); const t = tokenFrom(r.sent);
  assert.equal((await r.call({ action: 'verify', token: t })).status, 200); assert.equal((await r.call({ action: 'verify', token: t })).status, 400);
  await r.call({ action: 'link', email: 'ada@example.com', next: 'desk' });
  const out = await handleMember({ method: 'POST', headers: { host: 'example.com', origin: 'https://example.com', 'x-clarity-client': '1' }, body: { action: 'verify', token: tokenFrom(r.sent) }, ip: '9.9.9.9' }, { env: { ...CENV, COUNSELLORS: 'Promise Madu:promise@example.com' }, store: r.store, now: () => 1_800_000_000_000, log: () => {} });
  assert.equal(out.status, 400);
});
