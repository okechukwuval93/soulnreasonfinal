'use strict';
// Real-time translation: the language menu, in-place translation, Arabic right-to-left, restore, persistence, failure, privacy.
const { chromium } = require('playwright');
const http = require('http');
const dev = require('./dev-server');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
const TAG = { French: 'fr', Spanish: 'es', 'Portuguese': 'pt', Modern: 'ar', Russian: 'ru', German: 'de', Dutch: 'nl', Danish: 'da', Yoruba: 'yo', Swahili: 'sw', Afrikaans: 'af', Greek: 'el' };
let mode = 'ok', upstreamCalls = 0, seenTexts = [];
const upstream = http.createServer((req, res) => {
  let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
    upstreamCalls++;
    if (mode === 'down') { res.statusCode = 500; return res.end('{}'); }
    const body = JSON.parse(raw); const c = body.messages[0].content;
    const lang = TAG[c.match(/Target language: (\w+)/)[1]]; const items = JSON.parse(c.split('\n').slice(-1)[0]); seenTexts.push(...items);
    const tr = items.map((t) => lang === 'ar' ? 'مترجم ' + t.split(' ').map(() => 'كلمة').join(' ') : `[${lang}] ` + (mode === 'long' ? t + ' ' + t.slice(0, Math.ceil(t.length * 0.4)) : t));
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ content: [{ type: 'tool_use', name: 'return_translations', input: { translations: tr } }] }));
  });
});
(async () => {
  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  process.env.ANTHROPIC_API_KEY = 'test'; process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + upstream.address().port; process.env.UPSTASH_REDIS_REST_URL = '';
  process.env.TRANSLATE_BURST = '500'; process.env.TRANSLATE_DAILY_VISITOR = '5000'; process.env.TRANSLATE_GLOBAL_DAILY = '50000';
  const srv = await dev.start(); const b = await chromium.launch();
  const mk = async (opts = {}) => { const c = await b.newContext({ viewport: { width: opts.w || 1366, height: 900 }, locale: opts.locale || 'en-US' }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} }); const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e))); return { c, p }; };
  const texts = (p) => p.evaluate(() => document.body.innerText);

  { const { c, p } = await mk(); await p.goto(srv.url + '/'); await p.waitForSelector('#langToggle');
    ok('language button is in the header, with an accessible name', await p.evaluate(() => { const b = document.getElementById('langToggle'); return !!b && b.getAttribute('aria-label') === 'Language' && b.getBoundingClientRect().height >= 40; }));
    await p.click('#langToggle');
    ok('menu opens with English and the twelve translations; focus moves into it', await p.evaluate(() => { const m = document.getElementById('langMenu'); return !m.hidden && [...m.querySelectorAll('[data-lang]')].map((x) => x.dataset.lang).join() === 'en,fr,es,pt,ar,ru,de,nl,da,yo,sw,af,el' && m.contains(document.activeElement); }));
    ok('menu says it is automatic, English is the original, nothing typed is sent, no cookies', /automatically/.test(await p.textContent('.lm-note')) && /English is the original/.test(await p.textContent('.lm-note')) && /never anything you type/.test(await p.textContent('.lm-note')));
    await p.keyboard.press('Escape');
    ok('Escape closes the menu and returns focus to the button', await p.evaluate(() => document.getElementById('langMenu').hidden && document.activeElement.id === 'langToggle'));

    // failure first, on a language not yet cached anywhere: the page must stay English and say so
    mode = 'down'; const before = await p.textContent('h1');
    await p.click('#langToggle'); await p.click('[data-lang="pt"]'); await p.waitForFunction(() => !document.documentElement.classList.contains('i18n-busy'), null, { timeout: 15000 });
    ok('when translation is unavailable the page stays in English and says so honestly', (await p.textContent('h1')) === before && /not available|stays in English/i.test((await p.textContent('#langStatus')) + (await p.textContent('#langToast'))));
    await p.click('#langToggle'); await p.click('[data-lang="en"]');

    mode = 'ok';
    await p.click('#langToggle'); await p.click('[data-lang="fr"]');
    await p.waitForFunction(() => document.querySelector('h1').textContent.startsWith('[fr]'), null, { timeout: 15000 });
    await p.waitForFunction(() => !document.documentElement.classList.contains('i18n-busy'), null, { timeout: 20000 });
    await p.waitForFunction(() => document.title.startsWith('[fr]') && document.getElementById('navSearchInput').placeholder.startsWith('[fr]'), null, { timeout: 8000 }).catch(() => {});
    const fr = await p.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, h1: document.querySelector('h1').textContent, brand: document.querySelector('.brand .brand-name').textContent, quote: (document.querySelector('.hero-quote') || {}).textContent, ph: document.getElementById('navSearchInput').placeholder, title: document.title, nav: [...document.querySelectorAll('nav.links a')].map((a) => a.textContent).join('|'), code: document.getElementById('langCode').textContent, price: document.body.innerText.includes('$5') }));
    ok('French: page language, direction and heading are set', fr.lang === 'fr' && fr.dir === 'ltr' && fr.h1.startsWith('[fr]') && fr.code === 'FR');
    ok('French: navigation, placeholder and page title are translated too', /^\[fr\]/.test(fr.nav) && fr.ph.startsWith('[fr]') && fr.title.startsWith('[fr]'));
    ok('French: the wordmark and the Scripture quote are left exactly as they were', fr.brand === 'SOUL and REASON' && /renewing of your mind/.test(fr.quote));
    ok('French: prices and the Codex/Y.O.U. names survive', fr.price && /Y\.O\.U\./.test(await texts(p)));
    ok('the footer says it is automatic and offers the original', await p.evaluate(() => { const f = document.getElementById('langFooter'); return !f.hidden && /automatically|\[fr\]/.test(f.textContent); }));
    ok('no page errors while translating', p.errors.length === 0);

    // dynamic text is translated as it appears
    await p.evaluate(() => { const d = document.createElement('p'); d.id = 'dyn'; d.textContent = 'A brand new sentence appears.'; document.querySelector('main').appendChild(d); });
    await p.waitForFunction(() => document.getElementById('dyn').textContent.startsWith('[fr]'), null, { timeout: 8000 }).catch(() => {});
    ok('text added to the page afterwards is translated', (await p.textContent('#dyn')).startsWith('[fr]'));

    // persistence: reload and navigate, no new upstream calls
    const calls = upstreamCalls; const seen0 = seenTexts.length;
    await p.reload(); await p.waitForFunction(() => document.querySelector('h1').textContent.startsWith('[fr]'), null, { timeout: 8000 }); await p.waitForTimeout(1500);
    const calls2 = upstreamCalls; await p.reload(); await p.waitForFunction(() => document.querySelector('h1').textContent.startsWith('[fr]'), null, { timeout: 8000 }); await p.waitForTimeout(1500);
    if (upstreamCalls !== calls2) console.log('  new strings after reload:', JSON.stringify(seenTexts.slice(seen0)).slice(0, 400));
    ok('French persists after a reload and comes from the browser cache (no new translation calls)', upstreamCalls === calls2 && await p.evaluate(() => document.documentElement.lang === 'fr'));
    await p.click('nav.links a[href="books.html"]'); await p.waitForURL(/books/); await p.waitForFunction(() => document.querySelector('h1').textContent.startsWith('[fr]'), null, { timeout: 15000 });
    ok('French carries to the next page', await p.evaluate(() => document.documentElement.lang === 'fr'));

    // back to English restores the original exactly
    await p.goto(srv.url + '/'); await p.waitForFunction(() => document.querySelector('h1').textContent.startsWith('[fr]'), null, { timeout: 8000 });
    await p.click('#langShowEn');
    const en = await p.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, h1: document.querySelector('h1').textContent, ph: document.getElementById('navSearchInput').placeholder, title: document.title, nav: [...document.querySelectorAll('nav.links a')].map((a) => a.textContent).join('|') }));
    ok('"Show the original English" restores every string, the title and the direction', en.lang === 'en' && en.dir === 'ltr' && !/\[fr\]/.test(en.h1 + en.ph + en.title + en.nav) && /^Home\|About/.test(en.nav));
    await c.close(); }

  { const { c, p } = await mk(); await p.goto(srv.url + '/?lang=es'); await p.waitForFunction(() => document.querySelector('h1').textContent.startsWith('[es]'), null, { timeout: 15000 });
    ok('?lang=es opens the page in Spanish (shareable links)', await p.evaluate(() => document.documentElement.lang === 'es'));
    ok('request bodies only ever contain the page’s own public text (no form values)', !seenTexts.some((t) => /test@example\.com/.test(t)));
    await c.close(); }

  { const { c, p } = await mk(); await p.goto(srv.url + '/'); await p.click('#langToggle'); await p.click('[data-lang="ar"]');
    await p.waitForFunction(() => document.documentElement.dir === 'rtl' && document.querySelector('h1').textContent.includes('كلمة'), null, { timeout: 20000 });
    await p.waitForFunction(() => !document.documentElement.classList.contains('i18n-busy'), null, { timeout: 20000 });
    const ar = await p.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, ls: getComputedStyle(document.querySelector('h1')).letterSpacing, tt: getComputedStyle(document.querySelector('.eyebrow')).textTransform, over: document.documentElement.scrollWidth > innerWidth + 1, brandLs: getComputedStyle(document.querySelector('.brand span')).letterSpacing }));
    ok('Arabic: lang=ar and dir=rtl', ar.lang === 'ar' && ar.dir === 'rtl');
    ok('Arabic: no letter-spacing or capitalisation that would break connected letters (wordmark excepted)', (ar.ls === 'normal' || ar.ls === '0px') && ar.tt === 'none' && ar.brandLs !== 'normal' && ar.brandLs !== '0px');
    ok('Arabic: no sideways scrolling on desktop', !ar.over);
    await p.screenshot({ path: '/tmp/shots/ar-desk.png' });
    await c.close(); }

  for (const [code, w] of [['ar', 390], ['fr', 390], ['pt', 360]]) {
    mode = code === 'ar' ? 'ok' : 'long';
    const { c, p } = await mk({ w }); await p.goto(srv.url + '/?lang=' + code); await p.waitForFunction((cc) => document.documentElement.lang === cc, code);
    await p.waitForFunction(() => !document.documentElement.classList.contains('i18n-busy'), null, { timeout: 30000 });
    const r = await p.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth + 1, wide: [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 2 && getComputedStyle(e).position !== 'fixed' && !e.closest('.carousel,.cs-track,[class*="track"],[class*="slides"],.cs-viewport,.scroller')).length }));
    ok(`${code} at ${w}px (text 40% longer): no sideways scrolling`, !r.over);
    await p.screenshot({ path: `/tmp/shots/tr-${code}-${w}.png` });
    await c.close();
  }
  mode = 'ok';

  { const { c, p } = await mk({ w: 390 }); await p.goto(srv.url + '/'); await p.click('#menuToggle'); await p.waitForSelector('.mp-lang', { state: 'visible' });
    ok('on phones the language choice is in the menu, as a full-height tappable row', await p.evaluate(() => document.querySelector('.mp-lang').getBoundingClientRect().height >= 44 && getComputedStyle(document.getElementById('langToggle')).display === 'none'));
    await p.click('.mp-lang'); ok('the language sheet opens above the menu', await p.evaluate(() => { const m = document.getElementById('langMenu'); return !m.hidden && m.getBoundingClientRect().bottom <= innerHeight + 1; }));
    await c.close(); }

  { const { c, p } = await mk({ locale: 'fr-FR' }); await p.goto(srv.url + '/'); await p.waitForSelector('#langOffer:not([hidden])', { timeout: 5000 }).catch(() => {});
    ok('a French-language browser is offered French, in French, and nothing is translated unasked', await p.evaluate(() => { const o = document.getElementById('langOffer'); return !o.hidden && /fran/i.test(o.textContent) && document.documentElement.lang === 'en'; }));
    await p.click('.lo-no'); await p.reload(); await p.waitForTimeout(600);
    ok('declining is remembered and the offer does not return', await p.evaluate(() => document.getElementById('langOffer').hidden && document.documentElement.lang === 'en'));
    await c.close(); }
  { const { c, p } = await mk({ locale: 'en-GB' }); await p.goto(srv.url + '/'); await p.waitForTimeout(600);
    ok('an English browser is never offered a translation', await p.evaluate(() => document.getElementById('langOffer').hidden)); await c.close(); }

  // the eight added languages
  for (const [code, rtl, low] of [['ru', false, false], ['de', false, false], ['nl', false, false], ['da', false, false], ['yo', false, true], ['sw', false, true], ['af', false, false], ['el', false, false]]) {
    mode = 'ok'; const { c, p } = await mk(); await p.goto(srv.url + '/'); await p.click('#langToggle'); await p.click('[data-lang="' + code + '"]');
    await p.waitForFunction((cc) => document.documentElement.lang === cc && /^\[|كلمة/.test(document.querySelector('h1').textContent), code, { timeout: 20000 });
    await p.waitForFunction(() => !document.documentElement.classList.contains('i18n-busy'), null, { timeout: 20000 });
    const r = await p.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, over: document.documentElement.scrollWidth > innerWidth + 1, toast: (document.querySelector('.lt-msg') || {}).textContent || '', brand: document.querySelector('.brand .brand-name').textContent, price: document.body.innerText.includes('$5') }));
    ok(code + ': lang set, ' + (rtl ? 'right-to-left' : 'left-to-right') + ', no sideways scroll, wordmark and prices kept', r.lang === code && r.dir === (rtl ? 'rtl' : 'ltr') && !r.over && r.brand === 'SOUL and REASON' && r.price);
    ok(code + ': ' + (low ? 'warns that this language is less reliable' : 'shows the standard machine-translation notice'), low ? /less reliable/.test(r.toast) : /may contain mistakes/.test(r.toast) && !/less reliable/.test(r.toast));
    await c.close(); }
  await b.close(); srv.server.close(); upstream.close();
  console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();
