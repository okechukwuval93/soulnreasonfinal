/* Clarity Desk: "Speak to someone". A private request to the team, sent through the Edifying Room's own intake
   (/api/tearing-room), so it is encrypted, kept until the team deletes it, and appears in admin like any other request.
   This is the ONLY part of the Clarity Desk that sends anything, and only when the visitor presses Send.
   It says "received" only after the server confirms it saved the request. Nothing typed here is stored in the browser. */
(function(){
  'use strict';
  var MAIL = 'soulandreason2026@gmail.com';
  var TOPICS = [['', 'Prefer not to say'], ['listen', 'I would like someone to listen'], ['prayer', 'I would like prayer'], ['decision', 'A decision I am facing'],
    ['faith', 'Faith and doubt'], ['relationships', 'Relationships'], ['grief', 'Grief or loss'], ['other', 'Something else']];
  var WAYS = [['text', 'Reply to me by email', 'A member of the team writes back to you.'], ['voice', 'I would like a call', 'Only if you both agree. You can arrange it by email first.'], ['appointment', 'Book a time to talk', 'Tell us which days or times suit you.']];
  var CONSENT = ['This is a human listening and guidance service, not clinical treatment or an emergency service.',
    'Your request is read by authorised members of the receiving team only. It is not used for advertising, profiling or AI training.',
    'It is stored encrypted and kept until the receiving team deletes it. You can ask for it to be deleted at any time.',
    'Confidentiality has limits: we may need to act or share information if someone is at risk of serious harm, or if the law requires it.',
    'You can end the conversation, or ask for someone else, at any time.'];
  var state = { checked: false, open: false };

  function el(t, c, x){ var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function uuid(){ var a = new Uint8Array(16); window.crypto.getRandomValues(a); return Array.prototype.map.call(a, function(b){ return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function mailLink(text){ var a = el('a', null, text || 'email the team'); a.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Soul and Reason: I would like to talk'); return a; }
  function field(id, label, ctrl, hint){
    var d = el('div', 'gd-field'), l = el('label', null, label); l.htmlFor = id; d.appendChild(l);
    if (hint){ var h = el('span', 'gd-hint', hint); h.id = id + '-h'; ctrl.setAttribute('aria-describedby', h.id); d.appendChild(h); }
    ctrl.id = id; d.appendChild(ctrl); return d;
  }

  // Are online requests switched on? Asked once per page; a failure counts as "not open", so nobody is told a request can be sent when it cannot.
  function check(){
    if (state.checked) return Promise.resolve(state.open);
    var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function(){ if (ctl) ctl.abort(); }, 5000);
    return fetch('/api/tearing-room', { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function(r){ return r.ok ? r.json() : {}; })
      .then(function(j){ clearTimeout(to); state.checked = true; state.open = !!(j && j.open); return state.open; },
            function(){ clearTimeout(to); return false; });   // not remembered, so it is asked again next time
  }

  /* opts: { path, pathTitle, notes, detect(text) -> category|null, crisis(category) -> node, onDone(ref), onBack() } */
  function mount(box, opts){
    var holder = el('div', 'gd-speak'); box.appendChild(holder);
    holder.appendChild(el('p', 'gd-status', 'Checking whether online requests are open…'));
    check().then(function(open){ holder.textContent = ''; if (open) form(holder, opts); else closed(holder); });
    return holder;
  }

  function closed(holder){
    var p = el('p', null, 'Online requests are not open yet, so nothing typed here could be sent. A person does read email and WhatsApp: ');
    var a = el('a', null, 'reach us directly'); a.href = 'edifying-room.html#talk-to-a-person'; p.appendChild(a);
    p.appendChild(document.createTextNode(', or ')); p.appendChild(mailLink()); p.appendChild(document.createTextNode('.'));
    holder.appendChild(p);
  }

  function form(holder, opts){
    var idem = uuid(), sending = false;
    var f = el('form', 'gd-form'); f.noValidate = true;
    f.appendChild(el('p', 'gd-sub', 'Only your email address and the agreement at the end are needed. Everything else is optional.'));
    var err = el('div', 'gd-err'); err.setAttribute('role', 'alert'); f.appendChild(err);

    var topic = el('select'); TOPICS.forEach(function(t){ var o = el('option', null, t[1]); o.value = t[0]; topic.appendChild(o); });
    f.appendChild(field('sp-topic', 'What is it about?', topic));

    var ways = el('fieldset', 'gd-field'); ways.appendChild(el('legend', null, 'How would you like us to respond?'));
    WAYS.forEach(function(w, i){
      var l = el('label', 'gd-radio'), r = el('input'); r.type = 'radio'; r.name = 'sp-way'; r.value = w[0]; if (!i) r.checked = true;
      l.appendChild(r); var t = el('span'); t.appendChild(el('strong', null, w[1])); t.appendChild(el('span', null, w[2])); l.appendChild(t); ways.appendChild(l);
      r.addEventListener('change', function(){ times.hidden = r.value !== 'appointment' || !r.checked; });
    });
    f.appendChild(ways);
    var tm = el('input'); tm.type = 'text'; tm.maxLength = 200; tm.autocomplete = 'off';
    var times = field('sp-times', 'Days or times that suit you', tm, 'Include your time zone.'); times.hidden = true; f.appendChild(times);

    var email = el('input'); email.type = 'email'; email.maxLength = 254; email.autocomplete = 'email'; email.inputMode = 'email'; email.required = true;
    f.appendChild(field('sp-email', 'Email address we can reply to', email, 'Used only to reply to this request.'));
    var name = el('input'); name.type = 'text'; name.maxLength = 80; name.autocomplete = 'off';
    f.appendChild(field('sp-name', 'What should we call you? (optional)', name));

    var msg = el('textarea'); msg.rows = 5; msg.maxLength = 1500;
    f.appendChild(field('sp-msg', 'Anything you would like us to know first? (optional)', msg, 'Share only what you are comfortable with.'));
    var inc = null;
    if (opts.notes){
      var il = el('label', 'gd-check'); inc = el('input'); inc.type = 'checkbox';
      il.appendChild(inc); il.appendChild(document.createTextNode(' Include my answers from the guided path "' + opts.pathTitle + '"'));
      f.appendChild(il);
    }
    var warn = el('div'); f.appendChild(warn);

    var hp = el('div', 'gd-hp'); hp.setAttribute('aria-hidden', 'true'); var hi = el('input'); hi.type = 'text'; hi.name = 'website'; hi.tabIndex = -1; hi.autocomplete = 'off'; hp.appendChild(hi); f.appendChild(hp);

    var c = el('fieldset', 'gd-field gd-consent'); c.appendChild(el('legend', null, 'Before you send'));
    var ul = el('ul', 'gd-list'); CONSENT.forEach(function(t){ ul.appendChild(el('li', null, t)); }); c.appendChild(ul);
    var cl = el('label', 'gd-check'), ck = el('input'); ck.type = 'checkbox'; ck.id = 'sp-consent'; cl.appendChild(ck); cl.appendChild(document.createTextNode(' I understand and agree.')); c.appendChild(cl);
    f.appendChild(c);

    var row = el('div', 'gd-nav'), back = el('button', 'cd-btn ghost', 'Back'); back.type = 'button'; back.addEventListener('click', opts.onBack);
    var send = el('button', 'cd-btn', 'Send my request'); send.type = 'submit'; row.appendChild(back); row.appendChild(send); f.appendChild(row);

    function message(){
      var m = msg.value.trim();
      if (inc && inc.checked) m = (m ? m + '\n\n' : '') + 'From the guided path:\n' + opts.notes;
      return m.slice(0, 1500);
    }
    // Words that suggest danger do not stop the request (reaching a person is the right thing), but emergency help is shown first.
    function screen(){
      warn.textContent = '';
      var cat = opts.detect && opts.detect(msg.value + ' ' + (inc && inc.checked ? opts.notes : ''));
      if (cat && opts.crisis) warn.appendChild(opts.crisis(cat));
      return cat;
    }
    msg.addEventListener('blur', screen);

    f.addEventListener('submit', function(e){
      e.preventDefault(); if (sending) return; err.textContent = '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) { err.textContent = 'Please enter an email address we can reply to.'; email.focus(); return; }
      if (!ck.checked) { err.textContent = 'Please tick the box to confirm you have read how this works.'; ck.focus(); return; }
      screen();
      var way = f.querySelector('input[name="sp-way"]:checked');
      sending = true; send.disabled = true; send.textContent = 'Sending…';
      var payload = { consent: true, channel: way ? way.value : 'text', category: topic.value, email: email.value.trim(), name: name.value, description: message(),
        times: way && way.value === 'appointment' ? tm.value : '', source: 'desk', path: opts.path || '', website: hi.value, idem: idem };
      var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function(){ if (ctl) ctl.abort(); }, 15000);
      function again(text){
        sending = false; send.disabled = false; send.textContent = 'Send my request';
        err.textContent = text + ' What you wrote is still here. Try again, or '; err.appendChild(mailLink()); err.appendChild(document.createTextNode(' instead.'));
      }
      fetch('/api/tearing-room', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Clarity-Client': '1' }, body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined, cache: 'no-store' })
        .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return { s: r.status, j: j }; }); })
        .then(function(o){
          clearTimeout(to);
          if (o.s === 200 && o.j.ok && o.j.ref) { sending = false; opts.onDone(o.j.ref); return; }
          again(((o.j && o.j.error && o.j.error.message) || 'Your request was NOT received.'));
        }, function(){ clearTimeout(to); again('We could not reach the site, so your request was NOT sent.'); });
    });
    holder.appendChild(f);
  }

  window.SRSpeak = { mount: mount };
})();
