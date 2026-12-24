'use strict';
// Google Analytics (tools/src/analytics.js): nothing from Google loads until the visitor says yes, and the build adds nothing without an ID.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'tools', 'src', 'analytics.js'), 'utf8');
const PUB = path.join(__dirname, '..', 'public');

// A small stand-in for the browser: enough DOM for analytics.js, and a record of every script it adds.
function run({ choice = null, gpc = false, id = 'G-TEST12345' } = {}) {
  const store = new Map(choice ? [['sr-analytics', choice]] : []);
  const added = [], body = [];
  let cookie = '';
  const el = (tag) => {
    const kids = [], attrs = {}, on = {};
    return {
      tagName: tag.toUpperCase(), className: '', hidden: true, innerHTML: '', src: '', async: false, kids,
      setAttribute(k, v) { attrs[k] = v; }, getAttribute: (k) => attrs[k],
      addEventListener(t, f) { on[t] = f; }, fire(t, e) { return on[t] && on[t](e); },
      querySelector() { return { focus() {} }; }, remove() { body.splice(body.indexOf(this), 1); }
    };
  };
  const link = el('a');
  const document = {
    readyState: 'complete', currentScript: { getAttribute: (k) => (k === 'data-ga' ? id : null) },
    createElement: el,
    head: { appendChild(n) { added.push(n); return n; } },
    body: { appendChild(n) { body.push(n); return n; } },
    querySelectorAll: () => [link],
    addEventListener() {},
    get cookie() { return cookie; }, set cookie(v) { if (/Max-Age=0/.test(v)) cookie = ''; else cookie = v.split(';')[0]; }
  };
  const window = {};
  const ctx = { window, document, location: { origin: 'https://soulandreason.com', pathname: '/about.html', hostname: 'soulandreason.com', search: '?e=a@b.c' },
    navigator: { globalPrivacyControl: gpc, doNotTrack: null },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) }, Date };
  ctx.window = Object.assign(window, ctx);
  vm.runInNewContext(SRC, ctx);
  const google = () => added.filter((n) => /googletagmanager\.com/.test(n.src));
  return { store, added, body, link, window, google, setCookie: (c) => { cookie = c; } };
}

test('first visit: the choice is asked and nothing from Google loads', () => {
  const r = run();
  assert.strictEqual(r.google().length, 0);
  assert.strictEqual(r.window.dataLayer, undefined);
  assert.strictEqual(r.body.length, 1, 'the choice bar is shown');
  assert.match(r.body[0].innerHTML, /No thanks/);
  assert.strictEqual(r.link.hidden, false, 'the footer link to change the choice is shown');
});

test('Allow loads GA once, with no ads features and no query string', () => {
  const r = run();
  r.body[0].fire('click', { target: { closest: () => ({ getAttribute: () => 'yes' }) } });
  assert.strictEqual(r.store.get('sr-analytics'), 'yes');
  assert.strictEqual(r.google().length, 1);
  assert.strictEqual(r.google()[0].src, 'https://www.googletagmanager.com/gtag/js?id=G-TEST12345');
  const cfg = Array.from(r.window.dataLayer.find((a) => a[0] === 'config'));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg[2])), { page_location: 'https://soulandreason.com/about.html', allow_google_signals: false, allow_ad_personalization_signals: false });
  assert.strictEqual(r.body.length, 0, 'the bar closes');
});

test('a saved yes loads without asking; a saved no loads nothing and asks nothing', () => {
  const yes = run({ choice: 'yes' });
  assert.strictEqual(yes.google().length, 1);
  assert.strictEqual(yes.body.length, 0);
  const no = run({ choice: 'no' });
  assert.strictEqual(no.google().length, 0);
  assert.strictEqual(no.body.length, 0);
});

test('No thanks turns sending off and deletes the _ga cookies', () => {
  const r = run({ choice: 'yes' });
  r.setCookie('_ga=GA1.1.x');
  r.link.fire('click', { preventDefault() {} });
  r.body[0].fire('click', { target: { closest: () => ({ getAttribute: () => 'no' }) } });
  assert.strictEqual(r.store.get('sr-analytics'), 'no');
  assert.strictEqual(r.window['ga-disable-G-TEST12345'], true);
  assert.doesNotMatch(r.window.document.cookie, /_ga/);
});

test('Global Privacy Control counts as no: no bar, nothing loads', () => {
  const r = run({ gpc: true });
  assert.strictEqual(r.google().length, 0);
  assert.strictEqual(r.body.length, 0);
});

test('a bad or missing ID does nothing at all', () => {
  for (const id of [null, '', 'UA-12345-1', 'G-<script>']) {
    const r = run({ id });
    assert.strictEqual(r.body.length + r.added.length, 0, String(id));
  }
});

test('the built site: no analytics without an ID, never on private pages, and the policy allows Google only for analytics', () => {
  const build = fs.readFileSync(path.join(__dirname, '..', 'tools', 'build_site.py'), 'utf8');
  assert.match(build, /NO_ANALYTICS = \{'space', 'admin', 'counsellor-desk', 'account'\}/);
  const ga = (build.match(/GA_ID = \(os\.environ\.get\('GA_MEASUREMENT_ID'\) or '([^']*)'\)/) || [])[1];
  for (const f of fs.readdirSync(PUB).filter((n) => n.endsWith('.html'))) {
    const h = fs.readFileSync(path.join(PUB, f), 'utf8');
    if (!ga) assert.ok(!/googletagmanager|assets\/analytics\.js|data-analytics-choice/.test(h), f + ' has analytics code but no ID is set');
    if (['space.html', 'admin.html', 'counsellor-desk.html'].includes(f)) assert.ok(!/assets\/analytics\.js/.test(h), f);
  }
  const csp = fs.readFileSync(path.join(__dirname, '..', 'netlify.toml'), 'utf8').match(/Content-Security-Policy = "([^"]+)"/)[1];
  assert.match(csp, /script-src 'self' 'unsafe-inline' https:\/\/www\.googletagmanager\.com 'wasm-unsafe-eval';/);
  assert.doesNotMatch(csp, /doubleclick|googleadservices/);
});
