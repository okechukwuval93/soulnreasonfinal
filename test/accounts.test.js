'use strict';
// Accounts 2.0: the acceptance list from the identity directive, run against the real handler and an in-memory Redis.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createExec } = require('./mock-upstash');
const accounts = require('../lib/accounts');
const { handleAdmin } = require('../lib/admin');
const { handleTearingRoom } = require('../lib/tearing-room');

const DAY = 86400000;
const ENV = { UPSTASH_REDIS_REST_URL: 'https://x.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't', RESEND_API_KEY: 're_test', MAIL_FROM: 'Soul and Reason <hello@example.org>',
  SITE_URL: 'https://example.com', OWNER_EMAILS: 'owner@example.com', TEARING_ROOM_KEY: 'a'.repeat(64), TEARING_ROOM_OPEN: '1' };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const PW = 'quiet river at dawn';

function rig(env = ENV) {
  let clock = 1_800_000_000_000;
  const db = createExec({ now: () => clock });
  const mail = [];
  const fetchImpl = async (url, init) => { if (String(url).includes('resend')) mail.push(JSON.parse(init.body)); return { ok: true, json: async () => ({}) }; };
  const jars = {};
  const cookieFor = (dev) => Object.entries(jars[dev] || {}).map(([k, v]) => `${k}=${v}`).join('; ');
  const absorb = (dev, out) => {
    for (const c of (out.headers && out.headers['set-cookie']) || []) {
      const [pair] = c.split(';'); const i = pair.indexOf('='); const k = pair.slice(0, i), v = pair.slice(i + 1);
      jars[dev] = jars[dev] || {};
      if (/Max-Age=0/.test(c) || !v) delete jars[dev][k]; else jars[dev][k] = v;
    }
  };
  const headers = (dev, o = {}) => ({ host: 'example.com', origin: 'https://example.com', 'x-clarity-client': '1', 'user-agent': o.ua || UA, cookie: o.cookie !== undefined ? o.cookie : cookieFor(dev), ...(o.headers || {}) });
  const deps = { env, run: db.run, fetchImpl, now: () => clock, log: () => {} };
  const call = async (body, o = {}) => {
    const dev = o.dev || 'a';
    const out = await accounts.handleAccounts({ method: o.method || 'POST', headers: headers(dev, o), body, ip: o.ip || '1.2.3.4' }, deps);
    if (!o.keepJar) absorb(dev, out);
    return out;
  };
  const admin = async (body, o = {}) => { const dev = o.dev || 'a'; const out = await handleAdmin({ method: 'POST', headers: headers(dev, o), body, ip: o.ip || '1.2.3.4' }, { env, fetchImpl: async (u, i) => ({ ok: true, json: async () => JSON.parse(i.body).map(db.exec) }), now: () => clock, log: () => {} }); absorb(dev, out); return out; };
  const tokenIn = (kind) => { for (let i = mail.length - 1; i >= 0; i--) { const m = new RegExp(`#${kind}=([A-Za-z0-9_-]+)`).exec(mail[i].text); if (m) return m[1]; } return null; };
  return { db, mail, call, admin, jars, cookieFor, headers, deps, tokenIn, tick: (ms) => { clock += ms; }, now: () => clock };
}
const reg = (over = {}) => ({ action: 'register', name: 'Ada Obi', username: 'ada.obi', email: 'ada@example.com', password: PW, confirm: PW, terms: true, ...over });
async function member(r, over = {}, dev = 'a') {
  const out = await r.call(reg(over), { dev }); assert.equal(out.status, 200, JSON.stringify(out.json));
  const v = await r.call({ action: 'verify_email', token: r.tokenIn('verify') }, { dev });
  assert.equal(v.status, 200, JSON.stringify(v.json));
  return v.json.user;
}
const cookieLine = (out, name) => (out.headers['set-cookie'] || []).find((c) => c.startsWith(name + '='));

/* ---------------- registration ---------------- */

