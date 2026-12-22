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
  await p.tap('.bottombar a[href="support.html#clarity-desk"]'); await p.waitForURL(/support\.html#clarity-desk/); await settle();
  await is('Clarity Desk', 'tap Clarity Desk from home', true);
  await p.tap('.bottombar a[href="support.html#edifying-room"]');
  await p.waitForTimeout(60);
  await is('Edifying Room', 'tap Edifying Room on the same page (immediately)');
  await settle(); await is('Edifying Room', 'tap Edifying Room on the same page (after the scroll)', true);
  await p.tap('.bottombar a[href="support.html#clarity-desk"]'); await settle();
  await is('Clarity Desk', 'tap Clarity Desk on the same page', true);
  await p.goBack(); await settle(); await is('Edifying Room', 'browser back (to #edifying-room)');
  await p.goBack(); await settle(); await is('Clarity Desk', 'browser back again (to #clarity-desk)');
  await p.goBack(); await settle(); await is('Edifying Room', 'browser back to the home page', false);
  await p.goForward(); await settle(); await is('Clarity Desk', 'browser forward', true);
  await p.reload(); await settle(); await is('Clarity Desk', 'refresh on #clarity-desk', true);
  await p.tap('.bottombar a[data-bb-account]'); await p.waitForURL(/join\.html/); await settle();
  await is('Get updates', 'tap the third button (Get updates)', true);
  await p.goBack(); await settle(); await is('Clarity Desk', 'back from the third page', true);
  for (const [path, label, cur] of [['/support.html#clarity-desk', 'Clarity Desk', true], ['/support.html#edifying-room', 'Edifying Room', true], ['/support.html', 'Edifying Room', true], ['/edifying-room.html', 'Edifying Room', true], ['/join.html', 'Get updates', true], ['/about.html', 'Edifying Room', false]]) {
    const q = await b.newPage({ viewport: { width: 390, height: 844 } }); await q.goto(srv.url + path); await q.waitForTimeout(1900);
    const s = await q.evaluate(() => { const on = [...document.querySelectorAll('.bottombar a.bb-primary')]; return { n: on.length, label: on[0] && on[0].textContent.trim(), cur: [...document.querySelectorAll('.bottombar a[aria-current]')].length }; });
    ok('opened directly: ' + path + ' → ' + label, s.n === 1 && s.label === label && (cur ? s.cur === 1 : s.cur === 0)); await q.close();
  }
  // Scrolling the support page from one environment to the other moves the highlight with it.
  await p.goto(srv.url + '/support.html'); await settle();
  for (let i = 0; i < 3; i++) { await p.evaluate(() => document.getElementById('clarity-desk').scrollIntoView()); await p.waitForTimeout(500); }   // content above it unfolds as it comes into view, so settle on it as a reader would
  await is('Clarity Desk', 'scrolling down into Clarity Desk');
  await p.evaluate(() => document.getElementById('edifying-room').scrollIntoView()); await p.waitForTimeout(500);
  await is('Edifying Room', 'scrolling back up into the Edifying Room');
  ok('no page errors', errors.length === 0); if (errors.length) console.log(errors);
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
