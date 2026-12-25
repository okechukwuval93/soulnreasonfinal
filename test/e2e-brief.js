'use strict';
// Redevelopment brief: homepage story order, honest Academy and AI sections, editorial Insights, reading-page tools.
const { chromium } = require('playwright'); const dev = require('./dev-server');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
(async () => {
  const srv = await dev.start(); const b = await chromium.launch();
  const mk = async (w = 1366, perms = []) => { const c = await b.newContext({ viewport: { width: w, height: 900 }, permissions: perms }); await c.addInitScript(() => { const pd = Date.parse; Date.parse = (s) => (s === '2026-12-31T18:00:00+01:00' ? 0 : pd(s)); /* the Christmas greeting is tested in e2e-christmas.js */ try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} }); const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e))); return { c, p }; };
  { const { c, p } = await mk(); await p.goto(srv.url + '/'); await p.waitForSelector('#about-strip');
    const order = await p.evaluate(() => [...document.querySelectorAll('main > section')].map((s) => s.id).filter((id) => id && id !== 'christmas'));
    const want = ['top', 'foundation', 'support-hub', 'today', 'subjects', 'books-hint', 'also-here', 'about-strip'];
    ok('home is uncrowded and in order: hero, the foundational scripture, support, The Word, subjects, books, also-here, closing', want.every((id, i) => order.indexOf(id) === i || (order.indexOf(id) >= 0 && order.indexOf(id) > order.indexOf(want[i - 1]))) && order.length <= 10);
    ok('The Mind Declutter Codex leads the publications, then The Human Continuum and Y.O.U., with real purchase links and prices', await p.evaluate(() => { const a = [...document.querySelectorAll('#books-hint .bk-mini')]; return a.length === 3 && /Codex/.test(a[0].textContent) && /Continuum/.test(a[1].textContent) && /Y\.O\.U\./.test(a[2].textContent) && /payhip\.com\/b\/9L1zs/.test(a[0].innerHTML) && /payhip\.com\/b\/LA3g1/.test(a[2].innerHTML) && /\$12/.test(a[0].textContent) && /\$5/.test(a[2].textContent); }));
    { const q = await c.newPage(); await q.goto(srv.url + '/daily.html'); await q.waitForSelector('#insights');
      const ins = await q.evaluate(() => ({ n: document.querySelectorAll('#insights .in-card').length, hrefs: [...document.querySelectorAll('#insights .in-card')].map((a) => a.getAttribute('href')), bg: getComputedStyle(document.getElementById('insights')).backgroundColor, color: getComputedStyle(document.querySelector('#insights h2')).color, time: [...document.querySelectorAll('#insights .in-k')].every((k) => /\d+ min read/.test(k.textContent)) }));
      ok('Insights (now on its own page) shows three real reflections with subject and reading time, on an ivory editorial ground', ins.n === 3 && ins.time && ins.hrefs.every((h) => /^read-.*\.html$/.test(h)) && ins.bg === 'rgb(243, 241, 235)' && ins.color === 'rgb(21, 23, 25)');
      const codes = []; for (const h of ins.hrefs) { const r = await q.request.get(srv.url + '/' + h); codes.push(r.status()); }
      ok('every Insights link resolves', codes.every((x) => x === 200)); await q.close(); }
    ok('Academy hint is honest: not open yet, links to the institution page, no enrolment claims', await p.evaluate(() => { const a = [...document.querySelectorAll('#also-here a')].find((x) => x.getAttribute('href') === 'institution.html#academy'); return !!a && /not open yet/i.test(a.textContent) && !/enrol|enroll|register now|certificate/i.test(a.textContent); }));
    ok('Clarity Desk hint is honestly labelled (not a therapist, doctor or pastor), and the support hub offers a real person too', await p.evaluate(() => { const a = [...document.querySelectorAll('#also-here a')].find((x) => x.getAttribute('href') === 'clarity-desk.html'); return !!a && /honestly labelled/i.test(a.textContent) && /not a therapist, doctor or pastor/i.test(a.textContent) && !!document.querySelector('#support-hub a[href="edifying-room.html#edifying-room"]'); }));
    ok('closing statement carries the brand line and a purposeful invitation', await p.evaluate(() => { const s = document.getElementById('about-strip'); return /WHERE THE MIND MEETS THE SOUL/i.test(s.textContent) && /Reason without God becomes incomplete/.test(s.textContent) && !!s.querySelector('a[href="subjects.html"]'); }));
    ok('home sections have their h2 headings', await p.evaluate(() => ['subjects', 'books-hint', 'support-hub', 'also-here', 'about-strip'].every((id) => !!document.querySelector('#' + id + ' h2'))));
    ok('no sideways scrolling or page errors on the home page', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && p.errors.length === 0);
    await c.close(); }
  { const { c, p } = await mk(390); await p.goto(srv.url + '/'); await p.waitForSelector('#also-here');
    ok('phone: no sideways scrolling; The Word, support, also-here and closing all fit', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && ['today', 'support-hub', 'also-here', 'about-strip'].every((id) => document.getElementById(id).getBoundingClientRect().width <= innerWidth + 1)));
    await c.close(); }
  { const { c, p } = await mk(1366, ['clipboard-read', 'clipboard-write']); await p.goto(srv.url + '/read-salt-and-light.html');
    ok('reading page shows reading time and share controls', await p.evaluate(() => /\d+ min read/.test(document.querySelector('.rd-time').textContent) && !!document.querySelector('[data-copy]') && /wa\.me/.test(document.querySelector('.rd-share a').href)));
    ok('"Share" appears only where the browser can share, and Copy link always works', await p.evaluate(() => document.querySelector('[data-share]').hidden === !navigator.share));
    await p.click('[data-copy]'); await p.waitForFunction(() => document.querySelector('.rd-copied').textContent.length > 0);
    ok('Copy link confirms in words (screen-reader friendly) and copies the full address', /Link copied|Copy this address/.test(await p.textContent('.rd-copied')) && (await p.evaluate(() => navigator.clipboard.readText().catch(() => ''))).includes('read-salt-and-light.html'));
    ok('share buttons are at least 44px tall', await p.evaluate(() => [...document.querySelectorAll('.rd-btn:not([hidden])')].every((x) => x.getBoundingClientRect().height >= 43)));
    await c.close(); }
  await b.close(); srv.server.close(); console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();
