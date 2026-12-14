'use strict';
// Continue where you left off, Becoming labels, reading paths into The Word.
const { chromium } = require('playwright'); const dev = require('./dev-server');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
(async () => {
  const srv = await dev.start(); const b = await chromium.launch();
  const mk = async (vp) => { const c = await b.newContext({ viewport: vp || { width: 1280, height: 900 }, locale: 'en-US' }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
    const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e))); return { c, p }; };
  { const { c, p } = await mk(); await p.goto(srv.url + '/index.html'); await p.waitForTimeout(400);
    ok('a first-time visitor sees no resume strip', await p.evaluate(() => document.getElementById('resumeSlot').hidden));
    await p.goto(srv.url + '/the-word-march.html?all=1#day-70'); await p.waitForSelector('.wd.on');
    ok('reading a day remembers it on this device', await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('sr-word-last') || 'null'); return v && v.n === 70 && v.s === 'march'; }));
    await p.goto(srv.url + '/index.html'); await p.waitForTimeout(400);
    ok('home offers to continue at Day 70', await p.isVisible('#resumeSlot') && /Day 70/.test(await p.textContent('#resumeSlot .rs-t')) && /the-word-march\.html#day-70/.test(await p.getAttribute('#resumeSlot a', 'href')));
    await p.click('#resumeSlot .rs-x');
    ok('the strip can be dismissed and forgets the place', await p.evaluate(() => document.getElementById('resumeSlot').hidden && !localStorage.getItem('sr-word-last')));
    await p.evaluate(() => localStorage.setItem('sr-word-last', JSON.stringify({ n: 5, s: '"><script>', t: 'x' }))); await p.goto(srv.url + '/index.html'); await p.waitForTimeout(300);
    ok('a tampered saved place is ignored', await p.evaluate(() => document.getElementById('resumeSlot').hidden));
    ok('no page errors', p.errors.length === 0); await c.close(); }
  { const { c, p } = await mk(); await p.goto(srv.url + '/institution.html');
    ok('the institution page is labelled as the roadmap', /THE BECOMING/i.test(await p.textContent('main')) && /roadmap, not the product/.test(await p.textContent('main'))); await c.close(); }
  { const { c, p } = await mk(); await p.goto(srv.url + '/subject-metaphysics.html');
    const hrefs = await p.$$eval('[aria-label="Go deeper in The Word"] a.rd-card', (a) => a.map((x) => x.getAttribute('href')));
    ok('a subject page leads into three months of The Word', hrefs.length === 3 && hrefs.every((h) => /^the-word-[a-z]+(-\d{4})?\.html$/.test(h)));
    const r = await p.goto(srv.url + '/' + hrefs[0]); ok('the first path link opens', r.ok());
    await p.goto(srv.url + '/read-gods-plan.html'); ok('a reading page shows the path too', (await p.$$('[aria-label="Go deeper in The Word"] a.rd-card')).length >= 1); await c.close(); }
  { const { c, p } = await mk({ width: 390, height: 800 }); await p.goto(srv.url + '/index.html'); await p.evaluate(() => localStorage.setItem('sr-word-last', JSON.stringify({ n: 70, s: 'march', t: 'A long title that should wrap neatly on a narrow phone screen without scrolling sideways' }))); await p.goto(srv.url + '/index.html'); await p.waitForTimeout(400);
    ok('mobile: strip fits without horizontal scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await c.close(); }
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
