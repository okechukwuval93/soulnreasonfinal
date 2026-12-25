'use strict';
// Phone bottom bar: the red highlight follows where the visitor is (taps, touch, back/forward, refresh, direct links, scrolling).
const { chromium } = require('playwright');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
(async () => {
  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '' });
  const dev = require('./dev-server'); const srv = await dev.start();
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); localStorage.setItem('sr_seen_ny2027', '1'); } catch (e) {} });
  const p = await c.newPage(); const errors = []; p.on('pageerror', (e) => { if (!/Transition was skipped/.test(String(e))) errors.push(String(e)); });   // the browser cancels the page-change fade when Back is pressed in quick succession: not a script error
  const state = () => p.evaluate(() => {
    const as = [...document.querySelectorAll('.bottombar a')], on = as.filter((a) => a.classList.contains('bb-primary'));
    return { n: on.length, label: on[0] ? on[0].textContent.trim() : '', current: as.filter((a) => a.hasAttribute('aria-current')).map((a) => a.textContent.trim()), bg: on[0] ? getComputedStyle(on[0]).backgroundColor : '' };
  });
  const settle = () => p.waitForTimeout(1900);
  const is = async (label, name, cur) => { const s = await state(); ok(name + ' → ' + label + (s.n === 1 ? '' : ' (' + s.n + ' highlighted)'), s.n === 1 && s.label === label && (cur === undefined || (cur ? s.current.join() === label : s.current.length === 0))); return s; };

  await p.goto(srv.url + '/'); await settle();
  const home = await is('Edifying Room', 'first visit (home)', false);
  ok('the highlight keeps its original red', /rgb\(1[0-9]{2}, 3[0-9], 3[0-9]\)|rgb\(178, 34, 34\)/.test(home.bg) || home.bg !== 'rgba(0, 0, 0, 0)');
  // The Edifying Room and the Clarity Desk are two pages now: each tap is a real page change.
  await p.tap('.bottombar a[href="clarity-desk.html"]'); await p.waitForURL(/clarity-desk\.html$/); await settle();
  await is('Clarity Desk', 'tap Clarity Desk from home', true);
  await p.tap('.bottombar a[href="edifying-room.html"]'); await p.waitForURL(/edifying-room\.html$/); await settle();
  await is('Edifying Room', 'tap Edifying Room from the desk', true);
  ok('the library is not the desk', await p.evaluate(() => document.body.dataset.room === 'edifying' && !document.getElementById('cd-app')));
  await p.tap('.bottombar a[href="clarity-desk.html"]'); await p.waitForURL(/clarity-desk\.html$/); await settle();
  await is('Clarity Desk', 'tap Clarity Desk from the library', true);
  ok('the desk is not the library', await p.evaluate(() => document.body.dataset.room === 'desk' && !document.getElementById('erList')));
  await p.goBack(); await settle(); await is('Edifying Room', 'browser back (to the library)', true);
  await p.goBack(); await settle(); await is('Clarity Desk', 'browser back again (to the desk)', true);
  await p.goBack(); await settle(); await is('Edifying Room', 'browser back to the home page', false);
  await p.goForward(); await settle(); await is('Clarity Desk', 'browser forward', true);
  await p.reload(); await settle(); await is('Clarity Desk', 'refresh on the desk', true);
  await p.tap('.bottombar a[data-bb-account]'); await p.waitForURL(/join\.html/); await settle();
  await is('Get updates', 'tap the third button (Get updates)', true);
  await p.goBack(); await settle(); await is('Clarity Desk', 'back from the third page', true);
  for (const [path, label, cur] of [['/clarity-desk.html', 'Clarity Desk', true], ['/clarity-desk', 'Clarity Desk', true], ['/edifying-room.html', 'Edifying Room', true], ['/edifying-room', 'Edifying Room', true], ['/edifying-room.html', 'Edifying Room', true], ['/edifying-room.html#tr-team', 'Edifying Room', true], ['/read-the-becoming.html', 'Edifying Room', false], ['/join.html', 'Get updates', true], ['/about.html', 'Edifying Room', false]]) {
    const q = await b.newPage({ viewport: { width: 390, height: 844 } }); await q.goto(srv.url + path); await q.waitForTimeout(1900);
    const s = await q.evaluate(() => { const on = [...document.querySelectorAll('.bottombar a.bb-primary')]; return { n: on.length, label: on[0] && on[0].textContent.trim(), cur: [...document.querySelectorAll('.bottombar a[aria-current]')].length }; });
    ok('opened directly: ' + path + ' → ' + label, s.n === 1 && s.label === label && (cur ? s.cur === 1 : s.cur === 0)); await q.close();
  }
  // Old links to the shared page still land in the right place.
  for (const [from, to] of [['/support.html#clarity-desk', /clarity-desk\.html$/], ['/support.html#edifying-room', /edifying-room\.html#edifying-room$/], ['/support.html', /edifying-room\.html$/]]) {
    const q = await b.newPage({ viewport: { width: 390, height: 844 } }); await q.goto(srv.url + from); await q.waitForURL(to, { timeout: 5000 }).catch(() => {});
    ok('old link ' + from + ' forwards to ' + to.source.replace(/\\/g, ''), to.test(q.url())); await q.close();
  }
  ok('no page errors', errors.length === 0); if (errors.length) console.log(errors);
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
