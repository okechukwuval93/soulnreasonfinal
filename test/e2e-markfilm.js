'use strict';
// About: the portrait mark film and the readability fixes (Day pages, calendar, Journey).
const { chromium } = require('playwright'); const dev = require('./dev-server');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
(async () => {
  process.env.ANTHROPIC_API_KEY = ''; process.env.UPSTASH_REDIS_REST_URL = '';
  const srv = await dev.start(); const b = await chromium.launch();
  for (const [n, vp] of [['desktop', { width: 1366, height: 800 }], ['phone', { width: 390, height: 800 }]]) {
    const c = await b.newContext({ viewport: vp }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
    const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(srv.url + '/about.html'); await p.addStyleTag({ content: '.reveal{opacity:1!important;transform:none!important}' });
    const fig = p.locator('[data-markfilm]'); await fig.scrollIntoViewIfNeeded();
    const r = await fig.locator('.mf-frame').boundingBox();
    ok(n + ': film is portrait (4:5)', Math.abs(r.width / r.height - 0.8) < 0.02);
    ok(n + ': film fits the screen', r.x >= 0 && r.x + r.width <= vp.width + 1);
    ok(n + ': no horizontal scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await p.waitForFunction(() => document.querySelector('[data-markfilm]').classList.contains('mf-done'), null, { timeout: 12000 }).then(() => ok(n + ': animation runs by itself when scrolled into view, then offers Replay', true), () => ok(n + ': animation runs by itself when scrolled into view, then offers Replay', false));
    ok(n + ': the whole mark is visible at the end (halo, column, head, book, wordmark)', await p.evaluate(() => ['halo', 'column', 'head', 'book', 'soul', 'and', 'reason'].every((i) => { const e = document.getElementById('mf_' + i); return e && +getComputedStyle(e).opacity === 1; })));
    if (n === 'desktop') { await p.click('.mf-btn'); await p.waitForTimeout(500); ok('Replay restarts it', await p.evaluate(() => !document.querySelector('[data-markfilm]').classList.contains('mf-done') && document.querySelector('#mf_book').getAnimations().length > 0)); }
    ok(n + ': no script errors', errs.length === 0);
    await c.close();
  }
  // readability: Day 1 title must be dark ink on the cream paper
  { const c = await b.newContext({ viewport: { width: 1366, height: 800 } }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
    const p = await c.newPage(); await p.goto(srv.url + '/the-word-january.html'); await p.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
    const col = await p.evaluate(() => getComputedStyle(document.querySelector('.wd-paper .wd-head h2')).color);
    ok('Day page title is dark ink on cream (' + col + ')', /rgb\(11, 19, 43\)/.test(col));
    const nums = await p.evaluate(() => { const b = document.querySelector('.wd-day.locked b') || document.querySelector('.wd-day b'); return [getComputedStyle(b).color, getComputedStyle(b.closest('.wd-day')).opacity]; });
    ok('Calendar day numbers are bright and not faded', nums[1] === '1' && !/185, 178, 158/.test(nums[0])); await c.close(); }
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
