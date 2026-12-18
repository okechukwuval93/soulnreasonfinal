/* Member sync and the header's account link. Does nothing unless the visitor has signed in (the readable sr_in cookie is set by the server;
   the session itself is an HttpOnly cookie no script can read).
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

  function signedOut() { status.signedIn = false; status.email = ''; status.user = null; lrm(SNAP); lrm(HINT); paint(); emit('sr:member-changed'); }

  /* ---- the account controls: "Sign in" when signed out; when signed in, a menu with the places this person can open.
     A hint (first name, role, dashboard; nothing secret) is kept so the header does not flicker on every page.
     The server stays the only judge: a stale hint can show a link, never open a door. ---- */
  var HINT = 'sr_acct_hint';
  var ICON = {
    space: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    desk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/><path d="M19 20c0 1.5-2 2-5 2"/></svg>',
    admin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
    settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/></svg>',
    caret: '<svg class="am-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'
  };
  function hint() { var h = hasFlag() ? jparse(ls(HINT), null) : null; return h && h.n ? h : null; }
  function places(h) {
    var staff = h.r === 'counsellor' || h.r === 'admin', out = [{ k: 'space', href: 'space.html', t: 'My Space', s: 'Your saved reading and reflections' }];
    if (staff) out.push({ k: 'desk', href: 'counsellor-desk.html', t: 'Counsellor desk', s: 'Chats and requests assigned to you', tag: 'Care team' });
    if (h.r === 'admin') out.push({ k: 'admin', href: 'admin.html', t: 'Admin', s: 'Requests, accounts and the audit log', tag: 'Admin' });
    out.push({ k: 'settings', href: 'account.html', t: 'Account settings', s: 'Profile, password and devices' });
    return out;
  }
  function here(href) { return (location.pathname.split('/').pop() || 'index.html') === href; }
  function item(p, cls) {
    var a = document.createElement('a'); a.href = p.href; a.className = cls + ' am-' + p.k; if (here(p.href)) a.setAttribute('aria-current', 'page');
    var i = document.createElement('span'); i.className = 'am-ic'; i.innerHTML = ICON[p.k]; a.appendChild(i);
    var w = document.createElement('span'); w.className = 'am-txt';
    var t = document.createElement('span'); t.className = 'am-t'; t.textContent = p.t; w.appendChild(t);
    if (p.tag) { var g = document.createElement('span'); g.className = 'am-tag'; g.textContent = p.tag; t.appendChild(g); }
    if (p.s && cls === 'am-item') { var s = document.createElement('span'); s.className = 'am-s'; s.textContent = p.s; w.appendChild(s); }
    a.appendChild(w); return a;
  }
  function outButton(cls) {
    var b = document.createElement('button'); b.type = 'button'; b.className = cls + ' am-out';
    var i = document.createElement('span'); i.className = 'am-ic'; i.innerHTML = ICON.out; b.appendChild(i);
    var t = document.createElement('span'); t.className = 'am-t'; t.textContent = 'Sign out'; b.appendChild(t);
    b.addEventListener('click', function () { b.disabled = true; window.SRMember.logout(false).then(function () { location.reload(); }, function () { location.reload(); }); });
    return b;
  }
  var menuSeq = 0;
  function buildMenu(box, h) {
    box.textContent = '';
    var id = 'amPop' + (++menuSeq), btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'am-btn'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', id); btn.setAttribute('aria-label', 'Your account: ' + h.n);
    var av = document.createElement('span'); av.className = 'am-av'; av.setAttribute('aria-hidden', 'true'); av.textContent = h.n.charAt(0).toUpperCase(); btn.appendChild(av);
    var nm = document.createElement('span'); nm.className = 'am-n'; nm.textContent = h.n; btn.appendChild(nm);
    btn.insertAdjacentHTML('beforeend', ICON.caret);
    var pop = document.createElement('div'); pop.className = 'am-pop'; pop.id = id; pop.hidden = true;
    var who = document.createElement('p'); who.className = 'am-who'; who.textContent = 'Signed in as ' + h.n; pop.appendChild(who);
    places(h).forEach(function (p) { pop.appendChild(item(p, 'am-item')); });
    pop.appendChild(outButton('am-item'));
    box.appendChild(btn); box.appendChild(pop);
    function set(open, focusBtn) { pop.hidden = !open; btn.setAttribute('aria-expanded', String(open)); box.classList.toggle('is-open', open); if (!open && focusBtn) btn.focus(); }
    btn.addEventListener('click', function () { set(pop.hidden); if (!pop.hidden) { var f = pop.querySelector('a'); if (f) f.focus(); } });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !pop.hidden) { e.preventDefault(); set(false, true); return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !pop.hidden) {
        var all = [].slice.call(pop.querySelectorAll('a,button')), i = all.indexOf(document.activeElement);
        e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
      }
    });
    box.addEventListener('focusout', function (e) { if (!box.contains(e.relatedTarget)) set(false); });
    document.addEventListener('click', function (e) { if (!box.contains(e.target)) set(false); });
  }
  var BB = { space: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
             desk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>' };
  function paint() {
    var h = hint(), i;
    var links = document.querySelectorAll('[data-account-link]');
    for (i = 0; i < links.length; i++) links[i].hidden = !!h;
    var menus = document.querySelectorAll('[data-account-menu]');
    for (i = 0; i < menus.length; i++) { var key = h ? [h.n, h.r, h.d].join('|') : ''; if (menus[i].getAttribute('data-for') !== key) { menus[i].setAttribute('data-for', key); if (h) buildMenu(menus[i], h); else menus[i].textContent = ''; } menus[i].hidden = !h; }
    var mob = document.querySelectorAll('[data-account-mobile]');
    for (i = 0; i < mob.length; i++) {
      var m = mob[i]; m.hidden = !h; m.textContent = '';
      if (!h) continue;
      var head = document.createElement('div'); head.className = 'mp-sub'; head.textContent = 'Your account · ' + h.n; m.appendChild(head);
      places(h).forEach(function (p) { m.appendChild(item(p, 'mp-acct-item')); });
      m.appendChild(outButton('mp-acct-item'));
    }
    var bb = document.querySelectorAll('[data-bb-account]');
    for (i = 0; i < bb.length; i++) {
      var a = bb[i]; if (!a.hasAttribute('data-orig')) a.setAttribute('data-orig', a.getAttribute('href') + '|' + a.innerHTML);
      var staff = h && (h.r === 'counsellor' || h.r === 'admin');
      if (h) { var to = staff ? 'counsellor-desk.html' : 'space.html'; a.href = to; a.innerHTML = (staff ? BB.desk : BB.space) + '<span>' + (staff ? 'Desk' : 'My Space') + '</span>'; a.classList.toggle('bb-desk', staff); a.classList.toggle('bb-space', !staff); if (here(to)) a.setAttribute('aria-current', 'page'); }
      else { var o = a.getAttribute('data-orig'), cut = o.indexOf('|'); a.href = o.slice(0, cut); a.innerHTML = o.slice(cut + 1); a.classList.remove('bb-desk', 'bb-space'); }
    }
  }
  function remember(u) { if (!u) return; status.user = u; lset(HINT, JSON.stringify({ n: String(u.name || '').split(' ')[0], d: u.dashboard, r: u.role })); paint(); }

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
      status.signedIn = true; status.email = x.json.email || status.email; status.error = ''; status.at = Date.now(); lset(LASTOK, String(status.at)); remember(x.json.user);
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
    logout: function (everywhere) { return call({ action: 'logout', everywhere: !!everywhere }).then(function (x) { signedOut(); return x; }); },
    exportData: function () { return call({ action: 'export' }); },
    user: function () { return status.user || null; }
  };

  /* ---- start-up ---- */
  // Phase-one emailed links (#t=...) pointed at My Space; they now open on the account page.
  if (/^#t=[A-Za-z0-9_-]{20,80}$/.test(location.hash || '') && document.querySelector('[data-space]')) { try { history.replaceState(null, '', location.pathname); } catch (e) {} }
  paint();
  if (hasFlag()) setTimeout(function () { sync().then(schedule); }, 700); else lrm(HINT);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && hasFlag() && window.SRStore) sync({ keepalive: true }); });
  window.addEventListener('pagehide', function () { if (hasFlag()) sync({ keepalive: true }); });
})();
