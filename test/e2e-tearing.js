'use strict';
// Edifying Room: floating entry, honest closed state, private request flow, minors, failures.
const { chromium } = require('playwright');
const crypto = require('crypto');
const dev = require('./dev-server'); const upstash = require('./mock-upstash'); const tr = require('../lib/tearing-room');
let pass = 0, fail = 0; const failed = [];
const ok = (n, c) => { if (c) { pass++; console.log('PASS', n); } else { fail++; failed.push(n); console.log('FAIL', n); } };
const PAGES = ['index', 'clarity-desk', 'books', 'institution', 'about', 'join', 'space', 'edifying-room', 'library', 'legal'];
(async () => {
  for (const k of ['ANTHROPIC_API_KEY', 'UPSTASH_REDIS_REST_URL', 'TEARING_ROOM_OPEN', 'TEARING_ROOM_KEY']) process.env[k] = '';
  const srv = await dev.start(); const b = await chromium.launch();
  const mk = async (o) => { const c = await b.newContext(o || { viewport: { width: 1280, height: 860 } }); await c.addInitScript(() => { try { sessionStorage.setItem('sr_intro', '1'); } catch (e) {} }); const p = await c.newPage(); p.errors = []; p.posts = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('request', (r) => { if (r.method() === 'POST') p.posts.push(r.url()); }); return { c, p }; };
  const dlgOpen = (p) => p.evaluate(() => { const o = document.querySelector('.tr-overlay'); return !!o && !o.hidden; });

  { const { c, p } = await mk(); let all = true; for (const k of PAGES) { await p.goto(srv.url + '/' + (k === 'index' ? '' : k + '.html')); if (!(await p.$('#trFab'))) all = false; }
    ok('floating button is on every page', all); ok('button is a real link (works without JS)', (await p.getAttribute('#trFab', 'href')) === 'edifying-room.html'); await c.close(); }
  { const { c, p } = await mk({ javaScriptEnabled: false }); await p.goto(srv.url + '/'); ok('no-JS: button still present as a link', !!(await p.$('a#trFab'))); await c.close(); }

  { const { c, p } = await mk(); await p.goto(srv.url + '/'); await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(400); await p.click('#trFab'); await p.waitForSelector('.tr-opt'); await p.waitForTimeout(600);
    const txt = await p.textContent('.tr-box');
    ok('dialog opens with the welcome message', /Welcome to the Edifying Room/.test(txt) && /willing to listen/.test(txt) && /subject to availability/.test(txt));
    ok('shows confidentiality and boundary notice + emergency line', /not clinical treatment/.test(txt) && /What you share is confidential/.test(txt) && /unless someone is at risk of serious harm or the law requires it/.test(txt) && !/absolute/i.test(txt) && /immediate danger/i.test(txt));
    ok('closed: says plainly that requests are not open and nothing can be sent', /not open yet/.test(txt) && /Nothing you type here can be sent/.test(txt));
    ok('closed: no request form options offered', (await p.$$('.tr-opt')).length === 2 && !/Request a private text/.test(txt));
    ok('background is inert and scroll locked', await p.evaluate(() => document.documentElement.classList.contains('tr-lock') && [...document.body.children].filter((n) => n.tagName !== 'SCRIPT' && !n.classList.contains('tr-overlay')).every((n) => n.inert)));
    ok('dialog semantics (role, modal, labelled)', await p.evaluate(() => { const d = document.querySelector('.tr-box'); return d.getAttribute('role') === 'dialog' && d.getAttribute('aria-modal') === 'true' && !!document.getElementById(d.getAttribute('aria-labelledby')); }));
    await p.click('text=I am not ready to talk'); ok('"not ready" collects nothing and is gentle', /completely fine/.test(await p.textContent('.tr-box')) && p.posts.length === 0);
    await p.keyboard.press('Escape'); ok('Escape closes and returns focus to the button', !(await dlgOpen(p)) && (await p.evaluate(() => document.activeElement.id)) === 'trFab');
    ok('page is usable again after closing', await p.evaluate(() => ![...document.body.children].some((n) => n.inert) && !document.documentElement.classList.contains('tr-lock')));
    ok('nothing written to browser storage', await p.evaluate(() => { try { return !Object.keys(localStorage).some((k) => /tr|tear/i.test(k)); } catch (e) { return true; } }));
    ok('no page errors', p.errors.length === 0); await c.close(); }

  const up = await upstash.start(); const KEY = crypto.randomBytes(32).toString('hex');
  Object.assign(process.env, { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', TEARING_ROOM_KEY: KEY, TEARING_ROOM_OPEN: '1', CLARITY_HASH_SALT: 'x' });
  { const { c, p } = await mk(); await p.goto(srv.url + '/edifying-room.html'); await p.click('.tr-cta a[data-tearing-room]'); await p.waitForSelector('.tr-opt'); await p.waitForTimeout(600);
    ok('page CTA opens the dialog; open state offers the three request channels', (await p.$$('.tr-opt')).length === 4 && /Request a voice conversation/.test(await p.textContent('.tr-box')));
    ok('open state still promises no response time', /do not promise an immediate reply/.test(await p.textContent('.tr-box')));
    await p.click('text=Request a private text conversation'); await p.waitForSelector('#trEmail');
    ok('no age question is asked', !(await p.$('input[name=age]')) && !/18 or over|under 18/.test(await p.textContent('.tr-box')));
    await p.click('button:has-text("Send my request")'); ok('reply email is required', /email address/.test(await p.textContent('.tr-err')));
    await p.fill('#trEmail', 'ada@example.com'); await p.click('button:has-text("Send my request")'); ok('explicit consent is required', /tick the box/.test(await p.textContent('.tr-err')) && p.posts.length === 0);
    ok('message and name are optional', await p.evaluate(() => !document.getElementById('trDesc').required && !document.getElementById('trName').required));
    await p.fill('#trDesc', 'PRIVATE-DISCLOSURE-123'); await p.check('#trConsent');
    up.state.fail = true; await p.click('button:has-text("Send my request")'); await p.waitForFunction(() => /NOT/.test(document.querySelector('.tr-err').textContent));
    ok('store failure: says NOT received, keeps the text, offers email', /NOT been received|NOT sent/.test(await p.textContent('.tr-err')) && (await p.inputValue('#trDesc')) === 'PRIVATE-DISCLOSURE-123' && !!(await p.$('.tr-err a[href^="mailto:"]')));
    ok('failed request left nothing in the store', ![...up.kv.keys()].some((k) => k.startsWith('tr:req:')));
    up.state.fail = false; await p.click('button:has-text("Send my request")'); await p.waitForSelector('.tr-ref');
    const ref = await p.textContent('.tr-ref'); ok('success shows a reference and promises no time', /^TR-[0-9A-F]{10}$/.test(ref) && /cannot promise a time/.test(await p.textContent('.tr-box')));
    const raw = up.kv.get('tr:req:' + ref); ok('stored encrypted, decryptable, consent recorded', !!raw && !raw.includes('PRIVATE') && tr.decrypt(raw, Buffer.from(KEY, 'hex')).description === 'PRIVATE-DISCLOSURE-123' && tr.decrypt(raw, Buffer.from(KEY, 'hex')).consent.version === tr.CONSENT_VERSION);
    ok('disclosure never in the URL or browser storage', !p.url().includes('PRIVATE') && await p.evaluate(() => !JSON.stringify(localStorage).includes('PRIVATE') && !JSON.stringify(sessionStorage).includes('PRIVATE')));
    await p.click('.tr-box >> text=Close'); ok('closing clears the form', !(await dlgOpen(p)) && (await p.evaluate(() => !document.querySelector('.tr-box textarea'))));
    ok('no page errors in open flow', p.errors.length === 0); await c.close(); }


  { const { c, p } = await mk(); await p.goto(srv.url + '/'); await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(400); await p.click('#trFab'); await p.waitForSelector('.tr-opt'); await p.waitForTimeout(600); await p.click('text=Request a voice conversation'); await p.waitForSelector('#trEmail');
    await p.fill('#trEmail', 'a@b.co'); await p.check('#trConsent'); await c.route('**/api/tearing-room', (r) => r.request().method() === 'POST' ? r.abort() : r.continue());
    await p.click('button:has-text("Send my request")'); await p.waitForFunction(() => /NOT sent/.test(document.querySelector('.tr-err').textContent));
    ok('network failure: says NOT sent', true); await c.close(); }

  { const { c, p } = await mk({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true }); await p.goto(srv.url + '/');
    const r = await p.evaluate(() => { const a = document.getElementById('trFab').getBoundingClientRect(); const bb = document.querySelector('.bottombar,[class*=bottom-bar],#bottomBar'); const b = bb ? bb.getBoundingClientRect() : null; return { fab: [a.left, a.top, a.right, a.bottom], bar: b && [b.left, b.top, b.right, b.bottom] }; });
    ok('mobile: floating button does not overlap the bottom bar', !r.bar || r.fab[3] <= r.bar[1] + 1 || r.fab[1] >= r.bar[3]);
    ok('mobile: button at least 44px tall and parked at the right edge, clear of the left-hand text', await p.evaluate(() => { const r = document.getElementById('trFab').getBoundingClientRect(); return r.height >= 44 && r.right > innerWidth - 30 && r.left > innerWidth / 2; }));
    await p.waitForTimeout(500); ok('mobile: at the very top the button stays out of the way (hero has its own counsellor button)', await p.evaluate(() => getComputedStyle(document.getElementById('trFab')).opacity === '0'));
    await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(400); await p.click('#trFab'); await p.waitForSelector('.tr-opt'); ok('mobile: dialog fits, no horizontal scroll', await p.evaluate(() => { const x = document.querySelector('.tr-box').getBoundingClientRect(); return x.width <= innerWidth && x.height <= innerHeight && document.documentElement.scrollWidth <= innerWidth + 1; }));
    await p.keyboard.press('Tab'); ok('keyboard focus stays inside the dialog', await p.evaluate(() => !!document.activeElement.closest('.tr-box'))); await c.close(); }
  { const { c, p } = await mk(); await p.goto(srv.url + '/edifying-room.html'); const pt = await p.textContent('#tr-confidential');
    ok('page has a prominent confidentiality commitment that states its limits and never says "absolute"', /What you share is confidential/.test(pt) && /unless someone is at risk of serious harm or the law requires it/.test(pt) && /tell you first/.test(pt) && !/absolute/i.test(await p.textContent('#tr-page')));
    ok('confidentiality box sits above the entry button', await p.evaluate(() => document.getElementById('tr-confidential').getBoundingClientRect().top < document.querySelector('.tr-cta').getBoundingClientRect().top)); await c.close(); }
  { const fs = require('fs'), path = require('path'); const { c, p } = await mk(); await p.goto(srv.url + '/edifying-room.html');
    await p.waitForSelector('.tr-member img'); await p.evaluate(() => document.querySelector('.tr-member img').scrollIntoView()); await p.waitForFunction(() => document.querySelector('.tr-member img').complete, null, { timeout: 8000 }).catch(() => {});
    ok('receiving team section shows the member with photo and alt text', await p.evaluate(() => { const i = document.querySelector('.tr-member img'); return /Chiamaka Elijah/.test(document.getElementById("tr-team").textContent) && /Okechukwu Valentine/.test(document.getElementById("tr-team").textContent) && /Abimbola Ibitoye/.test(document.getElementById("tr-team").textContent) && document.querySelectorAll(".tr-member").length === 14 && i.naturalWidth > 0 && i.alt.includes('Abimbola Ibitoye'); }));
    ok('team is described as the receiving team (counsellors); requests are assigned, and messaging one directly is offered in Message us', /receiving team/.test(await p.textContent('#tr-team')) && /a member of the team is assigned to you/.test(await p.textContent('#tr-team')) && /Message us/.test(await p.textContent('#tr-team')) && !/twelve|12/.test(await p.textContent('#tr-team')));
    ok('every member shows an optional WhatsApp and email contact, with correct links', await p.evaluate(() => { const l = [...document.querySelectorAll('.tr-member')].map((m) => [...m.querySelectorAll('.tr-contact a')].map((a) => a.getAttribute('href'))); const w = ['https://wa.me/2348066186645', 'https://wa.me/2348056062884', 'https://wa.me/2348134950096', 'https://wa.me/2348084279499', 'https://wa.me/2348036190422', 'https://wa.me/2348128937969', 'https://wa.me/2348095383381', 'https://wa.me/2348165203183', 'https://wa.me/2349063737638', 'https://wa.me/2348064428370', 'https://wa.me/2348039776450', 'https://wa.me/2347017054576', 'https://wa.me/2348119123004', 'https://wa.me/2349041670613'], e = ['mailto:abimbola_ibitoye@yahoo.com', 'mailto:onyigweanthonyjoshua@gmail.com', 'mailto:celijah168@gmail.com', 'mailto:Wellofwaters@gmail.com', 'mailto:ex.sails@gmail.com', 'mailto:divinefavourebeku@gmail.com', 'mailto:efejogbamu@gmail.com', 'mailto:Emmanuel.imiete@gmail.com', 'mailto:gladysonuoha351@gmail.com', 'mailto:drngozi.ugorji@gmail.com', 'mailto:okechukwuval93@gmail.com', 'mailto:Promise.copy@gmail.com', 'mailto:tamaramiebi.tarasele@gmail.com', 'mailto:stieneabasi@gmail.com']; return l.length === 14 && l.every((x, i) => x[0].startsWith(w[i] + '?text=') && decodeURIComponent(x[0].split('?text=')[1]).includes("Hello there, I'm reaching out to you from Soul and Reason Edifying Room") && x[1].startsWith(e[i] + '?subject=Soul%20and%20Reason%20Edifying%20Room') && decodeURIComponent(x[1]).includes("Hello there, I'm reaching out to you from Soul and Reason Edifying Room")); }));
    ok('page says WhatsApp numbers work worldwide and explains +234', /anywhere in the world/.test(await p.textContent('#tr-team')) && /\+234/.test(await p.textContent('#tr-team')));
    ok('receiving team is listed alphabetically', await p.evaluate(() => { const n = [...document.querySelectorAll('.tr-member strong')].map((e) => e.textContent); return n.length === 14 && n.join('|') === [...n].sort((a, b) => a.localeCompare(b)).join('|') && n[0] === 'Abimbola Ibitoye' && n[1] === 'Anthony Joshua Onyigwe' && n[3] === 'Chinonye Emmanuella Oluoha' && n[4] === 'Dan Chijioke Osuji' && n[5] === 'Divinefavour Chigushemeh Ebeku' && n[7] === 'Emmanuel Imiete' && n[8] === 'Gladys Johnson' && n[11] === 'Promise Madu' && n[12] === 'Tamaramiebi Tarasele' && n[13] === 'Tieneabasi Aniebiet Sampson'; }));
    ok('contact buttons are on every card and the page invites private sharing and states honestly how each route is protected', (await p.$$('.trm-foot .tr-contact a')).length === 28 && /free to share sensitive things privately/.test(await p.textContent('#tr-team')));
    const fs2 = require('fs'), pa2 = require('path'); const walk2 = (d) => fs2.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk2(pa2.join(d, e.name)) : [pa2.join(d, e.name)]);
    const where = walk2(pa2.join(__dirname, '..', 'public')).filter((f) => /\.(html|js|json|xml|txt|css|webmanifest)$/.test(f)).filter((f) => /celijah168|abimbola_ibitoye|okechukwuval93|efejogbamu|drngozi.ugorji|Promise.copy|tamaramiebi.tarasele|ex\.sails|2348036190422|onyigweanthonyjoshua|2348056062884|2348119123004|2347017054576|2348134950096|2348066186645|2348095383381|2348064428370/.test(fs2.readFileSync(f, 'utf8'))).map((f) => pa2.basename(f));
    ok('member contact details appear only on the private-room page', where.length === 1 && where[0] === 'edifying-room.html');
    ok('private roster lives outside public/ and holds the contact details', fs.existsSync(path.join(__dirname, '..', 'internal', 'team-roster.json')) && !fs.existsSync(path.join(__dirname, '..', 'public', 'internal')));
    await c.close(); }
  { const { c, p } = await mk({ viewport: { width: 360, height: 740 }, isMobile: true }); await p.goto(srv.url + '/edifying-room.html'); ok('mobile: team section causes no horizontal scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await c.close(); }
  await up.close(); await b.close(); srv.server && srv.server.close();
  console.log(`\n${pass} passed, ${fail} failed`); if (fail) console.log(failed.join('\n')); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
