'use strict';
// Home "today" strip: thought for today, what's new, coming up (time zones, live now, past events vanish, escaping).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
const dev = require('./dev-server');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
const root = path.join(__dirname, '..'), evFile = path.join(root, 'tools', 'src', 'events.json'), newsFile = path.join(root, 'tools', 'src', 'whats-new.json');
const readPool = () => { const h = fs.readFileSync(path.join(root, 'public', 'daily.html'), 'utf8'); return JSON.parse(h.match(/<script type="application\/json" id="dailyData">([\s\S]*?)<\/script>/)[1]); };
const daily = readPool();
const rebuild = () => execSync((process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')) + ' tools/build_site.py', { cwd: root, stdio: 'ignore' });
(async () => {
  const srv = await dev.start(); const b = await chromium.launch();
  const mk = async (o, time) => { const c = await b.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, locale: 'en-US' }, o || {})); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
    const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e))); if (time) await p.clock.install({ time }); return { c, p }; };
  const origEv = fs.readFileSync(evFile, 'utf8'), origNews = fs.readFileSync(newsFile, 'utf8');
  try {
    // 1. no events configured
    { const { c, p } = await mk(); await p.goto(srv.url + '/daily.html'); await p.waitForSelector('#today');
      ok('thought for today lives on the Daily page, right after its heading and the open Bible', await p.evaluate(() => { const t = document.getElementById('today'); return !!t && !!document.querySelector('.page-head') && !document.querySelector('.hero'); }));
      ok('shows today\u2019s reading of The Word: its title, a verse, the reference and a link to the full reading', (await p.textContent('#tdQuote')).length > 20 && /\d/.test(await p.textContent('#tdRef')) && /KJV/.test(await p.textContent('#tdRef')) && /The Word/.test(await p.textContent('#tdKick')) && (await p.textContent('#tdTitle')).length > 3 && /^the-word(-[a-z]+)?\.html#day-\d+$/.test(await p.getAttribute('#tdRead', 'href')));
      ok('what’s new lists the real latest carousel with a link and date', /When the LORD is your Shepherd/.test(await p.textContent('#td-new')) && /22 Nov 2026/.test(await p.textContent('#td-new')) && (await p.getAttribute('#td-new a', 'href')).startsWith('read-'));
      ok('no events: honest empty state, no invented sessions, no calendar links', /No live sessions are scheduled/.test(await p.textContent('#td-events')) && await p.isVisible('#tdEvEmpty') && (await p.$$('.td-ev')).length === 0 && (await p.$$('.td-cal')).length === 0);
      ok('no page errors', p.errors.length === 0); await c.close(); }

    // 2. the reading follows the visitor's own date (exact 2027 date), with an honest September gap
    const doy = (iso) => { const d = new Date(iso + 'T00:00:00Z'); return Math.round((d - Date.UTC(2027, 0, 1)) / 864e5) + 1; };
    const slug = ['january','february','march','april','may','june','july','august','september','october','november','december'];
    for (const iso of ['2027-01-05', '2027-03-05', '2027-12-31']) {
      const { c, p } = await mk({}, new Date(iso + 'T12:00:00')); await p.goto(srv.url + '/daily.html'); await p.waitForSelector('#tdTitle');
      const n = doy(iso), it = daily.items.find((x) => x.n === n), m = slug[+iso.slice(5, 7) - 1];
      ok('reading for ' + iso + ' is Day ' + n + ' and links to its month page', (await p.textContent('#tdTitle')).trim() === it.t && (await p.getAttribute('#tdRead', 'href')) === 'the-word-' + m + '.html#day-' + n); await c.close(); }
    { const { c, p } = await mk({}, new Date('2027-09-10T12:00:00')); await p.goto(srv.url + '/daily.html'); await p.waitForSelector('#tdTitle');
      ok('10 September 2027 shows its own reading, Day 253, linked to the September page', (await p.getAttribute('#tdRead', 'href')) === 'the-word-september.html#day-253' && (await p.textContent('#tdTitle')).trim() === daily.items.find((x) => x.n === 253).t); await c.close(); }
    ok('the pool holds all 1096 supplied readings', daily.items.length === 1096);

    // 3. events
    const pad = (n) => String(n).padStart(2, '0');
    fs.writeFileSync(evFile, JSON.stringify([
      { id: 'jan-qa', title: 'Open Q&A with Valentine', start: '2027-01-09T18:00:00+01:00', end: '2027-01-09T19:00:00+01:00', where: 'Online', description: 'Bring your questions. <b>No sign-up</b>.', link: 'https://example.org/room', linkLabel: 'Join the session' },
      { title: 'Already over', start: '2026-01-01T10:00:00+01:00', end: '2026-01-01T11:00:00+01:00' },
      { title: 'No time zone given', start: '2027-02-01T10:00:00' },
      { title: 'Unsafe link', start: '2027-03-01T10:00:00+01:00', link: 'javascript:alert(1)' }]));
    rebuild();
    { const { c, p } = await mk({ timezoneId: 'America/New_York' }); await p.goto(srv.url + '/daily.html'); await p.waitForSelector('.td-ev');
      ok('only valid upcoming events are listed (past and zone-less ones dropped)', (await p.$$('.td-ev')).length === 2 && !/Already over|No time zone/.test(await p.textContent('#td-events')));
      const t = await p.textContent('.td-ev'); ok('time is shown in the visitor’s own zone: 18:00 Lagos = 12:00 PM New York, labelled "your time"', /12:00\s?PM/.test(t) && /your time/.test(t) && /EST|GMT-5/.test(t));
      ok('event description is escaped, not HTML', /<b>No sign-up<\/b>/.test(await p.textContent('.td-desc')) && !(await p.$('.td-desc b')));
      ok('join link works for https only; javascript: link is dropped', (await p.getAttribute('.td-ev a.btn', 'href')) === 'https://example.org/room' && (await p.$$('.td-ev a.btn')).length === 1);
      const href = await p.getAttribute('.td-cal', 'href'); const ics = decodeURIComponent(href.split(',')[1]);
      ok('"Add to calendar" gives a valid .ics with the right UTC time', /BEGIN:VEVENT/.test(ics) && /DTSTART:20270109T170000Z/.test(ics) && /SUMMARY:Open Q&A with Valentine/.test(ics) && (await p.getAttribute('.td-cal', 'download')) === 'jan-qa.ics');
      ok('empty-state hidden while an event exists', !(await p.isVisible('#tdEvEmpty'))); await c.close(); }
    { const { c: c0, p: p0 } = await mk({ javaScriptEnabled: false }); await p0.goto(srv.url + '/daily.html');
      ok('no JS: the thought and event times still appear, with the UTC offset stated', (await p0.textContent('#tdQuote')).length > 20 && /Open Q&A/.test(await p0.textContent('#tdEvs')) && /UTC\+01/.test(await p0.textContent('#tdEvs'))); await c0.close(); }

    // 4. live now, then it disappears by itself
    { const { c, p } = await mk({}, new Date('2027-01-09T16:30:00Z')); await p.goto(srv.url + '/daily.html'); await p.waitForSelector('.td-ev');
      ok('before the start: not marked live', !(await p.$('.td-live')));
      await p.clock.fastForward('45:00'); await p.waitForSelector('.td-live'); ok('during the session: marked "Live now"', /Live now/.test(await p.textContent('.td-live')));
      await p.clock.fastForward('01:30:00'); await p.clock.runFor('01:10'); ok('after it ends that event disappears without a reload (the later one stays)', (await p.$$('.td-ev')).length === 1 && !/Open Q&A/.test(await p.textContent('#tdEvs'))); await c.close(); }

    // 4b. the verse is also on the home page
    { const { c, p } = await mk(); await p.goto(srv.url + '/'); await p.waitForSelector('#tdQuote');
      ok('home page shows today\u2019s reading of The Word right after the hero, with its reference', (await p.textContent('#tdQuote')).length > 20 && /\d/.test(await p.textContent('#tdRef')) && await p.evaluate(() => { const hero = document.getElementById('top'), t = document.getElementById('today'); return !!(hero.compareDocumentPosition(t) & 4) && !document.getElementById('the-idea'); }));
      ok('home verse links on to the Daily page and has no page errors', !!(await p.$('#today a[href="daily.html"]')) && p.errors.length === 0); await c.close(); }

    // 5. mobile
    { const { c, p } = await mk({ viewport: { width: 360, height: 740 }, isMobile: true }); await p.goto(srv.url + '/daily.html'); await p.waitForTimeout(500);
      ok('mobile: no horizontal scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); ok('no page errors', p.errors.length === 0); await c.close(); }
  } finally { fs.writeFileSync(evFile, origEv); fs.writeFileSync(newsFile, origNews); rebuild(); }
  await b.close(); srv.server.close();
  console.log(`\n${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
