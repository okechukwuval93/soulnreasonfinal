'use strict';
// Living Word clock, reactive hero, Journey map, Read in stillness + seal.
const { chromium } = require('playwright'); const dev = require('./dev-server');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
(async () => {
  const srv = await dev.start(); const b = await chromium.launch();
  const mk = async (vp, rm) => { const c = await b.newContext({ viewport: vp || { width: 1280, height: 900 }, locale: 'en-US', reducedMotion: rm ? 'reduce' : 'no-preference' }); await c.addInitScript(() => { const pd = Date.parse; Date.parse = (s) => (s === '2026-12-31T18:00:00+01:00' ? 0 : pd(s)); }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
    const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e))); return { c, p }; };
  const clockAt = async (c, iso) => { await c.addInitScript((t) => { const R = Date, f = new R(t).getTime(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(f); } static now() { return f; } } window.Date = D; }, iso); };
  { const { c, p } = await mk(); await p.goto(srv.url + '/index.html'); await p.waitForTimeout(1500);
    ok('hero carries the 100 Scriptures in order: 101 passages, Genesis 2:7 first, Romans 12:2 at 11, 3 John 1:2 last', await p.evaluate(() => { const d = JSON.parse(document.getElementById('hvData').textContent); return d.v.length === 101 && d.v[0][1] === 'Genesis 2:7' && d.v[10][1] === 'Romans 12:2' && /be ye transformed by the renewing of your mind/.test(d.v[10][2]) && d.v[100][1] === '3 John 1:2'; }));
    ok('hero quote is one readable passage (a brief fade, no word-by-word animation)', (await p.$$('.hero-quote .hq-w')).length === 0 && (await p.textContent('#hvText')).length > 20);
    ok('hero has a time of day', ['dawn', 'day', 'dusk', 'night'].includes(await p.getAttribute('#top', 'data-tod')));
    await p.mouse.move(300, 300); await p.waitForTimeout(200); ok('the quote reacts to the pointer', await p.evaluate(() => document.getElementById('top').classList.contains('hq-live')));
    ok('pre-launch clock counts days to go', /until The Word opens/.test(await p.textContent('#lvOf')) && /^\d/.test(await p.textContent('#lvDay')));
    ok('clock links to the Day 1 preview', /the-word-january\.html#day-1/.test(await p.getAttribute('#lvGo', 'href')));
    ok('home no page errors, no sideways scroll', p.errors.length === 0 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await c.close(); }
  { const { c, p } = await mk(); await clockAt(c, '2028-03-15T10:00:00'); await p.goto(srv.url + '/index.html'); await p.waitForTimeout(600);
    const day = await p.textContent('#lvDay'); ok('live clock shows project day (15 Mar 2028 = Day 440)', /Day 440/.test(day));
    ok('live clock names year two and the month', /Year two/.test(await p.textContent('#lvLine')) && /March 2028/.test(await p.textContent('#lvLine')));
    ok('clock opens today\'s reading', /the-word-march-2028\.html#day-440/.test(await p.getAttribute('#lvGo', 'href'))); await c.close(); }
  { const { c, p } = await mk(); await clockAt(c, '2030-01-10T10:00:00'); await p.goto(srv.url + '/index.html'); await p.waitForTimeout(400);
    ok('after the journey the clock says completed', /completed/.test(await p.textContent('#lvOf'))); await c.close(); }
  { const { c, p } = await mk({ width: 390, height: 800 }, true); await p.goto(srv.url + '/index.html'); await p.waitForTimeout(500);
    ok('reduced motion: quote is not split', (await p.$$('.hero-quote .hq-w')).length === 0);
    const b1 = await p.evaluate(() => document.getElementById('heroPrimary').getBoundingClientRect().bottom);
    ok('mobile: hero button still above the fold', b1 < 800); ok('mobile: no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await c.close(); }
  { const { c, p } = await mk(); await clockAt(c, '2028-03-15T10:00:00'); await p.addInitScript(() => { try { if (!localStorage.getItem('sr-sealed')) localStorage.setItem('sr-sealed', JSON.stringify([439, 440, 1])); } catch (e) {} });
    await p.goto(srv.url + '/journey.html'); await p.waitForTimeout(500);
    ok('journey shows 36 stations', (await p.$$('.jy-st')).length === 36);
    ok('exactly one current station, in March 2028', (await p.$$('.is-now')).length === 1 && await p.evaluate(() => { const s = document.querySelector('.is-now'); return s.dataset.y === '2028' && s.dataset.m === '3'; }));
    ok('you-are-here label present', /You are here/.test(await p.textContent('.is-now')));
    ok('summary line names Day 440', /Day 440/.test(await p.textContent('#jyNow')));
    ok('sealed days show on the station', /2 sealed/.test(await p.textContent('.is-now')));
    ok('journey no page errors', p.errors.length === 0); await c.close(); }
  { const { c, p } = await mk({ width: 390, height: 800 }); await p.goto(srv.url + '/journey.html');
    ok('mobile journey: no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await c.close(); }
  { const { c, p } = await mk(); await p.goto(srv.url + '/the-word-january.html'); await p.waitForSelector('.wd.on');
    ok('reading has a stillness button', await p.isVisible('.wd.on [data-wd-still]'));
    await p.click('.wd.on [data-wd-still]'); await p.waitForSelector('.st');
    ok('overlay is a modal dialog', await p.getAttribute('.st', 'aria-modal') === 'true' && await p.getAttribute('.st', 'role') === 'dialog');
    ok('stage 1 breathing', await p.isVisible('.st-breath'));
    await p.keyboard.press('Tab'); ok('focus stays inside', await p.evaluate(() => !!document.activeElement.closest('.st')));
    await p.click('[data-st-next]'); ok('stage 2 shows the title and verse', await p.isVisible('.st-t') && (await p.textContent('.st-v')).length > 10);
    await p.click('[data-st-next]'); ok('stage 3 has the prayer and seal', await p.isVisible('[data-st-seal]') && (await p.textContent('.st-p')).length > 20);
    await p.click('[data-st-seal]'); await p.waitForTimeout(100);
    ok('sealing stores the day on this device', await p.evaluate(() => JSON.parse(localStorage.getItem('sr-sealed')).includes(1)));
    ok('sealing confirms', /Day 1 sealed/.test(await p.textContent('.st-fin')));
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    ok('Escape closes and returns focus', !(await p.$('.st')) && await p.evaluate(() => document.activeElement.hasAttribute('data-wd-still')));
    ok('button now reads sealed', /sealed/.test(await p.textContent('.wd.on [data-wd-still]')));
    ok('word page no errors', p.errors.length === 0); await c.close(); }
  { const { c, p } = await mk(); await c.grantPermissions([]); await p.goto(srv.url + '/the-word-january.html'); await p.waitForSelector('.wd.on');
    ok('habit: share-picture, reminder buttons present', await p.isVisible('.wd.on [data-wd-card]') && await p.isVisible('.wd.on [data-wd-remind]'));
    const [dlc] = await Promise.all([p.waitForEvent('download'), p.click('.wd.on [data-wd-card]')]); ok('habit: picture downloads as a png', /the-word-day-1\.png$/.test(dlc.suggestedFilename()));
    await p.click('.wd.on [data-wd-remind]'); ok('habit: reminder panel opens', await p.isVisible('.wd.on .wd-rem input'));
    const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('.wd.on .wd-rem button')]); ok('habit: reminder is a calendar file', /\.ics$/.test(dl2.suggestedFilename()));
    const ics = require('fs').readFileSync(await dl2.path(), 'utf8'); ok('habit: reminder repeats daily until 2029', /RRULE:FREQ=DAILY;UNTIL=20291231/.test(ics) && /DTSTART:20270101T060000/.test(ics));
    await p.fill('.wd.on .wd-journal textarea', 'Rest in who made me.'); await p.waitForTimeout(800);
    ok('habit: journal line is saved on the device', await p.evaluate(() => JSON.parse(localStorage.getItem('sr-journal'))['1'] === 'Rest in who made me.'));
    await p.reload(); await p.waitForSelector('.wd.on'); ok('habit: journal line comes back', (await p.inputValue('.wd.on .wd-journal textarea')) === 'Rest in who made me.');
    ok('habit: next-step links', (await p.$$('.wd.on .wd-next a')).length >= 3);
    await p.evaluate(() => localStorage.setItem('sr-sealed', JSON.stringify([2,3,4,5,6,7]))); await p.click('.wd.on [data-wd-still]'); await p.click('[data-st-next]'); await p.click('[data-st-next]'); await p.click('[data-st-seal]');
    ok('habit: seven-day milestone', /Seven days sealed/.test(await p.textContent('.st-fin')) && /of the last 7/.test(await p.textContent('.st-fin')));
    ok('habit: no page errors', p.errors.length === 0); await c.close(); }
  { const { c, p } = await mk(); await p.goto(srv.url + '/the-word.html?stay'); ok('the hub links to the journey', !!(await p.$('a[href="journey.html"]'))); 
    const x = await (await p.request.get(srv.url + '/sitemap.xml')).text(); ok('sitemap lists the journey', /journey\.html/.test(x)); await c.close(); }
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
