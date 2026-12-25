/* Edifying Room entry: floating button + private request dialog.
   Honest by design: if intake is not switched on, the dialog says so and offers only what really works (email). Nothing typed is stored in the browser. */
(function(){
  'use strict';
  var btn = document.getElementById('trFab'); if (!btn) return;
  var MAIL = 'soulandreason2026@gmail.com';
  var dlg, body, lastFocus, open = null, state = { open: false, checked: false }, sending = false, about = '';
  var WELCOME = ['Welcome to the Edifying Room.',
    'Sometimes, what a person carries is difficult to explain, and sometimes, all that is needed at first is a place where someone is willing to listen.',
    'You do not have to arrange your thoughts perfectly before speaking. You may begin wherever you are comfortable.',
    'A member of our receiving team will attend to your request, subject to availability.'];
  function el(t, c, x){ var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function uuid(){ var a = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(a); return Array.prototype.map.call(a, function(b){ return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function build(){
    dlg = el('div', 'tr-overlay'); dlg.hidden = true;
    var box = el('div', 'tr-box'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'trTitle'); box.tabIndex = -1;
    var x = el('button', 'tr-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close the Edifying Room'); x.addEventListener('click', close);
    body = el('div', 'tr-body'); body.id = 'trBody'; box.appendChild(x); box.appendChild(body); dlg.appendChild(box); document.body.appendChild(dlg);
    dlg.addEventListener('mousedown', function(e){ if (e.target === dlg) close(); });
    dlg.addEventListener('keydown', function(e){
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return; var f = box.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),textarea,select'); f = Array.prototype.filter.call(f, function(n){ return n.offsetParent !== null; });
      if (!f.length) return; var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    });
  }
  function head(t){ var h = el('h2', 'tr-h', t); h.id = 'trTitle'; return h; }
  function emergency(){ var p = el('p', 'tr-emerg'); p.appendChild(el('strong', '', 'In immediate danger? ')); p.appendChild(document.createTextNode('Contact your local emergency services now. The Edifying Room is not an emergency or clinical service.')); return p; }
  function opt(title, sub, fn){ var b = el('button', 'tr-opt'); b.type = 'button'; b.appendChild(el('strong', '', title)); b.appendChild(el('span', '', sub)); b.addEventListener('click', fn); return b; }
  function mailLink(txt){ var a = el('a', 'tr-link', txt || 'Email the team'); a.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Soul and Reason Edifying Room') + '&body=' + encodeURIComponent('Hello Soul and Reason, I am writing to you through the Soul and Reason Edifying Room.\n\n'); return a; }
  function show(node, focusSel){ body.textContent = ''; body.appendChild(node); var f = focusSel && body.querySelector(focusSel); var t = f || document.getElementById('trTitle'); t.setAttribute('tabindex', '-1'); t.focus(); body.scrollTop = 0; }

  function welcome(){
    var w = el('div'); w.appendChild(head(WELCOME[0]));
    WELCOME.slice(1).forEach(function(t){ w.appendChild(el('p', 'tr-p', t)); });
    var note = el('p', 'tr-note'); note.appendChild(el('strong', '', 'Before you begin. ')); note.appendChild(document.createTextNode('What you share is confidential. We will not share it without your permission unless someone is at risk of serious harm or the law requires it, and we will tell you first wherever we safely can. This is human listening and guidance, not clinical treatment or an emergency service. '));
    var rd = el('a', 'tr-link', 'How the Edifying Room works'); rd.href = 'edifying-room.html'; note.appendChild(rd); w.appendChild(note);
    w.appendChild(emergency());
    var list = el('div', 'tr-opts');
    if (!state.checked) { list.appendChild(el('p', 'tr-status', 'Checking whether requests are open…')); }
    else if (state.open) {
      w.appendChild(el('p', 'tr-status', 'Requests are read by a person, subject to availability. We do not promise an immediate reply.'));
      list.appendChild(opt('Request a private text conversation', 'A member of the team writes back to you.', function(){ form('text'); }));
      list.appendChild(opt('Request a voice conversation', 'Ask for a call. It happens only if you both agree.', function(){ form('voice'); }));
      list.appendChild(opt('Ask for an appointment', 'Tell us when suits you.', function(){ form('appointment'); }));
    } else {
      w.appendChild(el('p', 'tr-status', 'Online requests are not open yet, and voice calls and booking are not available. Nothing you type here can be sent. Live text chat has its own section on this page, and shows whether anyone is on duty. A person does read email.'));
      list.appendChild(opt('Write to the team by email', 'Opens your email app. Only what you choose to write is sent.', function(){ window.location.href = mailLink().href; }));
    }
    list.appendChild(opt('I am not ready to talk', 'Read more, or leave. Nothing is collected.', notReady));
    w.appendChild(list); show(w, '.tr-opt');
  }
  function notReady(){
    var w = el('div'); w.appendChild(head('That is completely fine.'));
    w.appendChild(el('p', 'tr-p', 'You do not need to explain anything, give your name, or decide anything today. Nothing has been collected from you.'));
    var a = el('a', 'btn btn-primary tr-btn', 'Read how the Edifying Room works'); a.href = 'edifying-room.html'; w.appendChild(a);
    var b = el('button', 'btn btn-ghost tr-btn', 'Close'); b.type = 'button'; b.addEventListener('click', close); w.appendChild(b); w.appendChild(emergency()); show(w);
  }
  function field(id, label, ctrl, hint){ var d = el('div', 'tr-f'); var l = el('label', '', label); l.htmlFor = id; d.appendChild(l); if (hint) { var h = el('span', 'tr-hint', hint); h.id = id + 'H'; ctrl.setAttribute('aria-describedby', h.id); d.appendChild(h); } ctrl.id = id; d.appendChild(ctrl); return d; }
  function input(type, max){ var i = el('input'); i.type = type; i.maxLength = max; i.autocomplete = 'off'; return i; }
  function form(channel){
    var f = el('form', 'tr-form'); f.noValidate = true; var idem = uuid();
    f.appendChild(head(channel === 'voice' ? 'Request a voice conversation' : channel === 'appointment' ? 'Ask for an appointment' : 'Request a private conversation'));
    f.appendChild(el('p', 'tr-p', 'Only your email address and the agreement below are needed. Everything else is optional, and you can leave the message empty.'));
    var err = el('div', 'tr-err'); err.setAttribute('role', 'alert'); f.appendChild(err);
    var email = input('email', 254); email.inputMode = 'email'; email.autocomplete = 'email'; f.appendChild(field('trEmail', 'Email address we can reply to', email, 'Used only to reply to this request. We will not put anything private in the subject line.'));
    var name = input('text', 80); f.appendChild(field('trName', 'What should we call you? (optional)', name));
    var prev = el('select'); [['', 'Prefer not to say'], ['no', 'No, this is my first time'], ['yes', 'Yes, I have before'], ['unsure', 'Not sure']].forEach(function(o){ var op = el('option', '', o[1]); op.value = o[0]; prev.appendChild(op); }); f.appendChild(field('trPrev', 'Have you spoken with us before? (optional)', prev));
    if (channel === 'appointment') { var tm = input('text', 200); f.appendChild(field('trTimes', 'Days or times that suit you', tm, 'Include your time zone.')); }
    var desc = el('textarea'); desc.rows = 5; desc.maxLength = 1500; if (about) desc.value = 'What I am carrying: ' + about + '\n\n'; f.appendChild(field('trDesc', 'Anything you would like us to know first? (optional)', desc, 'You do not have to explain. Share only what you are comfortable with.'));
    var acc = input('text', 300); f.appendChild(field('trAcc', 'Anything that would make talking easier? (optional)', acc, 'For example a preferred language, or an accessibility need.'));
    var hp = el('div', 'tr-hp'); hp.setAttribute('aria-hidden', 'true'); var hi = el('input'); hi.type = 'text'; hi.name = 'website'; hi.tabIndex = -1; hi.autocomplete = 'off'; hp.appendChild(hi); f.appendChild(hp);
    var c = el('fieldset', 'tr-f tr-consent'); c.appendChild(el('legend', '', 'Before you send'));
    var ul = el('ul'); ['This is a human listening and guidance service, not clinical treatment or an emergency service.',
      'Your request is read by authorised members of the receiving team only. It is not used for advertising, profiling or AI training.',
      'It is stored encrypted and kept until the receiving team deletes it. You can ask for it to be deleted at any time.',
      'Confidentiality has limits: we may need to act or share information if someone is at risk of serious harm, or if the law requires it.',
      'You can end the conversation, or ask for someone else, at any time.'].forEach(function(t){ ul.appendChild(el('li', '', t)); }); c.appendChild(ul);
    var cl = el('label', 'tr-radio'); var ck = el('input'); ck.type = 'checkbox'; ck.id = 'trConsent'; cl.appendChild(ck); cl.appendChild(document.createTextNode(' I understand and agree.')); c.appendChild(cl); f.appendChild(c);
    var row = el('div', 'tr-row'); var send = el('button', 'btn btn-primary tr-btn', 'Send my request'); send.type = 'submit'; var back = el('button', 'btn btn-ghost tr-btn', 'Back'); back.type = 'button'; back.addEventListener('click', welcome); row.appendChild(send); row.appendChild(back); f.appendChild(row);
    f.appendChild(emergency());
    f.addEventListener('submit', function(e){
      e.preventDefault(); if (sending) return; err.textContent = '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) { err.textContent = 'Please enter an email address we can reply to.'; email.focus(); return; }
      if (!ck.checked) { err.textContent = 'Please tick the box to confirm you have read this.'; ck.focus(); return; }
      sending = true; send.disabled = true; send.textContent = 'Sending…';
      var payload = { consent: true, channel: channel, email: email.value.trim(), name: name.value, previous: prev.value, description: desc.value, access: acc.value, times: (f.querySelector('#trTimes') || {}).value || '', website: hi.value, idem: idem };
      var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function(){ if (ctl) ctl.abort(); }, 15000);
      fetch('/api/tearing-room', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Clarity-Client': '1' }, body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined, cache: 'no-store' })
        .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return { s: r.status, j: j }; }); })
        .then(function(o){ clearTimeout(to); sending = false;
          if (o.s === 200 && o.j.ok) return done(o.j.ref);
          send.disabled = false; send.textContent = 'Send my request';
          var m = (o.j && o.j.error && o.j.error.message) || 'Your request was not received.';
          err.textContent = m + ' Your message is still here. You can try again, or email us instead.'; err.appendChild(document.createTextNode(' ')); err.appendChild(mailLink());
        })
        .catch(function(){ clearTimeout(to); sending = false; send.disabled = false; send.textContent = 'Send my request'; err.textContent = 'We could not reach the service, so your request was NOT sent. Your message is still here. Check your connection and try again, or '; err.appendChild(mailLink('email us instead')); err.appendChild(document.createTextNode('.')); });
    });
    show(f, '#trEmail');
  }
  function done(ref){
    var w = el('div'); w.appendChild(head('Your request has been received.'));
    w.appendChild(el('p', 'tr-p', 'A member of the receiving team will read it and reply by email, subject to availability. We cannot promise a time. Your reference is:'));
    w.appendChild(el('p', 'tr-ref', ref));
    w.appendChild(el('p', 'tr-p', 'Keep this reference private. If you do not hear back and you need support sooner, use the email link on the Edifying Room page, or contact your local emergency services if you are in danger.'));
    var b = el('button', 'btn btn-primary tr-btn', 'Close'); b.type = 'button'; b.addEventListener('click', close); w.appendChild(b); show(w);
  }
  function check(){
    var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function(){ if (ctl) ctl.abort(); }, 4000);
    return fetch('/api/tearing-room', { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function(r){ return r.ok ? r.json() : {}; }).then(function(j){ clearTimeout(to); state.open = !!(j && j.open); state.checked = true; }).catch(function(){ clearTimeout(to); state.open = false; state.checked = true; });
  }
  function openDlg(){
    if (!dlg) build(); lastFocus = document.activeElement; state.checked = false; dlg.hidden = false; document.documentElement.classList.add('tr-lock'); open = true;
    Array.prototype.forEach.call(document.body.children, function(n){ if (n !== dlg && n.tagName !== 'SCRIPT' && !n.inert) { n.inert = true; n._trInert = true; } });
    welcome(); check().then(function(){ if (open && body.querySelector('.tr-status') && !body.querySelector('form')) welcome(); });
  }
  function close(){
    if (!dlg || dlg.hidden) return; dlg.hidden = true; open = false; sending = false; body.textContent = ''; document.documentElement.classList.remove('tr-lock');
    Array.prototype.forEach.call(document.body.children, function(n){ if (n._trInert) { n.inert = false; n._trInert = false; } });
    try { if (lastFocus && lastFocus.focus) lastFocus.focus(); } catch (e) {}
  }
  btn.addEventListener('click', function(e){ e.preventDefault(); about = ''; openDlg(); });
  document.addEventListener('click', function(e){ var a = e.target.closest && e.target.closest('[data-tearing-room]'); if (a) { e.preventDefault(); about = a.getAttribute('data-about') || ''; openDlg(); } });
})();
