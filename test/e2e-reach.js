'use strict';
// Home: uncrowded structure, "Reach out to a counsellor" button and sheet, the custom WhatsApp / email message everywhere a counsellor is contacted.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const dev = require('./dev-server');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
const MSG = "Hello there, I'm reaching out to you from Soul and Reason Edifying Room";
(async () => {
  const srv = await dev.start(); const b = await chromium.launch();
  for (const [name, vp] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const c = await b.newContext({ viewport: vp }); await c.addInitScript(() => { const pd = Date.parse; Date.parse = (s) => (s === '2026-12-31T18:00:00+01:00' ? 0 : pd(s)); try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
    const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e))); await p.goto(srv.url + '/'); await p.waitForSelector('#heroReach');
    const ids = await p.evaluate(() => [...document.querySelectorAll('main > section')].map((s) => s.id).filter((id) => id !== 'christmas'));
    ok(name + ': the home page is down to the essentials (hero, Word, subjects, books, support, also-here, about film, email)', ids.length <= 10 && ['today', 'subjects', 'books-hint', 'support-hub', 'also-here'].every((i) => ids.includes(i)) && !['the-idea', 'paths', 'insights', 'academy-hint', 'ai-entry'].some((i) => ids.includes(i)));
    ok(name + ': every moved section still has a hint on the home page (links to its own page)', await p.evaluate(() => ['daily.html#insights', 'about.html#the-idea', 'institution.html#academy', 'clarity-desk.html', 'join.html#paths'].every((h) => !!document.querySelector('main a[href="' + h + '"]'))));
    await p.click('#heroReach'); await p.waitForTimeout(150); ok(name + ': the button opens the sheet, focus moves into it', await p.isVisible('#reachSheet') && await p.evaluate(() => document.getElementById('reachSheet').contains(document.activeElement)));
    const wa = await p.getAttribute('#reachSheet a[href^="https://wa.me/"]', 'href'), em = await p.getAttribute('#reachSheet a[href^="mailto:"]', 'href');
    ok(name + ': WhatsApp opens with the custom message', new URL(wa).searchParams.get('text') === MSG);
    ok(name + ': email opens with the custom message', decodeURIComponent(em).includes('body=' + MSG) && /subject=Soul and Reason Edifying Room/.test(decodeURIComponent(em)));
    await p.keyboard.press('Escape'); ok(name + ': Escape closes the sheet and returns focus to the button', !(await p.isVisible('#reachSheet')) && await p.evaluate(() => document.activeElement && document.activeElement.id === 'heroReach'));
    await p.click('#heroReach'); await p.mouse.click(5, 5); ok(name + ': clicking outside closes it', !(await p.isVisible('#reachSheet')));
    ok(name + ': the support strip has direct WhatsApp / email links with the same message', await p.evaluate((m) => [...document.querySelectorAll('#reach-strip a[href]')].filter((a) => /wa\.me|mailto/.test(a.href)).every((a) => decodeURIComponent(a.href).includes(m)), MSG));
    ok(name + ': no sideways scroll, no page errors', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && p.errors.length === 0); await c.close();
  }
  { const c = await b.newContext({ javaScriptEnabled: false }); const p = await c.newPage(); await p.goto(srv.url + '/'); ok('without JavaScript the button still goes to the counsellors page', (await p.getAttribute('#heroReach', 'href')) === 'edifying-room.html#tr-team'); await c.close(); }
  for (const f of ['edifying-room.html', 'index.html']) { const h = fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8'); const links = [...h.matchAll(/href="((?:https:\/\/wa\.me\/\d+\?text=|mailto:[^"]*body=)[^"]*)"/g)].map((m) => decodeURIComponent(m[1].replace(/&amp;/g, '&')));
    ok(f + ': every counsellor WhatsApp / email link carries the custom message', links.length > 0 && links.every((l) => l.includes(MSG) || /testimony/i.test(l))); }
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
