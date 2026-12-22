'use strict';
// Clarity Desk guided paths: content checks, the shared crisis check, and the built page wiring.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const guidance = JSON.parse(read('tools/src/guidance.json'));
const kjv = new Map();
for (const s of JSON.parse(read('tools/src/scriptures.json')).sections) for (const i of s.items) kjv.set(i.ref, i.text);

test('every pillar has guided paths, and every path is complete', () => {
  const ids = new Set(guidance.pillars.map((p) => p.id));
  assert.strictEqual(ids.size, 6);
  for (const id of ids) assert.ok(guidance.paths.some((p) => p.pillar === id), `pillar ${id} has no path`);
  const seen = new Set();
  for (const p of guidance.paths) {
    assert.ok(p.id && !seen.has(p.id), `duplicate id ${p.id}`); seen.add(p.id);
    assert.ok(ids.has(p.pillar), `${p.id}: unknown pillar`);
    for (const f of ['title', 'for', 'intro']) assert.ok(typeof p[f] === 'string' && p[f].trim(), `${p.id}: ${f}`);
    assert.ok(p.explain.length >= 1 && p.questions.length >= 2 && p.practice.length >= 2, `${p.id}: too thin`);
    assert.ok(p.choice.prompt && p.choice.options.length >= 2, `${p.id}: choice`);
    for (const o of p.choice.options) assert.ok(o.label && o.step, `${p.id}: empty option`);
  }
});

test('scripture is only ever quoted from The 300 (KJV)', () => {
  for (const p of guidance.paths) {
    assert.ok(p.scriptures.length >= 2, `${p.id}: needs scripture`);
    for (const r of p.scriptures) assert.ok(kjv.has(r), `${p.id}: ${r} is not in The 300`);
  }
});

test('guidance never presents itself as AI or as a person, and makes no clinical claims', () => {
  const all = JSON.stringify(guidance).toLowerCase();
  for (const bad of ['as an ai', "i'm an ai", 'i am an ai', 'diagnos', 'medication', 'prescri', 'i am a counsellor', 'licensed']) {
    assert.ok(!all.includes(bad), `guidance contains "${bad}"`);
  }
});

test('related links point at pages that exist', () => {
  for (const p of guidance.paths) for (const r of p.resources || []) {
    const file = r.href.split('#')[0];
    assert.ok(fs.existsSync(path.join(ROOT, 'public', file)), `${p.id}: ${r.href}`);
  }
});

test('one crisis check serves the server and the browser', () => {
  const shared = require('../lib/crisis');
  const core = require('../lib/clarity-core');
  const samples = ['I want to kill myself', 'my husband is beating me', 'I want to hurt him', 'Should I take the job?', 'I am killing it at work'];
  for (const t of samples) assert.strictEqual(core.detectCrisis(t), shared.detectCrisis(t), t);

  // The copy the browser loads behaves the same, with no Node globals.
  const sandbox = { self: {} };
  vm.runInNewContext(read('public/assets/crisis.js'), sandbox);
  const browser = sandbox.self.SRCrisis;
  assert.ok(browser && typeof browser.detectCrisis === 'function');
  for (const t of samples) assert.strictEqual(browser.detectCrisis(t), shared.detectCrisis(t), t);
  assert.ok(browser.CRISIS_RESOURCES.length >= 3);
});

test('the built guided desk carries the curated content and needs no AI key', () => {
  const js = read('public/assets/guide.js');
  assert.ok(!js.includes('/*@@GUIDANCE@@*/null'), 'content was not inserted');
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB/.test(js), 'guided paths must not send or store anything');
  for (const p of guidance.paths) for (const r of p.scriptures) assert.ok(js.includes(JSON.stringify(kjv.get(r))), `${r} text missing`);

  const html = read('public/clarity-desk.html');
  const order = ['assets/crisis.js', 'assets/speak.js', 'assets/guide.js', 'assets/clarity.js'].map((s) => html.indexOf(s));
  assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], 'scripts in the wrong order');
  assert.ok(html.includes('id="cd-guide"') && html.includes('id="cd-ai" hidden'), 'guided desk first, AI hidden');
  assert.ok(!html.includes('not switched on yet'), 'the closed-desk message is gone');
});

test('Phase 3: reflection, search and saving only on request', () => {
  const js = read('public/assets/guide.js');
  for (const s of ['Begin a reflection', 'Start a guided conversation', 'Explore the six pillars', 'Speak to someone', 'Save to My Space', 'role\', \'search\'']) {
    assert.ok(js.includes(s), `missing: ${s}`);
  }
  // Saving goes through My Space's own store (which handles export, erase and account sync), never straight to storage.
  assert.ok(js.includes('window.SRStore') && !/localStorage|sessionStorage|indexedDB/.test(js));
  // Search text and reflections are screened by the crisis check before anything else happens.
  assert.ok((js.match(/SRCrisis\.detectCrisis/g) || []).length >= 3, 'crisis check must cover answers, reflections and search');
  // The privacy notice tells visitors what saving does.
  assert.ok(read('public/legal.html').includes('Save to My Space') || read('public/clarity-desk.html').includes('Save to My Space'));
});
