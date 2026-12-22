'use strict';
// Discovery layer: six subjects, one page per piece, filtering, structured data, search merge, hero fallback.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const dev = require('./dev-server');
const PUB = path.join(__dirname, '..', 'public');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
(async () => {
  process.env.ANTHROPIC_API_KEY = ''; process.env.UPSTASH_REDIS_REST_URL = '';
  const srv = await dev.start(); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const subj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'src', 'subjects.json'), 'utf8'));
  ok('six subjects defined', subj.length === 6);
  const read = fs.readdirSync(PUB).filter((f) => /^read-.*\.html$/.test(f));
  ok('one reading page per carousel (22)', read.length === 22);
  const sm = fs.readFileSync(path.join(PUB, 'sitemap.xml'), 'utf8');
  ok('sitemap lists subjects hub, 6 subject pages and every reading page, never the desk or the 300 list', sm.includes('subjects.html') && subj.every((s) => sm.includes('subject-' + s.id + '.html')) && read.every((f) => sm.includes(f)) && !sm.includes('counsellor') && !/(^|["\/])scriptures\.html/.test(sm));
  let bad = [];
  for (const f of read) {
    const h = fs.readFileSync(path.join(PUB, f), 'utf8');
    if (!/<script type="application\/ld\+json">\{"@context": "https:\/\/schema.org", "@type": "CreativeWork"/.test(h) || !/rel="canonical"/.test(h) || !/<h1>/.test(h) || !/class="rd-text"/.test(h) || !/<img [^>]*alt="[^"]{10,}/.test(h)) bad.push(f);
    if (/"author"\s*:|datePublished/.test(h)) bad.push(f + ' invented author/date');
  }
  ok('reading pages: structured data, canonical, h1, full text, alt text, and no invented author or date', bad.length === 0);
  let broken = [];
  for (const f of ['subjects.html', ...fs.readdirSync(PUB).filter((x) => /^(subject|read)-/.test(x)), 'index.html']) {
    const h = fs.readFileSync(path.join(PUB, f), 'utf8');
    for (const m of h.matchAll(/\bhref="([^"#:]+\.html)(#[^"]*)?"/g)) if (!fs.existsSync(path.join(PUB, m[1]))) broken.push(f + ' -> ' + m[1]);
  }
  ok('no broken page links from the discovery pages', broken.length === 0);
  const meta = fs.readFileSync(path.join(PUB, 'subject-metaphysics.html'), 'utf8');
  ok('Metaphysics now lists its first piece (The Nature of Reality) and no longer says it is in preparation', !/inprep-note/.test(meta) && /the-nature-of-reality/.test(meta));
  ok('home no longer links to the 300 list', !/(^|["\/])scriptures\.html/.test(fs.readFileSync(path.join(PUB, 'index.html'), 'utf8').replace(/<footer[\s\S]*<\/footer>/, '')));

  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await c.addInitScript(() => { try { sessionStorage.setItem('sr-intro', '1'); sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
  const p = await c.newPage();
  await p.goto(srv.url + '/subjects.html'); await p.waitForSelector('#exList');
  ok('hub starts with all 22 pieces', (await p.locator('.ex-row:not([hidden])').count()) === 22);
  await p.fill('#exQ', 'shepherd'); ok('search narrows the list', (await p.locator('.ex-row:not([hidden])').count()) === 1);
  await p.fill('#exQ', 'zzzzqq'); ok('empty search says so and hides rows', (await p.locator('.ex-row:not([hidden])').count()) === 0 && /Nothing matches/.test(await p.textContent('#exStatus')));
  await p.fill('#exQ', ''); await p.click('.ex-chip[data-subject="morality-and-ethics"]');
  ok('subject chip filters to 3 and exposes pressed state', (await p.locator('.ex-row:not([hidden])').count()) === 3 && (await p.getAttribute('.ex-chip[data-subject="morality-and-ethics"]', 'aria-pressed')) === 'true');
  await p.click('.ex-chip[data-subject="metaphysics"]'); ok('Metaphysics filter shows six', (await p.locator('.ex-row:not([hidden])').count()) === 6);
  await p.goto(srv.url + '/subjects.html?subject=biblical-integration'); await p.waitForSelector('#exList');
  ok('?subject= deep link applies the filter (16)', (await p.locator('.ex-row:not([hidden])').count()) === 16);

  await p.goto(srv.url + '/'); await p.waitForTimeout(3500);
  ok('hero threshold goes live when WebGL is available', await p.evaluate(() => document.getElementById('threshold').classList.contains('is-live')));
  ok('six subject cards on the home page', (await p.locator('#subjects .sj-card').count()) === 6);
  await p.click('#navSearchToggle'); await p.fill('#navSearchInput', 'confirmation'); await p.waitForTimeout(800);
  ok('header search finds a reading page after the index loads', (await p.locator('#navSearchResults a[href="read-confirmation-bias.html"]').count()) === 1);
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok('no horizontal overflow at 1440', ov <= 0);
  await c.close();

  // no WebGL: the CSS arches remain and nothing breaks
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 } });
  await c2.addInitScript(() => { try { sessionStorage.setItem('sr-intro', '1'); sessionStorage.setItem('sr_intro', '1'); } catch (e) {} const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t) { return /webgl/.test(t) ? null : g.apply(this, arguments); }; });
  const p2 = await c2.newPage(); const errs = []; p2.on('pageerror', (e) => errs.push(e.message));
  await p2.goto(srv.url + '/'); await p2.waitForTimeout(2500);
  ok('without WebGL: hero text, CSS arches visible, canvas never goes live, no script errors', (await p2.isVisible('.hero-title')) && (await p2.isVisible('.th-css')) && !(await p2.evaluate(() => document.getElementById('threshold').classList.contains('is-live'))) && errs.length === 0);
  ok('mobile: no horizontal overflow', (await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  await c2.close();
  // reduced motion: the canvas is not even loaded
  const c3 = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await c3.addInitScript(() => { try { sessionStorage.setItem('sr-intro', '1'); sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
  const p3 = await c3.newPage(); const reqs = []; p3.on('request', (r) => reqs.push(r.url()));
  await p3.goto(srv.url + '/'); await p3.waitForTimeout(2500);
  ok('reduced motion: threshold.js and stage3d.js are never requested, arches stay static', !reqs.some((u) => /threshold\.js|stage3d\.js/.test(u)) && (await p3.isVisible('.th-css')));
  // hosted book landing pages
  for (const [pg, buy, price, n] of [['you', 'payhip.com/b/LA3g1', '$5', 5], ['codex', 'payhip.com/b/9L1zs', '$12', 12], ['human-continuum', 'payhip.com/b/5EG2X', '$6', 6]]) {
    const cc = await b.newContext({ viewport: { width: 1280, height: 800 } }); const q = await cc.newPage(); const er = [];
    q.on('pageerror', (e) => er.push(e.message)); q.on('requestfailed', (r) => { if (!/fonts\.g/.test(r.url())) er.push('req ' + r.url()); });
    await q.goto(srv.url + '/' + pg + '.html'); await q.waitForTimeout(1800);
    const info = await q.evaluate(() => ({ h1: !!document.querySelector('h1'), broken: [].filter.call(document.images, (i) => i.complete && i.naturalWidth === 0).length, buy: [].map.call(document.querySelectorAll('a[href*="payhip.com/b/"]'), (a) => a.href), home: !!document.querySelector('.brand[href="index.html"]'), foot: document.querySelectorAll('.footer-site a').length, canon: (document.querySelector('link[rel=canonical]') || {}).href, ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    if (process.env.DBG) console.log(JSON.stringify(info), er);
    ok(pg + '.html: loads inside the site with no script or request errors, no broken images, correct buy link, home link, footer links, canonical, no overflow', er.length === 0 && info.h1 && info.broken === 0 && info.buy.length >= 2 && info.buy.every((u) => u.includes(buy)) && info.home && info.foot === 5 && info.canon.endsWith('/' + pg + '.html') && info.ov <= 0);
    ok(pg + '.html: shows the price ' + price, (await q.textContent('body')).includes(price));
    await cc.close();
  }
  const bk = fs.readFileSync(path.join(PUB, 'books.html'), 'utf8');
  ok('Books page lists both books as available, links to their pages, and no longer says the Codex is coming soon', /href="you\.html"/.test(bk) && /href="codex\.html"/.test(bk) && /href="human-continuum\.html"/.test(bk) && !/Coming Soon[^<]*<\/div><h3>Mind Declutter Codex/.test(bk) && !/\$[0-9]*\.[0-9]|£/.test(bk.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '')));
  await b.close(); srv.close && srv.close();
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();
