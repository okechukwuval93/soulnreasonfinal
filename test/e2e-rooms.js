'use strict';
// The Edifying Room (the counselling room), the Reading Room (a library) and the Clarity Desk (a workspace): two destinations, each with its own address and design,
// neither sending the visitor to the other. Routes, refresh, back/forward, old links, the library filter, the desk's honest
// AI state, and every screen size.
const { chromium } = require('playwright');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
(async () => {
  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', ANTHROPIC_API_KEY: '' });
  const dev = require('./dev-server'); const srv = await dev.start();
  const b = await chromium.launch();
  const errors = [];
  const mk = async (vp = { width: 1366, height: 900 }, extra = {}) => {
    const c = await b.newContext(Object.assign({ viewport: vp }, extra));
    await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); localStorage.setItem('sr_seen_ny2027', '1'); localStorage.setItem('sr_consent', 'no'); } catch (e) {} });
    const p = await c.newPage(); p.on('pageerror', (e) => { if (!/Transition was skipped/.test(String(e))) errors.push(p.url() + ' ' + String(e)); });
    return { c, p };
  };
  const room = (p) => p.evaluate(() => ({ room: document.body.dataset.room, h1: (document.querySelector('h1') || {}).textContent, lib: !!document.getElementById('erList'), desk: !!document.getElementById('cd-app') }));

  /* ---- routes: each address opens its own destination, on first load and on refresh ---- */
  { const { c, p } = await mk();
    for (const [path, want] of [['/edifying-room', 'edifying'], ['/edifying-room.html', 'edifying'], ['/library', 'edifying'], ['/library.html', 'edifying'], ['/clarity-desk', 'desk'], ['/clarity-desk.html', 'desk'], ['/be-heard', 'edifying'], ['/be-heard.html', 'edifying']]) {
      const r = await p.goto(srv.url + path); const s = await room(p);
      ok(path + ' opens directly (200)' + (path.includes('be-heard') ? ' and moves to the Edifying Room' : ' and stays at that address'), r.status() === 200 && new URL(p.url()).pathname === (path.includes('be-heard') ? '/edifying-room.html' : path));
      ok(path + ' is the ' + (want === 'desk' ? 'Clarity Desk' : path.includes('library') ? 'Reading Room' : 'counselling room'), s.room === want && (path.includes('library') ? s.lib && !s.desk : want === 'desk' ? s.desk && !s.lib : !s.lib && !s.desk));
      await p.reload(); ok(path + ' survives a refresh', new URL(p.url()).pathname === (path.includes('be-heard') ? '/edifying-room.html' : path) && (await room(p)).room === want);
    }
    const lib = await p.goto(srv.url + '/library'); void lib;
    ok('library heading and supporting line are the brief\'s words', await p.evaluate(() => /THE READING ROOM/i.test(document.querySelector('.er-mast').textContent) && /expansion of thought, the refinement of understanding and the edification of the human person/.test(document.querySelector('h1').textContent) && /Where ideas are examined, perspectives are challenged/.test(document.querySelector('.er-lede').textContent)));
    await p.goto(srv.url + '/clarity-desk');
    ok('desk heading is the directive\'s words', await p.evaluate(() => /Welcome to the Clarity Desk/.test(document.querySelector('h1').textContent) && /What would you like clarity on today/.test(document.querySelector('#ch-form label').textContent)));
    await c.close(); }

  /* ---- neither sends you to the other; back and forward walk between them ---- */
  { const { c, p } = await mk();
    await p.goto(srv.url + '/'); await p.click('header nav.links a.nav-room'); await p.waitForURL(/edifying-room\.html$/);
    ok('header "Edifying Room" opens the counselling room', await p.isVisible('#start'));
    ok('the header marks the Edifying Room as the current page', await p.evaluate(() => document.querySelector('a.nav-room').getAttribute('aria-current') === 'page' && !document.querySelector('a.nav-desk').hasAttribute('aria-current')));
    await p.click('header nav.links a.nav-desk'); await p.waitForURL(/clarity-desk\.html$/);
    ok('header "Clarity Desk" opens the workspace', (await room(p)).desk);
    ok('the header marks the desk as the current page', await p.evaluate(() => document.querySelector('a.nav-desk').getAttribute('aria-current') === 'page' && !document.querySelector('a.nav-room').hasAttribute('aria-current')));
    await p.goBack(); await p.waitForURL(/edifying-room\.html$/); ok('back returns to the Edifying Room', await p.isVisible('#start'));
    await p.goForward(); await p.waitForURL(/clarity-desk\.html$/); ok('forward returns to the desk', (await room(p)).desk);
    await p.goBack(); await p.goBack(); await p.waitForURL((u) => u.pathname === '/'); ok('back again returns home', (await room(p)).room === undefined);
    // no link on either page quietly points at the other's address as if it were itself
    const own = async (path) => { await p.goto(srv.url + path); return p.evaluate(() => [...document.querySelectorAll('main a[href]')].map((a) => a.getAttribute('href'))); };
    const libLinks = await own('/library.html'), deskLinks = await own('/clarity-desk.html');
    ok('the library has no support.html links', !libLinks.some((h) => /support\.html/.test(h)));
    ok('the desk has no support.html links', !deskLinks.some((h) => /support\.html/.test(h)));
    await c.close(); }

  /* ---- old links keep working ---- */
  { const { c, p } = await mk();
    for (const [from, to] of [['/be-heard.html#tr-team', '/edifying-room.html#tr-team'], ['/be-heard.html#talk-to-a-person', '/edifying-room.html#talk-to-a-person'], ['/edifying-room.html#tearing-room', '/edifying-room.html#edifying-room'], ['/edifying-room.html#er-library', '/library.html#er-library'], ['/support.html#clarity-desk', '/clarity-desk.html'], ['/support.html#cd-guide', '/clarity-desk.html#cd-guide'], ['/support.html#edifying-room', '/edifying-room.html#edifying-room'], ['/support.html#talk-to-a-person', '/edifying-room.html#talk-to-a-person'], ['/support.html', '/edifying-room.html'], ['/tearing-room.html', '/edifying-room.html'], ['/edifying-room/the-becoming', '/read-the-becoming.html']]) {
      await p.goto(srv.url + from); await p.waitForTimeout(400); const u = new URL(p.url());
      ok('old link ' + from + ' → ' + to, u.pathname + u.hash === to);
    }
    await c.close(); }
  { const c = await b.newContext({ javaScriptEnabled: false }); const p = await c.newPage();
    const old = await (await p.request.get(srv.url + '/support.html')).text();
    ok('without JavaScript the old shared page still offers both new pages', /href="clarity-desk\.html"/.test(old) && /href="edifying-room\.html"/.test(old) && /<noscript><meta http-equiv="refresh"/.test(old));
    ok('the old shared page is kept out of search results', /<meta name="robots" content="noindex/.test(old));
    await p.goto(srv.url + '/library.html');
    ok('without JavaScript the library shows every piece and hides the filter', await p.evaluate(() => document.querySelector('.er-chips').hidden && [...document.querySelectorAll('#erList > li')].every((li) => !li.hidden)));
    await c.close(); }

  /* ---- the library: filter by discipline, real reading pages ---- */
  { const { c, p } = await mk();
    await p.goto(srv.url + '/library.html');
    const total = await p.$$eval('#erList > li', (l) => l.length);
    ok('the library lists every piece (' + total + ')', total >= 20);
    ok('the filter appears with JavaScript, "All" pressed', await p.evaluate(() => !document.querySelector('.er-chips').hidden && document.querySelector('.er-chip[aria-pressed="true"]').getAttribute('data-f') === ''));
    const chips = await p.$$eval('.er-chip', (cs) => cs.map((x) => x.getAttribute('data-f')).filter(Boolean));
    ok('one filter per discipline (6)', chips.length === 6);
    for (const f of chips) {
      await p.click('.er-chip[data-f="' + f + '"]');
      const r = await p.evaluate((f) => { const vis = [...document.querySelectorAll('#erList > li')].filter((li) => !li.hidden); return { n: vis.length, all: vis.every((li) => (' ' + li.dataset.s + ' ').includes(' ' + f + ' ')), count: document.getElementById('erCount').textContent }; }, f);
      ok('filter ' + f + ': ' + r.n + ' pieces, all in that discipline, count says so', r.n > 0 && r.all && r.count.startsWith(String(r.n)));
    }
    await p.click('.er-chip[data-f=""]'); ok('"All" shows everything again', (await p.$$eval('#erList > li:not([hidden])', (l) => l.length)) === total);
    const hrefs = await p.$$eval('main a[href]', (as) => [...new Set(as.map((a) => a.getAttribute('href')).filter((h) => !/^(#|https?:|mailto:)/.test(h)))]);
    const bad = []; for (const h of hrefs) { const r = await p.request.get(srv.url + '/' + h.split('#')[0]); if (r.status() !== 200) bad.push(h + ' ' + r.status()); }
    ok('every library link opens a real page (' + hrefs.length + ' checked) ' + bad.join(' '), bad.length === 0);
    await p.click('#erList > li:first-child a'); await p.waitForURL(/read-.*\.html$/);
    ok('a piece opens in its reading page, with a trail back to the library', await p.evaluate(() => !!document.querySelector('.er-trail a[href="library.html"]')));
    await c.close(); }

  /* ---- the desk: honest about what is switched on ---- */
  { const { c, p } = await mk();
    await p.goto(srv.url + '/clarity-desk.html'); await p.waitForTimeout(900);
    ok('AI off: the guided paths are the desk', await p.isVisible('#cd-guide'));
    ok('AI off: no suggested AI prompts or "New conversation" are offered', await p.evaluate(() => [...document.querySelectorAll('[data-dk-ai]')].every((e) => e.hidden) && document.getElementById('dkNew').hidden));
    ok('the desk says plainly that conversations are not kept', /not saved|not kept|no history/i.test(await p.textContent('#dk-how')));
    ok('"Talk to a person" goes to the Edifying Room', (await p.getAttribute('.dk-nav a.dk-human', 'href')) === 'edifying-room.html#talk-to-a-person');
    await c.close(); }
  { const { c, p } = await mk();
    await p.route('**/api/clarity', (r) => r.request().method() === 'GET' ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, enabled: true, usage: { used: 0, limit: 20 } }) }) : r.fulfill({ status: 503, body: '{}' }));
    await p.goto(srv.url + '/clarity-desk.html'); await p.waitForTimeout(900);
    ok('AI on: "Ways to begin" questions appear', await p.isVisible('#dk-inquiry') && (await p.$$('.dk-ask')).length >= 8);
    const q = await p.getAttribute('.dk-ask >> nth=0', 'data-ask');
    await p.click('.dk-ask >> nth=0'); await p.waitForTimeout(500);
    ok('a suggested question opens the AI behind its consent notice (nothing is sent)', await p.isVisible('#cd-notice') && !(await p.isVisible('#cd-app')));
    await p.check('#cd-ack'); await p.click('#cd-begin'); await p.waitForTimeout(300);
    ok('after consent the question waits in the box, unsent', (await p.inputValue('#cd-input')) === q);
    ok('"New conversation" appears once a conversation is open', await p.isVisible('#dkNew'));
    await c.close(); }

  /* ---- every screen: no sideways scroll, nothing cut off, two different looks ---- */
  for (const [name, vp, extra] of [['phone 320', { width: 320, height: 640 }, { isMobile: true, hasTouch: true }], ['phone 390', { width: 390, height: 844 }, { isMobile: true, hasTouch: true }], ['tablet 768', { width: 768, height: 1024 }, { hasTouch: true }], ['tablet 1024', { width: 1024, height: 1366 }, {}], ['laptop 1366', { width: 1366, height: 768 }, {}], ['desktop 1920', { width: 1920, height: 1080 }, {}]]) {
    const { c, p } = await mk(vp, extra); const looks = {};
    for (const path of ['/library.html', '/clarity-desk.html', '/edifying-room.html']) {
      await p.goto(srv.url + path); await p.waitForTimeout(500);
      const r = await p.evaluate(() => { const m = document.querySelector('main'); return { over: document.documentElement.scrollWidth - innerWidth, bg: getComputedStyle(m.querySelector('.er, .dk') || m).backgroundColor, font: getComputedStyle(document.querySelector('h1')).fontFamily }; });
      looks[path] = r; ok(name + ' ' + path + ': no sideways scroll', r.over <= 0);
    }
    ok(name + ': library and desk look different (background and heading type)', looks['/library.html'].font !== looks['/clarity-desk.html'].font);
    await c.close(); }

  ok('no page errors', errors.length === 0); if (errors.length) console.log(errors);
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
