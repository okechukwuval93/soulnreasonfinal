'use strict';
const test = require('node:test'), assert = require('node:assert');
const crypto = require('crypto');
const upstash = require('./mock-upstash');
const { handleChat, handleChatOps, parseOperators } = require('../lib/live-chat');

const SA = 'a'.repeat(30), SB = 'b'.repeat(30);
async function rig(over = {}) {
  const up = await upstash.start();
  const env = Object.assign({ UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', TEARING_ROOM_KEY: crypto.randomBytes(32).toString('hex'), CHAT_OPEN: '1', CHAT_OPERATORS: `Ada:${SA},Ben:${SB}`, CLARITY_HASH_SALT: 'x', ANTHROPIC_API_KEY: '' }, over);
  let t = 1_700_000_000_000; const logs = [];
  const deps = { env, now: () => t, log: (e, f) => logs.push(JSON.stringify({ e, ...f })) };
  const H = { 'x-clarity-client': '1', origin: 'https://soulandreason.vercel.app', host: 'soulandreason.vercel.app' };
  const v = (body, ip = '1.1.1.1') => handleChat({ method: 'POST', headers: H, body, ip }, deps);
  const op = (name, secret, body, ip = '2.2.2.2') => handleChatOps({ method: 'POST', headers: { ...H, 'x-chat-operator-name': name, 'x-chat-operator-secret': secret }, body, ip }, deps);
  return { up, env, deps, v, op, logs, tick: (ms) => { t += ms; }, status: () => handleChat({ method: 'GET', headers: {} }, deps) };
}
const start = (r, extra) => r.v({ action: 'start', ageCategory: 'adult', consent: true, ...extra });

test('operators config: needs a name and a 24+ character secret', () => {
  assert.deepStrictEqual(parseOperators(`Ada:${SA},bad:short,:nosuch,Ada:${SB}`).map((o) => o.name), ['Ada']);
});

test('closed by default and honest about it', async () => {
  const r = await rig({ CHAT_OPEN: '' }); const s = (await r.status()).json;
  assert.strictEqual(s.open, false); const x = await start(r); assert.strictEqual(x.status, 503); assert.strictEqual(x.json.error.code, 'not_open'); await r.up.close();
});
test('stays closed without the key or the store', async () => {
  for (const o of [{ TEARING_ROOM_KEY: '' }, { UPSTASH_REDIS_REST_URL: '' }]) { const r = await rig(o); assert.strictEqual((await r.status()).json.open, false); await r.up.close(); }
});
test('open but nobody on duty: no chat is created', async () => {
  const r = await rig(); const s = (await r.status()).json; assert.deepStrictEqual([s.open, s.onDuty], [true, false]);
  const x = await start(r); assert.strictEqual(x.json.error.code, 'no_one_on_duty'); assert.strictEqual(r.up.lists.get('lc:open'), undefined); await r.up.close();
});
test('duty expires when the heartbeat stops', async () => {
  const r = await rig(); await r.op('Ada', SA, { action: 'duty', on: true }); assert.strictEqual((await r.status()).json.onDuty, true);
  r.tick(91000); assert.strictEqual((await r.status()).json.onDuty, false); await r.up.close();
});
test('sign-out removes duty at once', async () => {
  const r = await rig(); await r.op('Ada', SA, { action: 'duty', on: true }); await r.op('Ada', SA, { action: 'duty', on: false }); assert.strictEqual((await r.status()).json.onDuty, false); await r.up.close();
});
test('visitor gating: consent required, no age gate', async () => {
  const r = await rig(); await r.op('Ada', SA, { action: 'duty', on: true }); const before = r.up.calls.length;
  assert.strictEqual((await start(r, { consent: false })).json.error.code, 'consent');
  assert.strictEqual((await start(r, { website: 'spam' })).status, 200); assert.strictEqual(r.up.lists.get('lc:open'), undefined); await r.up.close();
});
test('full conversation, encrypted at rest, claim and close', async () => {
  const r = await rig({ TEARING_ROOM_NOTIFY_WEBHOOK: '' }); await r.op('Ada', SA, { action: 'duty', on: true });
  const s = (await start(r, { name: 'Zed' })).json; assert.ok(s.ok && s.id && s.token);
  assert.strictEqual((await r.v({ action: 'send', id: s.id, token: s.token, text: 'I feel very low today' })).status, 200);
  const dump = JSON.stringify([...r.up.kv.entries(), ...r.up.lists.entries()]);
  assert.ok(!/very low|Zed/.test(dump), 'no plaintext in the store'); assert.ok(!dump.includes(s.token), 'token not stored in clear');
  const list = (await r.op('Ada', SA, { action: 'list', on: true })).json; assert.strictEqual(list.chats[0].status, 'waiting'); assert.strictEqual(list.chats[0].name, 'Zed'); assert.strictEqual(list.chats[0].count, 1);
  assert.ok(!JSON.stringify(list).includes('very low'), 'list carries no message content');
  const rd = (await r.op('Ada', SA, { action: 'read', id: s.id, after: 0 })).json; assert.strictEqual(rd.messages[0].x, 'I feel very low today');
  assert.strictEqual((await r.op('Ada', SA, { action: 'claim', id: s.id })).status, 200);
  assert.strictEqual((await r.op('Ben', SB, { action: 'claim', id: s.id })).status, 409);
  assert.strictEqual((await r.op('Ben', SB, { action: 'send', id: s.id, text: 'hi' })).status, 403);
  assert.strictEqual((await r.op('Ben', SB, { action: 'read', id: s.id, after: 0 })).status, 403);
  assert.strictEqual((await r.op('Ada', SA, { action: 'send', id: s.id, text: 'I am here. Take your time.' })).status, 200);
  const p = (await r.v({ action: 'poll', id: s.id, token: s.token, after: 0 })).json;
  assert.strictEqual(p.status, 'active'); assert.strictEqual(p.operator, 'Ada'); assert.deepStrictEqual(p.messages.map((m) => m.f), ['v', 's', 'o']); assert.strictEqual(p.next, 3);
  assert.strictEqual((await r.v({ action: 'poll', id: s.id, token: s.token, after: 3 })).json.messages.length, 0);
  await r.op('Ada', SA, { action: 'close', id: s.id });
  const c = await r.v({ action: 'send', id: s.id, token: s.token, text: 'hello?' }); assert.strictEqual(c.status, 410); assert.match(c.json.error.message, /NOT sent/);
  assert.strictEqual((await r.v({ action: 'poll', id: s.id, token: s.token, after: 0 })).json.status, 'closed');
  assert.ok(!r.logs.join('').includes('very low'), 'content never logged'); await r.up.close();
});
test('wrong or missing token cannot read or write a chat', async () => {
  const r = await rig(); await r.op('Ada', SA, { action: 'duty', on: true }); const s = (await start(r)).json;
  for (const tok of ['nope', '', s.token + 'x']) assert.strictEqual((await r.v({ action: 'poll', id: s.id, token: tok, after: 0 })).status, tok ? 404 : 400);
  assert.strictEqual((await r.v({ action: 'send', id: s.id, token: 'bad', text: 'x' })).status, 404); await r.up.close();
});
test('hand back returns the chat to the queue', async () => {
  const r = await rig(); await r.op('Ada', SA, { action: 'duty', on: true }); const s = (await start(r)).json;
  await r.op('Ada', SA, { action: 'claim', id: s.id }); await r.op('Ada', SA, { action: 'release', id: s.id });
  assert.strictEqual((await r.op('Ben', SB, { action: 'claim', id: s.id })).status, 200); assert.strictEqual((await r.v({ action: 'poll', id: s.id, token: s.token, after: 0 })).json.operator, 'Ben'); await r.up.close();
});
test('visitor can end the chat and erase it', async () => {
  const r = await rig(); await r.op('Ada', SA, { action: 'duty', on: true }); const s = (await start(r, { name: 'Q' })).json;
  await r.v({ action: 'send', id: s.id, token: s.token, text: 'secret words' });
  assert.strictEqual((await r.v({ action: 'close', id: s.id, token: s.token, erase: true })).json.erased, true);
  assert.strictEqual((await r.op('Ada', SA, { action: 'read', id: s.id, after: 0 })).json.messages.length, 0);
  assert.strictEqual((await r.v({ action: 'send', id: s.id, token: s.token, text: 'x' })).status, 410); await r.up.close();
});
test('operator sign-in: wrong secret rejected, brute force locked out', async () => {
  const r = await rig(); assert.strictEqual((await r.op('Ada', 'x'.repeat(30), { action: 'list' })).status, 401);
  assert.strictEqual((await r.op('Nobody', SA, { action: 'list' })).status, 401);
  for (let i = 0; i < 12; i++) await r.op('Ada', 'y'.repeat(30), { action: 'list' });
  assert.strictEqual((await r.op('Ada', SA, { action: 'list' })).status, 429, 'locked out even with the right secret'); await r.up.close();
});
test('visitor limits: chat starts and message bursts are capped; long text trimmed', async () => {
  const r = await rig(); await r.op('Ada', SA, { action: 'duty', on: true });
  const ids = []; for (let i = 0; i < 4; i++) ids.push(await start(r)); assert.deepStrictEqual(ids.map((x) => x.status), [200, 200, 200, 429]);
  const s = ids[0].json; let last; for (let i = 0; i < 22; i++) last = await r.v({ action: 'send', id: s.id, token: s.token, text: 'm' + i }); assert.strictEqual(last.status, 429);
  const big = (await r.v({ action: 'send', id: ids[1].json.id, token: ids[1].json.token, text: 'z'.repeat(5000) })).status; assert.strictEqual(big, 200);
  assert.strictEqual((await r.op('Ada', SA, { action: 'read', id: ids[1].json.id, after: 0 })).json.messages[0].x.length, 1000); await r.up.close();
});
test('store failure: honest "not sent" and nothing is claimed as delivered', async () => {
  const r = await rig(); await r.op('Ada', SA, { action: 'duty', on: true }); const s = (await start(r)).json; r.up.state.fail = true;
  const x = await r.v({ action: 'send', id: s.id, token: s.token, text: 'hi' }); assert.strictEqual(x.status, 503); assert.match(x.json.error.message, /NOT sent/);
  const st = await start(r); assert.strictEqual(st.status, 503); assert.ok(!st.json.id);
  assert.strictEqual((await r.status()).json.open, false); r.up.state.fail = false; await r.up.close();
});
test('webhook gets no content, only that someone is waiting', async () => {
  const calls = []; const r = await rig({ TEARING_ROOM_NOTIFY_WEBHOOK: 'https://hooks.example/x' });
  r.deps.fetchImpl = (u, o) => (String(u).startsWith('https://hooks.example') ? (calls.push(o.body), Promise.resolve({ ok: true })) : fetch(u, o));
  await r.op('Ada', SA, { action: 'duty', on: true }); await start(r, { name: 'Zed', first: 'secret' });
  assert.strictEqual(calls.length, 1); assert.strictEqual(JSON.parse(calls[0]).text, 'Live chat: someone is waiting'); await r.up.close();
});
test('cross-origin and missing client header are refused', async () => {
  const r = await rig(); const x = await handleChat({ method: 'POST', headers: { 'x-clarity-client': '1', origin: 'https://evil.example', host: 'soulandreason.vercel.app' }, body: { action: 'start' }, ip: '3.3.3.3' }, r.deps);
  assert.strictEqual(x.status, 403); const y = await handleChat({ method: 'POST', headers: {}, body: {}, ip: '3.3.3.3' }, r.deps); assert.strictEqual(y.status, 403); await r.up.close();
});

test('private notes: only the counsellor with the chat can read or write them; encrypted; erased with the chat', async () => {
  const r = await rig(); await r.op('Ada', SA, { action: 'duty', on: true });
  const s = (await start(r, { name: 'Zed' })).json;
  assert.strictEqual((await r.op('Ada', SA, { action: 'note_set', id: s.id, text: 'x' })).status, 403, 'must take the chat first');
  await r.op('Ada', SA, { action: 'claim', id: s.id });
  const w = await r.op('Ada', SA, { action: 'note_set', id: s.id, text: 'Follow up on Thursday. Mentioned exam stress.' }); assert.ok(w.json.ok && w.json.savedAt);
  assert.strictEqual((await r.op('Ada', SA, { action: 'note_get', id: s.id })).json.note, 'Follow up on Thursday. Mentioned exam stress.');
  assert.strictEqual((await r.op('Ben', SB, { action: 'note_get', id: s.id })).status, 403);
  assert.strictEqual((await r.op('Ben', SB, { action: 'note_set', id: s.id, text: 'overwrite' })).status, 403);
  assert.ok(!JSON.stringify([...r.up.kv.entries(), ...r.up.lists.entries()]).includes('exam stress'), 'no plaintext note in the store');
  assert.ok(!r.logs.join('').includes('exam stress'), 'notes never logged');
  const long = (await r.op('Ada', SA, { action: 'note_set', id: s.id, text: 'y'.repeat(5000) })); assert.ok(long.json.ok);
  assert.strictEqual((await r.op('Ada', SA, { action: 'note_get', id: s.id })).json.note.length, 2000);
  await r.op('Ada', SA, { action: 'note_set', id: s.id, text: '' }); assert.strictEqual((await r.op('Ada', SA, { action: 'note_get', id: s.id })).json.note, '');
  await r.op('Ada', SA, { action: 'note_set', id: s.id, text: 'keep this until erased' });
  await r.v({ action: 'close', id: s.id, token: s.token, erase: true });
  assert.strictEqual((await r.op('Ada', SA, { action: 'note_get', id: s.id })).json.note || '', '', 'visitor erase removes the note too');
  await r.up.close();
});

test('dashboard summary: waiting, mine, longest wait vs target, taken today', async () => {
  const r = await rig({ CHAT_RESPONSE_TARGET_MIN: '2' }); await r.op('Ada', SA, { action: 'duty', on: true });
  const s1 = (await start(r, { name: 'A' })).json;
  r.tick(30000);
  let l = (await r.op('Ada', SA, { action: 'list', on: true })).json.summary;
  assert.deepStrictEqual([l.waiting, l.mine, l.takenToday, l.overTarget, l.targetSec], [1, 0, 0, false, 120]);
  r.tick(120000); await r.op('Ada', SA, { action: 'duty', on: true });
  l = (await r.op('Ada', SA, { action: 'list', on: true })).json.summary; assert.strictEqual(l.overTarget, true); assert.ok(l.longestWaitSec >= 150);
  await r.op('Ada', SA, { action: 'claim', id: s1.id });
  l = (await r.op('Ada', SA, { action: 'list', on: true })).json.summary; assert.deepStrictEqual([l.waiting, l.mine, l.takenToday, l.overTarget], [0, 1, 1, false]);
  const lb = (await r.op('Ben', SB, { action: 'list' })).json.summary; assert.deepStrictEqual([lb.mine, lb.takenToday], [0, 0], 'Ben sees only his own figures');
  await r.up.close();
});

/* ---------------- counsellor accounts on the desk ---------------- */
const accounts = require('../lib/accounts');
const HOST = { 'x-clarity-client': '1', origin: 'https://soulandreason.vercel.app', host: 'soulandreason.vercel.app' };
// A real account on the mock database: sign up, confirm, and keep the session cookie.
async function account(r, { name, username, email }) {
  const sent = [];
  const fetchImpl = async (u, i) => (String(u).includes('resend') ? (sent.push(JSON.parse(i.body)), { ok: true }) : fetch(u, i));
  const env = { ...r.env, RESEND_API_KEY: 're_x', MAIL_FROM: 'x <x@example.com>', SITE_URL: 'https://soulandreason.vercel.app' };
  const call = (body, cookie = '') => accounts.handleAccounts({ method: 'POST', headers: { ...HOST, cookie }, body, ip: '3.3.3.3' }, { env, now: r.deps.now, log: () => {}, fetchImpl });
  await call({ action: 'register', name, username, email, password: 'a long calm phrase', terms: true });
  const token = /#verify=([A-Za-z0-9_-]+)/.exec(sent[0].text)[1];
  const v = await call({ action: 'verify_email', token });
  assert.strictEqual(v.status, 200, JSON.stringify(v.json));
  return { id: v.json.user.id, cookie: v.headers['set-cookie'].map((c) => c.split(';')[0]).filter((c) => !/=$/.test(c)).join('; ') };
}
test('account sign-in: a counsellor account opens the desk without an access code, and resume restores the open chat (never duty)', async () => {
  const r = await rig({ CHAT_OPERATORS: '', COUNSELLORS: 'Ada Obi:ada@example.com' });
  assert.strictEqual((await r.status()).json.open, true);                                   // open with accounts alone
  const ada = await account(r, { name: 'Ada Obi', username: 'ada.obi', email: 'ada@example.com' });
  const ops = (body, ck = ada.cookie) => handleChatOps({ method: 'POST', headers: { ...HOST, cookie: ck }, body, ip: '2.2.2.2' }, r.deps);
  const list = await ops({ action: 'list' }); assert.strictEqual(list.status, 200, JSON.stringify(list.json)); assert.strictEqual(list.json.me, 'Ada Obi'); assert.strictEqual(list.json.onDuty, false);
  assert.strictEqual((await ops({ action: 'list' }, '')).status, 401);                     // no session, no codes: refused
  assert.strictEqual((await ops({ action: 'list' }, 'sr_sid=' + 'x'.repeat(43))).status, 401);
  await ops({ action: 'duty', on: true });
  assert.strictEqual((await r.status()).json.onDuty, true);                                // an account on duty counts, though no roster lists her
  const s = await start(r, { name: 'Zed' }); assert.strictEqual(s.status, 200, JSON.stringify(s.json));
  const chats = (await ops({ action: 'list' })).json.chats; assert.strictEqual(chats.length, 1);
  assert.strictEqual((await ops({ action: 'claim', id: chats[0].id })).status, 200);
  await ops({ action: 'resume_set', id: chats[0].id });
  const back = await ops({ action: 'resume_get' }); assert.strictEqual(back.json.openId, chats[0].id);
  r.tick(120000); assert.strictEqual((await r.status()).json.onDuty, false);               // heartbeat stopped: never shown as available
  await ops({ action: 'close', id: chats[0].id }); assert.strictEqual((await ops({ action: 'resume_get' })).json.openId, null);
  assert.strictEqual((await ops({ action: 'resume_set', id: 'not-an-id' })).status, 400);
  await r.up.close();
});
test('account sign-in: members are refused, and a counsellor loses the desk the moment they are taken off the list', async () => {
  const r = await rig({ CHAT_OPERATORS: '', COUNSELLORS: 'Ben Cole:ben@example.com' });
  const ben = await account(r, { name: 'Ben Cole', username: 'ben.cole', email: 'ben@example.com' });
  const zoe = await account(r, { name: 'Zoe Member', username: 'zoe', email: 'zoe@example.com' });
  const ops = (ck, deps = r.deps) => handleChatOps({ method: 'POST', headers: { ...HOST, cookie: ck }, body: { action: 'list' }, ip: '4.4.4.4' }, deps);
  assert.strictEqual((await ops(ben.cookie)).status, 200);
  const z = await ops(zoe.cookie); assert.strictEqual(z.status, 403); assert.strictEqual(z.json.error.code, 'not_staff');
  const gone = { ...r.deps, env: { ...r.env, COUNSELLORS: '' } };
  assert.strictEqual((await ops(ben.cookie, gone)).status, 403);
  await r.up.close();
});
