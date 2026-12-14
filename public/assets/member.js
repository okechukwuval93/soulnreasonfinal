/* Member sync. Does nothing unless the visitor has signed in (the readable sr_in cookie is set by the server).
   Signed out, everything stays on this device exactly as before. Signed in, My Space and The Word progress are
   kept on the server so the visitor can pick up where they left off on any device. */
(function () {
  'use strict';
  var API = '/api/member', SNAP = 'sr_member_snap_v1', LASTOK = 'sr_member_last_v1';
  var busy = false, timer = 0, status = { signedIn: hasFlag(), email: '', at: 0, error: '' };
  var NS = ['viewed', 'saved', 'notes', 'journal', 'sealed', 'last'];

  function hasFlag() { return /(?:^|;\s*)sr_in=1/.test(document.cookie); }
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lset(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lrm(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function jparse(s, d) { try { var v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } }
  function emit(name) { try { document.dispatchEvent(new CustomEvent(name, { detail: status })); } catch (e) {} }

  function call(body, keepalive) {
    var opts = { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'x-clarity-client': '1' }, keepalive: !!keepalive };
    if (body) { opts.headers['content-type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch(API, opts).then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { status: r.status, json: j }; }); });
  }

  /* ---- what this device holds right now, as { namespace: { key: { v, at } } } ---- */
  function gather() {
    var out = {}; NS.forEach(function (n) { out[n] = {}; });
    var d = window.SRStore ? window.SRStore.get() : { viewed: {}, saved: [], notes: [] };
    Object.keys(d.viewed || {}).forEach(function (k) { var x = d.viewed[k]; out.viewed[k] = { v: { s: x.s, max: x.max, t: x.t || 0 }, at: x.t || 0 }; });
    (d.saved || []).forEach(function (x) { out.saved[x.c + ':' + x.s] = { v: { c: x.c, s: x.s, t: x.t || 0 }, at: x.t || 0 }; });
    (d.notes || []).forEach(function (x) { out.notes[x.id] = { v: { id: x.id, title: x.title || '', txt: x.txt, t: x.t || 0, u: x.u || 0 }, at: x.u || x.t || 0 }; });
    var j = jparse(ls('sr-journal'), {}); Object.keys(j).forEach(function (k) { if (typeof j[k] === 'string' && j[k]) out.journal[k] = { v: j[k], at: 0 }; });
    var s = jparse(ls('sr-sealed'), []); if (Array.isArray(s)) s.forEach(function (n) { if (isFinite(n)) out.sealed[n] = { v: 1, at: 0 }; });
    var l = jparse(ls('sr-word-last'), null); if (l && l.n && l.s) out.last.last = { v: { n: l.n, s: l.s, t: l.t || '', at: l.at || 0 }, at: l.at || 0 };
    return out;
  }
  function sig(o) { return JSON.stringify(o); }
  function snapOf(cur) { var o = {}; NS.forEach(function (n) { o[n] = {}; Object.keys(cur[n]).forEach(function (k) { o[n][k] = sig(cur[n][k].v); }); }); return o; }

  /* ---- what changed on this device since the last sync ---- */
  function diff(cur, snap, now) {
    var ch = {}, any = false;
    NS.forEach(function (n) {
      var set = {}, was = (snap && snap[n]) || {};
      Object.keys(cur[n]).forEach(function (k) {
        if (was[k] !== sig(cur[n][k].v)) { set[k] = { v: cur[n][k].v, at: cur[n][k].at || (snap ? now : 1) }; any = true; }
      });
      Object.keys(was).forEach(function (k) { if (!cur[n][k]) { set[k] = { d: 1, at: now }; any = true; } });
      if (Object.keys(set).length) ch[n] = set;
    });
    return any ? ch : null;
  }

  /* ---- write the merged server state back into this device ---- */
  function apply(data) {
    if (window.SRStore) {
      var d = window.SRStore.get(), c = window.SRStore.clean({
        saved: Object.keys(data.saved || {}).map(function (k) { return data.saved[k]; }).sort(function (a, b) { return b.t - a.t; }),
        viewed: data.viewed || {},
        notes: Object.keys(data.notes || {}).map(function (k) { return data.notes[k]; }).sort(function (a, b) { return b.u - a.u; })
      });
      d.saved = c.saved; d.viewed = c.viewed; d.notes = c.notes; window.SRStore.put();
    }
    var j = data.journal || {}; if (Object.keys(j).length) lset('sr-journal', JSON.stringify(j)); else lrm('sr-journal');
    var s = Object.keys(data.sealed || {}).map(Number).sort(function (a, b) { return a - b; }); if (s.length) lset('sr-sealed', JSON.stringify(s)); else lrm('sr-sealed');
    var l = data.last && data.last.last; if (l) lset('sr-word-last', JSON.stringify(l)); else lrm('sr-word-last');
  }

  function signedOut() { status.signedIn = false; status.email = ''; lrm(SNAP); emit('sr:member-changed'); }

  function sync(opts) {
    opts = opts || {};
    if (busy || !hasFlag()) return Promise.resolve(false);
    busy = true;
    var cur = gather(), snap = jparse(ls(SNAP), null), changes = diff(cur, snap, Date.now());
    var req = (changes || !snap || opts.force) ? call({ action: 'sync', changes: changes || {} }, opts.keepalive) : call(null);
    return req.then(function (x) {
      busy = false;
      if (x.status === 401) { signedOut(); return false; }
      if (!x.json || !x.json.ok) { status.error = (x.json && x.json.error && x.json.error.message) || 'Could not sync just now.'; emit('sr:member-changed'); return false; }
      status.signedIn = true; status.email = x.json.email || status.email; status.error = ''; status.at = Date.now(); lset(LASTOK, String(status.at));
      if (!opts.keepalive) { apply(x.json.data); lset(SNAP, JSON.stringify(snapOf(gather()))); emit('sr:member-synced'); }
      emit('sr:member-changed');
      return true;
    }).catch(function () { busy = false; status.error = 'You appear to be offline. Your changes are kept here and will sync later.'; emit('sr:member-changed'); return false; });
  }

  function schedule() { if (!hasFlag()) return; clearTimeout(timer); timer = setTimeout(function () { sync().then(schedule); }, 25000); }

  /* ---- public API used by the My Space page ---- */
  window.SRMember = {
    status: function () { return status; },
    sync: function (force) { return sync({ force: !!force }); },
    requestLink: function (email, website) { return call({ action: 'link', email: email, website: website || '' }); },
    logout: function (everywhere) { return call({ action: 'logout', everywhere: !!everywhere }).then(function (x) { signedOut(); return x; }); },
    exportData: function () { return call({ action: 'export' }); },
    remove: function () { return call({ action: 'delete', confirm: true }).then(function (x) { if (x.json && x.json.ok) { signedOut(); } return x; }); },
    verify: function (token) {
      return call({ action: 'verify', token: token }).then(function (x) {
        if (x.json && x.json.ok) { status.signedIn = true; status.email = x.json.email; lrm(SNAP); return sync({ force: true }).then(function () { return x; }); }
        return x;
      });
    }
  };

  /* ---- start-up ---- */
  function openLink() {
    var m = /^#t=([A-Za-z0-9_-]{20,80})$/.exec(location.hash || '');
    if (!m || !document.querySelector('[data-space]')) return false;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    emit('sr:member-verifying');
    window.SRMember.verify(m[1]).then(function (x) { status.verify = x; emit('sr:member-verified'); schedule(); });
    return true;
  }
  if (!openLink() && hasFlag()) setTimeout(function () { sync().then(schedule); }, 700);
  window.addEventListener('hashchange', openLink);   // the emailed link opened inside a tab that is already on My Space
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && hasFlag() && window.SRStore) sync({ keepalive: true }); });
  window.addEventListener('pagehide', function () { if (hasFlag()) sync({ keepalive: true }); });
})();