test('registration validates every field, on the server', async () => {
  const r = rig();
  const bad = await r.call(reg({ name: 'A', username: 'x', email: 'nope', password: 'short', confirm: 'other', terms: false }));
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.json.fields).sort(), ['confirm', 'email', 'name', 'password', 'terms', 'username']);
  assert.match((await r.call(reg({ password: 'password123' , confirm: 'password123' }))).json.fields.password, /easy to guess/);
  assert.match((await r.call(reg({ password: 'ada.obi-is-me-2026', confirm: 'ada.obi-is-me-2026' }))).json.fields.password, /username/);
  for (const [u, why] of [['ad', /3 characters/], ['_ada', /Start and end/], ['ada..obi', /side by side/], ['12345', /one letter/], ['admin', /reserved/], ['ada obi', /letters, numbers/]])
    assert.match((await r.call(reg({ username: u }))).json.fields.username, why, u);
  assert.equal(r.mail.length, 0);
});

test('WhatsApp is optional: checked, stored with its country code, seen by the person and admins only, and editable', async () => {
  const r = rig();
  const bad = await r.call(reg({ whatsapp: 'call me maybe' }));
  assert.equal(bad.status, 400); assert.match(bad.json.fields.whatsapp, /country code/);
  assert.equal((await r.call(reg({ whatsapp: '123' }))).json.fields.whatsapp !== undefined, true);
  const u = await member(r, { whatsapp: '0803 123 4567' });
  assert.equal(u.whatsapp, '+2348031234567');
  const p1 = await r.call({ action: 'profile', name: 'Ada Obi', whatsapp: '+44 20 7946 0958' });
  assert.equal(p1.json.user.whatsapp, '+442079460958');
  assert.equal((await r.call({ action: 'profile', name: 'Ada Obi', whatsapp: 'nope' })).status, 400);
  assert.equal((await r.call({ action: 'profile', name: 'Ada Obi' })).json.user.whatsapp, '+442079460958');   // left out: unchanged
  assert.equal((await r.call({ action: 'profile', name: 'Ada Obi', whatsapp: '' })).json.user.whatsapp, '');  // cleared: removed
  const b = rig(); const nb = await member(b, { username: 'no.phone', email: 'np@example.com' });
  assert.equal(nb.whatsapp, '');
});

test('emailed sign-in links are switched off: no email is sent and old links do not sign in', async () => {
  const r = rig(); await member(r); const sent = r.mail.length;
  for (const action of ['link', 'login_link', 'verify']) assert.equal((await r.call({ action, email: 'ada@example.com', token: 'x'.repeat(40) }, { dev: 'b' })).status, 410);
  assert.equal(r.mail.length, sent);
});

