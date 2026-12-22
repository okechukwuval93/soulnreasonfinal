'use strict';
// Phase 4: "Speak to someone" from the Clarity Desk, through the Edifying Room intake, assigned to a verified team member in admin.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const upstash = require('./mock-upstash');
const tr = require('../lib/tearing-room');
const { handleAdmin } = require('../lib/admin');

const KEY_HEX = crypto.randomBytes(32).toString('hex'), ADMIN = 'admin-key-for-tests-0123456789-abcdef';
const TEAM = 'Ada Obi:ada@example.com, Ben Eze:ben@example.com';
const HDR = { 'x-clarity-client': '1', host: 'x', origin: 'http://x' };
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

async function rig(over = {}) {
  const up = await upstash.start();
  const env = { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 'test-token', TEARING_ROOM_KEY: KEY_HEX, TEARING_ROOM_OPEN: '1',
    ADMIN_KEY: ADMIN, COUNSELLORS: TEAM, CLARITY_HASH_SALT: 'x', ...over };
  const send = (body, ip = '2.2.2.2') => tr.handleTearingRoom({ method: 'POST', headers: HDR, body, ip }, { env, log: () => {} });
  const admin = (body) => handleAdmin({ method: 'POST', headers: { ...HDR, 'x-admin-key': ADMIN }, body, ip: '1.1.1.1' }, { env, log: () => {} });
  return { up, env, send, admin };
}
const request = (extra = {}) => ({ consent: true, channel: 'text', email: 'visitor@example.com', idem: crypto.randomBytes(12).toString('hex'), ...extra });

test('desk requests carry a topic, where they came from and which path, and nothing else unexpected', () => {
  const v = tr.validate(request({ category: 'grief', source: 'desk', path: 'someone-hurt-me' }));
  assert.deepStrictEqual([v.rec.category, v.rec.source, v.rec.path], ['grief', 'desk', 'someone-hurt-me']);
  const bad = tr.validate(request({ category: 'money', source: 'elsewhere', path: '<script>' }));
  assert.deepStrictEqual([bad.rec.category, bad.rec.source, bad.rec.path], ['', '', '']);
});

test('a request is "received" only when it was really saved, and a safety flag is stored with it, encrypted', async () => {
  const r = await rig();
  try {
    const ok = await r.send(request({ category: 'listen', source: 'desk', path: 'weary', description: 'honestly I do not want to live anymore' }));
    assert.strictEqual(ok.status, 200); assert.match(ok.json.ref, /^TR-[0-9A-F]{10}$/);
    const stored = r.up.kv.get('tr:req:' + ok.json.ref);
    assert.ok(!stored.includes('live anymore'), 'stored encrypted');
    const rec = tr.decrypt(stored, Buffer.from(KEY_HEX, 'hex'));
    assert.strictEqual(rec.flag, 'self'); assert.strictEqual(rec.source, 'desk');

    const calm = await r.send(request({ description: 'I have a hard choice about work' }));
    assert.strictEqual(tr.decrypt(r.up.kv.get('tr:req:' + calm.json.ref), Buffer.from(KEY_HEX, 'hex')).flag, '');

    r.up.state.fail = true;
    const down = await r.send(request({ description: 'hello' }));
    assert.strictEqual(down.status, 503); assert.strictEqual(down.json.ok, false); assert.match(down.json.error.message, /NOT been received/);
  } finally { await r.up.close(); }
});

test('closed intake says so and sends nothing', async () => {
  const r = await rig({ TEARING_ROOM_OPEN: '' });
  try {
    const res = await r.send(request());
    assert.strictEqual(res.status, 503); assert.strictEqual(res.json.error.code, 'not_open');
    assert.strictEqual((r.up.lists.get('tr:queue') || []).length, 0);
  } finally { await r.up.close(); }
});

test('admin shows the topic, source and flag, and assigns only to the verified team', async () => {
  const r = await rig();
  try {
    const { json: { ref } } = await r.send(request({ category: 'prayer', source: 'desk', path: 'far-from-god', description: 'I am not safe at home' }));
    const sum = await r.admin({ action: 'summary' });
    assert.deepStrictEqual(sum.json.team.map((t) => t.name), ['Ada Obi', 'Ben Eze']);

    let item = (await r.admin({ action: 'list', kind: 'requests' })).json.items[0];
    assert.deepStrictEqual([item.category, item.source, item.path, item.flag, item.assigned], ['prayer', 'desk', 'far-from-god', 'abuse', null]);

    const outsider = await r.admin({ action: 'assign', kind: 'requests', ref, to: 'stranger@example.com' });
    assert.strictEqual(outsider.status, 400); assert.strictEqual(outsider.json.error.code, 'not_on_team');

    const ok = await r.admin({ action: 'assign', kind: 'requests', ref, to: 'BEN@example.com' });
    assert.strictEqual(ok.status, 200); assert.strictEqual(ok.json.assigned.name, 'Ben Eze');
    item = (await r.admin({ action: 'list', kind: 'requests' })).json.items[0];
    assert.strictEqual(item.assigned.email, 'ben@example.com'); assert.strictEqual(item.assigned.onTeam, true);

    // Someone later removed from COUNSELLORS still shows, marked as no longer on the list.
    r.env.COUNSELLORS = 'Ada Obi:ada@example.com';
    item = (await r.admin({ action: 'list', kind: 'requests' })).json.items[0];
    assert.strictEqual(item.assigned.onTeam, false);
    r.env.COUNSELLORS = TEAM;

    assert.strictEqual((await r.admin({ action: 'assign', kind: 'requests', ref, to: '' })).json.assigned, null);
    await r.admin({ action: 'assign', kind: 'requests', ref, to: 'ada@example.com' });
    await r.admin({ action: 'delete', kind: 'requests', ref });
    assert.strictEqual((r.up.hashes.get('tr:assign') || new Map()).has(ref), false, 'deleting a request also removes its assignment');
    assert.strictEqual((await r.admin({ action: 'assign', kind: 'requests', ref, to: 'ada@example.com' })).status, 404);
    assert.strictEqual((await r.admin({ action: 'assign', kind: 'testimonies', ref: 'TM-0000000000', to: 'ada@example.com' })).status, 400);
  } finally { await r.up.close(); }
});

test('the desk form is the only part that sends, only to the intake, and keeps nothing in the browser', () => {
  const speak = read('public/assets/speak.js'), guide = read('public/assets/guide.js');
  assert.ok(!/fetch|XMLHttpRequest|sendBeacon/.test(guide), 'guide.js still sends nothing');
  const urls = speak.match(/fetch\(\s*'[^']*'/g) || [];
  assert.ok(urls.length >= 2 && urls.every((u) => u.includes("'/api/tearing-room'")), 'speak.js talks only to the intake');
  assert.ok(!/localStorage|sessionStorage|indexedDB|innerHTML/.test(speak));
  assert.ok(/o\.s === 200 && o\.j\.ok && o\.j\.ref/.test(speak), 'confirmation only after the server saved it');
  const html = read('public/clarity-desk.html');
  const order = ['assets/crisis.js', 'assets/speak.js', 'assets/guide.js'].map((s) => html.indexOf(s));
  assert.ok(order.every((i, n) => i > 0 && (n === 0 || i > order[n - 1])));
  assert.ok(read('public/service-worker.js').includes('./assets/speak.js'));
});
