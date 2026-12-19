/* Counsellor desk. For signed-in members of the receiving team only. Text only; never innerHTML for chat content. */
(function () {
  'use strict';
  var root = document.getElementById('desk'); if (!root) return;
  var KEY = 'sr_desk', cred = null, onDuty = false, chats = [], openId = null, after = 0, lastStatus = '', lastClaim = null, listTimer = null, readTimer = null, listBusy = false, readBusy = false;
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function $(id) { return document.getElementById(id); }
  // Two ways in: an account (emailed link; the session is an HttpOnly cookie, so no header) or the older name and access code.
  function api(body) {
    var h = { 'Content-Type': 'application/json', 'X-Clarity-Client': '1' };
    if (!cred.acct) { h['X-Chat-Operator-Name'] = cred.n; h['X-Chat-Operator-Secret'] = cred.s; }
    return fetch('/api/chat-ops', { method: 'POST', credentials: 'same-origin', headers: h, body: JSON.stringify(body), cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: { message: 'Something went wrong.' } }; }).then(function (j) { j.httpStatus = r.status; return j; }); });
  }
  function acct(body) {
    return fetch('/api/member', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Clarity-Client': '1' }, body: JSON.stringify(body), cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: { message: 'Something went wrong.' } }; }).then(function (j) { j.httpStatus = r.status; return j; }); });
  }
  function loadCred() { try { var j = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (j && j.n && j.s) return j; } catch (e) {} return null; }
  function saveCred() { try { if (cred) sessionStorage.setItem(KEY, JSON.stringify(cred)); else sessionStorage.removeItem(KEY); } catch (e) {} }

  function signIn(msg) {
    stopAll(); root.textContent = '';
    var c = el('section', 'sp-card dk-card'); c.appendChild(el('h1', 'dk-h1', 'Counsellor desk'));
    c.appendChild(el('p', 'sp-sub', 'For the Soul and Reason care team. Sign in with your own account; an administrator gives it access to the desk. Chats and requests you handle are confidential.'));
    if (msg) { var note = el('p', 'ch-err', msg); note.setAttribute('role', 'alert'); c.appendChild(note); }
    var row = el('div', 'sp-row'); var a = el('a', 'btn btn-primary', 'Sign in with your account'); a.href = 'account.html?next=desk'; row.appendChild(a); c.appendChild(row);
    var oc = el('details', 'dk-legacy'); oc.appendChild(el('summary', '', 'Use a name and access code instead')); c.appendChild(oc);
    var f = el('form', 'ch-start'); f.setAttribute('novalidate', '');
    var l1 = el('label', 'ch-lab', 'Your name as set up for the desk'); l1.setAttribute('for', 'dkName'); var i1 = document.createElement('input'); i1.id = 'dkName'; i1.type = 'text'; i1.autocomplete = 'username'; i1.required = true;
    var l2 = el('label', 'ch-lab', 'Your access code'); l2.setAttribute('for', 'dkSecret'); var i2 = document.createElement('input'); i2.id = 'dkSecret'; i2.type = 'password'; i2.autocomplete = 'current-password'; i2.required = true;
    var err = el('p', 'ch-err', ''); err.setAttribute('role', 'alert'); var go = el('button', 'btn btn-primary', 'Sign in'); go.type = 'submit';
    [l1, i1, l2, i2, err, go].forEach(function (x) { f.appendChild(x); });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); err.textContent = ''; cred = { n: i1.value.trim(), s: i2.value }; go.disabled = true;
      api({ action: 'list' }).then(function (j) {
        go.disabled = false;
        if (j.ok) { saveCred(); onDuty = false; desk(); return; }
        cred = null; err.textContent = j.httpStatus === 429 ? 'Too many failed attempts. Please wait ten minutes.' : j.httpStatus === 503 ? 'Live chat is not switched on yet.' : 'Sign-in failed. Check your name and access code.';
      }).catch(function () { go.disabled = false; cred = null; err.textContent = 'Could not reach the service.'; });
    });
    oc.appendChild(f); root.appendChild(c); a.focus();
  }

  var listEl, paneEl, dutyBtn, dutyNote, titleBase = document.title;
  function desk() {
    root.textContent = '';
    var top = el('div', 'dk-top'); var who = el('p', 'dk-who'); who.id = 'dkWho'; top.appendChild(who);
    dutyBtn = el('button', 'btn btn-primary', 'Go on duty'); dutyBtn.type = 'button'; dutyBtn.id = 'dkDuty'; dutyBtn.setAttribute('aria-pressed', 'false'); dutyBtn.addEventListener('click', function () { onDuty = !onDuty; paintDuty(); dutyBtn.disabled = true; api({ action: 'duty', on: onDuty }).catch(function () {}).then(function () { dutyBtn.disabled = false; refresh(); }); });
    var out = el('button', 'btn btn-ghost', 'Sign out'); out.type = 'button'; out.addEventListener('click', function () { api({ action: 'duty', on: false }).catch(function () {}).then(function () { var wasAcct = cred && cred.acct; cred = null; saveCred(); document.title = titleBase; return wasAcct ? acctOut(false) : null; }).then(function () { signIn(); }); });
    top.appendChild(dutyBtn);
    if (cred.acct) { var set = el('a', 'btn btn-ghost', 'Account'); set.href = 'account.html'; top.appendChild(set); }
    top.appendChild(out);
    root.appendChild(top);
    dutyNote = el('p', 'ch-fine'); dutyNote.id = 'dkNote'; dutyNote.setAttribute('role', 'status'); root.appendChild(dutyNote);
    root.appendChild(el('p', 'sp-notice dk-safe', 'Follow your approved safeguarding protocol. If someone describes immediate danger, encourage them to contact local emergency services or someone beside them. This desk cannot contact anyone on their behalf. Never ask for or store more than you need.'));
    var dash = el('div', 'dk-dash'); dash.id = 'dkDash'; dash.setAttribute('aria-label', 'Your dashboard'); root.appendChild(dash);
    var grid = el('div', 'dk-grid'); listEl = el('div', 'dk-list'); listEl.setAttribute('aria-label', 'Chats'); paneEl = el('div', 'dk-pane');
    var h = el('h2', '', 'Chats'); grid.appendChild(listEl); grid.appendChild(paneEl); root.appendChild(grid); paintPane();
    paintDuty(); refresh();
  }
  function paintDuty() {
    dutyBtn.textContent = onDuty ? 'Go off duty' : 'Go on duty'; dutyBtn.setAttribute('aria-pressed', String(onDuty));
    dutyNote.textContent = onDuty ? 'You are on duty and visitors can see that a counsellor is available. Keep this tab open and visible, and go off duty when you stop.' : 'You are off duty. Visitors are not told anyone is available because of you.';
  }
  function refresh() {
    if (!cred) return; clearTimeout(listTimer);
    if (listBusy) return; listBusy = true;
    api({ action: 'list', on: onDuty }).then(function (j) {
      listBusy = false;
      if (j.httpStatus === 401 || j.httpStatus === 429) { cred = null; saveCred(); return signIn('Please sign in again.'); }
      if (!j.ok) { var w = $('dkNote'); if (w) w.textContent = 'Connection problem. You may not be showing as on duty. Retrying…'; }
      else { chats = j.chats || []; lastJ = j; paintList(j); }
      listTimer = setTimeout(refresh, document.hidden ? 8000 : 4000);
    }).catch(function () { listBusy = false; listTimer = setTimeout(refresh, 6000); });
  }
  function paintDash(m) {
    var d = $('dkDash'); if (!d || !m) return; d.textContent = '';
    function tile(label, val, cls, sr) { var t = el('div', 'dk-tile' + (cls ? ' ' + cls : '')); t.appendChild(el('span', 'dk-tv', val)); t.appendChild(el('span', 'dk-tl', label)); if (sr) t.appendChild(el('span', 'ch-sr', sr)); d.appendChild(t); }
    tile('Waiting', String(m.waiting), m.waiting ? 'is-hot' : '');
    tile('Longest wait', m.waiting ? mins(m.longestWaitSec) : '\u2014', m.overTarget ? 'is-over' : '', m.overTarget ? 'Over your ' + mins(m.targetSec) + ' target' : '');
    tile('With you now', String(m.mine), '');
    tile('Taken today', String(m.takenToday), '');
    if (m.overTarget) { var w = el('p', 'dk-over', 'Someone has been waiting longer than the ' + mins(m.targetSec) + ' response target.'); w.setAttribute('role', 'status'); d.appendChild(w); }
  }
  function mins(s) { return s < 90 ? s + 's' : Math.round(s / 60) + ' min'; }
  function paintList(j) {
    var waiting = chats.filter(function (c) { return c.status === 'waiting'; }).length;
    document.title = (waiting ? '(' + waiting + ' waiting) ' : '') + titleBase;
    $('dkWho').textContent = 'Signed in as ' + j.me + (j.colleagues && j.colleagues.length ? ' · On duty now: ' + j.colleagues.join(', ') : ' · Nobody is on duty');
    paintDash(j.summary);
    listEl.textContent = ''; listEl.appendChild(el('h2', 'dk-h', 'Chats (' + waiting + ' waiting)'));
    if (!chats.length) listEl.appendChild(el('p', 'ch-fine', 'No chats right now.'));
    chats.forEach(function (c) {
      var b = el('button', 'dk-item' + (c.id === openId ? ' is-open' : '') + ' dk-' + c.status); b.type = 'button';
      b.appendChild(el('strong', '', c.name || 'Visitor'));
      b.appendChild(el('span', '', c.status === 'waiting' ? 'Waiting ' + mins(c.ageSec) : c.status === 'active' ? 'With ' + (c.mine ? 'you' : c.claimedBy) : 'Ended'));
      b.appendChild(el('span', 'ch-fine', c.count + ' message' + (c.count === 1 ? '' : 's')));
      b.addEventListener('click', function () { openChat(c.id); }); listEl.appendChild(b);
    });
    if (openId) { var cur = chats.filter(function (c) { return c.id === openId; })[0]; if (cur) { lastStatus = cur.status; lastClaim = cur.claimedBy; paintControls(cur); } }
  }

  var logEl, ctl, ta, sendBtn, perr, lastJ = null, noteBox, noteTa, noteSave, noteMsg, noteLoadedFor = null;
  function loadNote(id) {
    if (!noteTa || noteLoadedFor === id) return; noteLoadedFor = id; noteMsg.textContent = 'Loading\u2026';
    api({ action: 'note_get', id: id }).then(function (j) { if (id !== openId) return; if (j.ok) { noteTa.value = j.note || ''; noteTa.disabled = false; noteSave.disabled = false; noteMsg.textContent = j.savedAt ? 'Saved ' + new Date(j.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''; } else { noteTa.disabled = true; noteSave.disabled = true; noteLoadedFor = null; noteMsg.textContent = (j.error && j.error.message) || 'Notes are not available for this chat.'; } })
      .catch(function () { noteLoadedFor = null; noteMsg.textContent = 'Could not load your note.'; });
  }
  function saveNote() {
    if (!openId) return; noteSave.disabled = true; noteMsg.textContent = 'Saving\u2026';
    api({ action: 'note_set', id: openId, text: noteTa.value }).then(function (j) { noteSave.disabled = false; noteMsg.textContent = j.ok ? (j.savedAt ? 'Saved ' + new Date(j.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Note cleared.') : 'NOT saved: ' + ((j.error && j.error.message) || 'please try again.') + ' Your text is still here.'; })
      .catch(function () { noteSave.disabled = false; noteMsg.textContent = 'NOT saved. Check your connection. Your text is still here.'; });
  }
  function paintPane() {
    paneEl.textContent = '';
    if (!openId) { paneEl.appendChild(el('p', 'ch-fine', 'Choose a chat from the list.')); return; }
    ctl = el('div', 'dk-ctl'); paneEl.appendChild(ctl);
    logEl = el('div', 'ch-log'); logEl.setAttribute('role', 'log'); logEl.setAttribute('aria-live', 'polite'); logEl.setAttribute('aria-label', 'Messages'); logEl.tabIndex = 0; paneEl.appendChild(logEl);
    noteBox = el('details', 'dk-note'); noteBox.id = 'dkNoteBox'; var sm = el('summary', '', 'My private notes'); noteBox.appendChild(sm);
    noteBox.appendChild(el('p', 'ch-fine', 'Only you can see these. They are encrypted, never shown to the visitor or to colleagues, and are deleted with the chat.'));
    noteTa = document.createElement('textarea'); noteTa.id = 'dkNoteText'; noteTa.rows = 4; noteTa.maxLength = 2000; noteTa.setAttribute('aria-label', 'Private notes on this chat'); noteTa.disabled = true;
    noteSave = el('button', 'btn btn-ghost', 'Save note'); noteSave.type = 'button'; noteSave.disabled = true; noteMsg = el('p', 'ch-fine'); noteMsg.setAttribute('role', 'status'); noteMsg.id = 'dkNoteMsg';
    [noteTa, noteSave, noteMsg].forEach(function (x) { noteBox.appendChild(x); }); paneEl.appendChild(noteBox);
    noteSave.addEventListener('click', saveNote); noteLoadedFor = null;
    var f = el('form', 'ch-send'); var l = el('label', 'ch-sr', 'Your reply'); l.setAttribute('for', 'dkText'); ta = document.createElement('textarea'); ta.id = 'dkText'; ta.rows = 3; ta.maxLength = 1000;
    sendBtn = el('button', 'btn btn-primary', 'Send'); sendBtn.type = 'submit'; perr = el('p', 'ch-err'); perr.setAttribute('role', 'alert');
    [l, ta, sendBtn, perr].forEach(function (x) { f.appendChild(x); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var t = ta.value.trim(); if (!t) return; perr.textContent = ''; sendBtn.disabled = true;
      api({ action: 'send', id: openId, text: t }).then(function (j) { sendBtn.disabled = false; if (j.ok) { ta.value = ''; readNow(); } else perr.textContent = ((j.error && j.error.message) || 'The message was NOT sent.'); })
        .catch(function () { sendBtn.disabled = false; perr.textContent = 'The message was NOT sent. Check your connection. Your text is still here.'; });
    });
    paneEl.appendChild(f);
  }
  function paintControls(c) {
    if (!ctl) return; ctl.textContent = '';
    ctl.appendChild(el('strong', '', (c.name || 'Visitor') + ' · ' + (c.status === 'closed' ? 'ended' : c.status === 'waiting' ? 'waiting' : 'with ' + (c.mine ? 'you' : c.claimedBy))));
    function act(label, action, cls) { var b = el('button', 'btn ' + (cls || 'btn-ghost'), label); b.type = 'button'; b.addEventListener('click', function () { b.disabled = true; api({ action: action, id: c.id }).then(function (j) { if (!j.ok && perr) perr.textContent = (j.error && j.error.message) || 'That did not work.'; refresh(); readNow(); }); }); ctl.appendChild(b); }
    if (c.status === 'waiting') act('Take this chat', 'claim', 'btn-primary');
    if (c.status === 'active' && c.mine) { act('Hand back to the team', 'release'); act('End chat', 'close'); }
    if (c.mine) loadNote(c.id); else if (noteTa) { noteTa.disabled = true; noteSave.disabled = true; noteMsg.textContent = c.status === 'waiting' ? 'Take this chat to keep private notes on it.' : ''; noteLoadedFor = null; }
    var can = c.status === 'active' && c.mine; if (ta) { ta.disabled = !can; sendBtn.disabled = !can; ta.placeholder = can ? 'Write your reply. Enter sends.' : c.status === 'waiting' ? 'Take this chat to reply.' : ''; }
  }
  function openChat(id) { openId = id; after = 0; if (cred && cred.acct) api({ action: 'resume_set', id: id }).catch(function () {}); paintPane(); var c = chats.filter(function (x) { return x.id === id; })[0]; if (c) paintControls(c); if (lastJ) paintList(lastJ); refresh(); readNow(); }
  function readNow() { clearTimeout(readTimer); if (!openId || readBusy) return; readBusy = true; var id = openId;
    api({ action: 'read', id: id, after: after }).then(function (j) {
      readBusy = false; if (id !== openId) return;
      if (j.ok) { var stick = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 30;
        (j.messages || []).forEach(function (m) { var d = el('div', 'ch-m ch-' + (m.f === 'o' ? 'me' : m.f === 'v' ? 'them' : 'sys')); if (m.f !== 's') d.appendChild(el('span', 'ch-who', (m.f === 'o' ? (m.o || 'You') : 'Visitor') + (m.t ? ' · ' + new Date(m.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''))); d.appendChild(el('span', 'ch-txt', m.x)); logEl.appendChild(d); });
        after = j.next; if (stick || (j.messages || []).length) logEl.scrollTop = logEl.scrollHeight; }
      else if (j.httpStatus === 403 && perr) perr.textContent = (j.error && j.error.message) || '';
      readTimer = setTimeout(readNow, document.hidden ? 8000 : 3000);
    }).catch(function () { readBusy = false; readTimer = setTimeout(readNow, 6000); }); }
  function stopAll() { clearTimeout(listTimer); clearTimeout(readTimer); openId = null; }
  window.addEventListener('pagehide', function () { /* a closing tab simply stops the heartbeat; duty lapses on its own */ });
  // Where this counsellor left off: reopen the chat they had open (never goes on duty by itself).
  function enter(note) {
    onDuty = false; desk();
    api({ action: 'resume_get' }).then(function (j) { if (j && j.ok && j.openId) { var w = $('dkNote'); openChat(j.openId); if (w) w.textContent = 'Welcome back. The chat you had open has been reopened. You are off duty until you choose otherwise.'; } else if (note && $('dkNote')) $('dkNote').textContent = note; }).catch(function () {});
  }
  function acctOut(everywhere) { try { localStorage.removeItem('sr_acct_hint'); } catch (e) {} return acct({ action: 'logout', everywhere: !!everywhere }).catch(function () {}); }

  /* Requests the admin assigned to this counsellor, and nobody else's (checked on the server). */
  var CH = { text: 'Text conversation', voice: 'Voice call', appointment: 'Appointment' };
  function requestsPanel() {
    var c = el('section', 'sp-card dk-card dk-req'); c.setAttribute('aria-labelledby', 'dkReqH');
    var h = el('h2', '', 'Edifying Room requests assigned to you'); h.id = 'dkReqH'; c.appendChild(h);
    var list = el('div', 'dk-req-list'); c.appendChild(list); var msg = el('p', 'ch-fine'); msg.setAttribute('role', 'status'); c.appendChild(msg);
    function load() {
      acct({ action: 'desk_requests' }).then(function (j) {
        list.textContent = '';
        if (!j.ok) { msg.textContent = (j.error && j.error.message) || 'Could not load requests.'; return; }
        if (!j.requests.length) { msg.textContent = j.note || 'Nothing is assigned to you right now.'; return; }
        msg.textContent = '';
        j.requests.forEach(function (r) {
          var d = el('details', 'dk-req-item' + (r.handled ? ' is-done' : '')); var sm = el('summary');
          sm.appendChild(el('strong', '', r.ref)); sm.appendChild(document.createTextNode(' · ' + (CH[r.channel] || 'Request') + (r.at ? ' · ' + new Date(r.at).toLocaleString() : '') + (r.handled ? ' · answered' : '')));
          d.appendChild(sm);
          if (r.unreadable) { d.appendChild(el('p', 'ch-err', 'This one could not be decrypted.')); list.appendChild(d); return; }
          [['Name', r.name || '(not given)'], ['Reply to', r.email], ['Spoken to us before', r.previous || '-'], ['Access needs', r.access || '-'], ['Preferred times', r.times || '-']].forEach(function (x) { var p = el('p', 'dk-req-f'); p.appendChild(el('span', '', x[0] + ': ')); p.appendChild(document.createTextNode(x[1])); d.appendChild(p); });
          d.appendChild(el('p', 'dk-req-text', r.text || '(nothing written)'));
          if (!r.handled) { var b = el('button', 'btn btn-ghost', 'Mark as answered'); b.type = 'button'; b.addEventListener('click', function () { b.disabled = true; acct({ action: 'desk_handled', ref: r.ref }).then(function (y) { if (y.ok) load(); else { b.disabled = false; msg.textContent = (y.error && y.error.message) || 'Could not save.'; } }); }); d.appendChild(b); }
          list.appendChild(d);
        });
      }).catch(function () { msg.textContent = 'Could not reach the service.'; });
    }
    load(); return c;
  }
  // Live chat switched off: the desk still shows this counsellor their assigned requests.
  function requestsOnly(user) {
    stopAll(); root.textContent = '';
    var top = el('div', 'dk-top'); top.appendChild(el('p', 'dk-who', 'Signed in as ' + user.name));
    var set = el('a', 'btn btn-ghost', 'Account'); set.href = 'account.html'; top.appendChild(set);
    var out = el('button', 'btn btn-ghost', 'Sign out'); out.type = 'button'; out.addEventListener('click', function () { acctOut(false).then(function () { signIn(); }); }); top.appendChild(out);
    root.appendChild(top);
    root.appendChild(el('p', 'ch-fine', 'Live chat is switched off at the moment, so there is no chat queue.'));
    root.appendChild(requestsPanel());
  }
  if (/^#t=/.test(location.hash || '')) { try { history.replaceState(null, '', location.pathname); } catch (e) {} }
  cred = loadCred();
  if (cred) { onDuty = false; desk(); }
  else if (!/(?:^|;\s*)sr_in=1/.test(document.cookie)) signIn();
  else {
    root.textContent = 'Checking your account\u2026';
    acct({ action: 'me' }).then(function (m) {
      if (!m.ok) return signIn();
      if (m.user.role === 'member') return signIn('Your account (@' + m.user.username + ') does not have access to the desk. If you are on the care team, ask to join from your account settings, and an administrator will approve it.');
      cred = { acct: true, n: m.user.name };
      return api({ action: 'list' }).then(function (j) {
        if (j.ok) { enter(); root.appendChild(requestsPanel()); return; }
        if (j.httpStatus === 503) return requestsOnly(m.user);
        cred = null; signIn((j.error && j.error.message) || 'Could not open the desk.');
      });
    }).catch(function () { signIn('Could not reach the service.'); });
  }
})();
