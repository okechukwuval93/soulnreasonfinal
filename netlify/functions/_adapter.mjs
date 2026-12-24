// Runs the project's Node-style handlers (api/*.js) on Netlify Functions (v2, Web API), including streaming replies.
import { EventEmitter } from 'node:events';

export function wrap(handler, extraHeaders) {
  return async (request, context) => {
    const url = new URL(request.url);
    const headers = {};
    request.headers.forEach((v, k) => { headers[k] = v; });
    if (!headers.host) headers.host = url.host;
    if (extraHeaders) Object.assign(headers, extraHeaders);
    let body;
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      const raw = await request.text();
      if (/json/i.test(headers['content-type'] || '')) { try { body = raw ? JSON.parse(raw) : undefined; } catch (_) { body = raw; } }
      else if (/x-www-form-urlencoded/i.test(headers['content-type'] || '')) body = Object.fromEntries(new URLSearchParams(raw));   // as Vercel does: the unsubscribe button posts a form
      else body = raw;
    }
    const query = Object.fromEntries(url.searchParams.entries());
    const req = { method: request.method, headers, body, query, url: url.pathname + url.search, socket: { remoteAddress: (context && context.ip) || 'unknown' } };

    const enc = new TextEncoder();
    let ctrl; const res = new EventEmitter();
    let resolveReady; const ready = new Promise((r) => { resolveReady = r; });
    const out = { status: 200, headers: new Headers(), started: false };
    res.statusCode = 200; res.writableEnded = false;
    res.setHeader = (k, v) => { if (Array.isArray(v)) { out.headers.delete(k); v.forEach((x) => out.headers.append(k, String(x))); } else out.headers.set(k, String(v)); };
    res.flushHeaders = () => start();
    const stream = new ReadableStream({ start(c) { ctrl = c; }, cancel() { res.emit('close'); } });
    function start() { if (out.started) return; out.started = true; resolveReady(new Response(stream, { status: res.statusCode, headers: out.headers })); }
    res.write = (chunk) => { start(); ctrl.enqueue(typeof chunk === 'string' ? enc.encode(chunk) : chunk); return true; };
    res.end = (chunk) => { if (chunk) res.write(chunk); start(); res.writableEnded = true; try { ctrl.close(); } catch (_) {} res.emit('close'); };
    if (request.signal) request.signal.addEventListener('abort', () => res.emit('close'));

    Promise.resolve(handler(req, res)).catch(() => {
      if (!out.started) { res.statusCode = 500; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: false, error: { code: 'server', message: 'Something went wrong. Please try again.' } })); }
      else res.end();
    });
    return ready;
  };
}
