'use strict';
const { sendNode, clientIp } = require('../lib/clarity-core');
const { handleTearingRoom } = require('../lib/tearing-room');

module.exports = async function tearingRoom(req, res) {
  let out;
  try {
    out = await handleTearingRoom({ method: req.method, headers: req.headers || {}, body: req.body, ip: clientIp(req) });
  } catch (err) {
    console.log(JSON.stringify({ evt: 'tearing_room_crash', name: err && err.name })); // class only, never content
    out = { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, json: { ok: false, error: { code: 'server', message: 'Something went wrong. Your request was not received.' } } };
  }
  await sendNode(res, out);
};
