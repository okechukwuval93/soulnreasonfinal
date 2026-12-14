'use strict';
// Member accounts end to end: the REAL handler behind a real browser, with stand-ins only for Upstash (in-memory, durable-flagged) and Resend (captured).
const { chromium } = require('playwright');
let pass = 0, fail = 0; const failed = [];
const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; failed.push(n); console.log('FAIL', n); } };
const members = require('../lib/members');
Object.assign(process.env, { SESSION_SECRET: 'e2e-session-secret-that-is-long-enough-123', RESEND_API_KEY: 're_e2e', MAIL_FROM: 'Soul and Reason <hello@example.com>' });
const kv = members.createMemoryKv(); kv.durable = true; members.handleMember._kv = kv;
const mails = []; const realFetch = global.fetch;
global.fetch = async (url, init) => { if (String(url).startsWith('https://api.resend.com')) { mails.push(JSON.parse(init.body)); return { ok: true, json: async () => ({}) }; } return realFetch(url, init); };
const dev = require('./dev-server');
const tokenUrl = () => /(http[^\s]*#t=[A-Za-z0-9_-]+)/.exec(mails[mails.length - 1].text)[1];

(async () => {
  const srv = await dev.start(); const b = await chromium.launch();
  const mk = async () => { const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} }); const p = await c.newPage(); p.on('dialog', (d) => d.accept()); p._err = []; p.on('pageerror', (e) => p._err.push(e.message)); p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) p._err.push(m.text()); }); return { c, p }; };
  const A = await mk(), B = await mk(); const a = A.p, bp = B.p;
  const visible = (p, id) => p.evaluate((i) => !document.getElementById(i).hidden, id);
  const signInVia = async (p, email) => {
    await p.goto(srv.url + '/space.html'); await p.fill('#spEmail', email); await p.click('#spSignBtn');
    await p.waitForFunction(() => /Check your email/.test(document.getElementById('spSignMsg').textContent), null, { timeout: 5000 });
    const before = mails.length; await p.goto(tokenUrl().replace(/^http[^#]*/, srv.url + '/space.html'));
    await p.waitForFunction(() => !document.getElementById('spIn').hidden, null, { timeout: 8000 }); return before;
  };

  // Device A: local data first, then sign in
  await a.goto(srv.url + '/space.html');
  ok('signed out: sign-in form shown, dashboard hidden', await visible(a, 'spOut') && !(await visible(a, 'spIn')));
  await a.evaluate(() => { localStorage.setItem('sr-word-last', JSON.stringify({ n: 12, s: 'january-2027', t: 'Day twelve title', at: Date.now() })); localStorage.setItem('sr-journal', JSON.stringify({ 12: 'my line for day twelve' })); localStorage.setItem('sr-sealed', JSON.stringify([10, 11, 12])); });
  await a.fill('#spTitle', 'From device A'); await a.fill('#spText', 'a private thought'); await a.click('#spSaveNote');
  await a.fill('#spEmail', 'not-an-email'); await a.click('#spSignBtn');
  ok('bad email is refused in the page', /valid email/i.test(await a.textContent('#spSignMsg')) && mails.length === 0);
  await a.fill('#spEmail', 'Reader@Example.com'); await a.click('#spSignBtn');
  await a.waitForFunction(() => /Check your email/.test(document.getElementById('spSignMsg').textContent), null, { timeout: 5000 });
  ok('sign-in link emailed to the lower-cased address', mails.length === 1 && mails[0].to[0] === 'reader@example.com' && /sign-in link/i.test(mails[0].subject));
  const link = tokenUrl();
  await a.goto(link.replace(/^http[^#]*/, srv.url + '/space.html'));
  await a.waitForFunction(() => !document.getElementById('spIn').hidden, null, { timeout: 8000 });
  ok('link signs in: dashboard shows the email', (await a.textContent('#spWho')) === 'reader@example.com' && !(await visible(a, 'spOut')));
  ok('token is removed from the address bar', !/#t=/.test(a.url()));
  const ck = await A.c.cookies(srv.url); const sess = ck.find((x) => x.name === 'sr_session'), flag = ck.find((x) => x.name === 'sr_in');
  ok('session cookie is HttpOnly and not readable by scripts', sess && sess.httpOnly && !(await a.evaluate(() => /sr_session/.test(document.cookie))) && flag && flag.value === '1');
  await a.waitForFunction(() => /in sync/i.test(document.getElementById('spSyncState').textContent), null, { timeout: 8000 });
  const recKey = [...kv._m.keys()].find((k) => k.startsWith('sr:m:')); const rec = JSON.parse(kv._m.get(recKey).v);
  ok('server now holds the note, journal line, sealed days and place', Object.keys(rec.data.notes).length === 1 && rec.data.journal[12] && rec.data.journal[12].v === 'my line for day twelve' && Object.keys(rec.data.sealed).length === 3 && rec.data.last.last.v.n === 12);
  ok('link cannot be used twice', await (async () => { const x = await bp.goto(srv.url + '/space.html'); await bp.goto(link.replace(/^http[^#]*/, srv.url + '/space.html')); await bp.waitForTimeout(1200); return /expired|already used|not valid/i.test(await bp.textContent('#spSignMsg')) && await visible(bp, 'spOut'); })());

  // Device B: sign in, receive everything
  await signInVia(bp, 'reader@example.com');
  await bp.waitForFunction(() => document.querySelectorAll('#spNotes .sp-note').length === 1, null, { timeout: 8000 });
  ok('device B receives the reflection', /a private thought/.test(await bp.textContent('#spNotes')));
  ok('device B shows The Word place, days read and lines', /Day 12/.test(await bp.textContent('#spWord')) && /3 days read in stillness/.test(await bp.textContent('#spWord')) && /1 line written/.test(await bp.textContent('#spWord')));
  ok('device B local keys restored for The Word pages', await bp.evaluate(() => JSON.parse(localStorage.getItem('sr-journal'))[12] === 'my line for day twelve' && JSON.parse(localStorage.getItem('sr-sealed')).length === 3 && JSON.parse(localStorage.getItem('sr-word-last')).n === 12));
  await bp.goto(srv.url + '/index.html'); await bp.waitForTimeout(1200);
  ok('home page "continue" slot reflects the place from the other device', await bp.evaluate(() => { const s = document.getElementById('resumeSlot'); return !!s && !s.hidden && /Day 12/.test(s.textContent); }));

  // Two-way: B adds, A receives; A deletes, B loses it
  await bp.goto(srv.url + '/space.html'); await bp.waitForSelector('#spNotes .sp-note');
  await bp.fill('#spTitle', 'From device B'); await bp.fill('#spText', 'thought written on B'); await bp.click('#spSaveNote'); await bp.click('#spSyncNow');
  await bp.waitForFunction(() => /^In sync/.test(document.getElementById('spAcctMsg').textContent), null, { timeout: 8000 });
  await a.click('#spSyncNow'); await a.waitForFunction(() => document.querySelectorAll('#spNotes .sp-note').length === 2, null, { timeout: 8000 });
  ok('A receives the note written on B', /thought written on B/.test(await a.textContent('#spNotes')));
  await a.click('#spNotes .sp-note:has-text("From device A") >> text=Delete'); await a.click('#spSyncNow');
  await a.waitForFunction(() => /^In sync/.test(document.getElementById('spAcctMsg').textContent), null, { timeout: 8000 });
  await bp.click('#spSyncNow'); await bp.waitForFunction(() => document.querySelectorAll('#spNotes .sp-note').length === 1, null, { timeout: 8000 });
  ok('deleting on A removes it on B (and it does not come back)', !/private thought/.test(await bp.textContent('#spNotes')));

  // Export, then sign out keeps local data
  const dl = a.waitForEvent('download'); await a.click('#spAcctExport'); const d = await dl;
  ok('account export downloads as JSON', d.suggestedFilename() === 'soul-and-reason-account-data.json');
  await a.click('#spLogout'); await a.waitForFunction(() => !document.getElementById('spOut').hidden);
  ok('sign out returns to the form and keeps the device copy', await a.evaluate(() => !!localStorage.getItem('sr_space_v1') && !/sr_in=1/.test(document.cookie)));
  ok('signed-out session is really gone on the server', (await a.evaluate(async () => (await fetch('/api/member', { headers: { 'x-clarity-client': '1' }, credentials: 'same-origin' })).status)) === 401);

  // Sign out everywhere ends the other device's session
  await signInVia(a, 'reader@example.com');
  await bp.click('#spLogoutAll'); await bp.waitForFunction(() => !document.getElementById('spOut').hidden);
  await a.click('#spSyncNow'); await a.waitForFunction(() => !document.getElementById('spOut').hidden, null, { timeout: 8000 });
  ok('"sign out everywhere" signs device A out too', await visible(a, 'spOut'));

  // Delete the account
  await signInVia(bp, 'reader@example.com'); await bp.click('#spDelete');
  await bp.waitForFunction(() => !document.getElementById('spOut').hidden, null, { timeout: 8000 });
  ok('deleting the account removes the stored record', ![...kv._m.keys()].some((k) => k.startsWith('sr:m:')));
  ok('no script or CSP errors on either device', A.p._err.length === 0 && B.p._err.length === 0);
  if (A.p._err.length || B.p._err.length) console.log([...A.p._err, ...B.p._err].join('\n'));
  await b.close(); srv.server.close();
  console.log(`\n${pass} passed, ${fail} failed`); if (fail) { console.log(failed.join('\n')); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
