'use strict';
// Happy New Year 2027 on the site: hidden before, shown from midnight in Lagos, through 2027, gone after; dialog, footer link, home card, phone.
// The server here is local, so ?sr-clock= simulates the moment (production ignores it). No real database or email is touched.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
const SHOTS = process.env.SHOTS || '';
(async () => {
  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', VERCEL_ENV: '' });
  const dev = require('./dev-server'); const srv = await dev.start();
  const clock = (iso) => '?sr-clock=' + encodeURIComponent(iso);
  const b = await chromium.launch();
  const ctx = async (o = {}) => { const c = await b.newContext({ viewport: { width: 1280, height: 900 }, ...o }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} }); return c; };
  const page = async (c) => { const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e))); p.imgs = []; p.on('request', (r) => { if (/campaign=image/.test(r.url())) p.imgs.push(r.url()); }); return p; };
  const shown = async (p) => p.evaluate(() => !!document.querySelector('.ny-dialog[open]'));
  const settle = (p) => p.waitForTimeout(2200);

  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  ok('nothing about the greeting is in the pages themselves (it comes only from the server when live)', !/ny2027|Karis|Happy New Year/i.test(html) && /assets\/campaign\.js/.test(html));

  // 1. Today (December 2026), with the visitor's own clock set to mid-2027 and the earliest time zone on earth: still hidden.
  {
    const c = await ctx({ timezoneId: 'Pacific/Kiritimati' }); const p = await page(c);
    if (p.clock && p.clock.setSystemTime) await p.clock.setSystemTime(new Date('2027-06-01T12:00:00Z'));
    await p.goto(srv.url + '/'); await settle(p);
    ok('before: hidden even with the visitor clock set to 2027 in UTC+14 (the server decides)', !(await shown(p)) && !(await p.$('#new-year-2027')) && !(await p.$('.ny-foot-link')) && p.imgs.length === 0);
    const r = await p.evaluate(() => fetch('/api/send-daily?campaign=image&f=webp').then((x) => x.status));
    ok('before: the flyer itself is not served (404)', r === 404);
    await c.close();
  }
  // 2. One second before midnight in Lagos, and the first second of 2028: hidden.
  for (const [label, iso] of [['one second before midnight in Lagos', '2026-12-31T23:59:59+01:00'], ['from 1 January 2028', '2028-01-01T00:00:00+01:00']]) {
    const c = await ctx(); const p = await page(c); await p.goto(srv.url + '/' + clock(iso)); await settle(p);
    ok(label + ': hidden', !(await shown(p)) && !(await p.$('.ny-foot-link')));
    await c.close();
  }
  // 3. Midnight in Lagos, seen from Los Angeles (where it is still 31 December, 3 PM): shown once, closable, findable again.
  {
    const c = await ctx({ timezoneId: 'America/Los_Angeles' }); const p = await page(c);
    await p.goto(srv.url + '/' + clock('2027-01-01T00:00:00+01:00')); await settle(p);
    ok('at midnight in Lagos it opens, whatever the visitor time zone', await shown(p));
    const img = await p.evaluate(() => { const i = document.querySelector('.ny-dialog .ny-art'); return i && { w: i.naturalWidth, h: i.naturalHeight, alt: i.alt, rw: i.getBoundingClientRect().width, rh: i.getBoundingClientRect().height }; });
    ok('the artwork loads at full size, square and undistorted, with a full text alternative', img && img.w === 2000 && img.h === 2000 && Math.abs(img.rw - img.rh) < 2 && /2 Peter 1:2/.test(img.alt));
    ok('focus moves to the close button, which has a name', await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('ny-close') && !!document.activeElement.getAttribute('aria-label')));
    ok('the dialog is labelled', await p.evaluate(() => { const d = document.querySelector('.ny-dialog'); const id = d.getAttribute('aria-labelledby'); return !!(id && document.getElementById(id) && /2027/.test(document.getElementById(id).textContent)); }));
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'ny-desktop.png') });
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    ok('Esc closes it', !(await shown(p)));
    await p.reload(); await settle(p);
    ok('after closing, it does not open by itself again', !(await shown(p)));
    ok('but it stays one click away: a home-page card and a footer link', !!(await p.$('#new-year-2027 .ny-thumb')) && !!(await p.$('.site-footer .ny-foot-link')));
    if (SHOTS) { await p.$eval('#new-year-2027', (e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, 'ny-home-card.png') }); }
    await p.click('.site-footer .ny-foot-link'); await p.waitForTimeout(700);
    ok('the footer link opens it again', await shown(p));
    await p.mouse.click(8, 8); await p.waitForTimeout(400);
    ok('a click outside closes it', !(await shown(p)));
    await p.click('#new-year-2027 .ny-thumb'); await p.waitForTimeout(600);
    ok('the home card opens it', await shown(p));
    await p.click('.ny-close'); await p.waitForTimeout(400);
    ok('the close button closes it and focus returns to the page', !(await shown(p)) && await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('ny-thumb')));
    ok('desktop: no page errors', p.errors.length === 0); if (p.errors.length) console.log(p.errors);
    await c.close();
  }
  // 4. Late in 2027, on another page, on a phone.
  {
    const c = await ctx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await page(c);
    await p.goto(srv.url + '/about.html' + clock('2027-12-31T23:59:00+01:00')); await settle(p);
    ok('phone, last minute of 2027, another page: it opens', await shown(p));
    const box = await p.evaluate(() => { const r = document.querySelector('.ny-dialog .ny-inner').getBoundingClientRect(), c = document.querySelector('.ny-close').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, cl: c.left, cr: c.right, ct: c.top, cw: c.width }; });
    ok('phone: the artwork and close button fit on screen, and the button is a comfortable size', box.l >= 0 && box.r <= 390 && box.t >= 0 && box.b <= 844 && box.cl >= 0 && box.cr <= 390 && box.ct >= 0 && box.cw >= 40);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'ny-phone.png') });
    await p.click('.ny-close'); await p.waitForTimeout(400);
    ok('phone: no sideways scroll, footer link present, no page errors', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !!(await p.$('.ny-foot-link')) && p.errors.length === 0);
    await c.close();
  }
  // 5. Reduced motion: no animation, still works.
  {
    const c = await ctx({ reducedMotion: 'reduce' }); const p = await page(c);
    await p.goto(srv.url + '/' + clock('2027-03-01T09:00:00+01:00')); await settle(p);
    ok('reduced motion: shown without animation', await shown(p) && await p.evaluate(() => getComputedStyle(document.querySelector('.ny-dialog')).animationName === 'none'));
    await c.close();
  }
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
