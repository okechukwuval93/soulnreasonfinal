'use strict';
const { chromium } = require('playwright');
const mock = require('./mock-anthropic');
const dev = require('./dev-server');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/b66c3340-82eb-5234-841c-cfcb11ef5237/scratchpad';

(async () => {
  const behaviour = {};
  const m = await mock.start({ behaviour });
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'sk-ant-E2EKEY', ANTHROPIC_BASE_URL: m.url, CLARITY_BURST_LIMIT: '80', CLARITY_DAILY_LIMIT: '60' });
  const logs = []; const origLog = console.log; console.log = (...a) => { logs.push(a.join(' ')); };
  const srv = await dev.start();
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }).catch(() => chromium.launch());

  const results = [];
  const ok = (name, cond) => { results.push([name, !!cond]); origLog((cond ? 'PASS ' : 'FAIL ') + name); };
  const sendText = (page) => page.$eval('#cd-send', (b) => b.textContent);
  const settle = (page) => page.waitForFunction(() => document.getElementById('cd-send').textContent === 'Send', null, { timeout: 8000 });

  async function newPage(viewport, extra, init) {
    const ctx = await browser.newContext({ viewport, ...(extra || {}) });
    const page = await ctx.newPage();
    const errors = [], csp = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (c) => { if (/Content Security Policy|Refused to/i.test(c.text())) csp.push(c.text()); });
    page.on('dialog', (d) => { errors.push('DIALOG ' + d.message()); d.dismiss(); });
    if (init) await init(page, ctx);
    await page.goto(srv.url + '/support.html#clarity-desk');
    await page.evaluate(() => document.querySelectorAll('.reveal').forEach((e) => e.classList.add('in', 'visible', 'revealed')));
    await page.waitForTimeout(400);
    // Clarity Desk 2.0: the guided paths come first; the AI sits behind a clearly labelled card, offered only when it is switched on
    const ai = await page.waitForSelector('#clarity-desk [data-ai="on"], [data-ai="on"]', { timeout: 5000 }).then(() => true, () => false);
    if (ai) { const card = page.getByText('Ask the AI thinking partner').first(); if (await card.isVisible().catch(() => false)) { await card.click(); await page.waitForTimeout(200); } }
    return { page, errors, csp, ctx };
  }
  async function begin(page) { await page.check('#cd-ack'); await page.click('#cd-begin'); }
  async function say(page, text) { await page.fill('#cd-input', text); await page.click('#cd-send'); await page.waitForTimeout(60); await settle(page); await page.waitForTimeout(120); }

  /* ================= desktop: streaming flow ================= */
  let { page, errors, csp } = await newPage({ width: 1280, height: 900 });
  ok('notice visible, app hidden before consent', await page.isVisible('#cd-notice') && !(await page.isVisible('#cd-app')));
  ok('Begin disabled until acknowledged', await page.isDisabled('#cd-begin'));
  await begin(page);
  ok('app visible after consent', await page.isVisible('#cd-app'));

  behaviour.delay = 45; // slow stream so we can watch it arrive
  await page.fill('#cd-input', 'I have two job offers and feel torn <img src=x onerror=alert(1)>');
  await page.click('#cd-send');
  await page.waitForFunction(() => { const a = document.querySelectorAll('#cd-log .cd-msg.ai'); return a.length > 1 && a[a.length - 1].textContent.length > 25; }, null, { timeout: 5000 });
  const partial = await page.$$eval('#cd-log .cd-msg.ai', (n) => n[n.length - 1].textContent);
  ok('reply streams in progressively (partial text while busy)', (await sendText(page)) === 'Stop' && !partial.includes('What matters most to you here?'));
  ok('aria-busy set while streaming', (await page.getAttribute('#cd-log', 'aria-busy')) === 'true');
  ok('composer is read-only while busy', await page.$eval('#cd-input', (e) => e.readOnly));
  await settle(page); behaviour.delay = 8;
  const full = await page.$$eval('#cd-log .cd-msg.ai', (n) => n[n.length - 1].textContent);
  ok('stream completes with the full reply', full.includes('What matters most to you here?') && full.includes('Clarity Desk · AI'));
  ok('aria-busy cleared after streaming', (await page.getAttribute('#cd-log', 'aria-busy')) === null);
  ok('user HTML rendered as text (no img element)', (await page.$$('#cd-log img')).length === 0);
  ok('follow-up chips shown', (await page.$$('#cd-follow .cd-chip')).length === 2);
  await page.click('#cd-follow .cd-chip');
  ok('chip quotes the question into the draft', /^Re: "What is the deadline\?" — $/.test(await page.inputValue('#cd-input')));
  await page.keyboard.type('Friday.'); await page.keyboard.press('Enter'); await settle(page);
  ok('Enter sends (desktop)', (await page.$$('#cd-log .cd-msg.me')).length === 2);
  await say(page, 'Money matters most.');
  ok('plan button offered', await page.isVisible('#cd-actions'));
  ok('usage counter live', /left today/.test(await page.textContent('#cd-usage')));

  /* live counter + autosize */
  await page.fill('#cd-input', 'x'.repeat(1000));
  ok('character counter appears near the limit', (await page.textContent('#cd-counter')).trim() === '1000 / 1200');
  await page.fill('#cd-input', 'x'.repeat(1190));
  ok('counter warns at 1150+', await page.$eval('#cd-counter', (e) => e.classList.contains('warn')));
  await page.fill('#cd-input', '');
  ok('counter hides when short', (await page.textContent('#cd-counter')).trim() === '');

  /* plan, copy, download, feedback */
  await page.click('#cd-plan-btn'); await page.waitForSelector('.cd-plan', { timeout: 5000 });
  ok('plan card rendered with steps', (await page.$$('.cd-plan ol li')).length === 2);
  ok('feedback visible', await page.isVisible('#cd-fb'));
  await page.screenshot({ path: SHOTS + '/cd2-desktop-plan.png' });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.click('.cd-plan .cd-btn:has-text("Copy summary")');
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok('copy puts the plan text on the clipboard', /NEXT STEPS/.test(clip) && /Choosing the job offer/.test(clip));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.cd-plan .cd-btn:has-text("Download")')]);
  ok('download is a .txt', dl.suggestedFilename().endsWith('.txt'));
  await page.click('#cd-fb [data-r="up"]'); await page.fill('#cd-fb-text', 'Helpful'); await page.click('#cd-fb-send'); await page.waitForTimeout(400);
  ok('feedback accepted', /Thank you/.test(await page.textContent('#cd-fb-q')));
  const html = await page.content();
  ok('no key or provider URL in the page', !html.includes('sk-ant') && !html.includes('api.anthropic.com'));
  ok('nothing in localStorage/sessionStorage/cookies', await page.evaluate(() => localStorage.length === 0 && sessionStorage.length === 0 && document.cookie === ''));

  /* live usage refresh on returning to the tab */
  let gets = 0; page.on('request', (r) => { if (r.method() === 'GET' && r.url().endsWith('/api/clarity')) gets++; });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(400);
  ok('usage counter refreshes when the tab regains focus', gets >= 1);

  await page.click('#cd-reset'); await page.waitForTimeout(200);
  ok('reset clears plan and conversation', (await page.$$('.cd-plan')).length === 0 && (await page.$$('#cd-log .cd-msg')).length === 1);
  ok('no page errors / dialogs (desktop)', errors.length === 0);

  /* crisis */
  const before = m.seen.length;
  await say(page, 'I want to kill myself');
  ok('crisis card shown with resources', await page.isVisible('.cd-msg.crisis') && (await page.$$('.cd-msg.crisis li')).length >= 3);
  ok('crisis message never reached the model', m.seen.length === before);
  await page.screenshot({ path: SHOTS + '/cd2-crisis.png' });

  /* error handling (streaming path): calm message, text restored */
  for (const [mode, expect] of [[529, /busy/i], [401, /unavailable/i], ['badoutput', /cut off|try again/i], ['midfail', /busy/i]]) {
    m.setMode(mode);
    await page.fill('#cd-input', 'keep this text'); await page.click('#cd-send'); await page.waitForTimeout(900); await settle(page);
    const sys = await page.$$eval('.cd-msg.sys', (n) => n.map((x) => x.textContent));
    ok(`error ${mode}: calm message`, sys.some((t) => expect.test(t)) && !sys.join('').includes('LEAK'));
    ok(`error ${mode}: message restored, no half reply left`, (await page.inputValue('#cd-input')) === 'keep this text' && (await page.$$eval('.cd-msg.ai', (n) => n.length)) === 1);
  }
  m.setMode('ok');

  /* Stop button mid-stream */
  behaviour.delay = 200;
  await page.fill('#cd-input', 'please stop me'); await page.click('#cd-send');
  await page.waitForFunction(() => document.getElementById('cd-send').textContent === 'Stop'); await page.waitForTimeout(500);
  await page.click('#cd-send'); await settle(page);
  ok('Stop: returns control and restores the text', (await page.inputValue('#cd-input')) === 'please stop me' && /Stopped/.test(await page.textContent('#cd-status')));
  ok('Stop: no partial reply or user bubble left behind', (await page.$$eval('.cd-msg.ai', (n) => n.length)) === 1 && (await page.$$eval('.cd-msg.me', (n) => n.every((x) => !x.textContent.includes('please stop me')))));
  behaviour.delay = 8;
  await page.click('#cd-send'); await settle(page); await page.waitForTimeout(150);
  ok('can send again after Stop', (await page.$$('.cd-msg.ai')).length >= 2);

  /* offline banner + recovery */
  await page.context().setOffline(true); await page.waitForTimeout(300);
  ok('offline banner appears', await page.isVisible('#cd-banner') && /offline/i.test(await page.textContent('#cd-banner')));
  await page.fill('#cd-input', 'sent while offline'); await page.click('#cd-send'); await page.waitForTimeout(800); await settle(page);
  ok('offline send: friendly message, text kept', /offline|connection/i.test((await page.$$eval('.cd-msg.sys', (n) => n.map((x) => x.textContent))).join(' ')) && (await page.inputValue('#cd-input')) === 'sent while offline');
  await page.context().setOffline(false); await page.waitForTimeout(300);
  ok('banner clears when back online', !(await page.isVisible('#cd-banner')));
  await page.click('#cd-send'); await settle(page); await page.waitForTimeout(150);
  ok('recovers after reconnect (the held message goes through)', await page.$$eval('.cd-msg.me', (n) => n.some((x) => x.textContent.includes('sent while offline'))));
  ok('no CSP violations (desktop)', csp.length === 0);
  await page.context().close();

  /* ================= model-supplied HTML is inert (stream + plan) ================= */
  m.setMode('xss');
  ({ page, errors, csp } = await newPage({ width: 1280, height: 900 }));
  await begin(page);
  await say(page, 'hello there'); await say(page, 'more detail'); await say(page, 'even more');
  const streamed = await page.$$eval('.cd-msg.ai', (n) => n[n.length - 1].textContent);
  ok('streamed reply keeps quotes/unicode/emoji intact', streamed.includes('"quoted"') && streamed.includes('é') && streamed.includes('🙏'));
  await page.click('#cd-plan-btn'); await page.waitForSelector('.cd-plan');
  ok('model-supplied HTML is inert', (await page.$$('#clarity-desk img, #clarity-desk script, .cd-plan b')).length === 0 && errors.length === 0);
  await page.context().close(); m.setMode('ok');

  /* ================= fallback without streaming support ================= */
  ({ page, errors } = await newPage({ width: 1280, height: 900 }, {}, (p) => p.addInitScript(() => { delete window.ReadableStream; })));
  await begin(page); await say(page, 'no streaming here');
  ok('non-streaming fallback works', (await page.$$('.cd-msg.ai')).length === 2 && errors.length === 0);
  await page.context().close();

  /* ================= daily limit locks the composer ================= */
  ({ page } = await newPage({ width: 1280, height: 900 }));
  await page.route('**/api/clarity', async (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'daily_limit', message: "You've reached today's limit for the Clarity Desk." } }) });
    return route.continue();
  });
  await begin(page); await page.fill('#cd-input', 'hi'); await page.click('#cd-send'); await page.waitForTimeout(600);
  ok('daily limit locks the composer', await page.isDisabled('#cd-input') && await page.isDisabled('#cd-send'));
  await page.context().close();

  /* ================= no backend: friendly state ================= */
  const ctx2 = await browser.newContext(); const p2 = await ctx2.newPage();
  await p2.route('**/api/clarity', (r) => r.fulfill({ status: 404, body: 'nf' }));
  await p2.goto(srv.url + '/support.html#clarity-desk'); await p2.waitForTimeout(800);
  ok('no backend => the guided paths still work and no AI is offered', !(await p2.isVisible('#cd-notice')) && (await p2.getByText('Ask the AI thinking partner').count()) === 0 && await p2.evaluate(() => { const r = document.querySelector('[data-ai]'); return !!r && r.getAttribute('data-ai') === 'off'; }) && (await p2.locator('#clarity-desk button:visible, #clarity-desk a:visible').count()) > 2);
  await ctx2.close();

  /* ================= privacy: idle warning then auto-clear (fake clock) ================= */
  ({ page } = await newPage({ width: 1280, height: 900 }, {}, (p) => p.clock.install()));
  await begin(page); await say(page, 'something private'); 
  await page.clock.fastForward(13 * 60 * 1000 + 5000);
  ok('idle: warning banner after ~13 minutes', await page.isVisible('#cd-banner') && /clear in 2 minutes/.test(await page.textContent('#cd-banner')));
  await page.clock.fastForward(2 * 60 * 1000 + 5000);
  const afterIdle = await page.textContent('#cd-log');
  ok('idle: conversation cleared after 15 minutes', !afterIdle.includes('something private') && /inactivity/.test(afterIdle));
  ok('idle: banner removed after clearing', !(await page.isVisible('#cd-banner')));
  await page.context().close();

  /* ================= quick exit: button and Esc x3 ================= */
  for (const how of ['button', 'escape']) {
    ({ page } = await newPage({ width: 1280, height: 900 }, {}, (p) => p.route('https://www.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>neutral</title>' }))));
    await begin(page); await say(page, 'sensitive thing');
    if (how === 'button') await page.click('#cd-quick');
    else { await page.focus('#cd-input'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); }
    await page.waitForURL(/google\.com/, { timeout: 5000 }).catch(() => {});
    ok(`quick exit (${how}) leaves the site`, /google\.com/.test(page.url()));
    await page.context().close();
  }
  ({ page } = await newPage({ width: 1280, height: 900 }));
  await begin(page); await page.focus('#cd-input'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok('two Escapes do not exit', page.url().startsWith(srv.url));
  await page.context().close();

  /* ================= Reset during an in-flight reply cannot resurrect old text ================= */
  behaviour.delay = 150;
  ({ page } = await newPage({ width: 1280, height: 900 }));
  await begin(page); await page.fill('#cd-input', 'wipe me'); await page.click('#cd-send');
  await page.waitForFunction(() => document.getElementById('cd-send').textContent === 'Stop'); await page.waitForTimeout(300);
  await page.click('#cd-reset'); await page.waitForTimeout(800);
  ok('reset mid-stream: nothing comes back', (await page.inputValue('#cd-input')) === '' && !(await page.textContent('#cd-log')).includes('wipe me') && (await sendText(page)) === 'Send');
  behaviour.delay = 8;
  await page.context().close();

  /* ================= mobile ================= */
  ({ page, errors, csp } = await newPage({ width: 390, height: 844 }, { isMobile: true, hasTouch: true }));
  await begin(page); await say(page, 'I feel overwhelmed by everything at once');
  ok('mobile: no horizontal overflow', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  ok('mobile: keyboard hint hidden on touch', !(await page.isVisible('#cd-hint')));
  await page.locator('#clarity-desk').scrollIntoViewIfNeeded();
  await page.screenshot({ path: SHOTS + '/cd2-mobile.png' });
  ok('mobile: input font >= 16px (no iOS zoom)', (await page.$eval('#cd-input', (e) => parseFloat(getComputedStyle(e).fontSize))) >= 16);
  ok('mobile: no CSP violations / errors', csp.length === 0 && errors.length === 0);
  await page.context().close();

  /* ================= wide nav ================= */
  for (const w of [1641, 1920]) {
    ({ page } = await newPage({ width: w, height: 800 }));
    const gap = await page.evaluate(() => { const a = [...document.querySelectorAll('nav.links > a, nav.links .dd-top')]; return document.querySelector('.nav-right').getBoundingClientRect().left - a[a.length - 1].getBoundingClientRect().right; });
    ok(`desktop nav has breathing room at ${w}px`, gap >= 20);
    await page.context().close();
  }

  /* ================= server logs ================= */
  const dump = logs.join('\n');
  ok('server logs contain no conversation text', !/job offers|kill myself|overwhelmed|keep this text|something private|sensitive thing|wipe me|please stop me/.test(dump) && /clarity/.test(dump));
  ok('server logs contain no key or IP', !dump.includes('sk-ant') && !/127\.0\.0\.1/.test(dump) && !dump.includes('::1'));

  await browser.close(); srv.server.close(); await m.close();
  console.log = origLog;
  const failed = results.filter((r) => !r[1]);
  console.log(`\n${results.length - failed.length}/${results.length} passed`); failed.forEach((f) => console.log('FAILED:', f[0]));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
