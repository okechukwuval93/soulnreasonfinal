'use strict';
// Header and footer system: dropdowns, keyboard, mobile menu, newsletter, Payhip links, no dead links, no overflow.
const { chromium } = require('playwright'); const dev = require('./dev-server'); const fs = require('fs'); const path = require('path');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
(async () => {
  const srv = await dev.start(); const b = await chromium.launch();
  const mk = async (w = 1366, h = 900, opts = {}) => { const c = await b.newContext(Object.assign({ viewport: { width: w, height: h } }, opts)); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro_seen', '1'); localStorage.setItem('sr_intro_seen', '1'); } catch (e) {} }); const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); return { c, p }; };
  { const { c, p } = await mk(); await p.goto(srv.url + '/books.html'); await p.waitForTimeout(500);
    ok('top-level nav is Home, Edifying Room, Clarity Desk, Reading Room, About, Philosophy, The Journal, Books & Publications', (await p.$$eval('nav.links > a, nav.links .dd-top', (a) => a.map((x) => x.textContent.trim()))).join() === 'Home,Edifying Room,Clarity Desk,Reading Room,About,Philosophy,The Journal,Books & Publications');
    ok('primary call to action is Explore the Movement and goes to Join', await p.evaluate(() => { const a = document.querySelector('.nav-explore'); return a.textContent.trim() === 'Explore the Movement' && a.getAttribute('href') === 'join.html'; }));
    ok('Books & Publications is the active page indicator', await p.evaluate(() => document.querySelector('nav.links [aria-current="page"]').textContent.trim() === 'Books & Publications'));
    const btn = p.locator('.dd:nth-of-type(1) .dd-btn'); ok('dropdown is closed by default (aria-expanded=false, panel hidden)', (await btn.getAttribute('aria-expanded')) === 'false' && !(await p.isVisible('#dd-about')));
    await btn.click(); await p.waitForTimeout(450); ok('clicking the chevron opens the menu and exposes aria-expanded=true', (await btn.getAttribute('aria-expanded')) === 'true' && await p.isVisible('#dd-about'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(450); ok('Escape closes it and returns focus to the chevron', (await btn.getAttribute('aria-expanded')) === 'false' && await p.evaluate(() => document.activeElement.classList.contains('dd-btn')));
    await p.focus('.dd:nth-of-type(1) .dd-top'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(450);
    ok('keyboard: ArrowDown opens the menu and focuses its first item', await p.evaluate(() => document.activeElement.closest('.dd-panel') !== null));
    await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
    ok('tabbing out of the menu closes it', (await btn.getAttribute('aria-expanded')) === 'false');
    ok('Books menu offers the Codex, Y.O.U. and the Payhip store, which opens in a new tab safely', await p.evaluate(() => { const a = [...document.querySelectorAll('#dd-books a')]; const st = a.find((x) => x.href === 'https://payhip.com/okechukwuvalentine'); return a.some((x) => /codex\.html$/.test(x.href)) && a.some((x) => /human-continuum\.html$/.test(x.href)) && a.some((x) => /you\.html$/.test(x.href)) && st && st.target === '_blank' && /noopener/.test(st.rel); }));
    ok('focus ring is visible on nav links', await p.evaluate(() => { const a = document.querySelector('nav.links > a'); a.focus(); return getComputedStyle(a).outlineStyle !== 'none'; }));
    ok('no page errors', p.errors.length === 0); await c.close(); }
  { const { c, p } = await mk(1366, 700); await p.goto(srv.url + '/'); await p.waitForTimeout(600);
    const bg0 = await p.evaluate(() => getComputedStyle(document.getElementById('siteNav')).backgroundColor);
    await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(700);
    const s = await p.evaluate(() => ({ cls: document.getElementById('siteNav').classList.contains('scrolled'), bg: getComputedStyle(document.getElementById('siteNav')).backgroundColor, bf: getComputedStyle(document.getElementById('siteNav')).backdropFilter }));
    ok('home header starts transparent and turns into glass on scroll', /rgba\(0, 0, 0, 0\)|transparent/.test(bg0) && s.cls && !/rgba\(0, 0, 0, 0\)/.test(s.bg) && /blur/.test(s.bf)); await c.close(); }
  { const { c, p } = await mk(1366, 900, { reducedMotion: 'reduce' }); await p.goto(srv.url + '/'); await p.waitForTimeout(400);
    ok('reduced motion: dropdown and header transitions are switched off', await p.evaluate(() => getComputedStyle(document.querySelector('.dd-panel')).transitionDuration.split(',').every((x) => parseFloat(x) === 0))); await c.close(); }
  { const { c, p } = await mk(390, 844, { isMobile: true, hasTouch: true }); await p.goto(srv.url + '/'); await p.waitForTimeout(500);
    await p.click('#menuToggle'); await p.waitForTimeout(600);
    ok('mobile menu is a full-screen panel with accordion groups', await p.evaluate(() => { const r = document.getElementById('mobilePanel').getBoundingClientRect(); return r.width >= 390 && r.height >= 800 && document.querySelectorAll('.mp-group').length === 4; }));
    await p.click('.mp-group >> nth=3 >> summary'); await p.waitForTimeout(300);
    ok('opening Books lists the Payhip store', await p.evaluate(() => [...document.querySelectorAll('.mp-group')[3].querySelectorAll('a')].some((a) => a.href === 'https://payhip.com/okechukwuvalentine')));
    ok('menu items are at least 44px tall', await p.evaluate(() => [...document.querySelectorAll('#mobilePanel .mobile-panel-links > a, #mobilePanel summary')].every((e) => e.getBoundingClientRect().height >= 44)));
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); ok('Escape closes the mobile menu', !(await p.evaluate(() => document.getElementById('mobilePanel').classList.contains('open')))); await c.close(); }
  // footer
  { const { c, p } = await mk(1366); let posts = [];
    await p.route('**/api/subscribe', (r) => { posts.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) }); });
    await p.goto(srv.url + '/about.html');
    const f = await p.evaluate(() => ({ cols: [...document.querySelectorAll('footer .footer-col summary')].map((s) => s.textContent.trim()), h: document.querySelector('#ft-news-h').textContent, motto: !!document.querySelector('.ft-motto'), yr: document.querySelector('[data-year]').textContent, state: document.querySelector('.fb-state').textContent, imp: !!document.querySelector('footer .logo-imprint'), opac: getComputedStyle(document.querySelector('footer .logo-imprint')).opacity }));
    ok('footer has Explore, Discover, Connect and Legal', f.cols.join() === 'Explore,Discover,Connect,Legal');
    ok('footer carries the brand statement and supporting statement (the tagline closes the footer once, not twice)', /institution of thought and formation, Christian in its foundation/.test(f.state));
    ok('newsletter headline is as specified and the footer no longer carries the tagline line', f.h === 'Thoughts Worth Keeping.' && !f.motto);
    ok('copyright year is dynamic', f.yr === String(new Date().getFullYear()));
    ok('logo imprint is clearly visible (opacity >= .1)', f.imp && parseFloat(f.opac) >= 0.1);
    await p.fill('#ftEmail', 'foot@example.com'); await p.click('#signup-bar button'); await p.waitForTimeout(400);
    ok('newsletter posts with consent and confirms in words', posts.length === 1 && posts[0].consent === true && posts[0].lists.sort().join() === 'carousel,letter' && /on the list/i.test(await p.textContent('#signup-bar .news-note')));
    await p.route('**/api/subscribe', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"ok":false}' })); await p.reload(); await p.fill('#ftEmail', 'bad@example.com'); await p.click('#signup-bar button'); await p.waitForTimeout(500);
    ok('newsletter explains plainly what happens when the server is unavailable (opens an email instead)', /email app|try again|could not|couldn/i.test(await p.textContent('#signup-bar .news-note')));
    await p.fill('#ftEmail', 'nope'); await p.click('#signup-bar button'); await p.waitForTimeout(200); ok('invalid email is explained, not silent', (await p.textContent('#signup-bar .news-note')).trim().length > 5);
    ok('social links are real, labelled, 44px targets', await p.evaluate(() => { const a = [...document.querySelectorAll('.ft-social a')]; return a.length >= 1 && a.every((x) => /^https:\/\//.test(x.href) && x.getAttribute('aria-label') && x.getBoundingClientRect().width >= 44); }));
    await c.close(); }
  { const { c, p } = await mk(1366); await p.goto(srv.url + '/join.html'); ok('Join page has one newsletter form, not two', (await p.$$('form[data-signup], form#newsForm')).length === 1); await c.close(); }
  // Payhip store placements and dead links
  { const { c, p } = await mk(1366); await p.goto(srv.url + '/books.html');
    ok('books page has the Payhip store band', await p.evaluate(() => { const a = document.querySelector('#store a.btn'); return a && a.href === 'https://payhip.com/okechukwuvalentine' && a.target === '_blank'; }));
    await p.goto(srv.url + '/'); ok('home books block links to the Payhip store', await p.evaluate(() => [...document.querySelectorAll('#books-hint a')].some((a) => a.href === 'https://payhip.com/okechukwuvalentine')));
    await p.goto(srv.url + '/'); ok('footer links to the Payhip store', await p.evaluate(() => [...document.querySelectorAll('footer a')].some((a) => a.href === 'https://payhip.com/okechukwuvalentine'))); await c.close(); }
  { const { c, p } = await mk(1366);
    for (const pg of ['/', '/the-word-january-2028.html', '/books.html']) { await p.goto(srv.url + pg); await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(2300);
      ok('designer signature on ' + pg + ': name, seal and drawn flourish', await p.evaluate(() => { const c = document.querySelector('.footer-credit'); if (!c) return false; const path = c.querySelector('.fcr-flo path'); return c.querySelector('em').textContent === 'Okechukwu Valentine' && /Designed by/i.test(c.textContent) && !!c.querySelector('.fcr-seal svg') && getComputedStyle(path).strokeDashoffset === '0px' && document.querySelector('meta[name=author]').content === 'Okechukwu Valentine'; })); }
    { const r = await p.request.get(srv.url + '/humans.txt'); ok('humans.txt signs the site', r.ok() && /Okechukwu Valentine/.test(await r.text())); }
    await c.close(); }
  { const PUB = path.join(__dirname, '..', 'public'); const files = fs.readdirSync(PUB).filter((f) => f.endsWith('.html')); const bad = [];
    for (const f of files) { const h = fs.readFileSync(path.join(PUB, f), 'utf8'); const foot = h.slice(h.indexOf('<footer')); const head = h.slice(0, h.indexOf('<main'));
      for (const seg of [foot, head.slice(head.indexOf('<header class="site-nav"'))]) for (const m of seg.matchAll(/href="([^"#:]+\.html)(#[^"]*)?"/g)) { if (!fs.existsSync(path.join(PUB, m[1]))) bad.push(f + ' -> ' + m[1]); else if (m[2]) { const t = fs.readFileSync(path.join(PUB, m[1]), 'utf8'); if (!t.includes('id="' + m[2].slice(1) + '"')) bad.push(f + ' -> ' + m[1] + m[2]); } } }
    ok('no dead header/footer links on any page (files and anchors exist) ' + bad.slice(0, 3).join(' | '), bad.length === 0); }
  // overflow across devices and pages
  for (const w of [320, 360, 390, 412, 768, 1024, 1241, 1280, 1366, 1920]) { const { c, p } = await mk(w, 800); const bad = [];
    for (const pg of ['', 'about.html', 'books.html', 'daily.html', 'edifying-room.html', 'clarity-desk.html', 'library.html', 'join.html']) { await p.goto(srv.url + '/' + pg); await p.waitForTimeout(250); const r = await p.evaluate(() => { const n = document.getElementById('siteNav'); const kids = [...n.children].filter((e) => getComputedStyle(e).display !== 'none'); const over = kids.some((e) => e.getBoundingClientRect().right > innerWidth + 1); return { sw: document.documentElement.scrollWidth <= innerWidth, over }; }); if (!r.sw || r.over) bad.push(pg + JSON.stringify(r)); }
    ok(w + 'px: no horizontal overflow and nothing cut off in the header on six pages ' + bad.join(' '), bad.length === 0); await c.close(); }
  console.log(`\n${pass}/${pass + fail} passed`); await b.close(); srv.server.close(); process.exit(fail ? 1 : 0);
})();
