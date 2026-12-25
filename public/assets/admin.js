/* Owner's admin. Shows private content: text only, never innerHTML. Signed in with an admin account (HttpOnly session cookie), or with the
   break-glass admin key, which is kept for this tab only. */
(function () {
  'use strict';
  var root = document.getElementById('admin'); if (!root) return;
  var STORE = 'sr_admin', IDLE_MS = 20 * 60000, key = '', via = '', me = '', kind = 'overview', items = [], next = null, counts = {}, hideHandled = true, turn = 0, idle = null, team = [], setup = {}, canDecrypt = true;
  var TABS = [['overview', 'Overview'], ['requests', 'Requests'], ['testimonies', 'Testimonies'], ['accounts', 'Accounts'], ['subscribers', 'Subscribers'], ['send', 'Send email'], ['feedback', 'Feedback'], ['treasury', 'Treasury'], ['campaigns', 'Campaigns'], ['audit', 'Audit log']];
  var ABOUT = {
    overview: 'What needs your attention across the site, and what is switched on.',
    requests: 'People who asked the Edifying Room or the Clarity Desk for a conversation. Confidential: reply from a private device and share only with the receiving team.',
    testimonies: 'Nothing here is public. To publish one, check with the sender where needed, copy its entry into tools/src/testimonies.json and rebuild the site.',
    subscribers: 'Email addresses signed up through the site, and what each one asked to receive.',
    send: 'Write a message and send it to everyone who chose news or the letter. People who only get The Word are not included, unless you tick the box for the Christmas greeting.',
    accounts: 'Everyone with an account. Change roles, approve counsellors, suspend or close accounts, and sign people out. Reflections and progress are private and never shown here.',
    audit: 'Who did what with accounts and requests, newest first. Content, passwords and messages are never recorded.',
    feedback: 'Ratings and comments left on the Clarity Desk. Conversations are never stored.',
    campaigns: 'Dated announcements and their emails. The Happy New Year 2027 greeting appears on the site and goes out by email on its own at the start, to everyone on The Letter list; this shows how it is going.',
    treasury: 'Contributions and sponsorships in cryptocurrency. Every amount here is what the public blockchain shows; nothing is counted until it is confirmed there. This page never holds keys and never moves money.'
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
    var bk = el('a', 'adm-b adm-b-ghost', 'Books'); bk.href = 'admin-books.html'; acts.appendChild(bk);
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
    var hk = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === hk; })) kind = hk;
    stayAwake(); tabs(); load(true);
  }
  // A new encryption key, made on this device and sent nowhere. The owner copies it into the host's settings.
  function keyMaker() {
    var box = el('div'), b = el('button', 'adm-b adm-b-ghost', 'Make a key'); b.type = 'button';
    b.addEventListener('click', function () {
      var a = new Uint8Array(32); crypto.getRandomValues(a);
      var i = el('input', 'adm-input'); i.readOnly = true; i.setAttribute('aria-label', 'New encryption key');
      i.value = [].map.call(a, function (n) { return (n < 16 ? '0' : '') + n.toString(16); }).join('');
      box.textContent = ''; box.appendChild(i); box.appendChild(el('span', 'adm-setup-how', 'Copy it into Netlify as TEARING_ROOM_KEY and keep a private copy. Without it, stored requests cannot be read. Do not share it.'));
      i.focus(); i.select();
    });
    box.appendChild(b); return box;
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
      b.addEventListener('click', function () { kind = t[0]; try { history.replaceState(null, '', '#' + t[0]); } catch (e) {} tabs(); load(true); });
      nav.appendChild(b); if (had && t[0] === kind) b.focus();
    });
  }
  function load(fresh) {
    if (kind === 'accounts') return accountsView(fresh);
    if (kind === 'audit') return auditView(fresh);
    if (kind === 'treasury') { if (fresh) TV.sum = null; return treasuryView(); }
    if (kind === 'campaigns') return campaignsView();
    if (kind === 'send') return sendView();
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
    if (!canDecrypt) body.appendChild(el('p', 'adm-notice', 'Requests are encrypted and the site cannot read them yet. Set TEARING_ROOM_KEY in Netlify (Site configuration, Environment variables), then redeploy.'));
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
      if (!x[0]) t.appendChild(el('span', 'adm-setup-how', 'Set ' + x[3] + ' in Netlify, then redeploy.'));
      li.appendChild(dot); li.appendChild(t); li.appendChild(el('span', 'adm-setup-state' + (x[0] ? ' is-ok' : ''), x[2])); ul.appendChild(li);
      if (x[3] === 'TEARING_ROOM_KEY' && !x[0]) t.appendChild(keyMaker());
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
  var AUDIT = { mail_test_sent: 'sent a test of a news email', mail_sent: 'sent a news email', campaign_test_sent: 'sent a campaign test email', campaign_send_resumed: 'sent the campaign email to those waiting', register: 'created an account', verify_email: 'confirmed their email', password_reset: 'reset their password', password_change: 'changed their password', email_change: 'changed their email',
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

  /* ---------- send email: write to the news list (lib/broadcast.js) ---------- */
  var DRAFT_KEY = 'sr-admin-draft', draft = {};
  try { draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY)) || {}; } catch (e) {}
  function keepDraft() { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch (e) {} }
  function newId() { var a = new Uint8Array(12); window.crypto.getRandomValues(a); return [].map.call(a, function (n) { return (n < 16 ? '0' : '') + n.toString(16); }).join(''); }
  function sendView(note) {
    var p = document.getElementById('admPanel'); if (!p) return; var mine = ++turn;
    p.textContent = '';
    var head = el('div', 'adm-head'), h = el('h1', 'adm-h', 'Send email'); h.id = 'admH'; head.appendChild(h);
    head.appendChild(el('p', 'adm-muted', ABOUT.send)); p.appendChild(head);
    if (focusHead) { focusHead = false; h.tabIndex = -1; h.focus({ preventScroll: true }); }
    var body = el('div', 'adm-tbody'); p.appendChild(body); body.appendChild(el('p', 'adm-status', 'Loading…'));
    return api({ action: 'mail_summary' }).then(function (j) {
      if (mine !== turn || !stillIn(j)) return; body.textContent = '';
      if (!j.ok) { body.appendChild(el('p', 'adm-err', why(j))); return; }
      var n = j.audience, people = n + (n === 1 ? ' person' : ' people');
      if (j.setup.length) body.appendChild(el('p', 'adm-err', 'Nothing can be sent yet. Set these in Netlify, then redeploy: ' + j.setup.join(', ') + '.'));
      var card = el('div', 'adm-panel'), ch = el('div', 'adm-panel-head'); ch.appendChild(el('h2', 'adm-panel-h', 'Write to ' + people)); card.appendChild(ch);
      var box = el('div', 'adm-panel-body'); card.appendChild(box);
      var f = { subject: tInput('text', { maxlength: 150 }), message: tInput('textarea', { maxlength: 4000, rows: 10 }),
        linkLabel: tInput('text', { maxlength: 40, placeholder: 'Read it now' }), linkUrl: tInput('url', { maxlength: 500, placeholder: 'https://…' }) };
      f.subject.spellcheck = f.message.spellcheck = f.linkLabel.spellcheck = true;
      Object.keys(f).forEach(function (k) { f[k].value = draft[k] || ''; f[k].addEventListener('input', function () { draft[k] = f[k].value; delete draft.id; keepDraft(); }); });
      box.appendChild(tField('Subject', f.subject, 'mlSubject'));
      box.appendChild(tField('Message', f.message, 'mlMessage', 'Plain words. Leave a blank line between paragraphs. Links starting with https:// become clickable. The unsubscribe links are added for you.'));
      box.appendChild(tField('Button words (optional)', f.linkLabel, 'mlLabel'));
      box.appendChild(tField('Button link (optional)', f.linkUrl, 'mlUrl'));
      var tick = function (key, label) {
        var l = el('label', 'adm-fine'), c = tInput('checkbox'); c.className = ''; c.checked = !!draft[key]; l.appendChild(c); l.appendChild(document.createTextNode(' ' + label));
        c.addEventListener('change', function () { draft[key] = c.checked ? (key === 'picture' ? 'christmas' : '1') : ''; delete draft.id; keepDraft(); count(); });
        var row = el('div', 'adm-tfield'); row.appendChild(l); box.appendChild(row); return c;
      };
      var count = function () {
        var t = draft.everyone ? j.everyone : j.audience; n = t; people = t + (t === 1 ? ' person' : ' people');
        if (go) { go.textContent = '2. Send to ' + people; go.disabled = !t || !!j.setup.length; ch.firstChild.textContent = 'Write to ' + people; }
      };
      var go;
      if (Date.now() < Date.parse('2026-12-31T18:00:00+01:00')) {
        tick('picture', 'Put the Christmas picture at the top of the email');
        tick('everyone', 'Also send to people who only asked for The Word (' + j.everyone + ' in all)');
        box.insertBefore(btn('Fill in the Christmas greeting', 'adm-b-ghost', function () {
          var site = 'https://www.soulandreason.org';
          draft = { subject: 'Merry Christmas from Soul and Reason',
            message: 'Dear friend,\n\nMerry Christmas.\n\n“Christmas is not merely the celebration of a birth; it is the revelation of divine love, the intersection of eternity and time, and the profound declaration that humanity was worth heaven’s pursuit.”\n\nMay you know this season that you are loved and worth pursuing. We wish you and your household joy and peace.\n\nSoul and Reason',
            linkLabel: 'Visit Soul and Reason', linkUrl: site + '/#christmas', picture: 'christmas', everyone: '1' };
          keepDraft(); sendView();
        }), box.firstChild);
      }
      var words = function (action, extra) { var b = { action: action, picture: draft.picture || '', everyone: draft.everyone || '' }; Object.keys(f).forEach(function (k) { b[k] = f[k].value; }); for (var k in extra) b[k] = extra[k]; return b; };
      var to = tInput('email', { autocomplete: 'email', placeholder: 'you@example.com' });
      box.appendChild(tField('1. Send yourself a test first', to, 'mlTo'));
      var test = btn('Send test', 'adm-b-ghost', function (b) {
        b.disabled = true; tSay(say, 'Sending a test…');
        api(words('mail_test', { to: to.value })).then(function (r) { if (!stillIn(r)) return; b.disabled = false; tSay(say, r.ok ? 'Test sent to ' + to.value.trim() + '. Read it before you send to everyone.' : why(r), !r.ok); });
      });
      go = btn('2. Send to ' + people, 'adm-b-primary', function (b) {
        if (!f.subject.value.trim() || !f.message.value.trim()) { tSay(say, 'Write a subject and a message first.', true); return; }
        if (!window.confirm('Send “' + f.subject.value.trim() + '” to ' + people + ' now? A sent email cannot be taken back.')) return;
        if (!draft.id) { draft.id = newId(); keepDraft(); }
        b.disabled = test.disabled = true; carry(words('mail_send', { id: draft.id }), say, function () { b.disabled = test.disabled = false; });
      });
      count(); test.disabled = !!j.setup.length;
      box.appendChild(test); box.appendChild(document.createTextNode(' ')); box.appendChild(go);
      var say = tReply(box); if (note) tSay(say, note.text, note.bad);
      body.appendChild(card);
      if (j.history.length) {
        var past = el('div', 'adm-panel'), ph = el('div', 'adm-panel-head'); ph.appendChild(el('h2', 'adm-panel-h', 'Sent before')); past.appendChild(ph);
        var list = el('div', 'adm-panel-body'); past.appendChild(list);
        j.history.forEach(function (x) {
          var row = el('div', 'adm-tfield'); row.appendChild(el('strong', '', x.subject));
          row.appendChild(el('p', 'adm-fine', when(x.at) + ' · sent to ' + x.sent + (x.remaining ? ' · ' + x.remaining + ' still waiting' : '') + (x.refused ? ' · ' + x.refused + ' refused' : '') + (x.problem ? ' · last problem: ' + x.problem : '')));
          if (x.status !== 'sent') row.appendChild(btn('Continue sending', 'adm-b-ghost', function (b) { b.disabled = true; carry({ action: 'mail_continue', id: x.id }, say, function () { b.disabled = false; }); }));
          list.appendChild(row);
        });
        body.appendChild(past);
      }
    });
  }
  // The server sends for a few seconds at a time; keep asking until everyone has it or something stops it.
  function carry(body, say, release) {
    tSay(say, 'Sending… keep this page open.');
    api(body).then(function (r) {
      if (!stillIn(r)) return;
      if (!r.ok) { release(); tSay(say, why(r), true); return; }
      if (r.stopped === 'time' && r.remaining) { stayAwake(); tSay(say, 'Sent ' + r.sent + ', ' + r.remaining + ' to go…'); carry({ action: 'mail_continue', id: r.id }, say, release); return; }
      var note = r.remaining ? { bad: true, text: 'Sent to ' + r.sent + '. ' + r.remaining + ' still waiting' + (r.stopped === 'quota' ? ' because the email service’s limit is reached. Press “Continue sending” tomorrow.' : '. Press “Continue sending” to try again.') }
        : { text: 'Done. Sent to ' + r.sent + (r.refused ? '; ' + r.refused + ' addresses were refused.' : '.') };
      if (!r.remaining) { draft = {}; keepDraft(); }
      if (kind === 'send') sendView(note);
    });
  }

  /* ---------- campaigns: dated announcements and their email (lib/campaign.js) ---------- */
  var CP_EMAIL = { scheduled: ['Scheduled', 'info'], due: ['Due now', 'due'], sending: ['Sending', 'info'], partial: ['Partly sent, carrying on', 'due'], completed: ['Sent', 'ok'], not_sent: ['Not sent', 'risk'] };
  var CP_SITE = { before: ['Hidden until the start', 'info'], live: ['Showing on the site', 'ok'], after: ['Ended, hidden', ''] };
  var CP_RUN = { cron: 'Scheduled send', daily: 'Daily follow-up', admin: 'Sent from here', test: 'Test email' };
  function campaignsView() {
    var p = document.getElementById('admPanel'); if (!p) return; var mine = ++turn;
    p.textContent = '';
    var head = el('div', 'adm-head'), h = el('h1', 'adm-h', 'Campaigns'); h.id = 'admH'; head.appendChild(h);
    head.appendChild(el('p', 'adm-muted', ABOUT.campaigns)); p.appendChild(head);
    if (focusHead) { focusHead = false; h.tabIndex = -1; h.focus({ preventScroll: true }); }
    var body = el('div', 'adm-tbody'); p.appendChild(body); body.appendChild(el('p', 'adm-status', 'Loading…'));
    return api({ action: 'campaign_summary', id: 'ny2027' }).then(function (j) {
      if (mine !== turn || !stillIn(j)) return;
      body.textContent = '';
      if (!j.ok) { body.appendChild(el('p', 'adm-notice', why(j))); return; }
      var c = j.campaign, e = j.email, site = CP_SITE[j.website.phase] || [j.website.phase, ''], mail = CP_EMAIL[e.status] || [e.status, ''];
      var top = el('div', 'adm-panel'), th = el('div', 'adm-panel-head'); th.appendChild(el('h2', 'adm-panel-h', c.name)); top.appendChild(th);
      var tb = el('div', 'adm-panel-body'); top.appendChild(tb);
      var chips = el('div', 'adm-chips'); chips.appendChild(chip('Website: ' + site[0], site[1])); chips.appendChild(chip('Email: ' + mail[0], mail[1])); tb.appendChild(chips);
      tb.appendChild(facts([['Starts', c.startLabel], ['Your local time', when(c.start)], ['On the site until', c.endLabel],
        ['How it starts', 'By itself. The site checks the time on the server, and the email is sent by the scheduled job (on Netlify it goes out with the morning job on 1 January, about 5:00 AM Lagos time).']]));
      body.appendChild(top);
      if (e.setup.length || !e.cron) {
        var miss = e.setup.slice(); if (!e.cron) miss.push('CRON_SECRET');
        body.appendChild(el('p', 'adm-notice', 'The email cannot be sent until these are set in Netlify (Site configuration, Environment variables), followed by a redeploy: ' + miss.join(', ') + '. The website part works without them.'));
      }
      var stats = el('div', 'adm-stats');
      [['Eligible subscribers', e.eligible, 'on The Letter list now'], ['Accepted for delivery', e.sent, 'taken by Resend'], ['Failed', e.failed, 'given up after 3 tries'],
       ['To retry', e.retrying, 'tried, will try again'], ['Not sent yet', e.status === 'scheduled' ? e.eligible : e.pending, e.status === 'scheduled' ? 'waiting for the start' : 'waiting']].forEach(function (x) {
        var s = el('div', 'adm-stat' + ((x[0] === 'Failed' && x[1] > 0) ? ' is-due' : ''));
        s.appendChild(el('span', 'adm-stat-label', x[0])); s.appendChild(el('span', 'adm-stat-value', String(x[1]))); s.appendChild(el('span', 'adm-stat-sub', x[2])); stats.appendChild(s);
      });
      body.appendChild(stats);
      body.appendChild(el('p', 'adm-fine', 'Accepted for delivery means the email service took the email. Bounces and spam-folder placement are shown in your Resend dashboard. Nobody is emailed twice: every address is recorded once it is accepted.'));
      if (e.startedAt || e.lastRunAt) body.appendChild(facts([['Started', e.startedAt ? when(e.startedAt) : ''], ['Finished', e.completedAt ? when(e.completedAt) : ''], ['Last run', e.lastRunAt ? when(e.lastRunAt) : ''], ['Last problem', e.lastError || '']]));

      var act = el('div', 'adm-panel'), ah = el('div', 'adm-panel-head'); ah.appendChild(el('h2', 'adm-panel-h', 'Send')); act.appendChild(ah);
      var actPanel = act; act = el('div', 'adm-panel-body'); actPanel.appendChild(act);
      var say = tReply(act);
      if (e.canResume) {
        act.appendChild(el('p', 'adm-fine', 'Sends to everyone still waiting, and retries the ones that failed. People who already have it are skipped. If the scheduled job is already sending, nothing extra starts.'));
        act.appendChild(btn('Send to the ' + e.pending + ' still waiting', 'adm-b-primary', function (b) {
          if (!confirm('Send the New Year email now to the ' + e.pending + ' subscribers still waiting? Those who already have it are skipped.')) return;
          b.disabled = true; tSay(say, 'Sending… this can take a little while.');
          api({ action: 'campaign_resume', id: 'ny2027' }).then(function (r) {
            if (!stillIn(r)) return; b.disabled = false;
            if (!r.ok) { tSay(say, why(r), true); return; }
            var x = r.result; tSay(say, 'Sent ' + x.sent + '. ' + (x.remaining ? x.remaining + ' still waiting (it carries on in the next run).' : 'Everyone eligible now has it.'));
            setTimeout(campaignsView, 1500);
          });
        }));
      } else act.appendChild(el('p', 'adm-fine', e.status === 'scheduled' ? 'Nothing can be sent before the start, and nothing needs doing: it goes by itself.' : e.status === 'completed' ? 'Everyone eligible has it.' : 'Nothing is waiting.'));
      var tf = el('div', 'adm-tform'), ti = tInput('email', { autocomplete: 'email', placeholder: 'you@example.com' });
      tf.appendChild(tField('Send a test to one address', ti, 'cpTestTo', 'One email, marked [Test]. It does not count, and the address still gets the real one. Before the start, the picture in it will not load yet.'));
      tf.appendChild(btn('Send test', 'adm-b-ghost', function (b) {
        b.disabled = true; tSay(say, 'Sending a test…');
        api({ action: 'campaign_test', id: 'ny2027', to: ti.value }).then(function (r) { if (!stillIn(r)) return; b.disabled = false; tSay(say, r.ok ? 'Test sent to ' + ti.value.trim() + '.' : why(r), !r.ok); });
      }));
      act.appendChild(tf); body.appendChild(actPanel);

      if (j.failures.length) {
        var fp = el('div', 'adm-panel'), fh = el('div', 'adm-panel-head'); fh.appendChild(el('h2', 'adm-panel-h', 'Failed addresses')); fp.appendChild(fh); var fpb = el('div', 'adm-panel-body'); fp.appendChild(fpb);
        var fw = el('div', 'adm-table-wrap'), ft = el('table', 'adm-table'), fth = el('thead'), fr = el('tr');
        ['Address', 'Tries', 'Reason', 'When'].forEach(function (x) { fr.appendChild(el('th', '', x)); }); fth.appendChild(fr); ft.appendChild(fth);
        var fb = el('tbody');
        j.failures.forEach(function (f) { var r = el('tr'); [['Address', f.email + (f.gaveUp ? ' (given up)' : '')], ['Tries', String(f.tries)], ['Reason', f.reason], ['When', when(f.at)]].forEach(function (x) { var d = el('td', '', x[1]); d.setAttribute('data-label', x[0]); r.appendChild(d); }); fb.appendChild(r); });
        ft.appendChild(fb); fw.appendChild(ft); fpb.appendChild(fw); body.appendChild(fp);
      }

      var hp = el('div', 'adm-panel'), hh = el('div', 'adm-panel-head'); hh.appendChild(el('h2', 'adm-panel-h', 'History')); hp.appendChild(hh); var hpb = el('div', 'adm-panel-body'); hp.appendChild(hpb);
      if (!j.history.length) hpb.appendChild(el('p', 'adm-fine', 'Nothing has run yet.'));
      else {
        var hw = el('div', 'adm-table-wrap'), ht = el('table', 'adm-table'), hth = el('thead'), hr = el('tr');
        ['When', 'What', 'Result', 'Sent', 'Still waiting'].forEach(function (x) { hr.appendChild(el('th', '', x)); }); hth.appendChild(hr); ht.appendChild(hth);
        var hb = el('tbody');
        j.history.forEach(function (x) {
          var r = el('tr'), res = x.outcome === 'completed' ? 'Finished' : x.outcome === 'partial' ? 'Part done' + (x.stopped ? ' (' + ({ time: 'out of time', quota: 'daily email limit', transient: 'email service unavailable', config: 'email key refused' }[x.stopped] || x.stopped) + ')' : '')
            : x.outcome === 'test_sent' ? 'Test sent' + (x.by ? ' by ' + x.by : '') : x.outcome === 'not_configured' ? 'Not set up: ' + (x.missing || []).join(', ') : x.outcome === 'error' ? 'Error: ' + (x.error || '') : x.outcome;
          [['When', when(x.at)], ['What', (CP_RUN[x.trigger] || x.trigger) + (x.by && x.trigger === 'admin' ? ' (' + x.by + ')' : '')], ['Result', res], ['Sent', x.sent != null ? String(x.sent) : ''], ['Still waiting', x.remaining != null ? String(x.remaining) : '']].forEach(function (y) { var d = el('td', '', y[1]); d.setAttribute('data-label', y[0]); r.appendChild(d); });
          hb.appendChild(r);
        });
        ht.appendChild(hb); hw.appendChild(ht); hpb.appendChild(hw);
      }
      body.appendChild(hp);

      var pp = el('div', 'adm-panel'), ph = el('div', 'adm-panel-head'); ph.appendChild(el('h2', 'adm-panel-h', 'What people will see')); pp.appendChild(ph); var ppb = el('div', 'adm-panel-body'); pp.appendChild(ppb);
      var img = el('img', 'adm-cp-art'); img.src = j.preview.image; img.alt = j.preview.alt; img.width = 600; img.height = 600; ppb.appendChild(img);
      ppb.appendChild(facts([['Email subject', j.preview.subject]]));
      var det = el('details', 'adm-tdetails'); det.appendChild(el('summary', '', 'The email text')); det.appendChild(el('pre', 'adm-cp-text', j.preview.text)); ppb.appendChild(det);
      body.appendChild(pp);
    });
  }

  /* ---------- treasury: contributions, sponsorships, reconciliation, Quidax log ---------- */
  // Nothing here moves money. The wallet and Quidax are operated by people, in their own apps; this records and checks.
  var TV = { sec: 'summary', filter: {}, items: [], next: null, total: 0, sum: null, open: '', spQ: '', spStatus: '' };
  var TSECS = [['summary', 'Summary'], ['records', 'Contributions'], ['sponsors', 'Sponsorships'], ['reconcile', 'Reconcile'], ['moves', 'Quidax and movements'], ['settings', 'Assets and addresses'], ['log', 'Treasury log']];
  var CHAIN_NAME = { bitcoin: 'Bitcoin', ethereum: 'Ethereum', bsc: 'BNB Smart Chain', solana: 'Solana' };
  var TONE = { confirmed: 'ok', overpaid: 'ok', underpaid: 'due', failed: 'risk', expired: 'risk', refunded: 'info', submitted: 'info', pending: 'info', processing: 'info', awaiting_payment: '' };
  function tField(label, input, id, hint) {
    var w = el('div', 'adm-tfield'), l = el('label', 'adm-label', label); l.htmlFor = id; input.id = id; w.appendChild(l); w.appendChild(input);
    if (hint) w.appendChild(el('p', 'adm-fine', hint)); return w;
  }
  function tInput(type, attrs) { var i = el(type === 'textarea' ? 'textarea' : 'input', 'adm-input'); if (type !== 'textarea') i.type = type; for (var k in attrs || {}) i.setAttribute(k, attrs[k]); i.spellcheck = false; return i; }
  function tSelect(opts, value) { var s = el('select', 'adm-input adm-sel'); opts.forEach(function (o) { var x = new Option(o[1], o[0]); if (o[0] === value) x.selected = true; s.appendChild(x); }); return s; }
  function tAssets(blank) { return (blank ? [['', blank]] : []).concat(((TV.sum && TV.sum.assets) || []).map(function (a) { return [a.id, a.symbol + ' on ' + a.network]; })); }
  function tSay(box, text, bad) { box.textContent = text; box.className = bad ? 'adm-err' : 'adm-status'; }
  function tReply(box) { var s = el('p', 'adm-status'); s.setAttribute('role', 'status'); box.appendChild(s); return s; }
  function tHead(p) {
    var head = el('div', 'adm-head'), h = el('h1', 'adm-h', 'Treasury'); h.id = 'admH'; head.appendChild(h);
    head.appendChild(el('p', 'adm-muted', ABOUT.treasury)); p.appendChild(head);
    if (focusHead) { focusHead = false; h.tabIndex = -1; h.focus({ preventScroll: true }); }
    var sub = el('div', 'adm-subnav'); sub.setAttribute('role', 'group'); sub.setAttribute('aria-label', 'Treasury sections');
    TSECS.forEach(function (s) {
      var b = btn(s[1], 'adm-b-ghost' + (s[0] === TV.sec ? ' is-on' : ''), function () { TV.sec = s[0]; TV.open = ''; TV.items = []; TV.next = null; treasuryView(); });
      if (s[0] === TV.sec) b.setAttribute('aria-current', 'true'); sub.appendChild(b);
    });
    p.appendChild(sub);
  }
  function treasuryView() {
    var p = document.getElementById('admPanel'); if (!p) return; var mine = ++turn;
    p.textContent = ''; tHead(p); var body = el('div', 'adm-tbody'); p.appendChild(body); body.appendChild(el('p', 'adm-status', 'Loading…'));
    var need = TV.sum ? Promise.resolve({ ok: true, cached: true }) : api({ action: 'treasury_summary' });
    return need.then(function (j) {
      if (mine !== turn || !stillIn(j)) return;
      if (!j.ok) { body.textContent = ''; body.appendChild(el('p', 'adm-notice', why(j))); return; }
      if (!j.cached) TV.sum = j;
      body.textContent = '';
      return ({ summary: tSummary, records: tRecords, sponsors: tSponsors, reconcile: tReconcile, moves: tMoves, settings: tSettings, log: tLog })[TV.sec](body, mine);
    });
  }
  function tRefresh() { TV.sum = null; return treasuryView(); }

  function tSummary(body) {
    var s = TV.sum, t = s.totals;
    var stats = el('div', 'adm-stats');
    [['Donations received', '$' + t.usdDonations, 'estimated US$ when confirmed', 'received', 'donation'],
     ['Sponsorship payments', '$' + t.usdSponsorships, 'estimated US$ when confirmed', 'received', 'sponsorship'],
     ['Being checked', String(t.open), 'submitted, waiting for the blockchain', 'open', ''],
     ['Commitments', '$' + s.sponsorships.committedUsd, s.sponsorships.total + (s.sponsorships.total === 1 ? ' sponsorship enquiry or commitment' : ' sponsorship enquiries and commitments'), '', '']].forEach(function (x) {
      var b = el('button', 'adm-stat' + (x[3] === 'open' && t.open ? ' is-due' : '')); b.type = 'button';
      b.appendChild(el('span', 'adm-stat-label', x[0])); b.appendChild(el('span', 'adm-stat-value', x[1])); b.appendChild(el('span', 'adm-stat-sub', x[2]));
      b.addEventListener('click', function () { if (x[3]) { TV.sec = 'records'; TV.filter = { status: x[3], kind: x[4] }; } else TV.sec = 'sponsors'; TV.items = []; treasuryView(); });
      stats.appendChild(b);
    });
    body.appendChild(stats);
    body.appendChild(el('p', 'adm-fine', 'Amounts are what the blockchain shows. US dollar figures are estimates at the time each gift was confirmed, from a public price service. Nothing is counted until the blockchain confirms it.'));
    var panels = el('div', 'adm-panels');
    var a = el('div', 'adm-panel'), ah = el('div', 'adm-panel-head'); ah.appendChild(el('h2', 'adm-panel-h', 'Received, by asset and network')); a.appendChild(ah);
    if (!t.byAsset.length) a.appendChild(el('p', 'adm-empty-sm', 'Nothing confirmed yet.'));
    else a.appendChild(tTable(['Asset', 'Network', 'Donations', 'Sponsorships', 'Gifts', 'About US$'], t.byAsset.map(function (r) { return [r.symbol, r.network, r.donations, r.sponsorships, String(r.count), r.usd]; })));
    var counts = Object.keys(t.counts).map(function (k) { return [s.statuses[k] || k, String(t.counts[k])]; });
    if (counts.length) { a.appendChild(el('h3', 'adm-panel-h adm-h3', 'All records by status')); a.appendChild(facts(counts)); }
    panels.appendChild(a);
    var su = el('div', 'adm-panel'), sh = el('div', 'adm-panel-head'); sh.appendChild(el('h2', 'adm-panel-h', 'How it is set up')); su.appendChild(sh);
    var ul = el('ul', 'adm-setup');
    [[true, 'Bitcoin checks', s.providers.bitcoin], [true, 'Ethereum checks', s.providers.ethereum], [true, 'Solana checks', s.providers.solana], [s.providers.prices !== 'Off', 'US$ estimates', s.providers.prices],
     [s.mail, 'Emails to givers', s.mail ? 'On' : 'Off: set RESEND_API_KEY and MAIL_FROM'], [s.owners > 0, 'Owner alerts', s.owners ? s.owners + ' owner' + (s.owners === 1 ? '' : 's') : 'Set OWNER_EMAILS'],
     [s.cron, 'Daily re-check', s.cron ? 'On' : 'Set CRON_SECRET'], [false, 'Quidax', 'Not connected. Recorded by hand.']].forEach(function (x) {
      var li = el('li', 'adm-setup-item'), dot = el('span', 'adm-dot ' + (x[0] ? 'is-ok' : x[1] === 'Quidax' ? 'is-off' : 'is-warn')); dot.setAttribute('aria-hidden', 'true');
      li.appendChild(dot); li.appendChild(el('span', 'adm-setup-name', x[1])); li.appendChild(el('span', 'adm-setup-state' + (x[0] ? ' is-ok' : ''), x[2])); ul.appendChild(li);
    });
    su.appendChild(ul);
    var pend = Object.keys(s.pendingAddress || {});
    if (pend.length) su.appendChild(el('p', 'adm-notice', 'A receiving address change is waiting: ' + pend.join(', ') + '. See Assets and addresses.'));
    panels.appendChild(su); body.appendChild(panels);
  }
  function tTable(cols, rows, onRow) {
    var wrap = el('div', 'adm-table-wrap'), t = el('table', 'adm-table'), th = el('thead'), tr = el('tr');
    cols.forEach(function (c) { var h = el('th', '', c); h.scope = 'col'; tr.appendChild(h); }); th.appendChild(tr); t.appendChild(th);
    var tb = el('tbody');
    rows.forEach(function (r, i) {
      var row = el('tr');
      r.forEach(function (v, j) { var d = el('td', j === 0 ? 'adm-td-strong' : ''); d.setAttribute('data-label', cols[j]); if (v && v.nodeType) d.appendChild(v); else d.textContent = v == null ? '' : v; row.appendChild(d); });
      if (onRow) { var d = el('td', 'adm-td-act'); d.appendChild(btn('Open', 'adm-b-text', function () { onRow(i); })); row.appendChild(d); }
      tb.appendChild(row);
    });
    if (onRow) { var x = el('th', ''); x.appendChild(el('span', 'adm-sr', 'Actions')); tr.appendChild(x); }
    t.appendChild(tb); wrap.appendChild(t); return wrap;
  }

  /* contributions */
  function tRecords(body, mine) {
    if (TV.open) return tRecord(body, TV.open);
    var f = TV.filter, bar = el('form', 'adm-tfilters'); bar.noValidate = true;
    var kind = tSelect([['', 'Donations and sponsorships'], ['donation', 'Donations'], ['sponsorship', 'Sponsorship payments']], f.kind || '');
    var st = tSelect([['', 'Any status'], ['received', 'Received (confirmed, under- or overpaid)'], ['open', 'Being checked']].concat(Object.keys(TV.sum.statuses).map(function (k) { return [k, TV.sum.statuses[k]]; })), f.status || '');
    var as = tSelect(tAssets('Any asset'), f.asset || ''), from = tInput('date'), to = tInput('date'), q = tInput('search', { placeholder: 'Reference, transaction, name or email', autocomplete: 'off' });
    from.value = f.from || ''; to.value = f.to || ''; q.value = f.q || '';
    [['Kind', kind, 'tvKind'], ['Status', st, 'tvSt'], ['Asset', as, 'tvAs'], ['From', from, 'tvFrom'], ['To', to, 'tvTo'], ['Search', q, 'tvQ']].forEach(function (x) { bar.appendChild(tField(x[0], x[1], x[2])); });
    var go_ = el('button', 'adm-b adm-b-primary', 'Show'); go_.type = 'submit'; bar.appendChild(go_);
    var exp = btn('Download CSV', 'adm-b-ghost', function (b) {
      b.disabled = true;
      api({ action: 'treasury_export', filter: TV.filter }).then(function (j) {
        b.disabled = false; if (!stillIn(j)) return; if (!j.ok) { tSay(msg, why(j), true); return; }
        var blob = new Blob(['\ufeff' + j.csv], { type: 'text/csv;charset=utf-8' }), a = el('a'); a.href = URL.createObjectURL(blob);
        a.download = 'soul-and-reason-contributions-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        tSay(msg, j.count + ' records downloaded. The download is recorded in the treasury log.');
      });
    });
    bar.appendChild(exp);
    bar.addEventListener('submit', function (e) { e.preventDefault(); TV.filter = { kind: kind.value, status: st.value, asset: as.value, from: from.value, to: to.value, q: q.value.trim() }; TV.items = []; TV.next = null; treasuryView(); });
    body.appendChild(bar);
    var msg = tReply(body);
    var list = el('div'); body.appendChild(list);
    var add = el('details', 'adm-tdetails'); add.appendChild(el('summary', '', 'Record a transfer that arrived without a submission'));
    add.appendChild(tAddTx()); body.appendChild(add);
    function page(offset) {
      return api({ action: 'treasury_list', filter: TV.filter, offset: offset }).then(function (j) {
        if (mine !== turn || !stillIn(j)) return;
        if (!j.ok) { tSay(msg, why(j), true); return; }
        TV.items = TV.items.concat(j.items); TV.next = j.next; TV.total = j.total;
        list.textContent = '';
        tSay(msg, j.total + (j.total === 1 ? ' record' : ' records') + (j.totals.received ? ', ' + j.totals.received + ' received (about US$' + (Number(j.totals.usdDonations) + Number(j.totals.usdSponsorships)).toFixed(2) + ')' : '') + '.');
        if (!TV.items.length) { list.appendChild(el('div', 'adm-empty', 'No contributions match.')); return; }
        list.appendChild(tTable(['Reference', 'Started', 'Kind', 'Status', 'Asset', 'Asked', 'Received', 'About US$', 'From'], TV.items.map(function (r) {
          return [r.ref, when(r.createdAt), r.kind === 'sponsorship' ? 'Sponsorship' : 'Donation', chip(r.label, TONE[r.status]), r.assetSymbol + ' · ' + r.network, r.expectedFmt || 'any', r.receivedFmt || '', r.usdValue || '', r.anonymous ? 'Anonymous' : r.name || ''];
        }), function (i) { TV.open = TV.items[i].ref; treasuryView(); }));
        if (TV.next != null) list.appendChild(btn('Load more', 'adm-b-ghost adm-more', function (b) { b.disabled = true; page(TV.next); }));
      });
    }
    TV.items = []; return page(0);
  }
  function tAddTx() {
    var f = el('form', 'adm-tform'); f.noValidate = true;
    var as = tSelect(tAssets('Choose the asset and network')), tx = tInput('text', { autocomplete: 'off' }), name = tInput('text', { maxlength: '80' }), sp = tInput('text', { placeholder: 'SRS-…', autocomplete: 'off' }), note = tInput('textarea', { rows: '2', maxlength: '600' });
    f.appendChild(el('p', 'adm-fine', 'For a gift that reached the wallet but was never submitted on the site. It is recorded only if the blockchain shows a successful transfer to the current receiving address.'));
    [['Asset and network', as, 'tvAddAs'], ['Transaction hash or signature', tx, 'tvAddTx'], ['Giver\u2019s name (leave empty for anonymous)', name, 'tvAddName'], ['Sponsorship reference (if it pays one)', sp, 'tvAddSp'], ['Note', note, 'tvAddNote']].forEach(function (x) { f.appendChild(tField(x[0], x[1], x[2])); });
    var go_ = el('button', 'adm-b adm-b-primary', 'Check and record'); go_.type = 'submit'; f.appendChild(go_); var m = tReply(f);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); go_.disabled = true; tSay(m, 'Checking the blockchain…');
      api({ action: 'treasury_add_tx', asset: as.value, tx: tx.value.trim(), name: name.value, sponsorRef: sp.value.trim(), note: note.value }).then(function (j) {
        go_.disabled = false; if (!stillIn(j)) return; if (!j.ok) { tSay(m, why(j), true); return; }
        TV.sum = null; TV.open = j.item.ref; treasuryView();
      });
    });
    return f;
  }
  function tRecord(body, ref) {
    body.appendChild(btn('\u2190 All contributions', 'adm-b-text adm-back', function () { TV.open = ''; treasuryView(); }));
    var box = el('div'); body.appendChild(box); box.appendChild(el('p', 'adm-status', 'Loading…'));
    return api({ action: 'treasury_record', ref: ref }).then(function (j) {
      if (!stillIn(j)) return; box.textContent = '';
      if (!j.ok) { box.appendChild(el('p', 'adm-notice', why(j))); return; }
      var r = j.item, card = el('article', 'adm-card'), top = el('div', 'adm-card-head');
      top.appendChild(el('h2', 'adm-name', r.ref)); top.appendChild(chip(r.label, TONE[r.status])); card.appendChild(top);
      card.appendChild(facts([['Kind', r.kind === 'sponsorship' ? 'Sponsorship payment' + (r.sponsorRef ? ' for ' + r.sponsorRef : '') : 'Donation'], ['Asset', r.assetSymbol + ' on ' + r.network],
        ['Receiving address', r.address], ['Asked for', r.expectedFmt ? r.expectedFmt + ' ' + r.assetSymbol + (r.quote ? ' (US$' + r.usdIntent + ' at ' + r.quote.rate + ', ' + r.quote.source + ')' : '') : 'any amount'],
        ['Received on chain', r.receivedFmt ? r.receivedFmt + ' ' + r.assetSymbol : ''], ['Estimated value', r.usdValue ? 'US$' + r.usdValue + ' at ' + r.usdRate + ' (' + (r.usdSource || '') + ', ' + when(r.usdAt) + ')' : ''],
        ['Transaction', r.tx || ''], ['Confirmations', r.confirmations ? String(r.confirmations) : ''], ['Verified', r.verifiedAt ? when(r.verifiedAt) : ''], ['Detail', r.detail || ''],
        ['From', r.anonymous ? 'Anonymous' : r.name || ''], ['Email', r.email || ''], ['Message', r.message || ''], ['Started', when(r.createdAt)], ['Source', r.source === 'admin' ? 'Recorded by an administrator' : r.sessionStarted === false ? 'Submitted without starting a payment page' : 'Payment page'],
        ['Refund', r.refund ? r.refund.tx + ' (' + r.refund.chainCheck + ') by ' + r.refund.by + ', ' + when(r.refund.at) : ''], ['Admin note', r.adminNote || '']]));
      if (r.txLink) { var lk = el('a', 'adm-b adm-b-ghost', 'Open the transaction on a block explorer'); lk.href = r.txLink; lk.target = '_blank'; lk.rel = 'noopener noreferrer'; card.appendChild(lk); }
      var acts = el('div', 'adm-acts'), m = tReply(card); card.appendChild(acts);
      var again = function (jj) { if (!stillIn(jj)) return; if (!jj.ok) { tSay(m, why(jj), true); return; } TV.sum = null; treasuryView(); };
      if (/^(submitted|pending|processing)$/.test(r.status)) acts.appendChild(btn('Check the blockchain again', 'adm-b-primary', function (b) { b.disabled = true; tSay(m, 'Checking…'); api({ action: 'treasury_recheck', ref: r.ref }).then(again); }));
      // note
      var nf = el('form', 'adm-tform'); nf.noValidate = true; var nt = tInput('textarea', { rows: '2', maxlength: '1000' }); nt.value = r.adminNote || '';
      nf.appendChild(tField('Private note (only administrators see it)', nt, 'tvNote')); var ns = el('button', 'adm-b adm-b-ghost', 'Save note'); ns.type = 'submit'; nf.appendChild(ns);
      nf.addEventListener('submit', function (e) { e.preventDefault(); ns.disabled = true; api({ action: 'treasury_note', ref: r.ref, note: nt.value }).then(function (jj) { ns.disabled = false; if (stillIn(jj)) tSay(m, jj.ok ? 'Note saved.' : why(jj), !jj.ok); }); });
      card.appendChild(nf);
      if (/^(awaiting_payment|submitted|pending)$/.test(r.status)) {
        var cl = el('details', 'adm-tdetails'); cl.appendChild(el('summary', '', 'Close this record by hand'));
        var cf = el('form', 'adm-tform'); cf.noValidate = true; var to = tSelect([['expired', 'Expired: no payment came'], ['failed', 'Failed: the payment is not valid']]), rs = tInput('text', { maxlength: '200' });
        cf.appendChild(tField('Close as', to, 'tvCloseTo')); cf.appendChild(tField('Reason (recorded in the log)', rs, 'tvCloseWhy'));
        var cb = el('button', 'adm-b adm-b-danger', 'Close it'); cb.type = 'submit'; cf.appendChild(cb);
        cf.addEventListener('submit', function (e) { e.preventDefault(); if (!rs.value.trim()) { tSay(m, 'Give a reason.', true); rs.focus(); return; } cb.disabled = true; api({ action: 'treasury_close', ref: r.ref, to: to.value, reason: rs.value }).then(again); });
        cl.appendChild(cf); card.appendChild(cl);
      }
      if (/^(confirmed|underpaid|overpaid)$/.test(r.status)) {
        var rf = el('details', 'adm-tdetails'); rf.appendChild(el('summary', '', 'Record a refund'));
        var ff = el('form', 'adm-tform'); ff.noValidate = true;
        ff.appendChild(el('p', 'adm-fine', 'Send the refund yourself from Trust Wallet first, on the same network. Then record it here. This needs your admin account password (the admin key cannot do it).'));
        var rtx = tInput('text', { autocomplete: 'off' }), rn = tInput('textarea', { rows: '2', maxlength: '600' }), pw = tInput('password', { autocomplete: 'current-password' });
        ff.appendChild(tField('Refund transaction hash or signature', rtx, 'tvRtx')); ff.appendChild(tField('Note', rn, 'tvRnote')); ff.appendChild(tField('Your password', pw, 'tvRpw'));
        var rb = el('button', 'adm-b adm-b-danger', 'Record the refund'); rb.type = 'submit'; ff.appendChild(rb);
        ff.addEventListener('submit', function (e) { e.preventDefault(); rb.disabled = true; tSay(m, 'Checking…'); api({ action: 'treasury_refund', ref: r.ref, refundTx: rtx.value.trim(), note: rn.value, password: pw.value }).then(function (jj) { pw.value = ''; rb.disabled = false; again(jj); }); });
        rf.appendChild(ff); card.appendChild(rf);
      }
      if ((r.events || []).length) {
        card.appendChild(el('h3', 'adm-panel-h adm-h3', 'History'));
        var ol = el('ol', 'adm-feed'); r.events.forEach(function (ev) { var li = el('li', 'adm-feed-item'); li.appendChild(el('span', 'adm-meta', when(ev.at))); li.appendChild(el('span', 'adm-feed-text', ev.detail || ev.type)); ol.appendChild(li); });
        card.appendChild(ol);
      }
      box.appendChild(card);
    });
  }

  /* sponsorships */
  function tSponsors(body, mine) {
    var bar = el('form', 'adm-tfilters'); bar.noValidate = true;
    var st = tSelect([['', 'Any status']].concat(Object.keys(TV.sum.spStatuses).map(function (k) { return [k, TV.sum.spStatuses[k]]; })), TV.spStatus), q = tInput('search', { placeholder: 'Reference, name, organisation or email' }); q.value = TV.spQ;
    bar.appendChild(tField('Status', st, 'tvSpSt')); bar.appendChild(tField('Search', q, 'tvSpQ')); var g = el('button', 'adm-b adm-b-primary', 'Show'); g.type = 'submit'; bar.appendChild(g);
    bar.addEventListener('submit', function (e) { e.preventDefault(); TV.spStatus = st.value; TV.spQ = q.value.trim(); treasuryView(); });
    body.appendChild(bar);
    body.appendChild(el('p', 'adm-fine', 'An enquiry or a commitment is never money. A sponsorship shows as paid only from confirmed payments.'));
    var list = el('div', 'adm-list'), msg = tReply(body); body.appendChild(list);
    var all = [];
    function page(offset) {
      return api({ action: 'treasury_sponsorships', status: TV.spStatus, q: TV.spQ, offset: offset }).then(function (j) {
        if (mine !== turn || !stillIn(j)) return; if (!j.ok) { tSay(msg, why(j), true); return; }
        all = all.concat(j.items); tSay(msg, j.total + (j.total === 1 ? ' sponsorship' : ' sponsorships') + '.');
        if (!all.length) { list.textContent = ''; list.appendChild(el('div', 'adm-empty', 'No sponsorships yet.')); return; }
        j.items.forEach(function (s) { list.appendChild(tSponsorCard(s)); });
        var old = body.querySelector('.adm-more'); if (old) old.remove();
        if (j.next != null) body.appendChild(btn('Load more', 'adm-b-ghost adm-more', function (b) { b.remove(); page(j.next); }));
      });
    }
    return page(0);
  }
  function tSponsorCard(s) {
    var card = el('article', 'adm-card'), top = el('div', 'adm-card-head');
    top.appendChild(el('h2', 'adm-name', (s.organisation ? s.organisation + ' · ' : '') + s.name)); top.appendChild(chip(s.label, s.status === 'paid' ? 'ok' : s.status === 'closed' ? '' : 'info')); card.appendChild(top);
    card.appendChild(facts([['Reference', s.ref], ['Area', s.categoryLabel], ['Type', s.type === 'pledge' ? 'Commitment' : 'Enquiry'], ['Amount', s.amountUsd ? 'US$' + s.amountUsd : ''], ['Paid, confirmed on chain', 'US$' + s.paidUsd],
      ['Preferred', s.currency ? (TV.sum.assets.filter(function (a) { return a.id === s.currency; })[0] || {}).network || s.currency : ''], ['Email', s.email], ['Message', s.message || ''], ['Received', when(s.createdAt)], ['Admin note', s.adminNote || '']]));
    var mail = el('a', 'adm-b adm-b-ghost', 'Reply by email'); mail.href = 'mailto:' + s.email + '?subject=' + encodeURIComponent('Your sponsorship ' + s.ref); card.appendChild(mail);
    var d = el('details', 'adm-tdetails'); d.appendChild(el('summary', '', 'Update'));
    var f = el('form', 'adm-tform'); f.noValidate = true;
    var to = tSelect([['pledged', 'Record as a commitment'], ['enquiry', 'Back to an enquiry'], ['closed', 'Close']], s.status === 'enquiry' ? 'pledged' : s.status === 'closed' ? 'closed' : 'pledged');
    var amt = tInput('text', { inputmode: 'decimal' }); amt.value = s.amountUsd || ''; var note = tInput('textarea', { rows: '2', maxlength: '1000' }); note.value = s.adminNote || '';
    f.appendChild(tField('Status', to, 'tvSpTo' + s.ref)); f.appendChild(tField('Committed amount, US$', amt, 'tvSpAmt' + s.ref, 'Recording a commitment emails the sponsor once.')); f.appendChild(tField('Private note', note, 'tvSpNote' + s.ref));
    var go_ = el('button', 'adm-b adm-b-primary', 'Save'); go_.type = 'submit'; f.appendChild(go_); var m = tReply(f);
    f.addEventListener('submit', function (e) { e.preventDefault(); go_.disabled = true; api({ action: 'treasury_sponsor_update', ref: s.ref, status: to.value, amountUsd: amt.value.trim(), note: note.value }).then(function (j) { go_.disabled = false; if (!stillIn(j)) return; if (!j.ok) { tSay(m, why(j), true); return; } TV.sum = null; treasuryView(); }); });
    d.appendChild(f); card.appendChild(d); return card;
  }

  /* reconcile */
  function tReconcile(body) {
    body.appendChild(el('p', 'adm-muted', 'Compares what the blockchain holds with what is recorded here, and lists incoming transfers nobody submitted. It only reads public data.'));
    var out = el('div'), m = tReply(body);
    body.appendChild(btn('Check the blockchain now', 'adm-b-primary', function (b) {
      b.disabled = true; tSay(m, 'Asking the blockchains… this can take a few seconds.'); out.textContent = '';
      api({ action: 'treasury_reconcile' }).then(function (j) {
        b.disabled = false; if (!stillIn(j)) return; if (!j.ok) { tSay(m, why(j), true); return; } tSay(m, 'Checked ' + new Date().toLocaleTimeString() + '.');
        var panels = el('div', 'adm-panels');
        var on = el('div', 'adm-panel'), oh = el('div', 'adm-panel-head'); oh.appendChild(el('h2', 'adm-panel-h', 'On the blockchain now')); on.appendChild(oh);
        j.onChain.forEach(function (c) {
          on.appendChild(el('h3', 'adm-panel-h adm-h3', CHAIN_NAME[c.chain] || c.chain));
          on.appendChild(el('p', 'adm-fine adm-mono', c.address));
          on.appendChild(c.items ? facts(c.items.map(function (x) { return [x.label, x.value]; })) : el('p', 'adm-notice', 'The service did not answer. Try again later.'));
        });
        panels.appendChild(on);
        var rec = el('div', 'adm-panel'), rh = el('div', 'adm-panel-head'); rh.appendChild(el('h2', 'adm-panel-h', 'Recorded here as received')); rec.appendChild(rh);
        rec.appendChild(j.recorded.length ? tTable(['Asset', 'Network', 'Donations', 'Sponsorships'], j.recorded.map(function (r) { return [r.symbol, r.network, r.donations, r.sponsorships]; })) : el('p', 'adm-empty-sm', 'Nothing yet.'));
        rec.appendChild(el('p', 'adm-fine', j.note + (j.refunded ? ' ' + j.refunded + ' refunded record(s) are left out.' : '')));
        panels.appendChild(rec); out.appendChild(panels);
        var un = el('div', 'adm-panel'), uh = el('div', 'adm-panel-head'); uh.appendChild(el('h2', 'adm-panel-h', 'Transfers nobody submitted')); un.appendChild(uh);
        ['bitcoin', 'solana', 'ethereum'].forEach(function (c) {
          var v = j.unclaimed[c]; un.appendChild(el('h3', 'adm-panel-h adm-h3', CHAIN_NAME[c]));
          if (typeof v === 'string') { un.appendChild(el('p', 'adm-fine', v)); return; }
          if (!v || !v.length) { un.appendChild(el('p', 'adm-empty-sm', 'None.')); return; }
          un.appendChild(tTable(['Transaction', 'Amount', 'When', 'Link'], v.map(function (x) { var a = el('a', '', 'Open'); a.href = x.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; return [x.tx.slice(0, 18) + '…', x.amount || 'see link', x.time ? when(x.time) : (x.confirmed ? '' : 'unconfirmed'), a]; })));
          if (v[0] && v[0].note) un.appendChild(el('p', 'adm-fine', v[0].note));
        });
        un.appendChild(el('p', 'adm-fine', 'To count one of these, use Contributions, then Record a transfer that arrived without a submission.'));
        out.appendChild(un);
      });
    }));
    body.appendChild(out);
  }

  /* Quidax and other movements */
  function tMoves(body, mine) {
    var n = el('div', 'adm-notice');
    n.appendChild(el('p', '', 'Quidax is not connected to this site. Its API needs a verified business account, and the public page never depends on it. Any transfer to Quidax, conversion or naira withdrawal is done by an authorised person on Quidax itself, then recorded here.'));
    n.appendChild(el('p', '', 'Never paste a Quidax API key, password, recovery phrase or private key here or anywhere on this site. Quidax deposit addresses are never shown on the public page.'));
    body.appendChild(n);
    var f = el('form', 'adm-tform'); f.noValidate = true;
    var types = TV.sum.moveTypes, type = tSelect([['', 'What was done']].concat(Object.keys(types).map(function (k) { return [k, types[k]]; })));
    var as = tSelect(tAssets('Asset (needed to check a transaction)')), amt = tInput('text', { inputmode: 'decimal' }), tx = tInput('text', { autocomplete: 'off' }), xr = tInput('text', { maxlength: '80' }), ngn = tInput('text', { inputmode: 'decimal', maxlength: '30' }), rate = tInput('text', { maxlength: '30' }), note = tInput('textarea', { rows: '2', maxlength: '600' }), pw = tInput('password', { autocomplete: 'current-password' });
    [['What was done', type, 'tvMvType'], ['Asset', as, 'tvMvAs'], ['Amount (in the asset)', amt, 'tvMvAmt'], ['Blockchain transaction (if any)', tx, 'tvMvTx', 'For a transfer from Trust Wallet, it is checked on the blockchain.'], ['Quidax reference (if any)', xr, 'tvMvRef'],
     ['Naira amount (if converted or withdrawn)', ngn, 'tvMvNgn'], ['Rate used (if any)', rate, 'tvMvRate'], ['Note', note, 'tvMvNote'], ['Your password', pw, 'tvMvPw', 'Needed for every treasury record. The admin key cannot do this.']].forEach(function (x) { f.appendChild(tField(x[0], x[1], x[2], x[3])); });
    var go_ = el('button', 'adm-b adm-b-primary', 'Record it'); go_.type = 'submit'; f.appendChild(go_); var m = tReply(f);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); go_.disabled = true; tSay(m, 'Recording…');
      api({ action: 'treasury_move', type: type.value, asset: as.value, amount: amt.value.trim(), tx: tx.value.trim(), exchangeRef: xr.value, ngn: ngn.value, rate: rate.value, note: note.value, password: pw.value }).then(function (j) {
        pw.value = ''; go_.disabled = false; if (!stillIn(j)) return; if (!j.ok) { tSay(m, why(j), true); return; } treasuryView();
      });
    });
    var d = el('details', 'adm-tdetails'); d.appendChild(el('summary', '', 'Record a movement')); d.appendChild(f); body.appendChild(d);
    var list = el('div'); body.appendChild(list);
    return api({ action: 'treasury_moves' }).then(function (j) {
      if (mine !== turn || !stillIn(j)) return; if (!j.ok) { list.appendChild(el('p', 'adm-notice', why(j))); return; }
      if (!j.items.length) { list.appendChild(el('div', 'adm-empty', 'No movements recorded yet.')); return; }
      list.appendChild(tTable(['When', 'What', 'Amount', 'Transaction', 'Quidax ref', 'Naira', 'By', 'Note'], j.items.map(function (x) {
        var a = TV.sum.assets.filter(function (y) { return y.id === x.asset; })[0];
        return [when(x.at), types[x.type] || x.type, x.amount + (a ? ' ' + a.symbol : ''), x.tx ? x.tx.slice(0, 14) + '… (' + x.chainCheck + ')' : '', x.exchangeRef, x.ngn ? '\u20a6' + x.ngn + (x.rate ? ' at ' + x.rate : '') : '', x.by, x.note];
      })));
    });
  }

  /* assets and receiving addresses */
  function tSettings(body) {
    var s = TV.sum, m = tReply(body);
    var ap = el('div', 'adm-panel'), ah = el('div', 'adm-panel-head'); ah.appendChild(el('h2', 'adm-panel-h', 'Accepted on the public page')); ap.appendChild(ah);
    var ul = el('ul', 'adm-setup');
    s.assets.forEach(function (a) {
      var li = el('li', 'adm-setup-item'), l = el('label', 'adm-switch'), c = el('input'); c.type = 'checkbox'; c.checked = a.on;
      c.addEventListener('change', function () {
        if (!c.checked && !confirm('Stop accepting ' + a.symbol + ' on ' + a.network + '? Open payment pages for it keep working; nobody new can choose it.')) { c.checked = true; return; }
        c.disabled = true; api({ action: 'treasury_wallet', asset: a.id, on: c.checked }).then(function (j) { c.disabled = false; if (!stillIn(j)) return; if (!j.ok) { c.checked = !c.checked; tSay(m, why(j), true); return; } TV.sum = null; tSay(m, a.symbol + ' on ' + a.network + (c.checked ? ' is accepted again.' : ' is switched off.')); });
      });
      l.appendChild(c); l.appendChild(document.createTextNode(' ' + a.symbol + ' on ' + a.network + (a.kind === 'token' ? ' (token ' + a.token + ')' : '')));
      li.appendChild(l); if (a.offBy) li.appendChild(el('span', 'adm-setup-state', 'off since ' + when(a.offBy.at) + ' by ' + a.offBy.by)); ul.appendChild(li);
    });
    ap.appendChild(ul); body.appendChild(ap);
    var chains_ = [['bitcoin', 'Bitcoin'], ['ethereum', 'Ethereum (ETH, USDT, USDC)'], ['solana', 'Solana (SOL, USDC, USDT)']];
    var addr = {}; s.assets.forEach(function (a) { addr[a.chain] = { now: a.address, def: a.defaultAddress }; });
    var rp = el('div', 'adm-panel'), rh = el('div', 'adm-panel-head'); rh.appendChild(el('h2', 'adm-panel-h', 'Receiving addresses')); rp.appendChild(rh);
    rp.appendChild(el('p', 'adm-fine', 'These are Soul and Reason\u2019s Trust Wallet addresses. A change needs your admin account password, the new address typed twice, and waits 24 hours before it goes live; every owner is emailed and any administrator can cancel it. Records already started keep the address they were given.'));
    chains_.forEach(function (c) {
      var x = addr[c[0]] || {}, w = el('div', 'adm-card');
      w.appendChild(el('h3', 'adm-panel-h', c[1])); w.appendChild(el('p', 'adm-mono', x.now || ''));
      if (x.now && x.def && x.now !== x.def) w.appendChild(el('p', 'adm-fine', 'Changed from the original ' + x.def));
      var pend = s.pendingAddress && s.pendingAddress[c[0]];
      if (pend) {
        var pn = el('div', 'adm-notice'); pn.appendChild(el('p', '', 'Waiting to change to ' + pend.address + ' at ' + when(pend.effectiveAt) + ', asked by ' + pend.by + '.'));
        pn.appendChild(btn('Cancel this change', 'adm-b-danger', function (b) { b.disabled = true; api({ action: 'treasury_address_cancel', chain: c[0] }).then(function (j) { if (!stillIn(j)) return; if (!j.ok) { b.disabled = false; tSay(m, why(j), true); return; } tRefresh(); }); }));
        w.appendChild(pn);
      } else {
        var d = el('details', 'adm-tdetails'); d.appendChild(el('summary', '', 'Change this address'));
        var f = el('form', 'adm-tform'); f.noValidate = true;
        var a1 = tInput('text', { autocomplete: 'off' }), a2 = tInput('text', { autocomplete: 'off' }), pw = tInput('password', { autocomplete: 'current-password' }), ok = el('input'); ok.type = 'checkbox';
        a2.addEventListener('paste', function (e) { e.preventDefault(); tSay(m, 'Type the address again rather than pasting it, so a mistake shows.', true); });
        f.appendChild(tField('New address', a1, 'tvA1' + c[0])); f.appendChild(tField('The same address again', a2, 'tvA2' + c[0])); f.appendChild(tField('Your password', pw, 'tvApw' + c[0]));
        var okl = el('label', 'adm-switch'); okl.appendChild(ok); okl.appendChild(document.createTextNode(' This address is in a wallet Soul and Reason controls, and I have checked it character by character.')); f.appendChild(okl);
        var go_ = el('button', 'adm-b adm-b-danger', 'Request the change'); go_.type = 'submit'; f.appendChild(go_);
        f.addEventListener('submit', function (e) {
          e.preventDefault(); if (!ok.checked) { tSay(m, 'Tick the box to confirm you checked the address.', true); return; }
          go_.disabled = true; api({ action: 'treasury_address', chain: c[0], address: a1.value.trim(), confirm: a2.value.trim(), password: pw.value }).then(function (j) { pw.value = ''; go_.disabled = false; if (!stillIn(j)) return; if (!j.ok) { tSay(m, why(j), true); return; } tRefresh(); });
        });
        d.appendChild(f); w.appendChild(d);
      }
      rp.appendChild(w);
    });
    body.appendChild(rp);
  }

  /* the treasury's own log, chained so that an edit or deletion shows */
  function tLog(body, mine) {
    var list = el('div'); body.appendChild(list); var rows = [];
    function page(offset) {
      return api({ action: 'treasury_audit', offset: offset }).then(function (j) {
        if (mine !== turn || !stillIn(j)) return; if (!j.ok) { list.appendChild(el('p', 'adm-notice', why(j))); return; }
        rows = rows.concat(j.items); list.textContent = '';
        var ok = j.intact && rows.every(function (e) { return e.ok; });
        var n = el('p', ok ? 'adm-fine' : 'adm-notice', ok ? 'Each entry is linked to the one before it. The entries shown check out: none has been changed or removed.' : 'Warning: one or more entries do not match the chain. The log may have been changed. Entries marked below are affected.');
        n.setAttribute('role', ok ? 'status' : 'alert'); list.appendChild(n);
        if (!rows.length) { list.appendChild(el('div', 'adm-empty', 'Nothing recorded yet.')); return; }
        list.appendChild(tTable(['When', 'Who', 'What', 'Target', 'Detail', 'Check'], rows.map(function (e) { return [when(e.at), e.by, e.act.replace(/_/g, ' '), e.target, e.detail, e.ok ? chip('OK', 'ok') : chip('Mismatch', 'risk')]; })));
        if (j.next != null) list.appendChild(btn('Load more', 'adm-b-ghost adm-more', function (b) { b.disabled = true; page(j.next); }));
      });
    }
    return page(0);
  }

  try { key = sessionStorage.getItem(STORE) || ''; } catch (e) {}
  // An admin account needs no key: the session cookie is checked by the server on every request.
  if (!key && !/(?:^|;\s*)sr_in=1/.test(document.cookie)) lock('');
  else { root.textContent = 'Opening the admin\u2026'; api({ action: 'summary' }).then(function (j) { if (j.ok) open(j); else { var acctNote = !key && j.httpStatus === 401 ? 'Your account is signed in, but it is not an administrator account.' : ''; key = ''; lock(j.httpStatus === 401 ? acctNote : why(j)); } }); }
})();
