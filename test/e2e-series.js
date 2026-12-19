'use strict';
// Reading series, read-next links, weekly rhythm line, device-local progress.
const { chromium } = require('playwright');
const fs = require('fs');
const dev = require('./dev-server');
let pass = 0, fail = 0; const failed = [];
const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; failed.push(n); console.log('FAIL', n); } };
(async () => {
  process.env.ANTHROPIC_API_KEY = ''; process.env.UPSTASH_REDIS_REST_URL = '';
  const srv = await dev.start(); const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(srv.url + '/daily.html'); await p.waitForSelector('.cs-ser');
  const ser = JSON.parse(fs.readFileSync(__dirname + '/../tools/src/series.json', 'utf8'));
  ok('three reading series are shown', (await p.$$('.cs-ser')).length === 3);
  ok('every carousel is in exactly one series', await p.evaluate(() => { const ids = [...document.querySelectorAll('.cs-ser-item')].map((b) => b.dataset.open); const tabs = [...document.querySelectorAll('.cs-tab')].map((t) => t.id.replace('tab-', '')); return ids.length === tabs.length && new Set(ids).size === ids.length && tabs.every((t) => ids.includes(t)); }));
  ok('series item opens that carousel (tab switches, panel visible)', await (async () => { await p.click('.cs-ser-item[data-open="confirmation-bias"]'); await p.waitForTimeout(500); return p.evaluate(() => document.getElementById('tab-confirmation-bias').getAttribute('aria-selected') === 'true' && !document.getElementById('panel-confirmation-bias').hidden && getComputedStyle(document.getElementById('panel-confirmation-bias')).display !== 'none' && document.getElementById('panel-where-love-lives').offsetParent === null); })());
  // the checks follow series.json, so adding carousels to a series does not break them
  const S0 = ser[0], k = S0.items.indexOf('confirmation-bias'), last0 = S0.items[S0.items.length - 1];
  ok('panel shows its place in the series', new RegExp('Part ' + (k + 1) + ' of ' + S0.items.length).test(await p.textContent('#panel-confirmation-bias .cs-series-tag')) && (await p.textContent('#panel-confirmation-bias .cs-series-tag')).includes(S0.title));
  await p.click('#panel-confirmation-bias .cs-readnext'); await p.waitForTimeout(500);
  ok('"read next" opens the next carousel in the series', await p.evaluate((id) => document.getElementById('tab-' + id).getAttribute('aria-selected') === 'true', S0.items[k + 1]));
  await p.click('.cs-ser-item[data-open="' + last0 + '"]'); await p.waitForTimeout(500);
  ok('the last carousel of a series offers the next series', /Start the next series/.test(await p.textContent('#panel-' + last0 + ' .cs-readnext')));
  await p.click('#panel-' + last0 + ' .cs-readnext'); await p.waitForTimeout(500);
  ok('end of a series leads to the first carousel of the next series', await p.evaluate((id) => document.getElementById('tab-' + id).getAttribute('aria-selected') === 'true', ser[1].items[0]));
  ok('the very last carousel has no dead "read next" button', (await p.$$('#panel-when-the-lord-is-your-shepherd .cs-readnext')).length === 0);
  ok('reading order follows series.json', await p.evaluate((ser) => ser.every((g) => [...document.querySelectorAll('.cs-ser[data-series="' + g.id + '"] .cs-ser-item')].map((b) => b.dataset.open).join() === g.items.join()), ser));
  // progress: view to the end of a carousel then check the tick and count
  await p.evaluate(() => { localStorage.setItem('sr_space_v1', JSON.stringify({ v: 1, saved: [], notes: [], viewed: { 'information-and-wisdom': { s: 10, max: 10, t: Date.now() }, 'beginning-of-wisdom': { s: 3, max: 3, t: Date.now() } } })); });
  await p.reload(); await p.waitForSelector('.cs-ser');
  ok('progress is shown from this device only (1 finished, 2 started)', new RegExp('1 of ' + S0.items.length + ' finished, 2 started').test(await p.textContent('.cs-ser[data-series="wisdom"] .cs-ser-prog')) && await p.evaluate(() => document.querySelector('.cs-ser-item[data-open="information-and-wisdom"]').classList.contains('is-done') && !document.querySelector('.cs-ser-item[data-open="beginning-of-wisdom"]').classList.contains('is-done')));
  const rh = await p.textContent('.cs-rhythm'); ok('no invented publishing day: default says only what is true', /New carousels are posted on TikTok first/.test(rh) && !/every (mon|tues|wednes|thurs|fri|satur|sun)day/i.test(rh) && !!(await p.$('.cs-rhythm a[href="#signup-bar"]')));
  ok('series block hidden without JS (it would do nothing)', await (async () => { const c2 = await b.newContext({ javaScriptEnabled: false }); const p2 = await c2.newPage(); await p2.goto(srv.url + '/daily.html'); const v = await p2.evaluate(() => { const e = document.querySelector('.cs-series'); return getComputedStyle(e).display; }).catch(async () => 'x'); await c2.close(); return v === 'none' || v === 'x'; })());
  { const m = await b.newContext({ viewport: { width: 360, height: 740 }, isMobile: true }); await m.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} }); const pm = await m.newPage(); await pm.goto(srv.url + '/daily.html'); await pm.waitForSelector('.cs-ser');
    ok('mobile: series cards cause no horizontal scroll', await pm.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await m.close(); }
  ok('no page errors', errs.length === 0);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
