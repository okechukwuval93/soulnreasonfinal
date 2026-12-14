'use strict';
// Counsellor accounts: emailed-link sign-in, no access code, resume where they left off, sign out. Real handlers, real browser.
const { chromium } = require('playwright'); const crypto = require('crypto');
const dev = require('./dev-server'); const upstash = require('./mock-upstash');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
const mails = []; const realFetch = global.fetch;
(async () => {
  const up = await upstash.start();
  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', TEARING_ROOM_KEY: crypto.randomBytes(32).toString('hex'), CHAT_OPEN: '1', CHAT_OPERATORS: '', COUNSELLORS: 'Ada Obi:ada@example.com', SESSION_SECRET: 'desk-e2e-session-secret-long-enough-1', RESEND_API_KEY: 're_e2e', MAIL_FROM: 'Soul and Reason <hello@example.com>', CLARITY_HASH_SALT: 'x', ANTHROPIC_API_KEY: '' });
  global.fetch = async (url, init) => { if (String(url).startsWith('https://api.resend.com')) { mails.push(JSON.parse(init.body)); return { ok: true, json: async () => ({}) }; } return realFetch(url, init); };
  const srv = await dev.start(); const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
  const p = await c.newPage(); const errs = [], hdrs = [];
  p.on('pageerror', (e) => errs.push(String(e))); p.on('dialog', (d) => d.accept());
  p.on('request', (r) => { if (/\/api\/chat-ops/.test(r.url())) hdrs.push(r.headers()); });

  await p.goto(srv.url + '/counsellor-desk.html'); await p.waitForSelector('#dkEmail');
  ok('desk offers email sign-in first, with the access code form still available', await p.isVisible('#dkEmail') && await p.isVisible('#dkSecret'));
  await p.fill('#dkEmail', 'someone@else.com'); await p.click('button:has-text("Email me a sign-in link")'); await p.waitForTimeout(600);
  const msgStranger = await p.textContent('#dkLinkMsg');
  ok('an unlisted address gets the same reply and no email is sent', /on the counsellor list/.test(msgStranger) && mails.length === 0);
  await p.fill('#dkEmail', 'ada@example.com'); await p.click('button:has-text("Email me a sign-in link")'); await p.waitForFunction(() => /on its way/.test(document.getElementById('dkLinkMsg').textContent));
  ok('a listed counsellor gets one email with a desk link', mails.length === 1 && /counsellor-desk\.html#t=/.test(mails[0].text));
  const link = /(http[^\s]*#t=[A-Za-z0-9_-]+)/.exec(mails[0].text)[1].replace(/^http[^#]*/, srv.url + '/counsellor-desk.html');
  await p.goto('about:blank'); await p.goto(link); await p.waitForSelector('#dkDuty', { timeout: 8000 });
  ok('link signs her in: name shown, token removed from the address bar, off duty', /Ada Obi/.test(await p.textContent('#dkWho')) && !/#t=/.test(p.url()) && /off duty/i.test(await p.textContent('#dkNote')));
  const ck = (await c.cookies(srv.url)).find((x) => x.name === 'sr_desk');
  ok('desk cookie is HttpOnly, SameSite=Strict and not readable by scripts', ck && ck.httpOnly && ck.sameSite === 'Strict' && !(await p.evaluate(() => /sr_desk/.test(document.cookie))));
  ok('no access code or name is sent: the cookie does the work', hdrs.length > 0 && hdrs.every((h) => !h['x-chat-operator-secret'] && !h['x-chat-operator-name']));

  // a visitor writes in; she goes on duty and takes the chat
  await p.click('#dkDuty'); await p.waitForTimeout(500);
  const started = await p.evaluate(async () => { const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: JSON.stringify({ action: 'start', ageCategory: 'adult', consent: true, name: 'Zed', text: 'hello there' }) }); return r.status; });
  ok('visitor can start a chat while she is on duty', started === 200);
  await p.waitForSelector('.dk-item.dk-waiting', { timeout: 10000 }); await p.click('.dk-item.dk-waiting');
  await p.click('button:has-text("Take this chat")'); await p.waitForFunction(() => { const t = document.querySelector('#dkText'); return t && !t.disabled; }, null, { timeout: 15000 });

  // "come back where she left off": a fresh page load (another tab or device with the session) reopens the chat, and she is NOT on duty
  await p.reload(); await p.waitForSelector('#dkDuty', { timeout: 8000 });
  await p.waitForFunction(() => /Welcome back/.test(document.getElementById('dkNote').textContent), null, { timeout: 8000 });
  ok('signed back in without a link, and the chat she had open is reopened', await p.evaluate(() => !!document.querySelector('.dk-item.is-open') || !!document.querySelector('.dk-pane textarea')));
  ok('resume never puts her back on duty', /off duty/i.test(await p.textContent('#dkNote')) && (await p.getAttribute('#dkDuty', 'aria-pressed')) === 'false');

  // sign out ends the session
  await p.click('button:has-text("Sign out"):not(:has-text("everywhere"))'); await p.waitForSelector('#dkEmail');
  ok('sign out returns to the sign-in screen', true);
  const me = await p.evaluate(async () => (await fetch('/api/member', { method: 'POST', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: JSON.stringify({ action: 'desk_me' }) })).status);
  ok('the desk session is gone on the server', me === 401);
  ok('desk is still noindex', /noindex/.test(await p.getAttribute('meta[name=robots]', 'content')));
  ok('no script errors', errs.length === 0); if (errs.length) console.log(errs.join('\n'));
  await b.close(); srv.server.close(); await up.close();
  console.log(`\n${pass} passed, ${fail} failed`); if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
