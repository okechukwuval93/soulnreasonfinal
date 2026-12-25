'use strict';
// Message chooser, identified messages, testimonies.
const { chromium } = require('playwright'); const crypto = require('crypto'); const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
const dev = require('./dev-server'); const upstash = require('./mock-upstash'); const { decrypt } = require('../lib/tearing-room');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
(async () => {
  for (const k of ['ANTHROPIC_API_KEY', 'UPSTASH_REDIS_REST_URL', 'TEARING_ROOM_OPEN', 'TEARING_ROOM_KEY', 'CHAT_OPEN', 'TESTIMONY_OPEN']) process.env[k] = '';
  const srv = await dev.start(); const b = await chromium.launch();
  const mk = async (o) => { const c = await b.newContext(o || { viewport: { width: 1280, height: 900 } }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
    const p = await c.newPage(); p.errors = []; p.posts = []; p.on('pageerror', (e) => p.errors.push(String(e))); p.on('request', (r) => { if (r.method() === 'POST' && /\/api\/testimony/.test(r.url())) p.posts.push(r.postData()); }); return { c, p }; };
  const decoded = (h, k) => decodeURIComponent((h.split(k + '=')[1] || '').split('&')[0]);

  // 1. without JavaScript everything stays visible
  { const c = await b.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } }); const p = await c.newPage(); await p.goto(srv.url + '/edifying-room.html');
    ok('no JS: both the direct panel and counsellor contacts are visible, chooser buttons are not', await p.isVisible('#tr-direct') && await p.isVisible('.tr-contact') && !(await p.isVisible('[data-choose]')));
    ok('no JS: testimony email fallback is there', await p.isVisible('#tmMount a[href^="mailto:"]')); await c.close(); }

  // 2. chooser with JS
  const { c, p } = await mk(); await p.goto(srv.url + '/edifying-room.html'); await p.waitForSelector('[data-choose="direct"]:visible');
  ok('chooser asks who to message, with two choices', /Who would you like to message/.test(await p.textContent('#tr-message')) && (await p.$$('[data-choose]')).length === 2);
  ok('before a choice is made, the direct panel is hidden but counsellor contact buttons are visible on every card', !(await p.isVisible('#tr-direct')) && (await p.$$eval('.tr-contact', (e) => e.filter((x) => x.offsetParent).length)) === 14);
  await p.click('[data-choose="direct"]');
  ok('direct: shows Soul and Reason WhatsApp and email', await p.isVisible('#tr-direct a[href*="wa.me"]') && await p.isVisible('#tr-direct a[href^="mailto:"]') && (await p.getAttribute('[data-choose="direct"]', 'aria-pressed')) === 'true');
  const wa = await p.getAttribute('#tr-direct a[href*="wa.me"]', 'href'), ml = await p.getAttribute('#tr-direct a[href^="mailto:"]', 'href');
  ok('direct WhatsApp opens with a line saying it is from the Soul and Reason Edifying Room', decoded(wa, 'text') === "Hello there, I'm reaching out to you from Soul and Reason Edifying Room");
  ok('direct email subject and body say it is from the Soul and Reason Edifying Room', decoded(ml, 'subject') === 'Soul and Reason Edifying Room' && decoded(ml, 'body').startsWith("Hello there, I'm reaching out to you from Soul and Reason Edifying Room"));
  await p.click('[data-choose="counsellor"]'); await p.waitForTimeout(500);
  ok('counsellor: shows every counsellor’s contact, hides the direct panel', (await p.$$eval('.tr-contact', (e) => e.filter((x) => x.offsetParent).length)) === 14 && !(await p.isVisible('#tr-direct')) && (await p.getAttribute('[data-choose="direct"]', 'aria-pressed')) === 'false');
  const first = await p.$eval('.tr-member .tr-contact a[href*="wa.me"]', (a) => a.getAttribute('href')), mail = await p.$eval('.tr-member .tr-contact a[href^="mailto:"]', (a) => a.getAttribute('href'));
  ok('each counsellor link opens with the custom Edifying Room hello', decoded(first, 'text') === "Hello there, I'm reaching out to you from Soul and Reason Edifying Room" && decoded(mail, 'subject') === 'Soul and Reason Edifying Room' && decoded(mail, 'body').startsWith("Hello there, I'm reaching out to you from Soul and Reason Edifying Room"));
  ok('counsellor choice scrolls the team into view', await p.evaluate(() => { const r = document.getElementById('tr-team').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }));
  ok('team text no longer says you cannot pick a counsellor', !/do not browse or pick/.test(await p.textContent('#tr-team')));

  // 3. testimonies, switched off
  await p.reload(); await p.waitForTimeout(500);
  ok('empty state is honest: no invented testimonies', /No testimonies are published yet/.test(await p.textContent('#tr-stories')) && (await p.$$('.tr-story')).length === 0);
  ok('closed: says online testimonies are not open and offers email', /not open yet/.test(await p.textContent('#tmMount')) && /testimony/.test(decoded(await p.getAttribute('#tmMount a', 'href'), 'subject')) && /Edifying Room/.test(decoded(await p.getAttribute('#tmMount a', 'href'), 'subject')) && !(await p.$('#tmMount form')));
  await c.close();

  // 4. switched on
  const up = await upstash.start(); const KEY = crypto.randomBytes(32).toString('hex');
  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', TEARING_ROOM_KEY: KEY, TESTIMONY_OPEN: '1', CLARITY_HASH_SALT: 'x' });
  const M = await mk(); const q = M.p; await q.goto(srv.url + '/edifying-room.html'); await q.waitForSelector('#tmMount button');
  await q.click('#tmMount button'); await q.waitForSelector('#tmStory');
  ok('form asks for testimony, issue, name, country, name display, optional email, consent', !!(await q.$('#tmIssue')) && !!(await q.$('#tmName')) && !!(await q.$('#tmCountry')) && !!(await q.$('#tmEmail')) && !!(await q.$('#tmConsent')) && (await q.$$('input[name=tmShow]')).length === 3);
  ok('name appears as Anonymous by default', await q.isChecked('input[name=tmShow][value=anonymous]'));
  await q.click('button:has-text("Send my testimony")'); ok('a testimony is required', /little more/.test(await q.textContent('.ch-err')) && q.posts.length === 0);
  await q.fill('#tmStory', 'I came carrying grief I could not name. I was listened to, and now I sleep again.'); await q.click('button:has-text("Send my testimony")'); ok('consent is required', /agree/.test(await q.textContent('.ch-err')) && q.posts.length === 0);
  await q.fill('#tmIssue', 'grief'); await q.fill('#tmName', 'Ada Obi'); await q.fill('#tmCountry', 'Ghana'); await q.check('input[name=tmShow][value=first]'); await q.fill('#tmEmail', 'ada@example.com'); await q.check('#tmConsent');
  up.state.fail = true; await q.click('button:has-text("Send my testimony")'); await q.waitForFunction(() => /NOT received/.test(document.querySelector('.ch-err').textContent));
  ok('store down: says NOT received and keeps the text', (await q.inputValue('#tmStory')).includes('grief I could not name')); up.state.fail = false;
  await q.click('button:has-text("Send my testimony")'); await q.waitForSelector('.tm-done');
  ok('success says received, waiting for review, NOT published, with a reference', /waiting for review/.test(await q.textContent('.tm-done')) && /NOT been published/.test(await q.textContent('.tm-done')) && /TM-[0-9A-F]{10}/.test(await q.textContent('.tm-done')));
  const ref = (await q.textContent('.tm-done')).match(/TM-[0-9A-F]{10}/)[0];
  const stored = decrypt(up.kv.get('tm:item:' + ref), Buffer.from(KEY, 'hex'));
  ok('stored fields match, encrypted at rest', stored.country === 'Ghana' && stored.issue === 'grief' && stored.showAs === 'first' && stored.name === 'Ada Obi' && !/grief|Ghana|Ada/.test(JSON.stringify([...up.kv.values()])));
  await q.reload(); await q.waitForTimeout(500); ok('a submission does not appear on the page (needs review)', (await q.$$('.tr-story')).length === 0 && !/grief I could not name/.test(await q.textContent('#tr-stories')));
  ok('no page errors', M.p.errors.length === 0); await M.c.close();

  // 5. approved testimonies are shown, escaped
  const file = path.join(__dirname, '..', 'tools', 'src', 'testimonies.json'), orig = fs.readFileSync(file, 'utf8');
  try {
    fs.writeFileSync(file, JSON.stringify([{ name: 'Ada', country: 'Ghana', issue: 'grief', story: 'Listened to at last. <img src=x onerror=alert(1)> I sleep again.' }, { name: 'Anonymous', country: '', issue: '', story: 'short' }]));
    execSync((process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')) + ' tools/build_site.py', { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
    const { c: c2, p: p2 } = await mk(); let dialog = false; p2.on('dialog', () => { dialog = true; }); await p2.goto(srv.url + '/edifying-room.html'); await p2.waitForTimeout(500);
    ok('approved testimony shows name, country and issue; too-short entries are skipped', (await p2.$$('.tr-story')).length === 1 && /Ada, Ghana/.test(await p2.textContent('.tr-story footer')) && /grief/.test(await p2.textContent('.tr-story footer')));
    ok('testimony text is escaped (no HTML injection)', !dialog && !(await p2.$('.tr-story img')) && /<img/.test(await p2.textContent('.tr-story p')));
    await c2.close();
  } finally { fs.writeFileSync(file, orig); execSync((process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')) + ' tools/build_site.py', { cwd: path.join(__dirname, '..'), stdio: 'ignore' }); }

  // 6. mobile
  { const { c: c3, p: p3 } = await mk({ viewport: { width: 360, height: 740 }, isMobile: true }); await p3.goto(srv.url + '/edifying-room.html'); await p3.waitForTimeout(600); await p3.click('[data-choose="counsellor"]'); await p3.waitForTimeout(500);
    ok('mobile: no horizontal scroll', await p3.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await c3.close(); }

  await b.close(); await up.close(); srv.server.close();
  console.log(`\n${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