test('a new account is pending until the email is confirmed; the link works once', async () => {
  const r = rig();
  const out = await r.call(reg());
  assert.equal(out.status, 200); assert.equal(out.json.email, 'ada@example.com');
  assert.equal(r.mail.length, 1); assert.deepEqual(r.mail[0].to, ['ada@example.com']); assert.match(r.mail[0].text, /account\.html#verify=/);
  const early = await r.call({ action: 'login', id: 'ada.obi', password: PW });
  assert.equal(early.status, 403); assert.equal(early.json.error.code, 'unverified');
  const t = r.tokenIn('verify');
  const v = await r.call({ action: 'verify_email', token: t });
  assert.equal(v.status, 200); assert.equal(v.json.user.status, 'active'); assert.equal(v.json.user.role, 'member'); assert.equal(v.json.user.dashboard, 'space.html');
  assert.equal((await r.call({ action: 'verify_email', token: t })).status, 400);
});

test('sign-up can never choose its own role', async () => {
  const r = rig();
  await r.call(reg({ role: 'admin', status: 'active', verified: 1 }));
  const u = JSON.parse(r.db.kv.get(`sr:u:${r.db.kv.get('sr:ix:u:ada.obi')}`));
  assert.equal(u.role, 'member'); assert.equal(u.status, 'pending'); assert.equal(u.verified, 0);
});

test('duplicate usernames are refused, whatever the letter case', async () => {
  const r = rig();
  await member(r);
  const out = await r.call(reg({ username: 'ADA.Obi', email: 'other@example.com' }));
  assert.equal(out.status, 409); assert.equal(out.json.error.code, 'username_taken');
  const chk = await r.call({ action: 'check', username: '@Ada.Obi' });
  assert.equal(chk.json.available, false);
  assert.equal((await r.call({ action: 'check', username: 'ada.obi2' })).json.available, true);
});

test('a duplicate email makes no second account, looks the same on screen, and tells the real owner', async () => {
  const r = rig();
  await member(r);
  const before = r.db.zsets.get('sr:users').size;
  const out = await r.call(reg({ username: 'someone.else', email: '  ADA@Example.com ' }), { dev: 'b' });
  assert.equal(out.status, 200); assert.equal(out.json.email, 'ada@example.com');
  assert.equal(r.db.zsets.get('sr:users').size, before);
  assert.equal(r.db.kv.get('sr:ix:u:someone.else'), undefined);         // the username claim was released
  assert.match(r.mail[r.mail.length - 1].text, /No new account was made/);
});

test('the database itself refuses two sign-ups racing for the same username', async () => {
  const r = rig();
  const outs = await Promise.all(Array.from({ length: 6 }, (_, i) => r.call(reg({ email: `p${i}@example.com` }), { dev: `d${i}`, ip: `9.9.9.${i}` })));
  assert.equal(outs.filter((o) => o.status === 200).length, 1);
  assert.equal(outs.filter((o) => o.status === 409).length, 5);
  assert.equal(r.db.zsets.get('sr:users').size, 1);
  assert.equal([...r.db.kv.keys()].filter((k) => k.startsWith('sr:u:')).length, 1);   // no half-made records left behind
});

test('an abandoned sign-up frees its username and email after two days', async () => {
  const r = rig();
  await r.call(reg());
  assert.equal((await r.call(reg({ email: 'b@example.com' }), { dev: 'b' })).status, 409);
  r.tick(2 * DAY + 1000);
  assert.equal((await r.call({ action: 'check', username: 'ada.obi' })).json.available, true);
  const again = await r.call(reg({ name: 'Ada Real' }), { dev: 'b' });
  assert.equal(again.status, 200);
  assert.equal(r.db.zsets.get('sr:users').size, 1);
});

/* ---------------- signing in ---------------- */

test('a returning user signs in with the username or the email, in any letter case', async () => {
  const r = rig();
  await member(r);
  for (const id of ['ada.obi', '@ADA.OBI', 'ada@example.com', ' Ada@Example.COM ']) {
    const out = await r.call({ action: 'login', id, password: PW }, { dev: 'x' });
    assert.equal(out.status, 200, id); assert.equal(out.json.user.username, 'ada.obi');
  }
});

test('wrong details get one answer whether or not the account exists, and lock after 8 tries', async () => {
  const r = rig();
  await member(r);
  const a = await r.call({ action: 'login', id: 'ada.obi', password: 'wrong password!' }, { dev: 'x' });
  const b = await r.call({ action: 'login', id: 'nobody.here', password: 'wrong password!' }, { dev: 'x' });
  assert.equal(a.status, 401); assert.deepEqual(a.json, b.json);
  for (let i = 0; i < 7; i++) await r.call({ action: 'login', id: 'ada.obi', password: 'wrong password!' }, { dev: 'x', ip: `5.5.5.${i}` });
  const locked = await r.call({ action: 'login', id: 'ada.obi', password: PW }, { dev: 'x', ip: '6.6.6.6' });
  assert.equal(locked.status, 429); assert.equal(locked.json.error.code, 'locked');
  for (let i = 0; i < 8; i++) await r.call({ action: 'login', id: 'nobody.here', password: 'x'.repeat(10) }, { dev: 'x', ip: `7.7.7.${i}` });
  assert.equal((await r.call({ action: 'login', id: 'nobody.here', password: 'x'.repeat(10) }, { dev: 'x', ip: '8.8.8.8' })).json.error.code, 'locked');   // unknown names lock too
  r.tick(16 * 60 * 1000);
  assert.equal((await r.call({ action: 'login', id: 'ada.obi', password: PW }, { dev: 'x', ip: '6.6.6.6' })).status, 200);
});

test('too many sign-in attempts from one address are slowed down', async () => {
  const r = rig();
  let last;
  for (let i = 0; i < 31; i++) last = await r.call({ action: 'login', id: `user${i}.name`, password: 'x'.repeat(10) });
  assert.equal(last.status, 429);
});

/* ---------------- staying signed in ---------------- */

test('the session cookie is HttpOnly, Secure, SameSite=Lax and lasts 60 days: closing the browser does not sign out', async () => {
  const r = rig();
  await member(r);
  const out = await r.call({ action: 'login', id: 'ada.obi', password: PW }, { dev: 'b' });
  const sid = cookieLine(out, 'sr_sid');
  assert.match(sid, /HttpOnly/); assert.match(sid, /Secure/); assert.match(sid, /SameSite=Lax/); assert.match(sid, /Max-Age=5184000/);
  assert.doesNotMatch(cookieLine(out, 'sr_in'), /HttpOnly/);            // the readable flag holds no secret
  assert.doesNotMatch(JSON.stringify(out.json), new RegExp(r.jars.b.sr_sid));  // the token never appears in a response body
  assert.equal([...r.db.kv.keys()].some((k) => k.includes(r.jars.b.sr_sid)), false);   // only its hash is stored
});

test('a member who comes back over weeks stays signed in; the token rotates and the old one hands over', async () => {
  const r = rig();
  await member(r);
  const first = r.jars.a.sr_sid;
  for (let week = 1; week <= 8; week++) {
    r.tick(7 * DAY);
    const me = await r.call({ action: 'me' }, { method: 'POST' });
    assert.equal(me.status, 200, `week ${week}`);
  }
  assert.notEqual(r.jars.a.sr_sid, first);
  // rotation: a day later the next request gets a new token, and a second tab still holding the old one is handed the new one
  r.tick(DAY + 1000);
  const old = r.jars.a.sr_sid;
  const rot = await r.call({ action: 'me' });
  assert.ok(cookieLine(rot, 'sr_sid')); const fresh = r.jars.a.sr_sid; assert.notEqual(fresh, old);
  const tab2 = await r.call({ action: 'me' }, { cookie: `sr_sid=${old}`, keepJar: true });
  assert.equal(tab2.status, 200);
  assert.equal(cookieLine(tab2, 'sr_sid').split(';')[0], `sr_sid=${fresh}`);
  r.tick(11 * 60 * 1000);
  assert.equal((await r.call({ action: 'me' }, { cookie: `sr_sid=${old}`, keepJar: true })).status, 401);   // after the grace period the old token is dead
  assert.equal((await r.call({ action: 'me' })).status, 200);
});

test('a network hiccup does not sign anyone out: the lost rotation reply is recovered from the old token', async () => {
  const r = rig();
  await member(r);
  r.tick(DAY + 1000);
  const old = r.jars.a.sr_sid;
  await r.call({ action: 'me' }, { keepJar: true });                    // reply lost: the browser never saw the new cookie
  const again = await r.call({ action: 'me' });
  assert.equal(again.status, 200); assert.notEqual(r.jars.a.sr_sid, old);
});

test('60 days without a visit ends the session', async () => {
  const r = rig();
  await member(r);
  r.tick(61 * DAY);
  const out = await r.call({ action: 'me' });
  assert.equal(out.status, 401); assert.match(cookieLine(out, 'sr_sid'), /Max-Age=0/);
});

test('sign out ends the session on the server: the old cookie cannot be reused', async () => {
  const r = rig();
  await member(r);
  const tok = r.jars.a.sr_sid;
  const out = await r.call({ action: 'logout' });
  assert.match(cookieLine(out, 'sr_sid'), /Max-Age=0/);
  assert.equal((await r.call({ action: 'me' }, { cookie: `sr_sid=${tok}` })).status, 401);
});

test('devices: list them, sign one out, sign out everywhere', async () => {
  const r = rig();
  await member(r);
  await r.call({ action: 'login', id: 'ada.obi', password: PW }, { dev: 'phone', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Mobile Safari/604.1' });
  await r.call({ action: 'login', id: 'ada.obi', password: PW }, { dev: 'tablet' });
  const list = (await r.call({ action: 'sessions' })).json.sessions;
  assert.equal(list.length, 3); assert.equal(list[0].current, true);
  assert.ok(list.some((s) => s.dev === 'Safari on iPhone'));
  assert.equal(JSON.stringify(list).includes(r.jars.phone.sr_sid), false);
  const phone = list.find((s) => s.dev === 'Safari on iPhone');
  assert.equal((await r.call({ action: 'revoke', sid: phone.sid })).status, 200);
  assert.equal((await r.call({ action: 'me' }, { dev: 'phone' })).status, 401);
  assert.equal((await r.call({ action: 'me' }, { dev: 'tablet' })).status, 200);
  await r.call({ action: 'logout', everywhere: true });
  assert.equal((await r.call({ action: 'me' }, { dev: 'tablet' })).status, 401);
});

/* ---------------- recovery ---------------- */

test('forgot password: same answer for unknown accounts; the link is single-use, lasts 30 minutes and signs out every device', async () => {
  const r = rig();
  await member(r);
  await r.call({ action: 'login', id: 'ada.obi', password: PW }, { dev: 'b' });
  const n = r.mail.length;
  const unknown = await r.call({ action: 'forgot', email: 'nobody@example.com' }, { dev: 'z' });
  assert.equal(unknown.status, 200); assert.equal(r.mail.length, n);
  const known = await r.call({ action: 'forgot', email: 'ada.obi' }, { dev: 'z' });
  assert.deepEqual(known.json, unknown.json); assert.equal(r.mail.length, n + 1);
  const t = r.tokenIn('reset');
  assert.equal((await r.call({ action: 'reset_check', token: t }, { dev: 'z' })).json.valid, true);
  assert.equal((await r.call({ action: 'reset', token: t, password: 'password123' }, { dev: 'z' })).status, 400);       // weak: refused, link kept
  const ok = await r.call({ action: 'reset', token: t, password: 'a new calm morning' }, { dev: 'z' });
  assert.equal(ok.status, 200);
  assert.equal((await r.call({ action: 'reset', token: t, password: 'another calm morning' }, { dev: 'z' })).status, 400);   // single use
  assert.equal((await r.call({ action: 'me' }, { dev: 'a' })).status, 401);
  assert.equal((await r.call({ action: 'me' }, { dev: 'b' })).status, 401);
  assert.equal((await r.call({ action: 'login', id: 'ada.obi', password: PW }, { dev: 'c' })).status, 401);
  assert.equal((await r.call({ action: 'login', id: 'ada.obi', password: 'a new calm morning' }, { dev: 'c' })).status, 200);
  assert.match(r.mail[r.mail.length - 1].subject, /password was changed/);
  await r.call({ action: 'forgot', email: 'ada@example.com' }, { dev: 'z' });
  r.tick(31 * 60 * 1000);
  assert.equal((await r.call({ action: 'reset_check', token: r.tokenIn('reset') }, { dev: 'z' })).json.valid, false);
});

test('an older reset link stops working once the password changes', async () => {
  const r = rig();
  await member(r);
  await r.call({ action: 'forgot', email: 'ada@example.com' }, { dev: 'z' });
  const t = r.tokenIn('reset');
  await r.call({ action: 'password', current: PW, password: 'changed it myself today' });
  assert.equal((await r.call({ action: 'reset', token: t, password: 'a different phrase now' }, { dev: 'z' })).status, 400);
});

test('change password needs the current one and signs out the other devices only', async () => {
  const r = rig();
  await member(r);
  await r.call({ action: 'login', id: 'ada.obi', password: PW }, { dev: 'b' });
  assert.equal((await r.call({ action: 'password', current: 'not it at all', password: 'a brand new phrase' })).status, 400);
  const ok = await r.call({ action: 'password', current: PW, password: 'a brand new phrase' });
  assert.equal(ok.status, 200); assert.equal(ok.json.signedOutOthers, 1);
  assert.equal((await r.call({ action: 'me' })).status, 200);
  assert.equal((await r.call({ action: 'me' }, { dev: 'b' })).status, 401);
});

test('change email: confirmed from the new address, the old one is told, and sign-in follows', async () => {
  const r = rig();
  await member(r);
  assert.equal((await r.call({ action: 'email', password: 'wrong one here', email: 'new@example.com' })).status, 400);
  const out = await r.call({ action: 'email', password: PW, email: 'New@Example.com' });
  assert.equal(out.status, 200); assert.equal(out.json.pending, 'new@example.com');
  const toNew = r.mail.find((m) => m.to[0] === 'new@example.com'); assert.ok(toNew);
  assert.ok(r.mail.some((m) => m.to[0] === 'ada@example.com' && /change of email/i.test(m.subject)));
  const c = await r.call({ action: 'confirm_email', token: r.tokenIn('email') }, { dev: 'other' });
  assert.equal(c.status, 200); assert.equal(c.json.email, 'new@example.com');
  assert.equal((await r.call({ action: 'login', id: 'new@example.com', password: PW }, { dev: 'x' })).status, 200);
  assert.equal((await r.call({ action: 'login', id: 'ada@example.com', password: PW }, { dev: 'y' })).status, 401);
  assert.equal(r.db.kv.get(`sr:ix:e:${require('crypto').createHash('sha256').update('ada@example.com').digest('hex')}`), undefined);
});

test('email change to an address someone else has: same screen, no email sent to it', async () => {
  const r = rig();
  await member(r);
  await member(r, { name: 'Ben Cole', username: 'ben', email: 'ben@example.com' }, 'b');
  const n = r.mail.length;
  const out = await r.call({ action: 'email', password: PW, email: 'ben@example.com' });
  assert.equal(out.status, 200); assert.equal(r.mail.length, n);
});

/* ---------------- roles, admin, isolation ---------------- */

test('OWNER_EMAILS makes the owner an admin once confirmed; members cannot reach the admin', async () => {
  const r = rig();
  await member(r);
  const m = await r.admin({ action: 'accounts' });
  assert.equal(m.status, 401);
  const owner = await member(r, { name: 'The Owner', username: 'val.owner', email: 'owner@example.com' }, 'o');
  assert.equal(owner.role, 'admin'); assert.equal(owner.dashboard, 'admin.html');
  const list = await r.admin({ action: 'accounts' }, { dev: 'o' });
  assert.equal(list.status, 200); assert.equal(list.json.items.length, 2);
  assert.equal(JSON.stringify(list.json).includes('scrypt$'), false);   // no password hashes, ever
  assert.equal(list.json.items.find((x) => x.username === 'val.owner').grantedBy, 'OWNER_EMAILS');
});

test('admin: approve a counsellor application, suspend (ending sessions), reactivate; every step audited', async () => {
  const r = rig();
  const ada = await member(r);
  await member(r, { name: 'The Owner', username: 'val.owner', email: 'owner@example.com' }, 'o');
  assert.equal((await r.call({ action: 'apply', note: 'short' })).status, 400);
  assert.equal((await r.call({ action: 'apply', note: 'Licensed counsellor, eight years in pastoral care.' })).status, 200);
  const apps = await r.admin({ action: 'accounts', filter: 'applications' }, { dev: 'o' });
  assert.equal(apps.json.items.length, 1); assert.match(apps.json.items[0].application.note, /pastoral/);
  const up = await r.admin({ action: 'account_role', id: ada.id, role: 'counsellor' }, { dev: 'o' });
  assert.equal(up.json.item.role, 'counsellor'); assert.equal(up.json.item.application, null);
  assert.equal((await r.call({ action: 'me' })).json.user.dashboard, 'counsellor-desk.html');
  const sus = await r.admin({ action: 'account_status', id: ada.id, status: 'suspended' }, { dev: 'o' });
  assert.equal(sus.json.item.status, 'suspended');
  assert.equal((await r.call({ action: 'me' })).status, 401);
  const blocked = await r.call({ action: 'login', id: 'ada.obi', password: PW });
  assert.equal(blocked.status, 403); assert.equal(blocked.json.error.code, 'suspended');
  await r.admin({ action: 'account_status', id: ada.id, status: 'active' }, { dev: 'o' });
  assert.equal((await r.call({ action: 'login', id: 'ada.obi', password: PW })).status, 200);
  const log = (await r.admin({ action: 'audit' }, { dev: 'o' })).json.items.map((e) => `${e.by} ${e.act} ${e.target}`);
  assert.ok(log.includes('@val.owner role @ada.obi')); assert.ok(log.includes('@val.owner status @ada.obi')); assert.ok(log.includes('@ada.obi counsellor_apply @ada.obi'));
});

test('admins cannot change their own role or status; counsellors cannot use admin actions', async () => {
  const r = rig();
  const ada = await member(r);
  const owner = await member(r, { name: 'The Owner', username: 'val.owner', email: 'owner@example.com' }, 'o');
  assert.equal((await r.admin({ action: 'account_role', id: owner.id, role: 'member' }, { dev: 'o' })).json.error.code, 'self');
  assert.equal((await r.admin({ action: 'account_status', id: owner.id, status: 'suspended' }, { dev: 'o' })).json.error.code, 'self');
  await r.admin({ action: 'account_role', id: ada.id, role: 'counsellor' }, { dev: 'o' });
  assert.equal((await r.admin({ action: 'account_role', id: ada.id, role: 'admin' })).status, 401);
});

test('admin can revoke every session of an account', async () => {
  const r = rig();
  const ada = await member(r);
  await member(r, { name: 'The Owner', username: 'val.owner', email: 'owner@example.com' }, 'o');
  const out = await r.admin({ action: 'account_revoke', id: ada.id }, { dev: 'o' });
  assert.equal(out.json.ended, 1);
  assert.equal((await r.call({ action: 'me' })).status, 401);
});

test('one account cannot see another account\'s data', async () => {
  const r = rig();
  await member(r);
  await member(r, { name: 'Ben Cole', username: 'ben', email: 'ben@example.com' }, 'b');
  await r.call({ action: 'sync', changes: { notes: { n1: { v: { id: 'n1', title: 'Private', txt: 'Only Ada', t: 1, u: 1 }, at: 1 } } } });
  const ben = await r.call({ action: 'me' }, { dev: 'b' });
  assert.deepEqual(ben.json.data.notes, {});
  assert.equal((await r.call({ action: 'me' })).json.data.notes.n1.txt, 'Only Ada');
});

test('delete needs the password, then frees the username and email', async () => {
  const r = rig();
  await member(r);
  assert.equal((await r.call({ action: 'delete', confirm: true, password: 'not my password' })).status, 400);
  assert.equal((await r.call({ action: 'delete', confirm: true, password: PW })).status, 200);
  assert.equal((await r.call({ action: 'check', username: 'ada.obi' })).json.available, true);
  assert.equal((await r.call(reg(), { dev: 'n' })).status, 200);
});

test('phase-one My Space data is adopted on first sign-in', async () => {
  const r = rig();
  const h = require('crypto').createHash('sha256').update('ada@example.com').digest('hex');
  r.db.kv.set(`sr:m:${h}`, JSON.stringify({ email: 'ada@example.com', created: 1, sv: 1, data: { journal: { 3: { v: 'kept', at: 5 } } } }));
  await member(r);
  assert.equal((await r.call({ action: 'me' })).json.data.journal['3'], 'kept');
  assert.equal(r.db.kv.has(`sr:m:${h}`), false);
});

/* ---------------- the desk and the Edifying Room ---------------- */

test('the desk accepts counsellors and admins only, and two people cannot share a desk name', async () => {
  const r = rig();
  const ada = await member(r);
  const owner = await member(r, { name: 'The Owner', username: 'val.owner', email: 'owner@example.com' }, 'o');
  const desk = (dev) => accounts.deskIdentity(r.headers(dev), { env: ENV, run: r.db.run, now: r.now });
  assert.equal((await desk('a')).denied, 'role');
  assert.equal((await desk('o')).name, 'The Owner');
  await r.admin({ action: 'account_role', id: ada.id, role: 'counsellor' }, { dev: 'o' });
  assert.equal((await desk('a')).name, 'Ada Obi');
  const twin = await member(r, { name: 'Ada Obi', username: 'ada.two', email: 'two@example.com' }, 't');
  await r.admin({ action: 'account_role', id: twin.id, role: 'counsellor' }, { dev: 'o' });
  assert.equal((await desk('t')).denied, 'name');
  await r.call({ action: 'profile', name: 'Ada Obi B.' }, { dev: 't' });
  assert.equal((await desk('t')).name, 'Ada Obi B.');
  assert.equal(owner.role, 'admin');
});

test('a signed-in member sees their own Edifying Room requests and where they stand; counsellors see only those assigned to them', async () => {
  const r = rig();
  const ada = await member(r);
  await member(r, { name: 'Ben Cole', username: 'ben', email: 'ben@example.com' }, 'b');
  const owner = await member(r, { name: 'The Owner', username: 'val.owner', email: 'owner@example.com' }, 'o');
  const pipeline = async (cmds) => cmds.map(r.db.exec);
  const submit = (dev, extra = {}) => handleTearingRoom({ method: 'POST', headers: r.headers(dev), body: { channel: 'text', name: 'Ada', email: 'ada@example.com', consent: true, idem: require('crypto').randomBytes(10).toString('hex'), description: 'I would like to talk.', ...extra }, ip: '1.2.3.4' },
    { env: ENV, pipeline, now: r.now, log: () => {}, sessionUserId: (h) => accounts.sessionUserId(h, { env: ENV, run: r.db.run, now: r.now }) });
  const s = await submit('a');
  assert.equal(s.status, 200, JSON.stringify(s.json)); assert.equal(s.json.linked, true);
  const anon = await submit('nobody');
  assert.equal(anon.json.linked, false);
  let mine = (await r.call({ action: 'requests' })).json.requests;
  assert.equal(mine.length, 1); assert.equal(mine[0].ref, s.json.ref); assert.equal(mine[0].status, 'received');
  assert.deepEqual((await r.call({ action: 'requests' }, { dev: 'b' })).json.requests, []);
  // Ben becomes a counsellor; the request is assigned to him, then to nobody else
  const benId = JSON.parse(r.db.kv.get('sr:u:' + r.db.kv.get('sr:ix:u:ben'))).id;
  await r.admin({ action: 'account_role', id: benId, role: 'counsellor' }, { dev: 'o' });
  const as = await r.admin({ action: 'assign', kind: 'requests', ref: s.json.ref, to: 'ben@example.com' }, { dev: 'o' });
  assert.equal(as.status, 200, JSON.stringify(as.json));
  mine = (await r.call({ action: 'requests' })).json.requests;
  assert.equal(mine[0].status, 'assigned'); assert.equal(mine[0].with, 'Ben');
  const benDesk = await r.call({ action: 'desk_requests' }, { dev: 'b' });
  assert.equal(benDesk.json.requests.length, 1); assert.equal(benDesk.json.requests[0].text, 'I would like to talk.');
  assert.equal((await r.call({ action: 'desk_requests' })).status, 403);                         // Ada is a member
  assert.equal((await r.call({ action: 'desk_requests' }, { dev: 'o' })).json.requests.length, 0);   // not assigned to the owner
  assert.equal((await r.call({ action: 'desk_handled', ref: s.json.ref }, { dev: 'o' })).status, 404);
  assert.equal((await r.call({ action: 'desk_handled', ref: s.json.ref }, { dev: 'b' })).status, 200);
  assert.equal((await r.call({ action: 'requests' })).json.requests[0].status, 'handled');
  assert.equal(ada.role, 'member'); assert.equal(owner.role, 'admin');
});

test('no email service: sign-up and reset say so plainly; signing in still works', async () => {
  const r = rig();
  await member(r);
  const r2 = { ...r };
  const env = { ...ENV, RESEND_API_KEY: '' };
  const call = (body) => accounts.handleAccounts({ method: 'POST', headers: r.headers('a'), body, ip: '1.1.1.1' }, { ...r.deps, env });
  assert.equal((await call(reg({ username: 'new.person', email: 'n@example.com' }))).status, 503);
  assert.equal((await call({ action: 'forgot', email: 'ada@example.com' })).status, 503);
  assert.equal((await call({ action: 'login', id: 'ada.obi', password: PW })).status, 200);
  assert.ok(r2);
});

test('requests from another site, or without the site header, are refused', async () => {
  const r = rig();
  assert.equal((await r.call(reg(), { headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await r.call(reg(), { headers: { 'x-clarity-client': '0' } })).status, 403);
});

test('device labels are short and readable', () => {
  assert.equal(accounts.deviceLabel(UA), 'Chrome on Windows');
  assert.equal(accounts.deviceLabel('Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537.36'), 'Chrome on Android');
  assert.equal(accounts.deviceLabel(''), 'A browser');
});

test('passwords are stored as salted scrypt hashes and checked in constant time', async () => {
  const h1 = await accounts.hashPassword(PW), h2 = await accounts.hashPassword(PW);
  assert.match(h1, /^scrypt\$16384\$8\$1\$/); assert.notEqual(h1, h2);
  assert.equal(await accounts.checkPassword(PW, h1), true);
  assert.equal(await accounts.checkPassword(PW + 'x', h1), false);
  assert.equal(await accounts.checkPassword(PW, null), false);
});
