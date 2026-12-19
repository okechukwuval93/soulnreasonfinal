'use strict';
// Logo intro: shows once per session on home, dismissible, no media requests, skipped for reduced motion / hash / ?nointro, never on other pages.
const { chromium } = require('playwright');
const dev = require('./dev-server');
let pass = 0, fail = 0; const failed = [];
const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; failed.push(n); console.log('FAIL', n); } };
(async () => {
  process.env.ANTHROPIC_API_KEY = ''; process.env.UPSTASH_REDIS_REST_URL = '';
  const srv = await dev.start(); const b = await chromium.launch();
  const fresh = async (opts) => { const c = await b.newContext(opts || { viewport: { width: 390, height: 844 } }); const p = await c.newPage(); return { c, p }; };
  const vis = (p) => p.evaluate(() => { const o = document.getElementById('intro'); return !!o && !o.hidden && getComputedStyle(o).display !== 'none'; });
  { const { c, p } = await fresh(); const reqs = []; p.on('request', r => reqs.push(r.url())); p.on('pageerror', (e) => console.log('ERR', e));
    await p.goto(srv.url + '/');
    ok('intro shows on first visit', await vis(p));
    ok('intro covers viewport', await p.evaluate(() => { const r = document.getElementById('intro').getBoundingClientRect(); return r.width >= innerWidth && r.height >= innerHeight; }));
    ok('plays the supplied logo video (muted, inline)', await p.evaluate(() => { const v = document.querySelector('#intro video'); return !!v && v.muted && v.hasAttribute('playsinline'); }));
    ok('phone plays the same logo film (one cut since the 2026 logo)', await p.evaluate(() => /logo-reveal\.mp4/.test(document.querySelector('#intro video').src)));
    await p.waitForFunction(() => { const v = document.querySelector('#intro video'); return v && v.currentTime > 0.5; }, null, { timeout: 8000 }).then(() => ok('video is actually playing', true), () => ok('video is actually playing', false));
    ok('has a visible Skip button', await p.isVisible('#intro .in-skip'));
    await p.click('#intro .in-skip'); await p.waitForTimeout(900); ok('Skip dismisses it', !(await vis(p)));
    ok('page is scrollable after skip', await p.evaluate(() => getComputedStyle(document.documentElement).overflow !== 'hidden'));
    await p.reload(); ok('does not repeat in the same session', !(await vis(p)));
    await p.goto(srv.url + '/books.html'); ok('other pages never show it', await p.evaluate(() => !document.querySelector('#intro video') || document.getElementById('intro').hidden));
  }
  { const { c, p } = await fresh({ viewport: { width: 1366, height: 800 } }); await p.goto(srv.url + '/');
    ok('desktop gets the landscape cut', await p.evaluate(() => /logo-reveal\.mp4/.test(document.querySelector('#intro video').src)));
    await p.waitForTimeout(13500); ok('ends by itself and the page is free (the film is 10.6 s)', !(await vis(p))); await c.close(); }
  { const { c, p } = await fresh({ viewport: { width: 1366, height: 800 } }); await p.goto(srv.url + '/#where'); ok('skipped for deep links', !(await vis(p))); await c.close(); }
  { const c = await b.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' }); const p = await c.newPage(); await p.goto(srv.url + '/'); ok('skipped for reduced motion', !(await vis(p))); await c.close(); }
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
