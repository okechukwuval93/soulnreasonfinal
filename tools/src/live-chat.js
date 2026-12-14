/* Live text chat (visitor side). Plain DOM, text only (never innerHTML for user content). */
(function () {
  'use strict';
  var sec = document.getElementById('tr-chat'); if (!sec) return;
  var statusEl = document.getElementById('chatStatus'), mount = document.getElementById('chatMount'), rowCell = document.getElementById('chatRow');
  var KEY = 'sr_chat', sess = null, timer = null, busy = false, fails = 0, status = 'waiting', lastNext = 0, ret = 24;
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function load() { try { var j = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (j && /^[a-f0-9]{16}$/.test(j.id) && j.token) return j; } catch (e) {} return null; }
  function save() { try { if (sess) sessionStorage.setItem(KEY, JSON.stringify(sess)); else sessionStorage.removeItem(KEY); } catch (e) {} }
  function api(body) {
    return fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Clarity-Client': '1' }, body: JSON.stringify(body), cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: { code: 'server', message: 'Something went wrong.' } }; }).then(function (j) { j.httpStatus = r.status; return j; }); });
  }
  function say(t) { statusEl.textContent = t; }
  function setRow(t) { if (rowCell) rowCell.textContent = t; }

  function showGate(state) {
    mount.hidden = false; mount.textContent = '';
    if (state === 'closed') { say('Live chat is not open yet. Please send a written request when it is open, or email the team.'); setRow('Not available yet.'); mount.hidden = true; return; }
    if (state === 'noduty') {
      say('Live chat is switched on, but no counsellor is on duty right now, so a chat cannot be started. Please check again later, or email the team.');
      setRow('Switched on, but no one is on duty right now.');
      var b = el('button', 'btn btn-ghost', 'Check again'); b.type = 'button'; b.addEventListener('click', init); mount.appendChild(b); return;
    }
    say('A counsellor is on duty. You can start a chat. We cannot promise how quickly they will reply, and a chat is not an emergency service.');
    setRow('Open now. A counsellor is on duty.');
    var f = el('form', 'ch-start'); f.setAttribute('novalidate', '');
    var nl = el('label', 'ch-lab', 'A first name to call you (optional)'); var ni = document.createElement('input'); ni.type = 'text'; ni.maxLength = 40; ni.autocomplete = 'off'; ni.id = 'chName'; nl.setAttribute('for', 'chName'); f.appendChild(nl); f.appendChild(ni);
    var hp = el('div', 'ch-hp'); hp.setAttribute('aria-hidden', 'true'); var hi = document.createElement('input'); hi.type = 'text'; hi.tabIndex = -1; hi.autocomplete = 'off'; hi.name = 'website'; hp.appendChild(hi); f.appendChild(hp);
    var cl = el('label', 'ch-opt ch-consent'); var ci = document.createElement('input'); ci.type = 'checkbox'; ci.id = 'chConsent'; cl.appendChild(ci);
    cl.appendChild(document.createTextNode(' I understand this is a text chat with a member of the receiving team, not clinical treatment or an emergency service. What I share is confidential, but if someone is at risk of serious harm or the law requires it, it may have to be shared, and we will tell you first wherever we safely can. Messages are deleted automatically after ' + ret + ' hours. I can end the chat and delete it at any time.'));
    f.appendChild(cl);
    var err = el('p', 'ch-err'); err.setAttribute('role', 'alert'); f.appendChild(err);
    var go = el('button', 'btn btn-primary', 'Start chat'); go.type = 'submit'; f.appendChild(go);
    f.addEventListener('submit', function (e) {
      e.preventDefault(); err.textContent = '';
      if (!ci.checked) { err.textContent = 'Please read and agree to how this chat works.'; return; }
      go.disabled = true; go.textContent = 'Starting…';
      api({ action: 'start', consent: true, name: ni.value, website: hi.value }).then(function (j) {
        if (j.ok && j.id) { sess = { id: j.id, token: j.token }; lastNext = 0; save(); showChat(); return; }
        go.disabled = false; go.textContent = 'Start chat'; err.textContent = (j.error && j.error.message) || 'We could not start the chat.';
        if (j.error && j.error.code === 'no_one_on_duty') init();
      }).catch(function () { go.disabled = false; go.textContent = 'Start chat'; err.textContent = 'We could not reach the service, so no chat was started.'; });
    });
    mount.appendChild(f);
  }

  var log, ta, sendBtn, hdr, note;
  function showChat() {
    mount.hidden = false; mount.textContent = ''; lastNext = 0; status = 'waiting';
    hdr = el('p', 'ch-hdr'); hdr.setAttribute('role', 'status'); hdr.setAttribute('aria-live', 'polite'); mount.appendChild(hdr);
    note = el('p', 'ch-fine', 'Keep this tab open: closing it ends your access to this chat. If you are in immediate danger, contact your local emergency services now.'); mount.appendChild(note);
    log = el('div', 'ch-log'); log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-label', 'Chat messages'); log.tabIndex = 0; mount.appendChild(log);
    var f = el('form', 'ch-send'); var l = el('label', 'ch-sr', 'Your message'); l.setAttribute('for', 'chText'); ta = document.createElement('textarea'); ta.id = 'chText'; ta.rows = 3; ta.maxLength = 1000; ta.placeholder = 'Write here. Enter sends, Shift+Enter makes a new line.';
    sendBtn = el('button', 'btn btn-primary', 'Send'); sendBtn.type = 'submit';
    var errp = el('p', 'ch-err'); errp.setAttribute('role', 'alert'); errp.id = 'chErr';
    f.appendChild(l); f.appendChild(ta); f.appendChild(sendBtn); f.appendChild(errp);
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var t = ta.value.trim(); if (!t || status === 'closed') return; errp.textContent = ''; sendBtn.disabled = true;
      api({ action: 'send', id: sess.id, token: sess.token, text: t }).then(function (j) {
        sendBtn.disabled = false;
        if (j.ok) { ta.value = ''; poll(true); ta.focus(); } else { errp.textContent = (j.error && j.error.message) || 'That message was NOT sent.'; if (j.error && (j.error.code === 'closed' || j.error.code === 'no_chat')) poll(true); }
      }).catch(function () { sendBtn.disabled = false; errp.textContent = 'That message was NOT sent. Please check your connection and try again. Your text is still here.'; });
    });
    mount.appendChild(f);
    var acts = el('div', 'ch-acts');
    var end = el('button', 'btn btn-ghost', 'End chat'); end.type = 'button'; end.addEventListener('click', function () { finish(false); });
    var del = el('button', 'btn btn-ghost', 'End chat and delete it now'); del.type = 'button'; del.addEventListener('click', function () { finish(true); });
    acts.appendChild(end); acts.appendChild(del); mount.appendChild(acts);
    say('You are in a live chat.'); setRow('In use. A counsellor is on duty.'); poll(true); ta.focus();
  }
  function finish(erase) {
    if (!sess) return; var s = sess;
    api({ action: 'close', id: s.id, token: s.token, erase: erase }).then(function (j) {
      if (!j.ok && j.httpStatus !== 404) { var e = document.getElementById('chErr'); if (e) e.textContent = 'We could not end the chat just now. Please try again.'; return; }
      sess = null; save(); stop(); mount.textContent = '';
      var p = el('p', 'ch-done', erase ? 'The chat has ended and its messages have been deleted from our store.' : 'The chat has ended. Its messages will be deleted automatically within ' + ret + ' hours.'); p.setAttribute('role', 'status'); mount.appendChild(p);
      var again = el('button', 'btn btn-ghost', 'Back'); again.type = 'button'; again.addEventListener('click', init); mount.appendChild(again);
    }).catch(function () { var e = document.getElementById('chErr'); if (e) e.textContent = 'We could not reach the service, so the chat was not ended. Please try again.'; });
  }
  function stamp(t) { if (!t) return ''; try { return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function addMsg(m) {
    var d = el('div', 'ch-m ch-' + (m.f === 'v' ? 'me' : m.f === 'o' ? 'them' : 'sys'));
    if (m.f !== 's') d.appendChild(el('span', 'ch-who', (m.f === 'v' ? 'You' : (m.o || 'Counsellor')) + (m.t ? ' · ' + stamp(m.t) : '')));
    d.appendChild(el('span', 'ch-txt', m.x)); log.appendChild(d);
  }
  function poll(now) {
    if (!sess || busy) return; busy = true;
    api({ action: 'poll', id: sess.id, token: sess.token, after: lastNext }).then(function (j) {
      busy = false;
      if (j.httpStatus === 404) { sess = null; save(); stop(); mount.textContent = ''; say('That chat has ended or has expired.'); var b = el('button', 'btn btn-ghost', 'Back'); b.type = 'button'; b.addEventListener('click', init); mount.appendChild(b); return; }
      if (!j.ok) { fails++; hdr.textContent = 'Connection problem. Messages may be delayed. We are still trying.'; schedule(); return; }
      fails = 0; var stick = log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
      (j.messages || []).forEach(addMsg); lastNext = j.next; if (stick || lastNext) log.scrollTop = log.scrollHeight;
      status = j.status; save();
      if (j.status === 'closed') { hdr.textContent = 'This chat has ended.'; ta.disabled = true; sendBtn.disabled = true; stop(); return; }
      if (j.status === 'active') hdr.textContent = (j.operator || 'A counsellor') + ' is with you.';
      else if (!j.onDuty) hdr.textContent = 'Waiting. No counsellor appears to be on duty right now. You can keep waiting, end the chat, or email the team.';
      else if (j.waitingSec > 300) hdr.textContent = 'Still waiting (about ' + Math.round(j.waitingSec / 60) + ' minutes). Nobody has joined yet. You can keep waiting, end the chat, or email the team.';
      else hdr.textContent = 'Waiting for a counsellor to join. We cannot promise how long this will take.';
      schedule();
    }).catch(function () { busy = false; fails++; if (hdr) hdr.textContent = 'Connection problem. Messages may be delayed. We are still trying.'; schedule(); });
  }
  function schedule() { stop(); var ms = document.hidden ? 12000 : Math.min(15000, 3000 + fails * 2000); timer = setTimeout(function () { poll(); }, ms); }
  function stop() { if (timer) { clearTimeout(timer); timer = null; } }
  document.addEventListener('visibilitychange', function () { if (sess && !document.hidden) { stop(); poll(true); } });

  function init() {
    stop(); sess = load();
    if (sess) { say('You have a chat in progress in this tab.'); showChat(); return; }
    fetch('/api/chat', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.open) return showGate('closed'); if (j.retentionHours) ret = j.retentionHours; showGate(j.onDuty ? 'open' : 'noduty');
    }).catch(function () { showGate('closed'); });
  }
  init();
})();
