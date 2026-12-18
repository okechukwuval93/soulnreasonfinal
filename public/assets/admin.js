/* Owner's admin. Shows private content: text only, never innerHTML. Signed in with an admin account (HttpOnly session cookie), or with the
   break-glass admin key, which is kept for this tab only. */
(function () {
  'use strict';
  var root = document.getElementById('admin'); if (!root) return;
  var STORE = 'sr_admin', IDLE_MS = 20 * 60000, key = '', via = '', me = '', kind = 'overview', items = [], next = null, counts = {}, hideHandled = true, turn = 0, idle = null, team = [], setup = {}, canDecrypt = true;
  var TABS = [['overview', 'Overview'], ['requests', 'Requests'], ['testimonies', 'Testimonies'], ['accounts', 'Accounts'], ['subscribers', 'Subscribers'], ['feedback', 'Feedback'], ['audit', 'Audit log']];
  var ABOUT = {
    overview: 'What needs your attention across the site, and what is switched on.',
    requests: 'People who asked the Edifying Room or the Clarity Desk for a conversation. Confidential: reply from a private device and share only with the receiving team.',
    testimonies: 'Nothing here is public. To publish one, check with the sender where needed, copy its entry into tools/src/testimonies.json and rebuild the site.',
    subscribers: 'Email addresses signed up through the site, and what each one asked to receive.',
    accounts: 'Everyone with an account. Change roles, approve counsellors, suspend or close accounts, and sign people out. Reflections and progress are private and never shown here.',
    audit: 'Who did what with accounts and requests, newest first. Content, passwords and messages are never recorded.',
    feedback: 'Ratings and comments left on the Clarity Desk. Conversations are never stored.'
  };
  var EMPTY = { requests: 'No requests yet.', testimonies: 'No testimonies yet.', subscribers: 'No subscribers yet.', feedback: 'No feedback yet.' };
  var SHOW_AS = { full: 'full name', first: 'first name only', anonymous: 'anonymous' };
  var TOPIC = { listen: 'Someone to listen', prayer: 'Prayer', decision: 'A decision', faith: 'Faith and doubt', relationships: 'Relationships', grief: 'Grief or loss', other: 'Something else' };
  var CHANNEL = { text: 'Email reply', voice: 'Call', appointment: 'Appointment' };
  var PATH_TITLES = {"decision": "A decision in front of me", "purpose": "I don’t know what my life is for", "season": "A season of waiting or change", "overwhelm": "My mind will not settle", "blind-spots": "I might be seeing this one-sidedly", "reactions": "Why do I react the way I do?", "costly-right": "Doing the right thing will cost me", "hurt": "Someone hurt me", "pressure": "Everyone around me thinks otherwise", "meaning": "Is any of this real or meaningful?", "time": "Life is passing too quickly", "unseen": "I struggle to believe in what I cannot see", "far-from-god": "God feels far away", "weary": "I am tired and running on empty", "calling": "What would God have me do?", "identity": "I don’t know who I am", "suffering": "Why is this happening to me?", "relationships": "A relationship is strained"};   // guided-path titles, filled in by the build
  var FLAG = { self: 'may be at risk of harming themselves', abuse: 'may be experiencing abuse or be unsafe', others: 'may be at risk of harming someone else' };

  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function btn(label, cls, fn) { var b = el('button', 'adm-b ' + (cls || 'adm-b-ghost'), label); b.type = 'button'; b.addEventListener('click', function () { fn(b); }); return b; }
  function chip(text, tone) { return el('span', 'adm-chip' + (tone ? ' is-' + tone : ''), text); }
  function brand(tag) {
    var b = el('div', 'adm-brand'), img = el('img'); img.src = 'assets/img/brand-mark.png'; img.alt = ''; img.width = 36; img.height = 36;
    b.appendChild(img); b.appendChild(el('span', 'adm-brand-name', 'Soul and Reason')); if (tag) b.appendChild(el('span', 'adm-tag', tag)); return b;
  }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function remember() { try { if (key) sessionStorage.setItem(STORE, key); else sessionStorage.removeItem(STORE); } catch (e) {} }
  function api(body) {
    return fetch('/api/admin', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: key ? { 'Content-Type': 'application/json', 'X-Clarity-Client': '1', 'X-Admin-Key': key } : { 'Content-Type': 'application/json', 'X-Clarity-Client': '1' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }).then(function (j) { j.httpStatus = r.status; return j; }); })
      .catch(function () { return { ok: false, httpStatus: 0, error: { message: 'Could not reach the site. Check your connection and try again.' } }; });
  }
  function why(j) { return (j.error && j.error.message) || 'Something went wrong. Please try again.'; }

  /* ---------- sign in ---------- */
  function lock(msg) {
    key = ''; via = ''; remember(); items = []; next = null; counts = {}; turn++; clearTimeout(idle); root.textContent = '';
    document.body.classList.remove('adm-in');
    var page = el('div', 'adm-login'), c = el('div', 'adm-login-card'); c.setAttribute('role', 'region'); c.setAttribute('aria-labelledby', 'admLoginH');
    c.appendChild(brand());
    var h = el('h1', 'adm-login-h', 'Sign in to Admin'); h.id = 'admLoginH'; c.appendChild(h);
    c.appendChild(el('p', 'adm-muted', 'For administrators of Soul and Reason. What is inside is private, so open it only on a device you trust.'));
    var errTop = el('p', 'adm-err', msg || ''); errTop.setAttribute('role', 'alert'); c.appendChild(errTop); msg = '';
    var acc = el('a', 'adm-b adm-b-primary adm-b-block', 'Sign in with your admin account'); acc.href = 'account.html?next=admin'; c.appendChild(acc);
    var kd = el('details', 'adm-keybox'); kd.appendChild(el('summary', '', 'Use the admin key instead')); c.appendChild(kd);
    var f = el('form', 'adm-form'); f.setAttribute('novalidate', '');
    var l = el('label', 'adm-label', 'Admin key'); l.setAttribute('for', 'admKey');
    var row = el('div', 'adm-pass'), i = el('input', 'adm-input'); i.id = 'admKey'; i.type = 'password'; i.autocomplete = 'current-password'; i.spellcheck = false;
    var eye = btn('Show', 'adm-b-text', function () { var show = i.type === 'password'; i.type = show ? 'text' : 'password'; eye.textContent = show ? 'Hide' : 'Show'; eye.setAttribute('aria-pressed', show ? 'true' : 'false'); i.focus(); });
    eye.setAttribute('aria-controls', 'admKey'); eye.setAttribute('aria-pressed', 'false'); eye.setAttribute('aria-label', 'Show the key');
    row.appendChild(i); row.appendChild(eye);
    var err = el('p', 'adm-err', msg || ''); err.setAttribute('role', 'alert');
    var go = el('button', 'adm-b adm-b-primary adm-b-block', 'Sign in'); go.type = 'submit';
    [l, row, err, go].forEach(function (x) { f.appendChild(x); });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var v = i.value.trim();
      if (!v) { err.textContent = 'Enter the admin key.'; i.focus(); return; }
      if (!/^[\x21-\x7e]+$/.test(v)) { err.textContent = 'That key is not right.'; return; }   // a header can only carry plain characters
      key = v; go.disabled = true; go.textContent = 'Signing in…'; err.textContent = '';
      api({ action: 'summary' }).then(function (j) { go.disabled = false; go.textContent = 'Sign in'; if (j.ok) { remember(); open(j); } else { key = ''; err.textContent = why(j); i.select(); } });
    });
    kd.appendChild(f);
    kd.appendChild(el('p', 'adm-fine', 'With the key, the admin locks itself after 20 minutes without activity, and when this tab is closed.'));
    page.appendChild(c);
    var back = el('a', 'adm-back', 'Back to the Soul and Reason site'); back.href = 'index.html'; page.appendChild(back);
    root.appendChild(page); acc.focus();
  }
  function stillIn(j) { if (j.httpStatus === 401) { lock(key ? 'Your key no longer works. Please enter it again.' : 'You are signed out. Please sign in again.'); return false; } return true; }
  function stayAwake() { if (!key) return; clearTimeout(idle); idle = setTimeout(function () { lock('Locked after 20 minutes without activity.'); }, IDLE_MS); }
  ['click', 'keydown', 'scroll'].forEach(function (n) { document.addEventListener(n, stayAwake, { passive: true }); });

  /* ---------- the dashboard ---------- */
  function open(summary) {
    counts = summary.counts || {}; team = summary.team || []; setup = summary.setup || {}; canDecrypt = summary.canDecrypt !== false; via = summary.via || (key ? 'key' : 'account'); me = summary.me || ''; root.textContent = '';
    document.body.classList.add('adm-in');
    var bar = el('header', 'adm-bar'); bar.appendChild(brand('Admin'));
    var acts = el('div', 'adm-bar-acts');
    var site = el('a', 'adm-b adm-b-ghost', 'View site'); site.href = 'index.html';
    acts.appendChild(site);
    acts.appendChild(btn('Refresh', 'adm-b-ghost', function () { refreshCounts(); load(true); }));
    if (via === 'account') {
      if (me) acts.appendChild(el('span', 'adm-me', me));
      var ac = el('a', 'adm-b adm-b-ghost', 'Account'); ac.href = 'account.html'; acts.appendChild(ac);
      acts.appendChild(btn('Sign out', 'adm-b-ghost', function () { fetch('/api/member', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Clarity-Client': '1' }, body: '{"action":"logout"}' }).catch(function () {}).then(function () { try { localStorage.removeItem('sr_acct_hint'); } catch (e) {} lock('You are signed out.'); }); }));
    } else acts.appendChild(btn('Lock', 'adm-b-ghost', function () { lock('Locked.'); }));
    bar.appendChild(acts); root.appendChild(bar);
    var grid = el('div', 'adm-layout');
    var nav = el('nav', 'adm-nav'); nav.id = 'admTabs'; nav.setAttribute('aria-label', 'Admin sections'); grid.appendChild(nav);
    var panel = el('div', 'adm-content'); panel.id = 'admPanel'; panel.setAttribute('role', 'region'); panel.setAttribute('aria-labelledby', 'admH'); grid.appendChild(panel);
    root.appendChild(grid);
    stayAwake(); tabs(); load(true);
  }
  function refreshCounts() { return api({ action: 'summary' }).then(function (j) { if (stillIn(j) && j.ok) { counts = j.counts; team = j.team || team; setup = j.setup || setup; tabs(); if (kind === 'overview') overview(); } }); }
  function tabs() {
    var nav = document.getElementById('admTabs'); if (!nav) return; var had = nav.contains(document.activeElement); nav.textContent = '';
    TABS.forEach(function (t) {
      var b = el('button', 'adm-nav-item' + (t[0] === kind ? ' is-on' : '')); b.type = 'button'; if (t[0] === kind) b.setAttribute('aria-current', 'page');
      b.appendChild(el('span', 'adm-nav-label', t[1]));
      var n = t[0] === 'overview' ? null : counts[t[0]], review = t[0] === 'requests' || t[0] === 'testimonies';
      if (n != null) {
        var c = el('span', 'adm-count' + (review && n > 0 ? ' is-due' : ''), String(n));
        c.setAttribute('aria-label', review ? n + ' to handle' : n + ' in total'); b.appendChild(c);
      }
      b.addEventListener('click', function () { kind = t[0]; tabs(); load(true); });
      nav.appendChild(b); if (had && t[0] === kind) b.focus();
    });
  }
  function load(fresh) {
    if (kind === 'accounts') return accountsView(fresh);
    if (kind === 'audit') return auditView(fresh);
    var mine = ++turn, asked = kind;
    if (asked === 'overview') { items = []; next = null; overview(); if (!canDecrypt) return Promise.resolve(); asked = 'requests'; }
    if (fresh && kind !== 'overview') { items = []; next = null; draw('Loading…'); }
    return api({ action: 'list', kind: asked, cursor: fresh ? 0 : next }).then(function (j) {
      if (mine !== turn || !stillIn(j)) return;                       // the person has moved to another section meanwhile
      if (kind === 'overview') { attention(j.ok ? j.items : null, j.ok ? '' : why(j)); return; }
      if (!j.ok) { draw(why(j), true); return; }
      items = items.concat(j.items); next = j.next; draw('');
    });
  }

  function draw(msg, failed) {
    var p = document.getElementById('admPanel'); if (!p) return; p.textContent = '';
    var label = TABS.filter(function (t) { return t[0] === kind; })[0][1];
    var head = el('div', 'adm-head'), h = el('h1', 'adm-h', label); h.id = 'admH'; head.appendChild(h);
    head.appendChild(el('p', 'adm-muted', ABOUT[kind])); p.appendChild(head);
    if (focusHead && !msg) { focusHead = false; h.tabIndex = -1; h.focus({ preventScroll: true }); }
    var review = kind === 'requests' || kind === 'testimonies', shown = review && hideHandled ? items.filter(function (x) { return !x.handled; }) : items;
    var tools = el('div', 'adm-toolbar');
    if (review) {
      var l = el('label', 'adm-switch'), c = el('input'); c.type = 'checkbox'; c.checked = !hideHandled;
      c.addEventListener('change', function () { hideHandled = !c.checked; draw(''); });
      l.appendChild(c); l.appendChild(document.createTextNode(' Show handled ones too')); tools.appendChild(l);
    }
    var s = el('p', 'adm-status', failed ? '' : msg || ''); s.setAttribute('role', 'status'); tools.appendChild(s); p.appendChild(tools);
    if (failed) { var n = el('p', 'adm-notice', msg); n.setAttribute('role', 'alert'); p.appendChild(n); }
    else if (!msg && !shown.length) { p.appendChild(el('div', 'adm-empty', items.length || next ? 'Everything loaded so far has been handled.' : EMPTY[kind])); }
    else if (shown.length) {
      if (review) { var list = el('div', 'adm-list'); shown.forEach(function (x) { list.appendChild(record(x)); }); p.appendChild(list); }
      else p.appendChild(table(shown));
    }
    if (next) p.appendChild(btn('Load more', 'adm-b-ghost adm-more', function (b) { b.disabled = true; load(false); }));
  }
  /* ---------- overview: the landing page ---------- */
  var focusHead = false;   // after a card or row on the overview is pressed, move focus to the section it opened
  function go(to) { kind = to; focusHead = true; tabs(); load(true); }
  function overview() {
    var p = document.getElementById('admPanel'); if (!p) return; p.textContent = '';
    var head = el('div', 'adm-head'), h = el('h1', 'adm-h', 'Overview'); h.id = 'admH'; head.appendChild(h);
    head.appendChild(el('p', 'adm-muted', new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '. ' + ABOUT.overview));
    p.appendChild(head);
    var stats = el('div', 'adm-stats');
    [['requests', 'Requests to handle', counts.requests, counts.requestsAll != null ? 'of ' + counts.requestsAll + ' received' : '', true],
     ['testimonies', 'Testimonies to review', counts.testimonies, counts.testimoniesAll != null ? 'of ' + counts.testimoniesAll + ' received' : '', true],
     ['subscribers', 'Subscribers', counts.subscribers, 'newsletter and readings', false],
     ['accounts', 'Accounts', counts.accounts, counts.applications ? counts.applications + ' asking to join the care team' : 'members, counsellors and admins', counts.applications > 0],
     ['feedback', 'Feedback', counts.feedback, 'ratings on the Clarity Desk', false]].forEach(function (x) {
      var due = x[4] && x[2] > 0, b = el('button', 'adm-stat' + (due ? ' is-due' : '')); b.type = 'button';
      b.appendChild(el('span', 'adm-stat-label', x[1])); b.appendChild(el('span', 'adm-stat-value', x[2] == null ? '–' : String(x[2])));
      if (x[3]) b.appendChild(el('span', 'adm-stat-sub', x[3]));
      b.addEventListener('click', function () { if (x[0] === 'accounts') acctFilter = counts.applications ? 'applications' : 'all'; go(x[0]); }); stats.appendChild(b);
    });
    p.appendChild(stats);
    var panels = el('div', 'adm-panels');
    var att = el('div', 'adm-panel'); att.id = 'admAttention';
    var ah = el('div', 'adm-panel-head'); ah.appendChild(el('h2', 'adm-panel-h', 'Needs attention'));
    ah.appendChild(btn('All requests', 'adm-b-text', function () { go('requests'); })); att.appendChild(ah);
    var body = el('div', 'adm-panel-body'); body.id = 'admAttentionBody';
    if (!canDecrypt) body.appendChild(el('p', 'adm-notice', 'Requests are encrypted and the site cannot read them yet. Set TEARING_ROOM_KEY in Vercel (Settings, Environment Variables), then redeploy.'));
    else body.appendChild(el('p', 'adm-status', 'Loading…'));
    att.appendChild(body); panels.appendChild(att);
    var su = el('div', 'adm-panel'); var sh = el('div', 'adm-panel-head'); sh.appendChild(el('h2', 'adm-panel-h', 'Setup')); su.appendChild(sh);
    var ul = el('ul', 'adm-setup');
    [[setup.intake, 'Online requests', setup.intake ? 'Open' : 'Switched off', 'TEARING_ROOM_OPEN=1', 'warn'],
     [setup.key, 'Encryption key', setup.key ? 'Set' : 'Missing', 'TEARING_ROOM_KEY', 'warn'],
     [setup.team > 0, 'Team for assigning', setup.team > 0 ? setup.team + (setup.team === 1 ? ' person' : ' people') : 'Nobody yet', 'COUNSELLORS (or approve counsellor accounts)', 'warn'],
     [setup.mail, 'Account emails', setup.mail ? 'On' : 'Off: nobody can sign up', 'RESEND_API_KEY and MAIL_FROM', 'warn'],
     [setup.owners > 0, 'Owner accounts', setup.owners > 0 ? setup.owners + ' listed' : 'None', 'OWNER_EMAILS', 'warn'],
     [setup.ai, 'AI thinking partner', setup.ai ? 'On' : 'Off (optional)', 'ANTHROPIC_API_KEY', 'off']].forEach(function (x) {
      var li = el('li', 'adm-setup-item'), dot = el('span', 'adm-dot ' + (x[0] ? 'is-ok' : 'is-' + x[4])); dot.setAttribute('aria-hidden', 'true');
      var t = el('div'); t.appendChild(el('span', 'adm-setup-name', x[1]));
      if (!x[0]) t.appendChild(el('span', 'adm-setup-how', 'Set ' + x[3] + ' in Vercel, then redeploy.'));
      li.appendChild(dot); li.appendChild(t); li.appendChild(el('span', 'adm-setup-state' + (x[0] ? ' is-ok' : ''), x[2])); ul.appendChild(li);
    });
    su.appendChild(ul); panels.appendChild(su);
    p.appendChild(panels);
  }
  // The newest requests that still need handling, flagged ones first.
  function attention(list, error) {
    var body = document.getElementById('admAttentionBody'); if (!body) return; body.textContent = '';
    if (error) { body.appendChild(el('p', 'adm-notice', error)); return; }
    var open = (list || []).filter(function (x) { return !x.handled; });
    open.sort(function (a, b) { return (b.flag ? 1 : 0) - (a.flag ? 1 : 0); });
    if (!open.length) { body.appendChild(el('p', 'adm-empty adm-empty-sm', 'Nothing waiting. Every request has been handled.')); return; }
    var ul = el('ul', 'adm-feed');
    open.slice(0, 5).forEach(function (x) {
      var li = el('li'), b = el('button', 'adm-feed-item' + (x.flag ? ' is-flagged' : '')); b.type = 'button';
      var top = el('span', 'adm-feed-top'); top.appendChild(el('strong', '', x.unreadable ? 'Could not be read' : x.name || 'No name given')); top.appendChild(el('span', 'adm-meta', when(x.at))); b.appendChild(top);
      if (x.text) b.appendChild(el('span', 'adm-feed-text', x.text.length > 110 ? x.text.slice(0, 110) + '…' : x.text));
      var chips = el('span', 'adm-chips');
      if (x.flag) chips.appendChild(chip('Safety flag', 'risk'));
      if (x.channel) chips.appendChild(chip(CHANNEL[x.channel] || x.channel));
      chips.appendChild(x.assigned ? chip('Assigned: ' + x.assigned.name, 'info') : chip('Not assigned', 'due'));
      b.appendChild(chips);
      b.addEventListener('click', function () { go('requests'); });
      li.appendChild(b); ul.appendChild(li);
    });
    body.appendChild(ul);
    if (open.length > 5) body.appendChild(el('p', 'adm-meta', 'And ' + (open.length - 5) + ' more in Requests.'));
  }

  function facts(pairs) {
    var d = el('dl', 'adm-facts');
    pairs.forEach(function (x) { if (!x[1]) return; var w = el('div'); w.appendChild(el('dt', '', x[0])); w.appendChild(el('dd', '', x[1])); d.appendChild(w); });
    return d;
  }
  function record(x) {
    var c = el('article', 'adm-card' + (x.handled ? ' is-done' : '') + (x.flag && !x.handled ? ' is-flagged' : '')), h = el('header', 'adm-card-head');
    var who = el('div'); who.appendChild(el('h2', 'adm-name', x.unreadable ? 'Could not be read' : x.name || 'No name given'));
    who.appendChild(el('p', 'adm-meta', x.ref + ' · ' + when(x.at))); h.appendChild(who);
    var chips = el('div', 'adm-chips');
    chips.appendChild(x.handled ? chip('Handled', 'ok') : chip('To handle', 'due'));
    if (x.flag) chips.appendChild(chip('Safety flag', 'risk'));
    if (kind === 'requests' && !x.unreadable) {
      if (x.channel) chips.appendChild(chip(CHANNEL[x.channel] || x.channel));
      if (x.source === 'desk') chips.appendChild(chip('Clarity Desk'));
      if (x.assigned) chips.appendChild(chip('Assigned: ' + x.assigned.name, x.assigned.onTeam ? 'info' : 'due'));
    }
    h.appendChild(chips); c.appendChild(h);
    if (x.unreadable) c.appendChild(el('p', 'adm-muted', 'This was encrypted with a different TEARING_ROOM_KEY from the one the site uses now.'));
    else {
      if (x.flag) { var fl = el('p', 'adm-flag'); fl.appendChild(el('strong', '', 'Read this first. ')); fl.appendChild(document.createTextNode('The message suggests this person ' + (FLAG[x.flag] || 'may be at risk') + '. Reply promptly and point them to emergency help where needed.')); c.appendChild(fl); }
      c.appendChild(el('p', 'adm-text', x.text || '(no message written)'));
      c.appendChild(facts(kind === 'requests'
        ? [['About', TOPIC[x.category]], ['Came from', x.source === 'desk' ? 'Clarity Desk' + (x.path ? ' (guided path: ' + (PATH_TITLES[x.path] || x.path) + ')' : '') : 'Edifying Room'], ['Reply to', x.email], ['Spoken to us before', x.previous], ['Good times', x.times], ['Access needs', x.access]]
        : [['Show name as', SHOW_AS[x.showAs]], ['Country', x.country], ['About', x.issue], ['Private email, never publish', x.email]]));
    }
    if (x.handled) c.appendChild(el('p', 'adm-meta', 'Handled ' + when(x.handled)));
    var note = el('p', 'adm-status'); note.setAttribute('role', 'status');
    if (kind === 'requests' && !x.unreadable) c.appendChild(assigner(x, note));
    var a = el('footer', 'adm-acts');
    a.appendChild(btn(x.handled ? 'Mark as not handled' : 'Mark as handled', x.handled ? 'adm-b-ghost' : 'adm-b-primary', function (b) {
      b.disabled = true;
      api({ action: 'handled', kind: kind, ref: x.ref, on: !x.handled }).then(function (j) {
        if (!stillIn(j)) return; if (!j.ok) { b.disabled = false; note.textContent = why(j); return; }
        x.handled = j.handled; draw(''); refreshCounts();
      });
    }));
    if (x.publish) a.appendChild(btn('Copy entry to publish', 'adm-b-ghost', function () {
      var t = JSON.stringify(x.publish, null, 2);
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { note.textContent = 'Copied. Paste it into tools/src/testimonies.json, then rebuild.'; }, function () { note.textContent = ''; var pre = el('pre', 'adm-text', t); note.appendChild(pre); });
    }));
    var sp = el('span', 'adm-spacer'); a.appendChild(sp);
    a.appendChild(remover(x.ref, 'Delete', note)); c.appendChild(a); c.appendChild(note);
    return c;
  }
  // Who on the verified team (COUNSELLORS) is looking after this request. The person is not emailed: tell them yourself.
  function assigner(x, note) {
    var w = el('div', 'adm-assign'), id = 'adm-as-' + x.ref;
    if (x.assigned) w.appendChild(el('p', 'adm-who', 'Assigned to ' + x.assigned.name + ' on ' + when(x.assigned.at) + (x.assigned.onTeam ? '' : ' (no longer on the team list)')));
    if (!team.length) { w.appendChild(el('p', 'adm-meta', 'To assign requests, add your team to COUNSELLORS as Name:email, separated by commas, and redeploy.')); return w; }
    var l = el('label', 'adm-label', x.assigned ? 'Reassign to' : 'Assign to'); l.htmlFor = id;
    var s = el('select', 'adm-input adm-sel'); s.id = id;
    var none = el('option', '', 'Nobody yet'); none.value = ''; s.appendChild(none);
    team.forEach(function (t) { var o = el('option', '', t.name); o.value = t.email; if (x.assigned && x.assigned.email === t.email) o.selected = true; s.appendChild(o); });
    var go = btn('Save', 'adm-b-ghost', function (b) {
      b.disabled = true; note.textContent = '';
      api({ action: 'assign', kind: 'requests', ref: x.ref, to: s.value }).then(function (j) {
        if (!stillIn(j)) return; b.disabled = false; if (!j.ok) { note.textContent = why(j); return; }
        x.assigned = j.assigned; draw('');
        var st = document.querySelector('#admPanel .adm-toolbar [role=status]'); if (st) st.textContent = j.assigned ? 'Assigned ' + x.ref + ' to ' + j.assigned.name + '. Let them know.' : 'Unassigned ' + x.ref + '.';
      });
    });
    var row = el('div', 'adm-assign-row'); [l, s, go].forEach(function (n) { row.appendChild(n); }); w.appendChild(row);
    return w;
  }
  // Deleting takes a second, deliberate press: there is no undo.
  function remover(ref, label, note) {
    var w = el('span', 'adm-del'), id = kind;
    function ask() {
      w.textContent = ''; var yes = btn('Delete for good', 'adm-b-danger', function (b) {
        b.disabled = true;
        api({ action: 'delete', kind: id, ref: ref }).then(function (j) {
          if (!stillIn(j)) return; if (!j.ok) { idleState(); note.textContent = why(j); return; }
          if (kind !== id) return;
          items = items.filter(function (y) { return (y.ref || y.email) !== ref; }); if (/^\d+$/.test(String(next)) && id !== 'subscribers') next = Math.max(0, next - 1);
          draw(''); refreshCounts();
        });
      });
      w.appendChild(yes); w.appendChild(btn('Keep', 'adm-b-ghost', idleState)); yes.focus();
    }
    function idleState() { w.textContent = ''; w.appendChild(btn(label, 'adm-b-subtle', ask)); }
    idleState(); return w;
  }
  // Subscribers and feedback: a plain table (it stacks into labelled rows on a phone).
  function table(rows) {
    var cols = kind === 'feedback' ? ['Rating', 'Comment', 'Topic', 'Date'] : kind === 'subscribers' ? ['Email', 'Receives', 'Joined', ''] : ['Email', 'Joined'];
    var wrap = el('div', 'adm-table-wrap'), t = el('table', 'adm-table'), th = el('thead'), tr = el('tr');
    cols.forEach(function (c) { var h = el('th', '', c); h.scope = 'col'; if (!c) h.appendChild(el('span', 'adm-sr', 'Actions')); tr.appendChild(h); });
    th.appendChild(tr); t.appendChild(th);
    var tb = el('tbody');
    rows.forEach(function (x) {
      var r = el('tr');
      function cell(label, content, cls) { var d = el('td', cls || ''); d.setAttribute('data-label', label); if (typeof content === 'string') d.textContent = content; else if (content) d.appendChild(content); r.appendChild(d); return d; }
      if (kind === 'feedback') {
        cell('Rating', x.rating === 'up' ? chip('Helpful', 'ok') : chip('Not helpful', 'risk'));
        cell('Comment', x.text || '(no comment)', 'adm-td-wide');
        cell('Topic', [x.topic, x.hadPlan ? 'had a plan' : ''].filter(Boolean).join(' · '));
        cell('Date', when(x.at));
      } else {
        cell('Email', x.email, 'adm-td-strong');
        if (kind === 'subscribers') cell('Receives', (x.lists || []).join(', '));
        cell('Joined', when(x.at));
        if (kind === 'subscribers') { var note = el('span', 'adm-status'); note.setAttribute('role', 'status'); var d = cell('', remover(x.email, 'Remove', note), 'adm-td-act'); d.appendChild(note); }
      }
      tb.appendChild(r);
    });
    t.appendChild(tb); wrap.appendChild(t); return wrap;
  }

  /* ---------- accounts: roles, status, sessions, counsellor applications ---------- */
  var ROLE = { member: 'Member', counsellor: 'Counsellor', admin: 'Administrator' };
  var STATUS = { pending: 'Email not confirmed', active: 'Active', suspended: 'Suspended', disabled: 'Closed' };
  var acctFilter = 'all', acctQuery = '';
  function accountsView(fresh) {
    var mine = ++turn;
    if (fresh) { items = []; next = null; }
    var p = document.getElementById('admPanel'); if (!p) return Promise.resolve();
    if (fresh) {
      p.textContent = '';
      var head = el('div', 'adm-head'), h = el('h1', 'adm-h', 'Accounts'); h.id = 'admH'; head.appendChild(h);
      head.appendChild(el('p', 'adm-muted', ABOUT.accounts)); p.appendChild(head);
      if (focusHead) { focusHead = false; h.tabIndex = -1; h.focus({ preventScroll: true }); }
      var tools = el('form', 'adm-toolbar adm-acct-tools'); tools.setAttribute('role', 'search');
      var fl = el('label', 'adm-label', 'Show'); fl.setAttribute('for', 'admAcctFilter');
      var fs = el('select', 'adm-input'); fs.id = 'admAcctFilter';
      [['all', 'Everyone, newest first'], ['applications', 'Asking to join the care team'], ['staff', 'Care team and admins'], ['pending', 'Email not confirmed'], ['suspended', 'Suspended or closed']].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; if (o[0] === acctFilter) op.selected = true; fs.appendChild(op); });
      fs.addEventListener('change', function () { acctFilter = fs.value; acctQuery = ''; accountsView(true); });
      var ql = el('label', 'adm-label', 'Find by username or email'); ql.setAttribute('for', 'admAcctQ');
      var qi = el('input', 'adm-input'); qi.id = 'admAcctQ'; qi.type = 'search'; qi.value = acctQuery; qi.autocomplete = 'off'; qi.spellcheck = false;
      var qb = el('button', 'adm-b adm-b-ghost', 'Find'); qb.type = 'submit';
      tools.addEventListener('submit', function (e) { e.preventDefault(); acctQuery = qi.value.trim(); accountsView(true); });
      [fl, fs, ql, qi, qb].forEach(function (x) { tools.appendChild(x); }); p.appendChild(tools);
      var st = el('p', 'adm-status', 'Loading…'); st.id = 'admAcctSt'; st.setAttribute('role', 'status'); p.appendChild(st);
      var list = el('div', 'adm-list'); list.id = 'admAcctList'; p.appendChild(list);
    }
    return api({ action: 'accounts', filter: acctFilter, q: acctQuery, offset: fresh ? 0 : next }).then(function (j) {
      if (mine !== turn || !stillIn(j)) return;
      var st = document.getElementById('admAcctSt'), list = document.getElementById('admAcctList'); if (!list) return;
      var more = document.getElementById('admAcctMore'); if (more) more.remove();
      if (!j.ok) { st.textContent = why(j); return; }
      items = items.concat(j.items); next = j.next;
      st.textContent = items.length ? '' : acctQuery ? 'No account has that username or email.' : 'Nobody here.';
      j.items.forEach(function (u) { list.appendChild(accountCard(u)); });
      if (next != null) { var b = btn('Load more', 'adm-b-ghost adm-more', function (bb) { bb.disabled = true; accountsView(false); }); b.id = 'admAcctMore'; list.parentNode.appendChild(b); }
    });
  }
  function accountCard(u) {
    var card = el('article', 'adm-card adm-acct'); card.setAttribute('aria-label', u.name + ', @' + u.username);
    var top = el('header', 'adm-card-head');
    var t = el('div'); t.appendChild(el('h2', 'adm-name', u.name)); t.appendChild(el('p', 'adm-meta', '@' + u.username + ' · ' + u.email)); top.appendChild(t);
    var chips = el('div', 'adm-chips');
    chips.appendChild(chip(ROLE[u.role] || u.role, u.role === 'admin' ? 'due' : u.role === 'counsellor' ? 'ok' : ''));
    chips.appendChild(chip(STATUS[u.status] || u.status, u.status === 'active' ? '' : u.status === 'pending' ? 'due' : 'risk'));
    if (u.application) chips.appendChild(chip('Asked to join the team', 'info'));
    top.appendChild(chips); card.appendChild(top);
    card.appendChild(facts([['Joined', when(u.created)], ['Last sign-in', u.lastLogin ? when(u.lastLogin.at) + ' · ' + u.lastLogin.dev : 'Never'], ['Signed-in devices', String(u.sessions == null ? '–' : u.sessions)],
      ['WhatsApp', u.whatsapp], ['Role comes from', u.grantedBy ? u.grantedBy + ' (an environment variable)' : ''], ['Title', u.title], ['Availability', u.avail]]));
    if (u.application) { card.appendChild(el('p', 'adm-label', 'What they wrote')); card.appendChild(el('p', 'adm-text', u.application.note)); }
    var note = el('p', 'adm-status'); note.setAttribute('role', 'status');
    var acts = el('footer', 'adm-acts');
    function act(body, doneMsg, b) {
      if (b) b.disabled = true; note.textContent = 'Saving…';
      return api(Object.assign({ id: u.id }, body)).then(function (j) {
        if (!stillIn(j)) return; if (b) b.disabled = false;
        if (!j.ok) { note.textContent = why(j); return; }
        var fresh = accountCard(j.item || u); card.replaceWith(fresh); var n = fresh.querySelector('.adm-status'); if (n) n.textContent = doneMsg; refreshCounts();
      });
    }
    if (u.application && u.role === 'member') {
      acts.appendChild(btn('Approve as counsellor', 'adm-b-primary', function (b) { act({ action: 'account_role', role: 'counsellor' }, 'Approved. They can open the counsellor desk now.', b); }));
      acts.appendChild(btn('Decline', 'adm-b-ghost', function (b) { act({ action: 'account_decline' }, 'Declined. Their account stays a member account.', b); }));
    }
    if (u.status !== 'pending') {
      var rl = el('label', 'adm-label', 'Role'); var rid = 'admRole' + u.id; rl.setAttribute('for', rid);
      var rs = el('select', 'adm-input adm-sel'); rs.id = rid;
      ['member', 'counsellor', 'admin'].forEach(function (r) { var o = el('option', '', ROLE[r]); o.value = r; if (r === u.storedRole) o.selected = true; rs.appendChild(o); });
      var rb = btn('Save role', 'adm-b-ghost', function (b) {
        if (rs.value === 'admin' && !window.confirm('Make ' + u.name + ' an administrator? They will be able to read requests and manage every account.')) return;
        act({ action: 'account_role', role: rs.value }, 'Role saved.', b);
      });
      var rr = el('div', 'adm-assign-row'); [rl, rs, rb].forEach(function (n) { rr.appendChild(n); }); acts.appendChild(rr);
    }
    if (u.status === 'active') {
      acts.appendChild(btn('Suspend', 'adm-b-ghost', function (b) { if (window.confirm('Suspend ' + u.name + '? They are signed out everywhere and cannot sign in until you reactivate them.')) act({ action: 'account_status', status: 'suspended' }, 'Suspended and signed out everywhere.', b); }));
      acts.appendChild(btn('Sign out all devices', 'adm-b-ghost', function (b) { act({ action: 'account_revoke' }, 'Signed out everywhere.', b); }));
    }
    if (u.status === 'suspended' || u.status === 'disabled') acts.appendChild(btn('Reactivate', 'adm-b-primary', function (b) { act({ action: 'account_status', status: 'active' }, 'Reactivated.', b); }));
    if (u.status !== 'disabled') acts.appendChild(btn('Close account', 'adm-b-subtle', function (b) { if (window.confirm('Close ' + u.name + '\u2019s account? They are signed out and cannot sign in. Their data is kept, and you can reactivate the account later.')) act({ action: 'account_status', status: 'disabled' }, 'Account closed.', b); }));
    card.appendChild(acts); card.appendChild(note);
    return card;
  }
  var AUDIT = { register: 'created an account', verify_email: 'confirmed their email', password_reset: 'reset their password', password_change: 'changed their password', email_change: 'changed their email',
    sign_out_everywhere: 'signed out everywhere', sign_out_others: 'signed out other devices', account_delete: 'deleted their account', counsellor_apply: 'asked to join the care team',
    role: 'changed the role of', status: 'changed the status of', revoke_sessions: 'signed out every device of', application_declined: 'declined the application of',
    marked_handled: 'marked as handled', marked_open: 'marked as not handled', assigned: 'assigned', unassigned: 'unassigned', deleted: 'deleted', subscriber_removed: 'removed a subscriber', request_handled: 'answered' };
  function auditView(fresh) {
    var mine = ++turn; if (fresh) { items = []; next = null; }
    return api({ action: 'audit', offset: fresh ? 0 : next }).then(function (j) {
      if (mine !== turn || !stillIn(j)) return;
      var p = document.getElementById('admPanel'); if (!p) return; p.textContent = '';
      var head = el('div', 'adm-head'), h = el('h1', 'adm-h', 'Audit log'); h.id = 'admH'; head.appendChild(h);
      head.appendChild(el('p', 'adm-muted', ABOUT.audit)); p.appendChild(head);
      if (focusHead) { focusHead = false; h.tabIndex = -1; h.focus({ preventScroll: true }); }
      if (!j.ok) { p.appendChild(el('p', 'adm-notice', why(j))); return; }
      items = items.concat(j.items); next = j.next;
      if (!items.length) { p.appendChild(el('div', 'adm-empty', 'Nothing recorded yet.')); return; }
      var wrap = el('div', 'adm-table-wrap'), t = el('table', 'adm-table'), th = el('thead'), hr = el('tr');
      ['When', 'Who', 'What', 'Detail'].forEach(function (x) { hr.appendChild(el('th', '', x)); }); th.appendChild(hr); t.appendChild(th);
      var tb = el('tbody');
      items.forEach(function (e) {
        var r = el('tr'); function cell(l, v) { var d = el('td', '', v); d.setAttribute('data-label', l); r.appendChild(d); }
        cell('When', when(e.at)); cell('Who', e.by); cell('What', (AUDIT[e.act] || e.act) + (e.target && e.target !== e.by ? ' ' + e.target : '')); cell('Detail', e.detail || ''); tb.appendChild(r);
      });
      t.appendChild(tb); wrap.appendChild(t); p.appendChild(wrap);
      if (next != null) p.appendChild(btn('Load more', 'adm-b-ghost adm-more', function (b) { b.disabled = true; auditView(false); }));
    });
  }

  try { key = sessionStorage.getItem(STORE) || ''; } catch (e) {}
  // An admin account needs no key: the session cookie is checked by the server on every request.
  if (!key && !/(?:^|;\s*)sr_in=1/.test(document.cookie)) lock('');
  else { root.textContent = 'Opening the admin\u2026'; api({ action: 'summary' }).then(function (j) { if (j.ok) open(j); else { var acctNote = !key && j.httpStatus === 401 ? 'Your account is signed in, but it is not an administrator account.' : ''; key = ''; lock(j.httpStatus === 401 ? acctNote : why(j)); } }); }
})();
