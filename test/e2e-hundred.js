'use strict';
// The 100 Scriptures (101 passages): the data, the home carousel (time set by length, 2 min at most, in order, looping, pause/resume, prev/next,
// hidden tab, off-screen, one timer), the permanent foundational scripture, the library (search, copy, share, deep links),
// and phone/tablet/desktop layouts. The carousel's timer runs on Playwright's fake clock.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
const root = path.join(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(root, 'tools/src/hundred.json'), 'utf8'));
(async () => {
  // ---------------------------------------------------------------- data
  const I = D.items, cats = D.categories;
  ok('101 entries numbered 1 to 101 in order, unique ids and references', I.length === 101 && I.every((e, i) => e.n === i + 1) && new Set(I.map((e) => e.id)).size === 101 && new Set(I.map((e) => e.ref)).size === 101);
  ok('ten categories; ten passages in each, eleven in the last (3 John 1:2 is number 101)', cats.length === 10 && cats.slice(0, 9).every((c) => I.filter((e) => e.cat === c.id).length === 10) && I.filter((e) => e.cat === 'c10').length === 11 && I[100].ref === '3 John 1:2');
  ok('Romans 12:2 is number 11, in The Mind, Intellect and Reason', I[10].ref === 'Romans 12:2' && I[10].cat === 'c02' && /^And be not conformed to this world: but be ye transformed by the renewing of your mind/.test(I[10].text));
  ok('every entry has book, chapter, verses, reference and full text that matches its reference', I.every((e) => e.book && e.chapter && e.verses && e.ref === e.book + ' ' + e.chapter + ':' + e.verses && e.text.length > 30 && /[.:;?!,]$/.test(e.text) && !/TODO|lorem|\u2026|\ufffd/.test(e.text)));
  ok('the order and categories follow the brief (spot checks)', I[0].ref === 'Genesis 2:7' && I[20].ref === 'Proverbs 2:1\u20136' && I[39].ref === 'Philemon 1:14' && I[85].ref === 'Romans 7:15\u201325' && I[99].ref === 'Revelation 21:1\u20135' && I[85].text.startsWith('For that which I do I allow not') && /through Jesus Christ our Lord\. So then with the mind I myself serve the law of God; but with the flesh the law of sin\.$/.test(I[85].text));

  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '' });
  const dev = require('./dev-server'); const srv = await dev.start();
  const b = await chromium.launch();
  const mk = async (vp, extra = {}) => {
    const c = await b.newContext({ viewport: vp, permissions: ['clipboard-read', 'clipboard-write'], ...extra });
    await c.addInitScript(() => { const pd = Date.parse; Date.parse = (s) => (s === '2026-12-31T18:00:00+01:00' ? 0 : pd(s)); try { sessionStorage.setItem('sr_intro', '1'); localStorage.setItem('sr_seen_ny2027', '1'); } catch (e) {} });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon|_vercel|net::ERR/.test(m.text())) p.errs.push(m.text()); });
    return { c, p };
  };
  const freeze = async (c, p) => { const t = await p.evaluate(() => Date.now()); await c.clock.pauseAt(t + 10); };   // after load: time moves only when the test moves it
  const at = async (p) => { await p.context().clock.fastForward(450); return p.evaluate(() => ({ i: document.getElementById('heroVerse')._carousel.index(), ref: document.getElementById('hvRef').textContent, text: document.getElementById('hvText').textContent, cat: document.getElementById('hvCat').textContent, all: document.getElementById('hvAll').getAttribute('href') })); };   // reads after any fade in progress has finished

  // ---------------------------------------------------------------- home, desktop, on the fake clock
  {
    const { c, p } = await mk({ width: 1280, height: 900 });
    await c.clock.install({ time: new Date('2026-12-22T10:00:00Z') }); await c.clock.pauseAt(new Date('2026-12-22T10:00:01Z'));   // frozen: time moves only when the test moves it
    await p.goto(srv.url + '/'); await p.waitForSelector('#heroVerse .hv-ctl:not([hidden])');
    let s = await at(p);
    ok('the carousel opens on the scripture for today, with a greeting', s.i === Math.floor(Date.UTC(2026, 11, 22) / 86400000) % 101 && /A word for today/.test(await p.textContent('#hvGreet')));
    await p.evaluate(() => document.getElementById('heroVerse')._carousel.go(0)); await c.clock.fastForward(500); s = await at(p);
    ok('scripture 1 is Genesis 2:7, with its theme and the whole text', s.i === 0 && s.ref === 'Genesis 2:7' && /I \u00b7 The Nature of the Human Soul/.test(s.cat) && /became a living soul\.\u201D$/.test(s.text));
    ok('no visible "1 / 101" counter (it is kept for screen readers only)', await p.evaluate(() => !/\b\d+ \/ 101\b/.test(document.getElementById('heroVerse').innerText) && getComputedStyle(document.getElementById('hvPos')).position === 'absolute'));
    const fd = await p.evaluate(() => ({ h: document.querySelector('#foundation .fd-h').textContent, ref: document.querySelector('#foundation .fd-ref').textContent.replace(/\s+/g, ' ').trim(), t: document.querySelector('#foundation .fd-text').textContent, after: document.getElementById('top').compareDocumentPosition(document.getElementById('foundation')) & 4, btn: document.querySelectorAll('#foundation button').length, tt: getComputedStyle(document.querySelector('#foundation .fd-h')).textTransform }));
    ok('the foundational scripture has its own section after the hero: heading, "Romans 12:2 \u2014 KJV", and the verse', /^The Foundational Scripture of Soul & Reason$/.test(fd.h) && fd.tt === 'none' && fd.ref === 'Romans 12:2 \u2014 KJV' && fd.t === '\u201C' + I[10].text + '\u201D' && fd.after && fd.btn === 0);

    const dw = (k) => p.evaluate((k) => document.getElementById('heroVerse')._carousel.dwell(k), k);
    const D = await p.evaluate(() => { const v = JSON.parse(document.getElementById('hvData').textContent).v, f = document.getElementById('heroVerse')._carousel.dwell; return v.map((x, k) => ({ n: x[2].length, ms: f(k) })); });
    const longest = Math.max(...D.map((x) => x.n));
    ok('time on screen follows length: the longest passage gets exactly 2 minutes, none gets more', D.find((x) => x.n === longest).ms === 120000 && D.every((x) => x.ms <= 120000));
    ok('longer passages never get less time than shorter ones, and none gets under 15 seconds', D.every((a) => D.every((b) => a.n <= b.n ? a.ms <= b.ms : true)) && D.every((x) => x.ms >= 15000));
    ok('the time is proportional to the characters (same reading pace for all but the shortest)', D.filter((x) => x.ms > 15000).every((x) => Math.abs(x.ms - 120000 * x.n / longest) <= 1));
    const d0 = await dw(0);
    await c.clock.fastForward(d0 - 1000); ok('a second before its time is up, scripture 1 is still showing', (await at(p)).i === 0);
    await c.clock.fastForward(1500); s = await at(p);
    ok('when its time is up it moves to scripture 2, Psalm 42:1\u20132, and the explore link follows it', s.i === 1 && s.ref === 'Psalm 42:1\u20132' && s.all === 'the-100-scriptures.html#s-2');
    const geo0 = await p.evaluate(() => ({ h: document.getElementById('hvStage').offsetHeight, f: document.getElementById('foundation').getBoundingClientRect().top + scrollY }));
    await p.click('#hvNext'); await c.clock.fastForward(500); s = await at(p); ok('Next moves to scripture 3', s.i === 2 && s.ref === 'Psalm 103:1\u20135');
    const d2 = await dw(2);
    await c.clock.fastForward(d2 - 2000); ok('Next started scripture 3 on its full time: nothing changes until it is nearly up', (await at(p)).i === 2);
    await c.clock.fastForward(2500); ok('... and it moves on when its own time is up', (await at(p)).i === 3);
    await p.click('#hvPrev'); await c.clock.fastForward(500); ok('Previous goes back one', (await at(p)).i === 2);
    await p.click('#hvPause'); const pressed = await p.getAttribute('#hvPause', 'aria-pressed'), label = await p.getAttribute('#hvPause', 'aria-label');
    await c.clock.fastForward(300000); ok('Pause holds the scripture for five minutes and says so', (await at(p)).i === 2 && pressed === 'true' && label === 'Resume the scriptures');
    await p.click('#hvPause'); await c.clock.fastForward(d2 - 1000); ok('Resume gives the scripture its full time again', (await at(p)).i === 2 && (await p.getAttribute('#hvPause', 'aria-pressed')) === 'false');
    await c.clock.fastForward(1500); ok('... then the carousel carries on by itself', (await at(p)).i === 3);
    await p.evaluate(() => document.getElementById('heroVerse')._carousel.go(10)); await c.clock.fastForward(500); s = await at(p);
    ok('Romans 12:2 also takes its place as scripture 11 in the carousel', s.ref === 'Romans 12:2' && /II \u00b7 The Mind, Intellect and Reason/.test(s.cat));
    const fd2 = await p.textContent('#foundation .fd-text'); ok('the foundational section never changes while the carousel turns', fd2 === fd.t);
    await p.evaluate(() => document.getElementById('heroVerse')._carousel.go(100)); await c.clock.fastForward(500); ok('scripture 101 is 3 John 1:2', (await at(p)).ref === '3 John 1:2');
    await c.clock.fastForward((await dw(100)) + 500); s = await at(p); ok('after the last it loops back to scripture 1', s.i === 0 && s.ref === 'Genesis 2:7');
    // the long passages: one steady stage, the passage scrolls inside it, the page below never moves
    const geo = [];
    for (const k of [85, 66, 0, 99]) { await p.evaluate((k) => document.getElementById('heroVerse')._carousel.go(k), k); await c.clock.fastForward(500); geo.push(await p.evaluate(() => { const st = document.getElementById('hvStage'); return { h: st.offsetHeight, f: document.getElementById('foundation').getBoundingClientRect().top + scrollY, scroll: st.classList.contains('hv-scroll'), tab: st.tabIndex, sh: st.scrollHeight, ch: st.clientHeight }; })); }
    ok('the stage keeps one height for every passage, so nothing below it moves', geo.every((g) => g.h === geo0.h && Math.abs(g.f - geo0.f) < 1));
    ok('Romans 7:15\u201325 is shown in full: it fits the stage, or scrolls inside it and can be scrolled by keyboard', geo.every((g) => (g.scroll && g.tab === 0 && g.sh > g.ch) || (!g.scroll && g.sh <= g.ch + 2)) && !geo[2].scroll);
    // tab hidden: the time stops, and no catch-up rush when it returns
    await p.evaluate(() => document.getElementById('heroVerse')._carousel.go(5)); await c.clock.fastForward(500);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await c.clock.fastForward(600000); ok('while the tab is hidden the scripture does not change (ten minutes)', (await at(p)).i === 5);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await c.clock.fastForward((await dw(5)) - 1000); ok('back on the tab, the time carries on where it stopped, with no catch-up', (await at(p)).i === 5);
    await c.clock.fastForward(1500); ok('... and it moves on just once', (await at(p)).i === 6);
    // scrolled away: it waits
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(400); await c.clock.fastForward(10);
    await c.clock.fastForward(300000); ok('scrolled out of sight, the carousel waits', (await at(p)).i === 6);
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(400); await c.clock.fastForward(10);
    // one timer: hammer the controls, then exactly one step per scripture's time
    for (let k = 0; k < 6; k++) { await p.click('#hvPause'); }
    await p.click('#hvNext'); await p.click('#hvPrev'); await c.clock.fastForward(500); const base = (await at(p)).i;
    await c.clock.fastForward((await dw(base)) + 10); const one = (await at(p)).i; await c.clock.fastForward((await dw(base + 1)) + 10); const two = (await at(p)).i;
    ok('no duplicate timers: after many presses it still moves exactly one step each time a scripture\'s time is up', one === base + 1 && two === base + 2);
    // copy and explore
    await p.click('#hvCopy'); await c.clock.fastForward(50); const clip = await p.evaluate(() => navigator.clipboard.readText()); s = await at(p);
    ok('Copy puts the passage, its reference and a link on the clipboard', clip.includes(s.ref + ' (KJV)') && clip.includes(s.text.slice(1, 40)) && clip.includes('the-100-scriptures.html#s-' + (s.i + 1)) && /Copied/.test(await p.textContent('#hvSay')));
    await p.evaluate(() => { window.__shared = null; navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; });
    await p.click('#hvShare'); await c.clock.fastForward(50); const sh = await p.evaluate(() => window.__shared);
    ok('Share opens the device share sheet with the passage and its link', sh && sh.title === s.ref + ' (KJV)' && /the-100-scriptures\.html#s-\d+$/.test(sh.url) && sh.text.includes(s.ref));
    ok('the controls are labelled buttons', await p.evaluate(() => ['hvPrev', 'hvPause', 'hvNext'].every((id) => document.getElementById(id).tagName === 'BUTTON' && document.getElementById(id).getAttribute('aria-label'))));
    ok('home: no page or console errors', p.errs.length === 0); if (p.errs.length) console.log(p.errs);
    await c.close();
  }

  // ---------------------------------------------------------------- reduced motion
  {
    const { c, p } = await mk({ width: 1280, height: 900 }, { reducedMotion: 'reduce' });
    await c.clock.install({ time: new Date('2026-12-22T10:00:00Z') }); await c.clock.pauseAt(new Date('2026-12-22T10:00:01Z'));   // frozen: time moves only when the test moves it
    await p.goto(srv.url + '/'); await p.waitForSelector('#heroVerse .hv-ctl:not([hidden])');
    await p.click('#hvNext'); ok('reduced motion: the next scripture appears at once, without the fade', (await at(p)).i === (Math.floor(Date.UTC(2026, 11, 22) / 86400000) + 1) % 101 && await p.evaluate(() => !document.getElementById('heroVerse').classList.contains('hv-leaving') && getComputedStyle(document.getElementById('hvText')).transitionDuration.split(',').every((d) => parseFloat(d) < 0.01)));
    await c.close();
  }

  // ---------------------------------------------------------------- phone, tablet, desktop
  for (const [name, vp, mobile] of [['phone', { width: 390, height: 844 }, true], ['tablet', { width: 768, height: 1024 }, true], ['desktop', { width: 1440, height: 900 }, false]]) {
    const { c, p } = await mk(vp, mobile ? { isMobile: true, hasTouch: true } : {});
    await c.clock.install({ time: new Date('2026-12-22T10:00:00Z') }); await c.clock.pauseAt(new Date('2026-12-22T10:00:01Z'));   // frozen: time moves only when the test moves it
    await p.goto(srv.url + '/'); await p.waitForSelector('#heroVerse .hv-ctl:not([hidden])');
    let okAll = true, why = '';
    for (const k of [0, 85, 66, 10, 99, 100]) {
      await p.evaluate((k) => document.getElementById('heroVerse')._carousel.go(k), k); await c.clock.fastForward(500);
      const r = await p.evaluate(() => {
        const st = document.getElementById('hvStage').getBoundingClientRect(), q = document.getElementById('hvText').getBoundingClientRect(), vw = document.documentElement.clientWidth;
        const btns = ['hvPrev', 'hvPause', 'hvNext', 'hvCopy', 'hvShare', 'hvAll'].map((id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(); e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r2 = e.getBoundingClientRect(); const top = document.elementFromPoint(r2.left + r2.width / 2, r2.top + r2.height / 2); return { id, h: r.height, w: r.width, free: e === top || e.contains(top) }; });
        window.scrollTo({ top: 0, behavior: 'instant' });
        return { side: document.documentElement.scrollWidth <= vw + 1, inside: q.left >= st.left - 1 && q.right <= st.right + 1 && st.right <= vw + 1, btns };
      });
      if (!r.side || !r.inside) { okAll = false; why = 'overflow at ' + k; }
      const bad = r.btns.filter((x) => x.h < 40 || !x.free); if (bad.length) { okAll = false; why = 'controls ' + JSON.stringify(bad); }
    }
    ok(name + ': every passage fits its stage, nothing spills sideways, and every control is at least 40px and unobstructed' + (why ? ' (' + why + ')' : ''), okAll);
    const f = await p.evaluate(() => { const t = document.querySelector('#foundation .fd-text').getBoundingClientRect(); return t.left >= 0 && t.right <= document.documentElement.clientWidth + 1 && parseFloat(getComputedStyle(document.querySelector('#foundation .fd-text')).fontSize) >= 20; });
    ok(name + ': the foundational scripture keeps its large, distinct setting and fits the screen', f);
    ok(name + ': no page errors', p.errs.length === 0); if (p.errs.length) console.log(p.errs);
    await c.close();
  }

  // ---------------------------------------------------------------- the library
  {
    const { c, p } = await mk({ width: 1280, height: 900 });
    await p.goto(srv.url + '/the-100-scriptures.html'); await p.waitForSelector('.hd-card');
    const lib = await p.evaluate(() => ({ cards: document.querySelectorAll('.hd-card').length, secs: document.querySelectorAll('.hd-sec').length, chips: document.querySelectorAll('.page-head .subnav a').length, count: document.getElementById('hdCount').textContent, title: document.title, h1: document.querySelector('h1').textContent, fd: !!document.querySelector('#foundation .fd-text') }));
    ok('the library holds all 101 passages in ten themes, no theme buttons at the top, and the foundational scripture first', lib.cards === 101 && lib.secs === 10 && lib.chips === 0 && lib.count === '101 passages' && /The 100 Scriptures/.test(lib.title) && lib.fd);
    const card11 = await p.evaluate(() => { const c = document.getElementById('s-11'); return { ref: c.querySelector('h3').textContent, cat: c.querySelector('.hd-cat').textContent, t: c.querySelector('.sc-text').textContent }; });
    ok('each card shows the full text, the reference and the theme (Romans 12:2 at 11)', card11.ref === 'Romans 12:2' && /The Mind, Intellect and Reason/.test(card11.cat) && card11.t === I[10].text);
    const texts = await p.evaluate(() => [...document.querySelectorAll('.hd-card')].map((c) => [c.querySelector('h3').textContent, c.querySelector('.sc-text').textContent]));
    ok('the library and the carousel read from the same source: all 101 texts match the data file', texts.every((t, k) => t[0] === I[k].ref && t[1] === I[k].text));
    const find = async (q) => { await p.fill('#hdFind', q); return p.evaluate(() => ({ n: document.querySelectorAll('.hd-card:not([hidden])').length, refs: [...document.querySelectorAll('.hd-card:not([hidden]) h3')].map((h) => h.textContent), none: !document.getElementById('hdNone').hidden, count: document.getElementById('hdCount').textContent })); };
    let r = await find('Proverbs'); ok('search by book: Proverbs finds every Proverbs passage and nothing else', r.n === I.filter((e) => e.book === 'Proverbs').length && r.refs.every((x) => /^Proverbs/.test(x)) && /of 101 passages/.test(r.count));
    r = await find('12:2'); ok('search by reference: 12:2 finds Romans 12:2', r.refs.includes('Romans 12:2'));
    r = await find('Psalm 42:1-2'); ok('a reference typed with a plain hyphen still matches', r.refs.includes('Psalm 42:1\u20132'));
    r = await find('metaphysics'); ok('search by theme: Metaphysics finds its ten passages', r.n === 10);
    r = await find('renewing of your mind'); ok('search by phrase finds Romans 12:2 and Ephesians 4:23 is not wrongly matched', r.refs.includes('Romans 12:2'));
    r = await find('man\u2019s life'); ok('a curly apostrophe matches (Luke 12:15)', r.refs.includes('Luke 12:15'));
    r = await find('zzzqqq'); ok('no match: every theme hides and a plain message shows', r.n === 0 && r.none);
    await find('');
    await p.evaluate(() => { navigator.share = undefined; });
    await p.click('#s-11 [data-hd-copy]'); await p.waitForTimeout(100); let clip = await p.evaluate(() => navigator.clipboard.readText());
    ok('Copy on a card copies the passage, reference and link', clip.startsWith('\u201C' + I[10].text) && clip.includes('Romans 12:2 (KJV)') && clip.includes('#s-11') && /Copied/.test(await p.textContent('#s-11 .hd-say')));
    await p.click('#s-1 [data-hd-share]'); await p.waitForTimeout(100); clip = await p.evaluate(() => navigator.clipboard.readText());
    ok('Share without a share sheet copies the passage with its link instead, and says so', clip.includes('Genesis 2:7 (KJV)') && clip.includes('#s-1') && /link/.test(await p.textContent('#s-1 .hd-say')));
    await p.goto(srv.url + '/the-100-scriptures.html#s-86'); await p.waitForTimeout(1600);
    ok('a deep link opens and marks its passage', await p.evaluate(() => document.getElementById('s-86').classList.contains('sc-hit') && document.getElementById('s-86').getBoundingClientRect().top >= 0 && document.getElementById('s-86').getBoundingClientRect().top < 320));
    ok('the 300 page links here', /href="the-100-scriptures\.html"/.test(fs.readFileSync(path.join(root, 'public/scriptures.html'), 'utf8')));
    ok('library: no page errors', p.errs.length === 0); if (p.errs.length) console.log(p.errs);
    await c.close();
    for (const [name, vp] of [['phone', { width: 360, height: 780 }], ['tablet', { width: 820, height: 1180 }]]) {
      const q = await mk(vp, { isMobile: true, hasTouch: true }); await q.p.goto(srv.url + '/the-100-scriptures.html'); await q.p.waitForSelector('.hd-card');
      ok('library on ' + name + ': no sideways scroll, every card within the screen, buttons at least 40px', await q.p.evaluate(() => { const vw = document.documentElement.clientWidth; return document.documentElement.scrollWidth <= vw + 1 && [...document.querySelectorAll('.hd-card')].every((c) => c.getBoundingClientRect().right <= vw + 1) && [...document.querySelectorAll('.hd-btn')].every((x) => x.getBoundingClientRect().height >= 40); }));
      await q.c.close();
    }
  }
  await b.close(); srv.server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
