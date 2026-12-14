'use strict';
// Minimal stand-in for the Anthropic Messages API. Used ONLY for testing.
const http = require('http');


const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function streamReply(res, mode, tool, n, delay) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  send('message_start', { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', content: [], stop_reason: null } });
  if (mode === 'badoutput') {
    send('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
    send('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'no tool' } });
    send('content_block_stop', { type: 'content_block_stop', index: 0 });
    send('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' } });
    return res.end();
  }
  const reply = mode === 'xss' ? '<img src=x onerror=alert(1)> hello "quoted" \\u00e9 \u00e9 \ud83d\ude4f done.' : 'It sounds like you are torn between two good options.\nWhat matters most to you here?';
  const input = mode === 'refusal' ? {} : { reply, followups: ['What is the deadline?', 'What have you already tried?'], offer_plan: n >= 3 };
  const json = JSON.stringify(input);
  send('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 't', name: tool, input: {} } });
  const chunks = json.match(/[\s\S]{1,9}/g) || [];
  for (let i = 0; i < chunks.length; i += 1) {
    if (mode === 'midfail' && i === 3) { send('error', { type: 'error', error: { type: 'overloaded_error', message: 'secret LEAK' } }); return res.end(); }
    send('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: chunks[i] } });
    await sleep(delay);
  }
  send('content_block_stop', { type: 'content_block_stop', index: 0 });
  send('message_delta', { type: 'message_delta', delta: { stop_reason: mode === 'refusal' ? 'refusal' : 'tool_use' } });
  send('message_stop', { type: 'message_stop' });
  res.end();
}

function start({ port = 0, behaviour = {} } = {}) {
  const seen = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      let body = {};
      try { body = JSON.parse(raw); } catch (_) {}
      seen.push({ url: req.url, headers: req.headers, body });
      const mode = typeof behaviour.mode === 'function' ? behaviour.mode(body, seen.length) : behaviour.mode || 'ok';
      if (mode === 'hang') return; // never respond
      if (typeof mode === 'number') {
        res.writeHead(mode, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ type: 'error', error: { type: 'x', message: 'secret upstream detail sk-ant-LEAK' } }));
      }
      const tool = body.tool_choice && body.tool_choice.name;
      if (body.stream === true) return streamReply(res, mode, tool, seen.length, behaviour.delay || 8);
      let content;
      if (mode === 'badoutput') content = [{ type: 'text', text: 'no tool here' }];
      else if (mode === 'xss') {
        content = tool === 'deliver_action_plan'
          ? [{ type: 'tool_use', id: 't', name: tool, input: { title: '<img src=x onerror=alert(1)>', situation: '<script>alert(1)</script> s', what_matters: ['a'], steps: [{ action: '<b>do</b>', why: 'w', timeframe: 'bogus' }] } }]
          : [{ type: 'tool_use', id: 't', name: tool, input: { reply: '<img src=x onerror=alert(1)> hello', followups: ['<b>q?</b>'], offer_plan: false } }];
      } else if (tool === 'deliver_action_plan') {
        content = [{ type: 'tool_use', id: 't', name: tool, input: {
          title: 'Choosing the job offer', situation: 'You have two offers and feel torn.',
          what_matters: ['Family time', 'Income stability'],
          steps: [{ action: 'List your three non-negotiables', why: 'Clarity before comparison', timeframe: 'today' }, { action: 'Ask each employer one open question', why: 'Fill the gaps', timeframe: 'this_week' }],
          questions_to_sit_with: ['What would I regret not trying?'], reflection: '', professional_note: '' } }];
      } else {
        content = [{ type: 'tool_use', id: 't', name: tool, input: {
          reply: 'It sounds like you are torn between two good options. What matters most to you here?',
          followups: ['What is the deadline?', 'What have you already tried?'], offer_plan: seen.length >= 3 }}];
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', stop_reason: mode === 'refusal' ? 'refusal' : 'tool_use', content }));
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({
    url: `http://127.0.0.1:${server.address().port}`, port: server.address().port, seen, server,
    setMode(m) { behaviour.mode = m; }, close: () => new Promise((r) => { server.close(r); if (server.closeAllConnections) server.closeAllConnections(); }),
  })));
}

module.exports = { start };
if (require.main === module) start({ port: Number(process.env.PORT) || 8799 }).then((m) => console.log('mock on', m.url));
