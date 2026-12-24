'use strict';
const { chromium } = require('playwright');
const upstash = require('./mock-upstash');
const dev = require('./dev-server');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/b66c3340-82eb-5234-841c-cfcb11ef5237/scratchpad';

(async () => {
  const up = await upstash.start();
  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token' });
  const logs = []; const origLog = console.log; console.log = (...a) => logs.push(a.join(' '));
  const srv = await dev.start();
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }).catch(() => chromium.launch());

  const results = [];
  const ok = (n, c) => { results.push([n, !!c]); origLog((c ? 'PASS ' : 'FAIL ') + n); };
  const subs = () => up.hashes.get('sr:subs') || new Map();

  async function open(viewport, extra) {
    const ctx = await browser.newContext({ viewport, ...(extra || {}) });
    const page = await ctx.newPage(); const errors = [], csp = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (c) => { if (/Content Security Policy|Refused to/i.test(c.text())) csp.push(c.text()); });
    await page.goto(srv.url + '/join.html#newsletter');
    await page.evaluate(() => document.querySelectorAll('.reveal').forEach((e) => e.classList.add('in', 'visible', 'revealed')));
    await page.waitForTimeout(300);
    return { page, ctx, errors, csp };
  }
  const note = (page) => page.textContent('#newsNote');

  let { page, ctx, errors, csp } = await open({ width: 1280, height: 900 });
  ok('news is pre-selected, the daily email is not', (await page.isChecked('input[value="carousel,letter"]')) && !(await page.isChecked('input[value="word"]')));
  ok('headline says what the form is', /get updates/i.test(await page.textContent('#news-title')));
  ok('honeypot field is off-screen, hidden from assistive tech and unfocusable', await page.$eval('#newsHp', (e) => e.getBoundingClientRect().right < 0 && e.tabIndex === -1 && e.closest('[aria-hidden="true"]') !== null));

  // validation: no network request for a bad email
  let posts = 0; page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/subscribe')) posts++; });
  await page.fill('#newsEmail', 'not-an-email'); await page.click('#newsBtn'); await page.waitForTimeout(200);
  ok('bad email: message, no request sent', /valid email/i.test(await note(page)) && posts === 0 && (await page.getAttribute('#newsEmail', 'aria-invalid')) === 'true');
  await page.fill('#newsEmail', 'a@b.com'); await page.uncheck('input[value="carousel,letter"]'); await page.click('#newsBtn'); await page.waitForTimeout(200);
  ok('no list chosen: message, no request sent', /at least one/i.test(await note(page)) && posts === 0);
  await page.check('input[value="carousel,letter"]');

  // slow success so we can see the busy state
  await page.route('**/api/subscribe', async (route) => { await new Promise((r) => setTimeout(r, 500)); route.continue(); });
  await page.fill('#newsEmail', 'Reader@Example.com'); await page.click('#newsBtn');
  await page.waitForTimeout(150);
  ok('button shows busy state and is disabled while sending', (await page.textContent('#newsBtn')).includes('Signing') && (await page.isDisabled('#newsBtn')));
  await page.click('#newsBtn', { force: true, timeout: 500 }).catch(() => {});
  await page.waitForFunction(() => /on the list/i.test(document.getElementById('newsNote').textContent), null, { timeout: 5000 });
  await page.unroute('**/api/subscribe');
  ok('success message confirms the address', /on the list/.test(await note(page)) && (await note(page)).includes('Reader@Example.com'));
  ok('only one request despite the double click', posts === 1);
  ok('subscriber saved lower-cased with the chosen list', subs().has('reader@example.com') && JSON.parse(subs().get('reader@example.com')).lists.sort().join() === 'carousel,letter');
  ok('form reset and button restored', (await page.inputValue('#newsEmail')) === '' && (await page.textContent('#newsBtn')) === 'Sign me up' && !(await page.isDisabled('#newsBtn')));
  await page.screenshot({ path: SHOTS + '/signup-desktop.png', clip: { x: 0, y: (await page.$eval('#newsletter', (e) => e.getBoundingClientRect().top + scrollY)) - 0, width: 1280, height: 520 } }).catch(() => {});

  // adding the letter later merges onto the same row
  await page.fill('#newsEmail', 'reader@example.com'); await page.check('input[value="word"]'); await page.click('#newsBtn');
  await page.waitForFunction(() => /on the list/i.test(document.getElementById('newsNote').textContent)); await page.waitForTimeout(100);
  ok('second sign-up merges lists, no duplicate row', subs().size === 1 && JSON.parse(subs().get('reader@example.com')).lists.sort().join() === 'carousel,letter,word');

  // honeypot filled by a bot
  await page.evaluate(() => { document.getElementById('newsHp').value = 'http://spam'; });
  await page.fill('#newsEmail', 'bot@spam.com'); await page.click('#newsBtn'); await page.waitForTimeout(500);
  ok('bot (honeypot) gets no row', !subs().has('bot@spam.com'));
  ok('no page errors or CSP violations', errors.length === 0 && csp.length === 0);
  await ctx.close();

  // server says not configured -> graceful email fallback
  for (const [name, setup] of [
    ['online list not switched on (503)', async (p) => { await p.route('**/api/subscribe', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'not_configured', message: 'x' } }) })); }],
    ['static host (404)', async (p) => { await p.route('**/api/subscribe', (r) => r.fulfill({ status: 404, body: 'nf' })); }],
    ['network failure', async (p) => { await p.route('**/api/subscribe', (r) => r.abort()); }],
  ]) {
    ({ page, ctx } = await open({ width: 1280, height: 900 }));
    await setup(page);
    await page.fill('#newsEmail', 'fallback@example.com'); await page.click('#newsBtn'); await page.waitForTimeout(600);
    ok(`fallback: ${name} → opens email app, button recovers`, /Opening your email app/.test(await note(page)) && !(await page.isDisabled('#newsBtn')));
    await ctx.close();
  }
  // rate-limit message is shown, not hidden behind the fallback
  ({ page, ctx } = await open({ width: 1280, height: 900 }));
  await page.route('**/api/subscribe', (r) => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'burst', message: 'Please wait a little before trying again.' } }) }));
  await page.fill('#newsEmail', 'x@example.com'); await page.click('#newsBtn'); await page.waitForTimeout(400);
  ok('429 shows the wait message', /wait a little/.test(await note(page)));
  await ctx.close();

  // real server limits (5/minute per visitor): fire 14 requests at once; at most two minute-windows' worth can pass
  ({ page, ctx } = await open({ width: 1280, height: 900 }));
  const statuses = await page.evaluate(async () => {
    const one = (i) => fetch('/api/subscribe', { method: 'POST', headers: { 'content-type': 'application/json', 'x-clarity-client': '1' }, body: JSON.stringify({ email: `flood${i}@example.com`, consent: true, lists: ['carousel'] }) }).then((r) => r.status);
    return Promise.all(Array.from({ length: 14 }, (_, i) => one(i)));
  });
  ok('server rate limit rejects part of a flood (429s seen, at most 10 accepted)', statuses.includes(429) && statuses.filter((x) => x === 200).length <= 10);
  await ctx.close();

  // mobile layout
  ({ page, ctx, errors, csp } = await open({ width: 390, height: 844 }, { isMobile: true, hasTouch: true }));
  await page.locator('#newsletter').scrollIntoViewIfNeeded();
  ok('mobile: no horizontal overflow', !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  ok('mobile: tap targets at least 40px', (await page.$$eval('.news-opt', (n) => n.every((x) => x.getBoundingClientRect().height >= 40))));
  ok('mobile: email font >= 16px (no iOS zoom)', (await page.$eval('#newsEmail', (e) => parseFloat(getComputedStyle(e).fontSize))) >= 16);
  await page.screenshot({ path: SHOTS + '/signup-mobile.png' });
  ok('mobile: no errors or CSP violations', errors.length === 0 && csp.length === 0);
  await ctx.close();

  // no email address in server logs
  const dump = logs.join('\n');
  ok('server logs hold no email addresses', !/@example\.com|@spam\.com|reader/.test(dump) && /subscribe/.test(dump));

  await browser.close(); srv.server.close(); await up.close();
  console.log = origLog;
  const failed = results.filter((r) => !r[1]);
  console.log(`\n${results.length - failed.length}/${results.length} passed`); failed.forEach((f) => console.log('FAILED:', f[0]));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
