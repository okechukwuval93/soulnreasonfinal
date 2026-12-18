'use strict';
// The shared crisis check (lib/crisis.js): used by the guided paths, search, reflections, "Speak to someone" and the AI.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { detectCrisis } = require('../lib/crisis');

test('abuse: everyday wording for ongoing harm is caught', () => {
  for (const t of ['someone is hurting me at home', 'he hurts me when he drinks', 'my husband slapped me last night', 'my stepfather keeps kicking me',
    'she chokes me', 'my boyfriend threatened to kill me', 'my dad threatens to beat me', 'they lock me in my room', 'my uncle touches me inappropriately',
    'he forced me to have sex', 'I am scared to go home', 'I am terrified of my husband', 'I was sexually abused as a child', 'I live with domestic violence',
    'my parents are hurting me', 'my brother punched me', 'My husband beats me', 'I am not safe at home']) {
    assert.strictEqual(detectCrisis(t), 'abuse', t);
  }
});

test('abuse: ordinary sentences are not flagged', () => {
  for (const t of ['Someone hurt me', 'someone hurt me and I cannot forgive', 'my boss hurt my feelings', 'I hurt my brother', 'my father passed away',
    'my wife and I argue a lot', 'I am afraid of failing my exams', 'my son kicks the ball every evening', 'she touched me deeply with her kindness',
    'my brother locks me out of the game', 'I am afraid of my boss', 'the news is hurting me', 'my mother burns the rice', 'he punches above his weight',
    'it hurts me to see her like this']) {
    assert.strictEqual(detectCrisis(t), null, t);
  }
});

test("the guided paths' own wording never sets off the check (it is screened when a visitor includes their path notes)", () => {
  const g = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'src', 'guidance.json'), 'utf8'));
  const texts = (o) => (typeof o === 'string' ? [o] : Array.isArray(o) ? o.flatMap(texts) : o && typeof o === 'object' ? Object.values(o).flatMap(texts) : []);
  for (const p of g.paths) for (const t of texts(p)) assert.strictEqual(detectCrisis(t), null, `${p.id}: ${t}`);
});
