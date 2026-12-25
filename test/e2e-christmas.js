'use strict';
// The Christmas greeting shows until 6:00 pm Lagos on 31 December 2026, then removes itself.
const { chromium, devices } = require('playwright');
const { start } = require('./dev-server');
(async () => {
  const s = await start(), b = await chromium.launch(); let bad = 0;
  const ok = (name, v) => { console.log((v ? 'PASS ' : 'FAIL ') + name); if (!v) bad++; };
  const shot = process.env.SHOTS;
  for (const [when, on] of [['2026-12-25T23:00:00+01:00', true], ['2026-12-31T17:59:00+01:00', true], ['2026-12-31T18:01:00+01:00', false]]) {
    for (const [kind, opt] of [['phone', devices['iPhone 13']], ['desktop', { viewport: { width: 1280, height: 860 } }]]) {
      const ctx = await b.newContext({ ...opt, serviceWorkers: 'block' });
      await ctx.addInitScript(() => { sessionStorage.setItem('sr_intro', '1'); localStorage.setItem('sr_consent', 'no'); });
      const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
      await p.clock.setFixedTime(new Date(when));
      await p.goto(s.url + '/index.html'); await p.waitForTimeout(900);
      ok(`${when} ${kind} homepage greeting ${on ? 'shown' : 'gone'}`, (await p.locator('#christmas').isVisible()) === on);
      ok(`${when} ${kind} no sideways scroll`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      if (shot && when.startsWith('2026-12-25')) await p.screenshot({ path: `${shot}/home-${kind}.png` });
      await p.goto(s.url + '/about.html'); await p.waitForTimeout(900);
      ok(`${when} ${kind} bar ${on ? 'shown' : 'gone'}`, (await p.locator('#latestBar.is-xmas').isVisible()) === on);
      if (shot && when.startsWith('2026-12-25')) await p.screenshot({ path: `${shot}/about-${kind}.png` });
      ok(`${when} ${kind} no page errors`, errs.filter((e) => !/ViewTransition|InvalidState|Transition/i.test(e)).length === 0);
      await ctx.close();
    }
  }
  await b.close(); s.server.close(); process.exit(bad ? 1 : 0);
})();
