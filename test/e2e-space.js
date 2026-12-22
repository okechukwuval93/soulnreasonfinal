'use strict';
// My Space: local-only dashboard. Save slides, remember position, private reflections, export, erase.
const { chromium } = require('playwright');
const fs = require('fs');
const dev = require('./dev-server');
let pass = 0, fail = 0; const failed = [];
const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; failed.push(n); console.log('FAIL', n); } };
(async () => {
  process.env.ANTHROPIC_API_KEY = ''; process.env.UPSTASH_REDIS_REST_URL = '';
  const srv = await dev.start(); const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
  const page = await ctx.newPage(); const errors = [], reqs = [], csp = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(srv.url) && !u.startsWith('data:') && !u.startsWith('blob:')) reqs.push(u); });
  page.on('dialog', (d) => d.accept());

  await page.goto(srv.url + '/space.html');
  ok('My Space page loads, ready', await page.evaluate(() => document.querySelector('[data-space]').hasAttribute('data-ready')));
  ok('empty states shown', await page.evaluate(() => !document.getElementById('spSavedEmpty').hidden && !document.getElementById('spNotesEmpty').hidden));
  ok('honest notice: nothing leaves the device unless you sign in', /nothing leaves this device/i.test(await page.textContent('#spNotice')) && /sign in/i.test(await page.textContent('#spNotice')));
  ok('listed in sitemap, footer and service-worker shell', fs.readFileSync(__dirname + '/../public/sitemap.xml', 'utf8').includes('space.html') && (await page.textContent('footer')).includes('My Space') && fs.readFileSync(__dirname + '/../public/service-worker.js', 'utf8').includes('space.js'));

  // save from the home carousel
  await page.goto(srv.url + '/daily.html'); await page.waitForSelector('.cs-panel.is-active .cs-save:not([hidden])');
  const panel = '.cs-panel.is-active';
  await page.click(panel + ' .cs-next'); await page.waitForTimeout(500); await page.click(panel + ' .cs-next'); await page.waitForTimeout(700);
  await page.click(panel + ' .cs-save');
  ok('save button toggles (aria-pressed, slide 3)', (await page.getAttribute(panel + ' .cs-save', 'aria-pressed')) === 'true' && /slide 3/.test(await page.textContent(panel + ' .cs-save')));
  await page.waitForTimeout(1000);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('sr_space_v1')));
  ok('saved slide stored locally', st.saved.length === 1 && st.saved[0].s === 3);
  ok('reading position recorded after swiping', Object.values(st.viewed).some((v) => v.s === 3));
  const cid = st.saved[0].c;

  await page.goto(srv.url + '/space.html');
  await page.waitForFunction(() => { const i = document.querySelector('#spSaved img'); return i && i.complete; }, null, { timeout: 8000 }).catch(() => {});
  ok('saved slide appears with thumbnail', await page.evaluate(() => document.querySelectorAll('#spSaved .sp-item img').length === 1 && document.querySelector('#spSaved img').complete && document.querySelector('#spSaved img').naturalWidth > 0));
  ok('continue link points at saved position', (await page.getAttribute('#spContinue a', 'href')).includes('#cs-' + cid + '-3'));
  ok('recent list shows progress', await page.evaluate(() => document.querySelectorAll('#spViewed li').length >= 1));

  // deep link opens the right slide
  await page.click('#spContinue a'); await page.waitForTimeout(1500);
  ok('deep link lands on slide 3 (and skips intro)', /03 \//.test(await page.textContent('.cs-panel.is-active .cs-count')) && await page.evaluate(() => !document.getElementById('intro') || document.getElementById('intro').hidden));

  // reflections: create, XSS-safe, edit, delete
  await page.goto(srv.url + '/space.html');
  await page.fill('#spTitle', '<img src=x onerror=window.__xss=1>'); await page.fill('#spText', 'First thought\n<script>window.__xss=2</script>'); await page.click('#spSaveNote');
  ok('reflection saved and listed', await page.evaluate(() => document.querySelectorAll('#spNotes .sp-note').length === 1));
  ok('reflection rendered as text (no HTML injection)', await page.evaluate(() => !window.__xss && !document.querySelector('#spNotes img') && document.querySelector('#spNotes h3').textContent.includes('<img')));
  await page.click('#spNotes .sp-note >> text=Edit'); await page.fill('#spText', 'Edited thought'); await page.click('#spSaveNote');
  ok('edit updates in place (still one entry)', await page.evaluate(() => document.querySelectorAll('#spNotes .sp-note').length === 1 && /Edited thought/.test(document.querySelector('#spNotes').textContent)));
  await page.reload(); ok('reflection persists across reload', await page.evaluate(() => document.querySelectorAll('#spNotes .sp-note').length === 1));
  const dl = page.waitForEvent('download'); await page.click('#spExport'); const d = await dl; const exp = JSON.parse(fs.readFileSync(await d.path(), 'utf8'));
  ok('export downloads valid JSON with notes and saved', exp.notes.length === 1 && exp.saved.length === 1 && d.suggestedFilename().endsWith('.json'));
  await page.click('#spNotes .sp-note >> text=Delete'); ok('delete removes the reflection', await page.evaluate(() => document.querySelectorAll('#spNotes .sp-note').length === 0));
  await page.click('#spSaved .sp-item >> text=Remove'); ok('remove saved slide works', await page.evaluate(() => document.querySelectorAll('#spSaved .sp-item').length === 0));
  await page.fill('#spText', 'to be erased'); await page.click('#spSaveNote'); await page.click('#spErase');
  ok('erase everything clears storage', await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('sr_space_v1') || 'null'); return !o && document.querySelectorAll('#spNotes .sp-note').length === 0; }));
  ok('empty reflection is refused', await (async () => { await page.fill('#spText', '   '); await page.click('#spSaveNote'); return page.evaluate(() => document.querySelectorAll('#spNotes .sp-note').length === 0); })());
  ok('no requests left the origin (nothing sent anywhere)', reqs.filter((u) => !/fonts\.(googleapis|gstatic)/.test(u)).length === 0);
  ok('no page errors / CSP violations', errors.filter((e) => !/ViewTransition/.test(e)).length === 0 && csp.length === 0);

  // corrupted storage is tolerated
  await page.evaluate(() => localStorage.setItem('sr_space_v1', '{bad json')); await page.reload();
  ok('corrupted storage does not break the page', await page.evaluate(() => document.querySelector('[data-space]').hasAttribute('data-ready')));
  await page.evaluate(() => localStorage.setItem('sr_space_v1', JSON.stringify({ v: 1, saved: [{ c: '<b>', s: 1 }, { c: 'nope-id', s: 1 }], viewed: {}, notes: [{ id: 'x', txt: 'ok', t: 1 }] }))); await page.reload();
  ok('malformed entries are dropped, valid kept', await page.evaluate(() => document.querySelectorAll('#spSaved .sp-item').length === 0 && document.querySelectorAll('#spNotes .sp-note').length === 1));

  // storage blocked
  { const c2 = await b.newContext(); await c2.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
    const p2 = await c2.newPage(); await p2.goto(srv.url + '/space.html'); await p2.waitForTimeout(300);
    ok('blocked storage shows a clear warning and the page still works', await p2.evaluate(() => !document.getElementById('spWarn').hidden && document.querySelector('[data-space]').hasAttribute('data-ready'))); await c2.close(); }
  // mobile layout
  { const c3 = await b.newContext({ viewport: { width: 360, height: 740 }, isMobile: true }); const p3 = await c3.newPage(); await p3.goto(srv.url + '/space.html');
    ok('mobile: no horizontal scroll', await p3.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await c3.close(); }
  // no-JS
  { const c4 = await b.newContext({ javaScriptEnabled: false }); const p4 = await c4.newPage(); await p4.goto(srv.url + '/space.html');
    ok('no-JS: explanation shown, page renders', await p4.isVisible('.sp-nojs')); await c4.close(); }
  await b.close(); srv.server.close();
  console.log(`\n${pass} passed, ${fail} failed`); if (fail) console.log(failed.join('\n')); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
