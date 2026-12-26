'use strict';
// Structure tests for the multi-page site: nav, hero CTA, bottom bar, links, sign-up bar, content rules.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const dev = require('./dev-server');
const PUB = path.join(__dirname, '..', 'public');
const GUIDED = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'src', 'guidance.json'), 'utf8')).paths.map((p) => p.id));
const PAGES = ['index', 'daily', 'clarity-desk', 'books', 'institution', 'about', 'join', 'space', 'library', 'edifying-room', 'scriptures', 'legal'];
let pass = 0, fail = 0; const failed = [];
const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; failed.push(n); console.log('FAIL', n); } };

(async () => {
  process.env.ANTHROPIC_API_KEY = ''; process.env.UPSTASH_REDIS_REST_URL = '';
  const srv = await dev.start(); const b = await chromium.launch();
  { const _nc = b.newContext.bind(b); b.newContext = async (o) => { const c = await _nc(o); await c.addInitScript(() => { const pd = Date.parse; Date.parse = (s) => (s === '2026-12-31T18:00:00+01:00' ? 0 : pd(s)); /* the Christmas greeting is tested in e2e-christmas.js */ if (!window.__introTest) try { sessionStorage.setItem('sr_intro','1'); } catch (e) {} }); return c; }; }


  // ---- static checks on the files
  const html = Object.fromEntries(PAGES.map((p) => [p, fs.readFileSync(path.join(PUB, p + '.html'), 'utf8')]));
  const ids = Object.fromEntries(PAGES.map((p) => [p, new Set([...html[p].matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))]));
  let broken = [];
  for (const p of PAGES) {
    for (const m of html[p].matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const u = m[1];
      if (/^(https?:|mailto:|tel:|data:|\/_vercel|\/api)/.test(u)) continue;
      const [withQuery, frag] = u.split('#'); const file = withQuery.split('?')[0];   // account.html?next=space is account.html
      if (file === '' ) { if (frag && frag !== 'top' && !ids[p].has(frag)) broken.push(p + ' -> #' + frag); continue; }
      if (!fs.existsSync(path.join(PUB, file))) { broken.push(p + ' -> ' + file); continue; }
      const t = file.replace('.html', '');
      if (frag && t === 'clarity-desk' && frag.startsWith('path-') && GUIDED.has(frag.slice(5))) continue;   // opened by script
      if (frag && ids[t] && !ids[t].has(frag) && frag !== 'top') broken.push(p + ' -> ' + u);
    }
  }
  ok('every internal link and anchor resolves (' + broken.join(', ') + ')', broken.length === 0);
  ok('ids are unique on every page', PAGES.every((p) => { const all = [...html[p].matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]); return all.length === new Set(all).size; }));
  ok('no leftover Journal / Community-section / watermark content', PAGES.every((p) => !/Read the Journal|id="journal"|id="community"|emblem-watermark|Tilted|On the Discipline of Slow Thought/.test(html[p])));
  ok('"Coming soon" no longer scattered', PAGES.every((p) => !/coming soon/i.test(html[p].replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' '))) );
  ok('one "In preparation" shelf on books; the institution page keeps plans brief', /id="in-preparation"/.test(html.books) && !/id="in-preparation"/.test(html.institution));
  ok('every page has a unique title, description, canonical and og:image', new Set(PAGES.map((p) => (html[p].match(/<title>(.*?)<\/title>/) || [])[1])).size === PAGES.length && PAGES.every((p) => /rel="canonical"/.test(html[p]) && /og:image" content="[^"]+og-banner\.jpg"/.test(html[p]) && /name="description"/.test(html[p])));
  ok('og-banner.jpg exists and is non-trivial', fs.existsSync(path.join(PUB, 'assets/img/og-banner.jpg')) && fs.statSync(path.join(PUB, 'assets/img/og-banner.jpg')).size > 8000);
  ok('sitemap and robots exist; sitemap lists all pages', fs.existsSync(path.join(PUB, 'robots.txt')) && PAGES.filter((p) => p !== 'scriptures').every((p) => fs.readFileSync(path.join(PUB, 'sitemap.xml'), 'utf8').includes(p === 'index' ? 'soulandreason.org/<' : p + '.html')));
  ok('cookieless analytics script on every page, no cookies set by site JS', PAGES.every((p) => /_vercel\/insights\/script\.js/.test(html[p])) && !/document\.cookie/.test(fs.readFileSync(path.join(PUB, 'assets/site.js'), 'utf8')));
  ok('privacy text discloses analytics', /Vercel Web Analytics/.test(html.legal) && !/runs no analytics/.test(html.legal));
  const hero = (html.index.match(/class="hero-sub">([\s\S]*?)<\/p>/) || [])[1].replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ');
  ok('home hero paragraph is about 40 words (<= 45)', hero.trim().split(/\s+/).length <= 45);
  ok('full hero text and six pillars live on About', /What is a person\? How is character formed\?/.test(html.about) && ['Philosophy of life', 'Human psychology', 'Metaphysics', 'Spirituality', 'Morality', 'Biblical integration'].every((t) => html.about.includes(t)));
  const sw = fs.readFileSync(path.join(PUB, 'service-worker.js'), 'utf8');
  ok('service worker precaches all pages and never touches /api or /_vercel', PAGES.filter((p) => p !== 'scriptures').every((p) => sw.includes(p + '.html')) && /\/api\//.test(sw) && /\/_vercel\//.test(sw));
  ok('manifest starts at index.html', JSON.parse(fs.readFileSync(path.join(PUB, 'manifest.webmanifest'), 'utf8')).start_url === './index.html');
  const vj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  ok('old single-file URL redirects to the home page', (vj.redirects || []).some((r) => r.source === '/soul-and-reason_whole.html' && r.destination === '/'));

  // ---- desktop behaviour
  for (const [w, h] of [[1366, 768], [1440, 900], [1920, 1080]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const page = await ctx.newPage();
    await page.goto(srv.url + '/', { waitUntil: 'load' });
    const vis = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return { shown: cs.display !== 'none' && b.width > 0, top: b.top, bottom: b.bottom, right: b.right }; };
      return { links: [...document.querySelectorAll('nav.links > a, nav.links .dd-top')].map((a) => a.textContent.trim()), navShown: r('nav.links'), support: r('.nav-explore'), burger: r('#menuToggle'), brand: r('.brand'), pCta: r('#heroPrimary'), sCta: r('#heroSecondary'), bb: r('.bottombar'), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
    });
    ok(`${w}px: nine-item nav (three doors first) + Explore the Movement button visible, no hamburger`, vis.links.join() === 'Home,Edifying Room,Clarity Desk,Reading Room,About,Philosophy,The Journal,Books & Publications' && vis.navShown.shown && vis.support.shown && !vis.burger.shown);
    ok(`${w}px: nav items do not collide with brand or button`, vis.navShown.shown && (await page.evaluate(() => { const a = document.querySelector('.brand').getBoundingClientRect().right, n = document.querySelector('nav.links').getBoundingClientRect(), s = document.querySelector('.nav-right').getBoundingClientRect(); return n.left > a && n.right < s.left; })));
    ok(`${w}x${h}: hero primary + secondary CTA are above the fold`, vis.pCta.bottom < h && vis.sCta.bottom < h && vis.pCta.top > 0);
    ok(`${w}px: bottom bar hidden on desktop`, !vis.bb.shown);
    ok(`${w}px: no horizontal overflow`, vis.sw <= vis.cw);
    await ctx.close();
  }

  // ---- mobile behaviour
  { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
    await page.goto(srv.url + '/', { waitUntil: 'load' });
    const m = await page.evaluate(() => ({ bb: [...document.querySelectorAll('.bottombar a')].map((a) => ({ t: a.textContent.trim(), h: a.getAttribute('href'), height: a.getBoundingClientRect().height })), pc: document.getElementById('heroPrimary').getBoundingClientRect().bottom, sc: document.getElementById('heroSecondary').getBoundingClientRect().bottom, burger: getComputedStyle(document.getElementById('menuToggle')).display, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sup: document.querySelector('.nav-support').getBoundingClientRect().right }));
    ok('mobile: bottom bar has Edifying Room, Reading Room, Clarity Desk, Get updates', m.bb.map((x) => x.t).join() === 'Edifying Room,Reading Room,Clarity Desk,Get updates' && m.bb[0].h === 'edifying-room.html' && m.bb[1].h === 'library.html' && m.bb[2].h === 'clarity-desk.html');
    ok('mobile: bottom bar tap targets >= 44px', m.bb.every((x) => x.height >= 44));
    ok('mobile: both hero CTAs above the fold', m.pc < 844 && m.sc < 844 - 60);
    ok('mobile: Get support button stays visible in the header', m.sup <= 390 && m.burger === 'block');
    ok('mobile: no horizontal overflow', m.sw <= m.cw);
    await page.click('#menuToggle'); await page.waitForTimeout(500);
    ok('mobile: menu lists the groups, Explore the Movement and the Edifying Room', (await page.$$eval('#mobilePanel .mobile-panel-links > a, #mobilePanel .mobile-panel-links > details > summary', (as) => as.map((a) => a.textContent.trim()))).slice(0, 7).join() === 'Home,About,Philosophy,The Journal,Books & Publications,Explore the Movement,Edifying Room: get support');
    await page.keyboard.press('Escape');
    await page.goto(srv.url + '/clarity-desk.html', { waitUntil: 'load' });
    ok('mobile bottom bar is present on inner pages too', (await page.$$('.bottombar a')).length === 4);
    await ctx.close(); }

  // ---- hero links go to the right place
  { const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } }); const page = await ctx.newPage();
    await page.goto(srv.url + '/'); await page.click('#heroPrimary'); await page.waitForTimeout(500);
    ok('"Find your path" scrolls to the path chooser', (await page.evaluate(() => location.hash)) === '#paths');
    await page.goto(srv.url + '/'); await page.click('#heroSecondary'); await page.waitForURL(/#subjects$/);
    ok('hero secondary action scrolls to the six subjects', await page.isVisible('#subjects'));
    await page.goto(srv.url + '/'); await page.click('.hero-more a >> nth=1'); await page.waitForURL(/edifying-room\.html#edifying-room/);
    ok('"Enter the Edifying Room" (for someone carrying something heavy) lands on the request form in its private room', await page.isVisible('#edifying-room'));
    await page.goto(srv.url + '/'); await page.click('.nav-explore'); await page.waitForURL(/join\.html$/);
    ok('Explore the Movement opens the Join page', (await page.title()).startsWith('Join'));
    await page.goto(srv.url + '/edifying-room.html');
    ok('Edifying Room FAQ is collapsed and the care team follows the request form on the same page', !(await page.$eval('#tr-faq', (e) => e.open)) && (await page.evaluate(() => !!(document.getElementById('edifying-room').compareDocumentPosition(document.getElementById('tr-team')) & Node.DOCUMENT_POSITION_FOLLOWING))));
    await ctx.close(); }

  // ---- home sign-up bar posts to the API (disabled backend -> mailto fallback path still reports)
  { const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } }); const page = await ctx.newPage(); let posts = [];
    await page.route('**/api/subscribe', (r) => { posts.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) }); });
    await page.goto(srv.url + '/'); await page.fill('#signup-bar input[type=email]', 'bar@example.com'); await page.click('#signup-bar button'); await page.waitForTimeout(400);
    ok('home footer newsletter posts email with the carousel and letter lists', posts.length === 1 && posts[0].email === 'bar@example.com' && posts[0].lists.sort().join() === 'carousel,letter' && posts[0].consent === true);
    ok('home sign-up bar confirms', /on the list/i.test(await page.textContent('#signup-bar .news-note')));
    const free = await page.$eval('#freeSample', (a) => a.href); ok('free-sample link is prominent on the home page', /\/you\.html#preview$/.test(free));
    await ctx.close(); }

  // ---- books page bar offers carousel + letter
  { const ctx = await b.newContext(); const page = await ctx.newPage(); let posts = [];
    await page.route('**/api/subscribe', (r) => { posts.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) }); });
    await page.goto(srv.url + '/books.html'); await page.fill('#signup-bar input[type=email]', 'b@example.com'); await page.click('#signup-bar button'); await page.waitForTimeout(300);
    ok('books page bar signs up for carousel and letter', posts.length === 1 && posts[0].lists.sort().join() === 'carousel,letter');
    await ctx.close(); }

  // ---- search crosses pages
  { const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } }); const page = await ctx.newPage();
    await page.goto(srv.url + '/'); await page.click('#navSearchToggle'); await page.fill('#navSearchInput', 'tearing'); await page.waitForTimeout(200);
    ok('search result links to the right page', (await page.$eval('#navSearchResults a', (a) => a.getAttribute('href'))) === 'edifying-room.html');
    await page.keyboard.press('Enter'); await page.waitForURL(/edifying-room\.html$/);
    ok('search Enter navigates', true); await ctx.close(); }


  // ---- "New carousel on TikTok" notice
  ok('footer TikTok link points at @soulandreason2026 on every page', PAGES.every((p) => html[p].includes('tiktok.com/@soulandreason2026') && !/tiktok\.com\/@soulandreason"/.test(html[p])));
  for (const [w, h, label] of [[1366, 768, 'desktop'], [390, 844, 'mobile']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 500 }); const page = await ctx.newPage();
    await page.goto(srv.url + '/'); await page.waitForSelector('#latestBar:not([hidden])');
    const g = await page.evaluate(() => ({ href: document.getElementById('latestLink').href, bar: document.getElementById('latestBar').getBoundingClientRect(), nav: document.getElementById('siteNav').getBoundingClientRect(), card: !!document.getElementById('latestBar'), rel: document.getElementById('latestLink').rel, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    ok(label + ': latest notice shows and links to the new reading page in the same tab', /read-the-plunder-greed\.html$/.test(g.href) && g.rel === '');
    ok(label + ': notice sits above the nav without overlapping it', g.bar.bottom <= g.nav.top + 1 && g.card && g.sw <= g.cw);
    await page.click('#latestClose'); ok(label + ': dismiss hides it and the nav returns to the top', (await page.$eval('#siteNav', (e) => e.getBoundingClientRect().top)) < 2);
    await page.goto(srv.url + '/books.html'); await page.waitForTimeout(400);
    ok(label + ': dismissal is remembered on other pages', await page.$eval('#latestBar', (e) => e.hidden));
    await ctx.close();
  }
  { const ctx = await b.newContext(); const page = await ctx.newPage();
    await page.route('**/assets/latest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ active: false, id: 'x', url: 'https://evil.example' }) }));
    await page.goto(srv.url + '/'); await page.waitForTimeout(500);
    ok('active:false hides the notice', await page.$eval('#latestBar', (e) => e.hidden));
    await page.unroute('**/assets/latest.json');
    await page.route('**/assets/latest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ active: true, id: 'y', label: '<b>New</b>', text: '<img src=x onerror=alert(1)>', url: 'https://evil.example/x' }) }));
    await page.goto(srv.url + '/'); await page.waitForSelector('#latestBar:not([hidden])');
    ok('hostile json: text is not rendered as HTML and non-TikTok URLs are ignored', (await page.$$eval('#latestBar img, #latestBar b', (e) => e.length)) === 0 && (await page.$eval('#latestLink', (a) => a.href)).startsWith('https://www.tiktok.com/'));
    await ctx.close(); }

  // ---- carousels on the site + TikTok follow
  const slideCount = (id) => fs.readdirSync(path.join(PUB, 'assets/carousel/' + id)).filter((f) => /\.jpg$/.test(f)).length;
  ok('home has twenty-three carousels (8 + 9 + 9 + 9 + 9 + 9 + 9 + 10 + 10 + 14 + 20 + 8 + 10 + 10 + 18 + 17 + 10 + 10 + 8 + 10 + 8 + 11 + 10 slides), every slide has alt text, files match, text versions present', slideCount('the-plunder-greed') === 8 && slideCount('space') === 9 && slideCount('reality') === 9 && slideCount('consciousness') === 9 && slideCount('infinity') === 9 && slideCount('time-and-reality') === 9 && slideCount('the-nature-of-reality') === 9 && slideCount('cognitive-biases') === 10 && slideCount('the-crowd-is-not-always-right') === 10 && slideCount('when-the-lord-is-your-shepherd') === 14 && slideCount('what-would-you-have-me-do') === 20 && slideCount('salt-and-light') === 8 && slideCount('where-love-lives') === 10 && slideCount('spiritual-roles') === 10 && slideCount('fourteen-lives') === 18 && slideCount('gods-plan') === 17 && slideCount('beginning-of-wisdom') === 10 && slideCount('information-and-wisdom') === 10 && slideCount('the-plunder') === 8 && slideCount('temperament-not-destiny') === 10 && slideCount('confirmation-bias') === 8 && slideCount('the-becoming') === 11 && slideCount('cup-runneth-over') === 10 && (html.daily.match(/class="cs-slide"/g) || []).length === 246 && (html.daily.match(/<img src="assets\/carousel\/[a-z-]+\/slide-\d\d\.jpg" alt="[^"]{12,}/g) || []).length === 246 && (html.daily.match(/Read this carousel as text/g) || []).length === 23);
  ok('"Follow Soul and Reason on TikTok for more" is on the home and Join pages and in the footer', /Follow Soul and Reason on TikTok for more/.test(html.daily) && /Follow Soul and Reason on TikTok for more/.test(html.join) && PAGES.every((p) => /Follow on TikTok/.test(html[p])));
  for (const [w, h, label, mob] of [[1366, 768, 'desktop', false], [390, 844, 'mobile', true]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob }); const page = await ctx.newPage();
    await page.goto(srv.url + '/daily.html#latest-carousel'); await page.waitForTimeout(700);
    const A = '.cs-panel.is-active ';
    const g = await page.evaluate((A) => { const t = document.querySelector(A + '.cs-track').getBoundingClientRect(), f = document.querySelector(A + '.cs-follow'); return { w: t.width, h: t.height, href: f.href, rel: f.rel, tgt: f.target, count: document.querySelector(A + '.cs-count').textContent, prev: document.querySelector(A + '.cs-prev').disabled, active: document.querySelector('.cs-tab.is-active').textContent, panels: [...document.querySelectorAll('.cs-panel')].filter((p) => getComputedStyle(p).display !== 'none').length, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; }, A);
    ok(label + ': newest carousel (Plunder part 4) shows first, portrait, slide 1 of 8, only one panel visible', /Plunder: Part 4/.test(g.active) && /Newest/.test(g.active) && g.panels === 1 && Math.abs(g.h / g.w - 1.25) < 0.02 && g.count === '01 / 08' && g.prev && g.sw <= g.cw);
    ok(label + ': follow button opens TikTok safely', g.href === 'https://www.tiktok.com/@soulandreason2026' && g.tgt === '_blank' && /noopener/.test(g.rel));
    await page.click(A + '.cs-next'); await page.waitForTimeout(900); await page.click(A + '.cs-next'); await page.waitForTimeout(900);
    ok(label + ': next button advances (03 / 08)', (await page.textContent(A + '.cs-count')) === '03 / 08');
    await page.focus(A + '.cs-track'); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(900);
    ok(label + ': arrow keys move back (02 / 08)', (await page.textContent(A + '.cs-count')) === '02 / 08');
    for (let i = 0; i < 20; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(350); }
    await page.waitForTimeout(700);
    ok(label + ': last slide disables Next (08 / 08)', (await page.textContent(A + '.cs-count')) === '08 / 08' && await page.$eval(A + '.cs-next', (e) => e.disabled));
    await page.click('#tab-the-becoming');
    ok(label + ': tabs switch between carousels (The Becoming 11 slides, then My cup runneth over 10), the others hide', (await page.textContent('.cs-panel.is-active .cs-count')) === '01 / 11' && (await page.$eval('#tab-the-becoming', (e) => e.getAttribute('aria-selected'))) === 'true' && !(await page.isVisible('#panel-confirmation-bias')));
    await page.focus('#tab-the-becoming'); await page.keyboard.press('ArrowRight');
    ok(label + ': arrow keys move between tabs', (await page.isVisible('#panel-cup-runneth-over')) && (await page.textContent('.cs-panel.is-active .cs-count')) === '01 / 10' && (await page.evaluate(() => document.activeElement.id)) === 'tab-cup-runneth-over');
    await ctx.close();
  }
  { const ctx = await b.newContext(); const page = await ctx.newPage(); await page.goto(srv.url + '/daily.html');
    await page.evaluate(() => document.querySelectorAll('.cs-slide img').forEach((i) => { i.loading = 'eager'; })); await page.waitForTimeout(5000);
    ok('all 246 carousel images load', await page.$$eval('.cs-slide img', (imgs) => imgs.length === 246 && imgs.every((i) => i.complete && (i.naturalWidth === 1080 || i.naturalWidth === 1440))));
    await page.goto(srv.url + '/join.html');
    ok('Join page follow band links to TikTok', (await page.$eval('.follow-band a', (a) => a.href)) === 'https://www.tiktok.com/@soulandreason2026'); await ctx.close(); }
  { const ctx = await b.newContext({ javaScriptEnabled: false }); const page = await ctx.newPage(); await page.goto(srv.url + '/daily.html');
    ok('without JavaScript all twenty-three carousels are still present and scrollable', (await page.$$eval('.cs-panel', (p) => p.filter((x) => getComputedStyle(x).display !== 'none').length)) === 23); await ctx.close(); }

  await b.close(); srv.server.close();
  console.log(`\n${pass}/${pass + fail} passed`); if (fail) { console.log('FAILED:', failed.join('; ')); process.exit(1); }
})();
