'use strict';
// The Human Continuum section on the Philosophy (subjects) page.
const { chromium } = require('playwright'); const dev = require('./dev-server'); const fs = require('fs'); const path = require('path');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
(async () => {
  const srv = await dev.start(); const b = await chromium.launch();
  for (const [label, vp] of [['desktop', { width: 1280, height: 900 }], ['mobile', { width: 390, height: 800 }]]) {
    const c = await b.newContext({ viewport: vp }); await c.addInitScript(() => sessionStorage.setItem('sr_intro', '1')); const p = await c.newPage(); const er = []; p.on('pageerror', (e) => er.push(String(e)));
    await p.goto(srv.url + '/subjects.html'); await p.waitForTimeout(600);
    const i = await p.evaluate(() => { const s = document.getElementById('human-continuum'); const h = [...document.querySelectorAll('main h1,main h2,main h3')].map((x) => +x.tagName[1]); let jump = false; for (let k = 1; k < h.length; k++) if (h[k] - h[k - 1] > 1) jump = true;
      return { has: !!s, label: s && s.getAttribute('aria-labelledby'), h2: s && s.querySelector('h2').textContent, sub: s && s.querySelector('.hc-sub').textContent, prop: s && s.querySelector('.hc-prop').textContent.trim(), six: s && s.querySelectorAll('.hc-ring li').length, prin: s && s.querySelectorAll('.hc-prin li').length, jump, ov: document.documentElement.scrollWidth - innerWidth, h1s: document.querySelectorAll('h1').length, fs: s && parseFloat(getComputedStyle(s.querySelector('.hc-col p')).fontSize), links: s && [...s.querySelectorAll('a')].map((a) => a.getAttribute('href')) }; });
    ok(label + ': section exists, labelled, title and subtitle exact', i.has && i.label === 'hc-h' && i.h2 === 'The Human Continuum' && i.sub === 'Human development is interconnected. Becoming is ongoing.');
    ok(label + ': central proposition exact', i.prop === 'Human development is interconnected, multidimensional, and ongoing.');
    ok(label + ': the six pillars of Soul and Reason, eight principles', i.six === 6 && i.prin === 8);
    ok(label + ': one h1, no skipped heading levels', i.h1s === 1 && !i.jump);
    ok(label + ': readable body text and no sideways scroll', i.fs >= 16 && i.ov <= 0);
    const bad = []; for (const h of i.links) { const f = h.split('#')[0]; if (f && !fs.existsSync(path.join(__dirname, '..', 'public', f))) bad.push(h); }
    ok(label + ': every link in the section resolves', bad.length === 0);
    ok(label + ': no page errors', er.length === 0);
    if (label === 'desktop') { const nav = await p.evaluate(() => [...document.querySelectorAll('header nav a, .nav a, header button.dd-toggle, header [aria-controls^="dd-"]')].filter((a) => !a.closest('.subnav') && !a.closest('[id^="dd-"]')).map((a) => a.textContent.trim()).filter(Boolean)); ok('no new top-level nav item', !nav.some((t) => /continuum/i.test(t)));
      ok('subnav lists the new anchor', await p.isVisible('.subnav a[href="#human-continuum"]')); ok('still has the reading library and filter', !!(await p.$('#exList')) && !!(await p.$('#exQ'))); }
    await c.close();
  }
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
