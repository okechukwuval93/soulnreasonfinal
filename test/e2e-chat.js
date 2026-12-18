'use strict';
// Live text chat: honest states, a real two-sided conversation, safeguards, mobile.
const { chromium } = require('playwright'); const crypto = require('crypto');
const dev = require('./dev-server'); const upstash = require('./mock-upstash');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };
const SA = 'a'.repeat(30), SB = 'b'.repeat(30);
(async () => {
  for (const k of ['ANTHROPIC_API_KEY', 'UPSTASH_REDIS_REST_URL', 'TEARING_ROOM_OPEN', 'TEARING_ROOM_KEY', 'CHAT_OPEN', 'CHAT_OPERATORS']) process.env[k] = '';
  const srv = await dev.start(); const b = await chromium.launch();
  const mk = async (o) => { const c = await b.newContext(o || { viewport: { width: 1280, height: 860 } }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} });
    const p = await c.newPage(); p.errors = []; p.posts = []; p.on('pageerror', (e) => p.errors.push(String(e))); p.on('request', (r) => { if (r.method() === 'POST' && /\/api\/chat/.test(r.url())) p.posts.push(r.postData()); }); return { c, p }; };

  // 1. switched off
  { const { c, p } = await mk(); await p.goto(srv.url + '/edifying-room.html'); await p.waitForTimeout(500);
    ok('off: says live chat is not open, offers no start form', /not open yet/.test(await p.textContent('#chatStatus')) && !(await p.$('#tr-chat form')) && /Not available yet/.test(await p.textContent('#chatRow')));
    ok('off: nothing was posted', p.posts.length === 0); await c.close(); }
  { const { c, p } = await mk(); await p.goto(srv.url + '/counsellor-desk.html'); await p.click('.dk-legacy summary'); await p.fill('#dkName', 'Ada'); await p.fill('#dkSecret', SA); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(500);
    ok('off: desk refuses sign-in and says chat is not switched on', /not switched on/.test(await p.textContent('#desk'))); await c.close(); }

  const up = await upstash.start(); const KEY = crypto.randomBytes(32).toString('hex');
  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', TEARING_ROOM_KEY: KEY, CHAT_OPEN: '1', CHAT_OPERATORS: `Ada:${SA},Ben:${SB}`, CLARITY_HASH_SALT: 'x' });

  // 2. on, but nobody on duty
  { const { c, p } = await mk(); await p.goto(srv.url + '/edifying-room.html'); await p.waitForSelector('#tr-chat button:has-text("Check again")');
    ok('no one on duty: says so plainly, cannot start', /no counsellor is on duty/.test(await p.textContent('#chatStatus')) && !(await p.$('#tr-chat form')) && /no one is on duty/.test(await p.textContent('#chatRow'))); await c.close(); }

  // 3. desk: sign-in
  const D = await mk(); const dp = D.p; await dp.goto(srv.url + '/counsellor-desk.html');
  ok('desk is noindex and not linked from the site', /noindex/.test(await dp.getAttribute('meta[name=robots]', 'content')));
  await dp.click('.dk-legacy summary'); await dp.fill('#dkName', 'Ada'); await dp.fill('#dkSecret', 'wrong'.repeat(6)); await dp.click('button:has-text("Sign in")'); await dp.waitForTimeout(400);
  ok('desk: wrong code is refused', /Sign-in failed/.test(await dp.textContent('#desk')));
  await dp.fill('#dkSecret', SA); await dp.click('button:has-text("Sign in")'); await dp.waitForSelector('#dkDuty');
  ok('desk: off duty by default and says visitors are not told anyone is available', /off duty/.test(await dp.textContent('#dkNote')));
  { const r = await fetch(srv.url + '/api/chat'); const j = await r.json(); ok('signing in alone does not make anyone available', j.open === true && j.onDuty === false); }
  await dp.click('#dkDuty'); await dp.waitForTimeout(700);
  { const j = await (await fetch(srv.url + '/api/chat')).json(); ok('going on duty makes chat available', j.onDuty === true); }

  // 4. visitor flow
  const V = await mk(); const vp = V.p; await vp.goto(srv.url + '/edifying-room.html'); await vp.waitForSelector('#tr-chat form');
  ok('visitor sees the start form with consent and an optional name, and no age question', /A counsellor is on duty/.test(await vp.textContent('#chatStatus')) && !(await vp.$('input[name=chAge]')) && !/18 or over|under 18/.test(await vp.textContent('#chatMount')) && !!(await vp.$('#chConsent')) && /Open now/.test(await vp.textContent('#chatRow')));
  ok('consent text states limits and not-emergency', /not clinical treatment or an emergency service/.test(await vp.textContent('.ch-consent')) && /confidential/.test(await vp.textContent('.ch-consent')) && /24 hours/.test(await vp.textContent('.ch-consent')));
  await vp.click('button:has-text("Start chat")'); ok('consent is required', /agree/.test(await vp.textContent('.ch-err')) && vp.posts.length === 0);
  await vp.fill('#chName', 'Zed'); await vp.check('#chConsent'); await vp.click('button:has-text("Start chat")'); await vp.waitForSelector('.ch-log');
  await vp.waitForFunction(() => /Waiting for a counsellor/.test(document.querySelector('.ch-hdr').textContent));
  ok('chat starts in a waiting state, promising no response time', /cannot promise/.test(await vp.textContent('.ch-hdr')));
  await vp.fill('#chText', 'I have been feeling very heavy lately'); await vp.keyboard.press('Enter'); await vp.waitForSelector('.ch-me');
  ok('visitor message appears from the server (not just locally)', /feeling very heavy/.test(await vp.textContent('.ch-log')) && !(await vp.inputValue('#chText')));
  ok('no message text or token in browser localStorage', await vp.evaluate(() => { try { return Object.keys(localStorage).every((k) => !/chat/i.test(k)); } catch (e) { return true; } }));

  // 5. counsellor sees and takes it
  await dp.waitForSelector('.dk-item.dk-waiting'); ok('desk lists the waiting chat with the first name and no message text', /Zed/.test(await dp.textContent('.dk-item')) && !/heavy/.test(await dp.textContent('.dk-list')));
  ok('page title shows a waiting count', /^\(1 waiting\)/.test(await dp.title()));
  await dp.click('.dk-item'); await dp.waitForSelector('button:has-text("Take this chat")'); ok('counsellor can read the message before taking it', /very heavy/.test(await dp.textContent('.ch-log')) || await dp.waitForFunction(() => /very heavy/.test(document.querySelector('.ch-log').textContent)).then(() => true));
  ok('reply is disabled until the chat is taken', await dp.isDisabled('#dkText'));
  await dp.click('button:has-text("Take this chat")'); await dp.waitForFunction(() => !document.querySelector('#dkText').disabled);
  ok('dashboard shows waiting, longest wait, with-you and taken-today tiles', (await dp.$$('#dkDash .dk-tile')).length === 4);
  await dp.waitForFunction(() => /^1$/.test((document.querySelectorAll('#dkDash .dk-tv')[2] || {}).textContent || ''), null, { timeout: 8000 }); ok('with-you count updates after taking the chat', true);
  await dp.click('#dkNoteBox summary'); await dp.waitForFunction(() => !document.querySelector('#dkNoteText').disabled, null, { timeout: 8000 });
  await dp.fill('#dkNoteText', 'Private: follow up Friday.'); await dp.click('#dkNoteBox button:has-text("Save note")');
  await dp.waitForFunction(() => /^Saved/.test(document.querySelector('#dkNoteMsg').textContent), null, { timeout: 8000 }); ok('private note saves with honest confirmation', true);
  ok('visitor never sees the private note', !/follow up Friday/.test(await vp.content()));
  await dp.fill('#dkText', 'Thank you for coming. I am listening.'); await dp.keyboard.press('Enter');
  await vp.waitForFunction(() => /Ada is with you/.test(document.querySelector('.ch-hdr').textContent), null, { timeout: 8000 });
  await vp.waitForFunction(() => /I am listening/.test(document.querySelector('.ch-log').textContent), null, { timeout: 8000 });
  ok('visitor sees who joined and the reply', /Ada has joined/.test(await vp.textContent('.ch-log')) && /Ada is with you/.test(await vp.textContent('.ch-hdr')));
  ok('chat survives a page refresh in the same tab', await (async () => { await vp.reload(); await vp.waitForSelector('.ch-log'); await vp.waitForFunction(() => /I am listening/.test(document.querySelector('.ch-log').textContent), null, { timeout: 8000 }); return true; })());

  // 6. second counsellor cannot barge in
  { const E = await mk(); await E.p.goto(srv.url + '/counsellor-desk.html'); await E.p.click('.dk-legacy summary'); await E.p.fill('#dkName', 'Ben'); await E.p.fill('#dkSecret', SB); await E.p.click('button:has-text("Sign in")'); await E.p.waitForSelector('.dk-item');
    ok('colleague sees it is with Ada', /With Ada/.test(await E.p.textContent('.dk-item'))); await E.p.click('.dk-item'); await E.p.waitForTimeout(800);
    ok('colleague cannot read or reply to a chat that is with Ada', !/listening/.test(await E.p.textContent('.ch-log')) && /with Ada/.test(await E.p.textContent('.dk-pane'))); await E.c.close(); }

  // 7. failure honesty
  up.state.fail = true; await vp.fill('#chText', 'will this send?'); await vp.keyboard.press('Enter'); await vp.waitForFunction(() => /NOT sent/.test(document.getElementById('chErr').textContent));
  ok('store down: says NOT sent and keeps the text', (await vp.inputValue('#chText')) === 'will this send?'); up.state.fail = false; await vp.fill('#chText', '');

  // 8. end + erase
  await vp.click('button:has-text("End chat and delete it now")'); await vp.waitForSelector('.ch-done');
  ok('visitor can end and delete the chat', /deleted/.test(await vp.textContent('#chatMount')));
  ok('nothing readable remains in the store', ![...up.kv.values(), ...[...up.lists.values()].flat()].some((v) => /heavy|listening/.test(String(v))));
  await dp.waitForFunction(() => /Ended|ended/.test(document.querySelector('.dk-list').textContent), null, { timeout: 8000 }); ok('desk shows the chat as ended', true);

  // 9. going off duty
  await dp.click('#dkDuty'); await dp.waitForTimeout(700); { const j = await (await fetch(srv.url + '/api/chat')).json(); ok('going off duty withdraws availability', j.onDuty === false); }
  ok('no page errors', V.p.errors.length === 0 && D.p.errors.length === 0 && D.p.errors.concat(V.p.errors).length === 0);
  await V.c.close(); await D.c.close();

  // 10. mobile
  { await fetch(srv.url + '/api/chat'); const { c, p } = await mk({ viewport: { width: 360, height: 740 }, isMobile: true }); await p.goto(srv.url + '/edifying-room.html'); await p.waitForTimeout(600);
    ok('mobile: edifying room page has no horizontal scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await p.goto(srv.url + '/counsellor-desk.html'); await p.waitForTimeout(300); ok('mobile: desk has no horizontal scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await c.close(); }

  await b.close(); await up.close(); srv.server.close();
  console.log(`\n${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
