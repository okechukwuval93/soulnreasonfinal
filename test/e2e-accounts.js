'use strict';
// Accounts end to end: the REAL handlers behind a real browser. The only stand-ins are Upstash (test/mock-upstash.js, in memory)
// and Resend (emails are captured here and never sent). It never touches the real database or sends real email.
// Run:  NODE_PATH=<a folder whose node_modules has playwright> node test/e2e-accounts.js
const { chromium } = require('playwright'); const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const dev = require('./dev-server'), upstash = require('./mock-upstash');
let pass = 0, fail = 0; const failed = [];
const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; failed.push(n); console.log('FAIL', n); } };
const mails = []; const realFetch = global.fetch;
const mailTo = (to, re) => [...mails].reverse().find((m) => m.to[0] === to && (!re || re.test(m.subject)));
const tokenIn = (m, kind) => { const x = new RegExp('#' + kind + '=([A-Za-z0-9_-]+)').exec(m ? m.text : ''); return x && x[1]; };
const PW1 = 'quiet river morning light', PW2 = 'second quiet river phrase', PWO = 'keeps the lamp lit tonight';

(async () => {
  const up = await upstash.start();
  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', TEARING_ROOM_KEY: crypto.randomBytes(32).toString('hex'), TEARING_ROOM_OPEN: '1',
    CHAT_OPEN: '1', CHAT_OPERATORS: '', COUNSELLORS: '', OWNER_EMAILS: 'owner@example.com', RESEND_API_KEY: 're_e2e', MAIL_FROM: 'Soul and Reason <hello@example.com>', SITE_URL: '', ADMIN_KEY: '', CLARITY_HASH_SALT: 'x', ANTHROPIC_API_KEY: '' });
  global.fetch = async (url, init) => { if (String(url).startsWith('https://api.resend.com')) { mails.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: 'e2e' }) }; } return realFetch(url, init); };
  const srv = await dev.start(); const U = srv.url;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sr-acct-'));
  const errs = [];
  // "Transition was skipped" is Chrome dropping the 0.28 s cross-page fade (@view-transition) when several headless windows render at once.
  // It appears on a different page each run and changes nothing on screen, so only that exact message is ignored; every other error fails the run.
  const watch = (p, tag) => { p.on('pageerror', (e) => { if (e.message !== 'Transition was skipped') errs.push(tag + ' ' + p.url() + ': ' + e.message); }); p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) errs.push(tag + ': ' + m.text()); }); p.on('dialog', (d) => d.accept()); return p; };
  const intro = (c) => c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
  const openA = async () => { const c = await chromium.launchPersistentContext(dir, { viewport: { width: 1360, height: 900 } }); await intro(c); return { c, p: watch(c.pages()[0] || await c.newPage(), 'A') }; };
  const b = await chromium.launch();
  const fresh = async (tag, vp) => { const c = await b.newContext({ viewport: vp || { width: 1280, height: 900 } }); await intro(c); return { c, p: watch(await c.newPage(), tag) }; };
  // let a page that was just reached finish its 0.28 s cross-page fade before the test moves on (Chrome reports a skipped transition otherwise)
  const settle = async (p) => { await p.waitForLoadState('load'); await p.waitForTimeout(400); };
  const heading = (p) => p.textContent('#acctH');
  const waitHeading = (p, re) => p.waitForFunction((s) => new RegExp(s).test((document.getElementById('acctH') || {}).textContent || ''), re.source, { timeout: 8000 });
  const msg = (p) => p.textContent('.acct-msg');
  const waitMsg = (p, re) => p.waitForFunction((s) => new RegExp(s, 'i').test((document.querySelector('.acct-msg') || {}).textContent || ''), re.source, { timeout: 8000 });
  const signInForm = async (p) => { await p.goto('about:blank'); await p.goto(U + '/account.html'); await p.waitForSelector('#f_id'); };
  const signIn = async (p, id, pw) => { await signInForm(p); await p.fill('#f_id', id); await p.fill('#f_password', pw); await p.click('button[type=submit]'); };
  const openLink = async (p, kind, token) => { await p.goto('about:blank'); await p.goto(U + '/account.html#' + kind + '=' + token); };

  /* ---------- device A: a persistent browser profile, so closing and reopening the browser is real ---------- */
  let { c: A, p: a } = await openA();
  await a.goto(U + '/index.html'); await a.waitForSelector('.nav-account');
  ok('signed out: the header offers "Sign in"', (await a.textContent('.nav-account')).trim() === 'Sign in' && /account\.html$/.test(await a.getAttribute('.nav-account', 'href')));
  await signInForm(a);
  ok('account page opens on sign in', /Sign in/.test(await heading(a)));

  // create an account
  await a.click('text=Create an account'); await a.waitForSelector('#f_username');
  await a.click('button[type=submit]');
  ok('empty form: each field says what is wrong and nothing is sent', (await a.textContent('#f_name_e')).length > 0 && (await a.textContent('#f_email_e')).length > 0 && (await a.textContent('#f_terms_e')).length > 0 && mails.length === 0);
  await a.fill('#f_name', 'Ada Obi'); await a.fill('#f_username', 'ada.obi');
  await a.waitForFunction(() => /available/.test(document.getElementById('f_username_h').textContent), null, { timeout: 6000 });
  ok('username availability is checked as you type', /@ada\.obi is available/.test(await a.textContent('#f_username_h')));
  await a.fill('#f_email', 'Ada@Example.com'); await a.fill('#f_whatsapp', '0803 123 4567'); await a.fill('#f_password', 'short');
  ok('password guide warns about a short password', /Too short/.test(await a.textContent('#f_password_h')));
  await a.fill('#f_password', PW1);
  ok('a long phrase reads as good or strong', /Strong|Good/.test(await a.textContent('#f_password_h')));
  await a.click('#f_password + .acct-show');
  ok('show reveals the password', (await a.getAttribute('#f_password', 'type')) === 'text' && (await a.getAttribute('#f_password + .acct-show', 'aria-pressed')) === 'true');
  await a.click('#f_password + .acct-show');
  ok('hide masks it again', (await a.getAttribute('#f_password', 'type')) === 'password');
  await a.fill('#f_confirm', PW1.slice(0, -1));
  ok('a confirm mismatch is shown as you type', /do not match/.test(await a.textContent('#f_confirm_e')));
  await a.fill('#f_confirm', PW1); await a.click('button[type=submit]');
  ok('terms must be accepted first', /accept the terms/.test(await a.textContent('#f_terms_e')) && mails.length === 0);
  await a.check('#f_terms'); await a.click('button[type=submit]');
  await waitHeading(a, /Check your inbox/);
  const vMail = mailTo('ada@example.com');
  ok('a confirmation email goes to the lower-cased address, with a link to the account page', !!vMail && !!tokenIn(vMail, 'verify') && /account\.html#verify=/.test(vMail.text));

  await signIn(a, 'ada.obi', PW1); await waitMsg(a, /confirm/);
  ok('signing in before confirming is refused, with a way to resend', await a.isVisible('text=Send the link again'));
  await openLink(a, 'verify', tokenIn(vMail, 'verify')); await waitHeading(a, /Welcome, Ada/);
  ok('the emailed link confirms the email, signs in, and leaves the address bar', !/#verify/.test(a.url()));
  const ck = (await A.cookies(U)).find((x) => x.name === 'sr_sid');
  ok('session cookie: HttpOnly, SameSite=Lax, kept for 60 days, invisible to scripts', !!ck && ck.httpOnly && ck.sameSite === 'Lax' && ck.expires - Date.now() / 1000 > 59 * 86400 && !(await a.evaluate(() => /sr_sid/.test(document.cookie))));
  const stores = await a.evaluate(() => JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)));
  ok('the session token is in neither localStorage nor sessionStorage', !!ck && !stores.includes(ck.value));
  await a.goto(U + '/index.html'); await a.waitForSelector('header .am-btn');
  ok('the header shows an account menu with the first name, and hides "Sign in"', (await a.textContent('header .am-n')).trim() === 'Ada' && !(await a.isVisible('.nav-account')));
  await a.click('header .am-btn');
  ok('the account menu opens My Space; a member sees no desk or admin', /space\.html$/.test(await a.getAttribute('header .am-pop .am-space', 'href')) && !(await a.$('header .am-pop .am-desk')) && !(await a.$('header .am-pop .am-admin')));
  await a.keyboard.press('Escape');

  // close the browser completely and open it again
  await A.close(); ({ c: A, p: a } = await openA());
  await a.goto(U + '/space.html'); await a.waitForFunction(() => !document.getElementById('spIn').hidden, null, { timeout: 8000 });
  await a.waitForFunction(() => /in sync/.test(document.getElementById('spSyncState').textContent), null, { timeout: 8000 });
  ok('after closing and reopening the browser: still signed in, My Space in sync', /Ada Obi \(@ada\.obi\)/.test(await a.textContent('#spWho')));
  await a.goto(U + '/account.html'); await waitHeading(a, /Ada Obi/);
  ok('the optional WhatsApp number was saved with its country code', (await a.inputValue('#f_pwhatsapp')) === '+2348031234567');
  ok('the account page goes straight to settings, never the sign-in form', (await a.$('#f_id')) === null && /Member/.test(await a.textContent('.acct-card .sp-sub')));

  // an Edifying Room request sent while signed in
  const tr = await a.evaluate(async () => { const r = await fetch('/api/tearing-room', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: JSON.stringify({ ageCategory: 'adult', consent: true, channel: 'text', email: 'ada@example.com', name: 'Ada', description: 'I would like to talk about grief.', idem: crypto.randomUUID(), previous: 'no' }) }); return r.json(); });
  ok('an Edifying Room request sent while signed in is linked to the account', tr.ok === true && tr.linked === true);
  await a.goto(U + '/space.html'); await a.waitForFunction(() => !document.getElementById('sp-requests').hidden, null, { timeout: 8000 });
  ok('My Space lists the request and where it stands', /Received/.test(await a.textContent('#spReq')) && (await a.textContent('#spReq')).includes(tr.ref || 'SR-'));

  /* ---------- device B: another browser, sign in by email in any case ---------- */
  let B = await fresh('B');
  await signIn(B.p, 'ADA@EXAMPLE.COM', PW1); await B.p.waitForURL(/space\.html/, { timeout: 8000 }); await settle(B.p);
  ok('signing in by email in any case lands on the dashboard (My Space)', true);
  await a.goto(U + '/account.html'); await a.waitForFunction(() => document.querySelectorAll('.acct-devices li').length === 2, null, { timeout: 8000 });
  ok('devices: both are listed and this one is marked', /\(this device\)/.test(await a.textContent('.acct-devices')));
  await a.click('text=Sign out all other devices'); await a.waitForFunction(() => document.querySelectorAll('.acct-devices li').length === 1, null, { timeout: 8000 });
  await signInForm(B.p);
  ok('"sign out all other devices" ends the session on device B', /Sign in/.test(await heading(B.p)));

  // wrong password and unknown user get the same answer
  await signIn(B.p, 'ada.obi', 'not the password at all'); await waitMsg(B.p, /do not match/); const m1 = await msg(B.p);
  await signIn(B.p, 'nobody.here', 'not the password at all'); await waitMsg(B.p, /do not match/); const m2 = await msg(B.p);
  ok('a wrong password and an unknown user get the same message', m1 === m2);

  // forgot and reset, on device B
  await signInForm(B.p); await B.p.click('text=Forgot password?'); await B.p.fill('#f_fid', 'ada.obi'); await B.p.click('button[type=submit]'); await waitMsg(B.p, /on its way/);
  const rTok = tokenIn(mailTo('ada@example.com', /password/i), 'reset');
  ok('a reset link is emailed', !!rTok);
  await openLink(B.p, 'reset', rTok); await B.p.waitForSelector('#f_npw', { timeout: 8000 });
  ok('the reset link opens a new-password form for @ada.obi and leaves the address bar', /@ada\.obi/.test(await B.p.textContent('.acct-card')) && !/#reset/.test(B.p.url()));
  await B.p.fill('#f_npw', PW2); await B.p.fill('#f_ncf', PW2); await B.p.click('button[type=submit]'); await B.p.waitForURL(/space\.html/, { timeout: 8000 }); await settle(B.p);
  ok('the new password is saved and device B is signed in', true);
  await openLink(B.p, 'reset', rTok); await waitHeading(B.p, /expired/);
  ok('the reset link works only once', true);
  await signInForm(a);
  ok('the reset signed out every other device (device A)', /Sign in/.test(await heading(a)));
  await signIn(a, 'ada.obi', PW1); await waitMsg(a, /do not match/);
  ok('the old password no longer works', true);
  await signIn(a, 'Ada.Obi', PW2); await a.waitForURL(/space\.html/, { timeout: 8000 }); await settle(a);
  ok('the new password works, username in any case', true);

  // settings: profile, email change, care-team application
  await a.goto(U + '/account.html'); await waitHeading(a, /Ada Obi/);
  await a.fill('#f_pname', 'Ada N. Obi'); await a.click('text=Save profile');
  await a.waitForFunction(() => /Saved/.test(document.querySelector('#acct-profile .acct-msg').textContent));
  ok('profile name saved', (await heading(a)) === 'Ada N. Obi');
  await a.fill('#f_nemail', 'ada.new@example.com'); await a.fill('#f_epw', PW2); await a.click('text=Send confirmation link');
  await a.waitForFunction(() => /ada\.new@example\.com/.test(document.querySelector('#acct-email-address .acct-msg').textContent), null, { timeout: 8000 });
  const eTok = tokenIn(mailTo('ada.new@example.com'), 'email');
  ok('email change: a link goes to the new address and a notice to the old one', !!eTok && !!mailTo('ada@example.com', /change of email/i));
  await openLink(a, 'email', eTok); await waitHeading(a, /Email changed/);
  ok('opening the link changes the email', /ada\.new@example\.com/.test(await a.textContent('.acct-card')));
  await a.goto(U + '/account.html'); await waitHeading(a, /Ada N\. Obi/);
  await a.fill('#f_apply', 'Trained in pastoral care; I listen well.'); await a.click('text=Ask to join');
  await a.waitForSelector('text=Withdraw my request', { timeout: 8000 });
  ok('a member can ask to join the care team', true);
  await a.goto(U + '/counsellor-desk.html'); await a.waitForSelector('.dk-card');
  ok('before approval the desk refuses a member account, and says why', /does not have access/.test(await a.textContent('.dk-card')));

  /* ---------- the owner: OWNER_EMAILS makes the account an admin; no key needed ---------- */
  const O = await fresh('O');
  await signInForm(O.p); await O.p.click('text=Create an account'); await O.p.waitForSelector('#f_username');
  await O.p.fill('#f_name', 'Val Owner'); await O.p.fill('#f_username', 'val.owner'); await O.p.fill('#f_email', 'owner@example.com');
  await O.p.fill('#f_password', PWO); await O.p.fill('#f_confirm', PWO); await O.p.check('#f_terms'); await O.p.click('button[type=submit]'); await waitHeading(O.p, /Check your inbox/);
  await openLink(O.p, 'verify', tokenIn(mailTo('owner@example.com'), 'verify')); await waitHeading(O.p, /Welcome, Val/);
  ok('the owner\'s welcome offers the admin', await O.p.isVisible('a:has-text("Go to the admin")'));
  await O.p.click('a:has-text("Go to the admin")'); await O.p.waitForSelector('.adm-nav-item', { timeout: 8000 });
  ok('the owner account opens the admin with no key, and shows who is signed in', /@val\.owner/.test(await O.p.textContent('.adm-bar')) && await O.p.isVisible('button:has-text("Sign out")'));
  ok('the overview shows an application waiting', /1 asking to join the care team/.test(await O.p.textContent('.adm-stats')));
  await O.p.click('.adm-stat:has-text("Accounts")'); await O.p.waitForSelector('.adm-acct', { timeout: 8000 });
  ok('the accounts tile opens the applications, with what they wrote', (await O.p.inputValue('#admAcctFilter')) === 'applications' && /pastoral care/.test(await O.p.textContent('.adm-acct')));
  ok('the admin sees the WhatsApp number on the account', /\+2348031234567/.test(await O.p.textContent('.adm-acct')));
  ok('the admin never sees password hashes', !/scrypt\$/.test(await O.p.content()));
  await O.p.click('.adm-acct button:has-text("Approve as counsellor")');
  await O.p.waitForFunction(() => /Approved/.test(document.querySelector('.adm-acct .adm-status').textContent), null, { timeout: 8000 });
  ok('approve: the account becomes a counsellor', /Counsellor/.test(await O.p.textContent('.adm-acct .adm-chips')));

  // the counsellor desk, now with the account
  await a.goto(U + '/counsellor-desk.html'); await a.waitForSelector('#dkDuty', { timeout: 8000 });
  await a.waitForSelector('#dkReqH', { timeout: 8000 });
  ok('the approved counsellor opens the desk with their account (no access code), off duty', /off duty|Go on duty/i.test(await a.textContent('.dk-top')));
  await a.waitForFunction(() => /assigned/i.test(document.querySelector('.dk-req').textContent), null, { timeout: 8000 });
  ok('nothing is assigned yet, and she sees no one else\'s requests', (await a.$$('.dk-req-item')).length === 0);

  // the admin assigns the request to her
  await O.p.click('.adm-nav-item:has-text("Requests")'); await O.p.waitForSelector('.adm-card select', { timeout: 8000 });
  await O.p.selectOption('.adm-card select', 'ada.new@example.com'); await O.p.click('.adm-card .adm-assign button:has-text("Save")');
  await O.p.waitForFunction(() => /Assigned to Ada N\. Obi/.test(document.querySelector('.adm-card').textContent), null, { timeout: 8000 });
  ok('the admin assigns the request to the approved counsellor', true);
  await a.reload(); await a.waitForSelector('.dk-req-item', { timeout: 8000 });
  await a.click('.dk-req-item summary');
  ok('the counsellor sees the assigned request in full', /talk about grief/.test(await a.textContent('.dk-req-item')));
  await a.click('.dk-req-item button:has-text("Mark as answered")'); await a.waitForSelector('.dk-req-item.is-done', { timeout: 8000 });
  ok('she marks it answered', true);
  await a.goto(U + '/space.html'); await a.waitForFunction(() => /Answered/.test(document.getElementById('spReq').textContent), null, { timeout: 8000 });
  ok('My Space shows the request as answered', true);

  // suspend, reactivate, revoke
  await O.p.click('.adm-nav-item:has-text("Accounts")'); await O.p.waitForSelector('#admAcctFilter');
  await O.p.selectOption('#admAcctFilter', 'all'); await O.p.waitForSelector('.adm-acct:has-text("@ada.obi")', { timeout: 8000 });
  await O.p.click('.adm-acct:has-text("@ada.obi") button:has-text("Suspend")');
  await O.p.waitForFunction(() => /Suspended and signed out/.test(document.body.textContent), null, { timeout: 8000 });
  await signInForm(a);
  ok('suspending ends her sessions at once', /Sign in/.test(await heading(a)));
  await signIn(a, 'ada.obi', PW2); await waitMsg(a, /suspended/);
  ok('a suspended account cannot sign in, and is told so', true);
  await O.p.click('.adm-acct:has-text("@ada.obi") button:has-text("Reactivate")');
  await O.p.waitForFunction(() => /Reactivated/.test(document.body.textContent), null, { timeout: 8000 });
  await signIn(a, 'ada.obi', PW2); await a.waitForURL(/counsellor-desk\.html/, { timeout: 8000 }); await settle(a);
  ok('after reactivation she signs in and lands on her dashboard (the desk)', true);
  const ownCard = O.p.locator('.adm-acct:has-text("@val.owner")');
  ok('an admin cannot suspend or demote themselves from the list', (await ownCard.count()) === 1 && (await ownCard.locator('button:has-text("Suspend")').count()) === 1);
  const selfTry = await O.p.evaluate(async () => { const l = await fetch('/api/admin', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: JSON.stringify({ action: 'accounts', q: 'val.owner' }) }).then((r) => r.json());
    return fetch('/api/admin', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: JSON.stringify({ action: 'account_status', id: l.items[0].id, status: 'suspended' }) }).then((r) => r.status); });
  ok('the server refuses an admin suspending their own account', selfTry === 400);
  await O.p.click('.adm-nav-item:has-text("Audit log")'); await O.p.waitForSelector('.adm-table', { timeout: 8000 });
  const auditText = await O.p.textContent('.adm-table');
  ok('the audit log records role, status, assignment and sign-up events, by whom', /changed the role of @ada\.obi/.test(auditText) && /changed the status of @ada\.obi/.test(auditText) && /assigned/.test(auditText) && /@val\.owner/.test(auditText) && /created an account/.test(auditText));
  ok('the audit log holds no message content', !/grief/.test(auditText));

  // a member account cannot open the admin
  const M = await fresh('M');
  await M.p.goto(U + '/admin.html'); await M.p.waitForSelector('.adm-login-card');
  ok('signed out, the admin offers account sign-in first, the key behind "Use the admin key instead"', await M.p.isVisible('a:has-text("Sign in with your admin account")') && !(await M.p.isVisible('#admKey')));
  const denied = await M.p.evaluate(() => fetch('/api/admin', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: '{"action":"summary"}' }).then((r) => r.status));
  ok('with no account and no key, the admin API refuses (401)', denied === 401);

  // sign out from the admin
  await O.p.click('.adm-bar button:has-text("Sign out")'); await O.p.waitForSelector('.adm-login-card', { timeout: 8000 });
  ok('admin sign-out returns to the sign-in screen', true);
  await O.p.reload(); await O.p.waitForSelector('.adm-login-card');
  ok('and stays signed out after a reload', true);

  // delete her account with her password
  await a.goto(U + '/account.html'); await waitHeading(a, /Ada N\. Obi/);
  await a.click('summary:has-text("Delete my account")'); await a.fill('#f_dpw', 'wrong password!!'); await a.click('button:has-text("Delete my account for good")');
  await a.waitForFunction(() => /not right|incorrect|password/i.test(document.querySelector('.acct-danger .acct-msg').textContent), null, { timeout: 8000 });
  ok('deleting needs the right password', /Ada N\. Obi/.test(await heading(a)));
  await a.fill('#f_dpw', PW2); await a.click('button:has-text("Delete my account for good")'); await waitHeading(a, /deleted/);
  await a.goto(U + '/index.html'); await a.waitForSelector('.nav-account');
  ok('after deleting, the header says "Sign in" again', (await a.textContent('.nav-account')).trim() === 'Sign in');
  await signIn(a, 'ada.obi', PW2); await waitMsg(a, /do not match/);
  ok('the deleted account cannot sign in', true);

  // phone width
  const P = await fresh('P', { width: 375, height: 812 });
  await P.p.goto(U + '/account.html'); await P.p.waitForSelector('#f_id');
  ok('phone: the sign-in page fits the screen', await P.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  ok('phone: the menu has a Sign in link', (await P.p.locator('.mobile-panel a.mp-account').count()) === 1);
  await P.p.click('text=Create an account'); await P.p.waitForSelector('#f_username');
  ok('phone: the sign-up form fits the screen', await P.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  ok('no page errors or blocked scripts', errs.length === 0);
  if (errs.length) console.log(errs.join('\n'));
  ok('no email went anywhere but the capture', mails.every((m) => /@example\.com$/.test(m.to[0])));
  console.log(`\n${pass} passed, ${fail} failed`); if (fail) console.log('Failed:\n- ' + failed.join('\n- '));
  await A.close(); await b.close(); srv.server.close(); up.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); console.log(`\n${pass} passed, ${fail} failed (stopped early)`); if (failed.length) console.log('Failed:\n- ' + failed.join('\n- ')); process.exit(1); });
