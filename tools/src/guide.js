/* ===== CLARITY DESK: guided paths (client) =====
   Works with no AI key, no network call and no database. The content is curated by Soul and Reason
   (tools/src/guidance.json) and inserted here by tools/build_site.py, with each KJV passage taken
   from The 300 Scriptures. Anything a visitor types stays in this page's memory only: it is never
   sent or logged, and it is gone when they clear, leave or reload the page. The one exception is
   "Save to My Space", which the visitor presses themselves: it adds a reflection to My Space
   (window.SRStore, on this device; synced to their account only if they have signed in).
   The AI thinking partner (clarity.js) is offered only when the server says it is switched on. */
(function(){
  var root = document.getElementById('clarity-desk');
  var box = document.getElementById('cd-guide');
  if (!root || !box) return;
  var DATA = /*@@GUIDANCE@@*/null;
  function fail(){
    box.hidden = false; box.textContent = '';
    box.appendChild(el('span', 'gd-badge', 'Curated guidance from Soul and Reason'));
    var p = el('p', null, 'The guided paths could not open. Please reload the page. You can still ');
    p.setAttribute('role', 'alert'); p.style.marginTop = '14px';
    p.appendChild(link('edifying-room.html#edifying-room', 'write to a real person in the Edifying Room'));
    p.appendChild(document.createTextNode(', or '));
    p.appendChild(link('edifying-room.html#talk-to-a-person', 'reach the team directly'));
    p.appendChild(document.createTextNode('.'));
    box.appendChild(p);
  }
  if (!DATA || !DATA.paths || !DATA.paths.length){ fail(); return; }
  var QUICK_EXIT_URL = 'https://www.google.com/';
  var STEPS = ['Understand', 'Reflect', 'Where you are', 'Scripture', 'Next steps'];
  var aiBox = document.getElementById('cd-ai');
  var aiOn = root.getAttribute('data-ai') === 'on';
  var PILLARS = {}; DATA.pillars.forEach(function(p){ PILLARS[p.id] = p; });
  var PATHS = {}; DATA.paths.forEach(function(p){ PATHS[p.id] = p; });

  /* state lives only here */
  function fresh(){ return { view: 'home', pillar: null, path: null, step: 0, answers: {}, choice: null, crisis: null, q: '', prompt: 0, refl: '', savedId: null, back: 'home', from: null, ref: null }; }
  var st = fresh();
  var PROMPTS = [
    'What is weighing on you most today?',
    'If you were completely honest with God right now, what would you say?',
    'Where have you seen goodness this week, even in a small way?',
    'What is one thing you want to change, and what would the first step be?',
    'What are you afraid of, and what do you know to be true about it?'
  ];

  function el(tag, cls, text){ var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn){ var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function link(href, text){ var a = el('a', null, text); a.href = href; return a; }
  function heading(text){ var h = el('h3', null, text); h.tabIndex = -1; return h; }
  function badge(){ return el('span', 'gd-badge', DATA.label || 'Curated guidance from Soul and Reason'); }
  function card(kicker, title, sub, fn, extra){
    var b = btn('gd-card' + (extra ? ' ' + extra : ''), null, fn);
    if (kicker) b.appendChild(el('span', 'k', kicker));
    b.appendChild(el('strong', null, title));
    if (sub) b.appendChild(el('span', null, sub));
    return b;
  }

  function go(view, opts){
    opts = opts || {};
    st.view = view;
    if (opts.pillar !== undefined) st.pillar = opts.pillar;
    if (opts.path !== undefined){ st.path = opts.path; st.step = 0; st.answers = {}; st.choice = null; st.crisis = null; st.savedId = null; }
    render(true);
  }
  function render(focus){
    try {
      box.textContent = '';
      var v = st.view;
      if (v === 'home') home();
      else if (v === 'situations') situations();
      else if (v === 'pillars') pillars();
      else if (v === 'pillar') pillar();
      else if (v === 'human') human();
      else if (v === 'path') path();
      else if (v === 'reflect') reflection();
      else if (v === 'search') results();
      else if (v === 'crisis') crisisView();
      else if (v === 'sent') sent();
      meta();
      if (focus){ var h = box.querySelector('h3'); if (h) h.focus({preventScroll:true}); scrollIntoViewIfNeeded(); }
    } catch (e) { fail(); }
  }
  function scrollIntoViewIfNeeded(){
    var r = box.getBoundingClientRect();
    if (r.top < 0 || r.top > window.innerHeight * 0.6) box.scrollIntoView({block:'start', behavior: smooth() ? 'smooth' : 'auto'});
  }
  function smooth(){ return !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ---------- views ---------- */
  function home(){
    box.appendChild(badge());
    box.appendChild(heading('Where would you like to begin?'));
    box.appendChild(el('p', 'gd-sub', 'Each guided path takes about ten minutes: a short explanation, a few honest questions, Scripture in the King James Version and practical next steps. Nothing you type leaves this page unless you choose to save it to My Space.'));
    box.appendChild(searchForm());
    var g = el('div', 'gd-grid');
    g.appendChild(card('Guided conversation', 'Start a guided conversation', 'Choose what is closest to what you are facing.', function(){ go('situations'); }));
    g.appendChild(card('Six pillars', 'Explore the six pillars', 'Begin from a big question: life, the mind, right and wrong, what is real, God, Scripture.', function(){ go('pillars'); }));
    g.appendChild(card('Reflection', 'Begin a reflection', 'Write freely in answer to one question, then keep it or let it go.', function(){ st.prompt = 0; st.refl = ''; st.savedId = null; go('reflect'); }));
    g.appendChild(card('A real person', 'Speak to someone', 'Send a private request to the team. A real person reads it and replies.', function(){ speak(null); }));
    if (aiOn) g.appendChild(card('Optional · automated', 'Ask the AI thinking partner', 'An AI, clearly labelled, that asks questions and helps you shape a plan.', openAI, 'ai'));
    box.appendChild(g);
  }

  function situations(){
    box.appendChild(badge());
    box.appendChild(heading('What is closest to what you are facing?'));
    box.appendChild(searchForm());
    DATA.pillars.forEach(function(p){
      var grp = el('div', 'gd-group');
      grp.appendChild(el('h4', null, p.name));
      var g = el('div', 'gd-grid');
      DATA.paths.filter(function(x){ return x.pillar === p.id; }).forEach(function(x){
        g.appendChild(card(null, x.title, x['for'], function(){ go('path', {path: x.id}); }));
      });
      grp.appendChild(g); box.appendChild(grp);
    });
    nav([['Back', function(){ go('home'); }]]);
  }

  function pillars(){
    box.appendChild(badge());
    box.appendChild(heading('The six pillars of Soul and Reason'));
    box.appendChild(el('p', 'gd-sub', 'Each pillar begins with a question. Choose one to see the guided paths that start there.'));
    var g = el('div', 'gd-grid');
    DATA.pillars.forEach(function(p){ g.appendChild(card(p.name, p.question, null, function(){ go('pillar', {pillar: p.id}); })); });
    box.appendChild(g);
    nav([['Back', function(){ go('home'); }]]);
  }

  function pillar(){
    var p = PILLARS[st.pillar]; if (!p){ go('pillars'); return; }
    box.appendChild(badge());
    box.appendChild(heading(p.name));
    box.appendChild(el('p', 'gd-for', p.question));
    var g = el('div', 'gd-grid');
    DATA.paths.filter(function(x){ return x.pillar === p.id; }).forEach(function(x){
      g.appendChild(card(null, x.title, x['for'], function(){ go('path', {path: x.id}); }));
    });
    box.appendChild(g);
    var more = el('p', 'gd-sub'); more.style.marginTop = '18px';
    more.appendChild(document.createTextNode('Read more in '));
    more.appendChild(link('subject-' + p.id + '.html', p.name));
    more.appendChild(document.createTextNode('.'));
    box.appendChild(more);
    nav([['Back to the pillars', function(){ go('pillars'); }]]);
  }

  // "Speak to someone": the request form lives in speak.js, the only part of the desk that sends anything (and only on Send).
  function speak(fromPath){ st.from = fromPath; go('human'); }
  function leaveHuman(){ if (st.from && PATHS[st.from]){ st.view = 'path'; st.step = 4; render(true); } else go('home'); }
  function human(){
    var x = st.from && PATHS[st.from];
    box.appendChild(el('span', 'gd-badge', 'A real person'));
    box.appendChild(heading('Speak to someone'));
    box.appendChild(el('p', null, 'Some things are better carried with another person. A member of the Soul and Reason receiving team reads every request and replies by email, subject to availability. It is not an automated system, and we cannot promise an immediate reply.'));
    box.appendChild(crisisBlock(null));
    if (window.SRSpeak){
      window.SRSpeak.mount(box, {
        path: x ? x.id : '', pathTitle: x ? x.title : '', notes: x ? notesText(x) : '',
        detect: function(t){ return window.SRCrisis ? window.SRCrisis.detectCrisis(t) : null; },
        crisis: crisisBlock,
        onBack: leaveHuman,
        onDone: function(ref){ st.ref = ref; st.view = 'sent'; render(true); }
      });
    }
    var more = el('p', 'gd-sub'); more.style.marginTop = '18px';
    more.appendChild(document.createTextNode('Prefer another way? '));
    more.appendChild(link('edifying-room.html#talk-to-a-person', 'Reach us directly')); more.appendChild(document.createTextNode(' by WhatsApp or email, or use the '));
    more.appendChild(link('edifying-room.html#edifying-room', 'Edifying Room')); more.appendChild(document.createTextNode('.'));
    box.appendChild(more);
    if (!window.SRSpeak) nav([['Back', leaveHuman]]);
  }
  function sent(){
    box.appendChild(el('span', 'gd-badge', 'A real person'));
    box.appendChild(heading('Your request has been received.'));
    box.appendChild(el('p', null, 'A member of the receiving team will read it and reply by email, subject to availability. We cannot promise a time. Your reference is:'));
    box.appendChild(el('p', 'gd-ref', st.ref || ''));
    box.appendChild(el('p', null, 'Keep this reference private. If you need support sooner, reach us directly, or contact your local emergency services if you are in danger.'));
    nav([['Back to the Clarity Desk', function(){ st.ref = null; leaveHuman(); }, 'cd-btn']]);
  }

  /* ---------- a guided path ---------- */
  function path(){
    var x = PATHS[st.path]; if (!x){ go('home'); return; }
    box.appendChild(badge());
    var pr = el('div', 'gd-progress');
    pr.appendChild(el('span', null, 'Step ' + (st.step + 1) + ' of ' + STEPS.length + ' · ' + STEPS[st.step]));
    var bar = el('span', 'gd-bar'); var fill = el('i'); fill.style.width = Math.round((st.step + 1) / STEPS.length * 100) + '%'; bar.appendChild(fill); pr.appendChild(bar);
    pr.setAttribute('role', 'status');
    box.appendChild(pr);
    if (st.crisis){ crisisStep(x); return; }
    [understand, reflect, where, scripture, next][st.step](x);
  }
  function stepNav(x, nextLabel, onNext){
    var items = [];
    if (st.step > 0) items.push(['Back', function(){ st.step--; render(true); }]);
    else items.push(['Choose another path', function(){ go(st.pillar ? 'pillar' : 'situations'); }]);
    if (onNext) items.push([nextLabel || 'Continue', onNext, 'cd-btn']);
    nav(items);
  }
  function understand(x){
    box.appendChild(heading(x.title));
    box.appendChild(el('p', 'gd-for', x['for']));
    box.appendChild(el('p', null, x.intro));
    x.explain.forEach(function(t){ box.appendChild(el('p', null, t)); });
    stepNav(x, 'Continue', function(){ st.step = 1; render(true); });
  }
  function reflect(x){
    box.appendChild(heading('A few honest questions'));
    box.appendChild(el('p', 'gd-sub', 'Write as much or as little as you like, or simply think about each one. Your answers stay on this page. They are not sent anywhere, and they disappear when you clear or leave the page, unless you choose to save them to My Space at the end.'));
    x.questions.forEach(function(q, i){
      var w = el('div', 'gd-q'); var id = 'gd-a' + i;
      var lb = el('label', null, q); lb.htmlFor = id;
      var ta = el('textarea'); ta.id = id; ta.maxLength = 1200; ta.value = st.answers[i] || '';
      ta.addEventListener('input', function(){ st.answers[i] = ta.value; });
      w.appendChild(lb); w.appendChild(ta); box.appendChild(w);
    });
    stepNav(x, 'Continue', function(){
      var hit = null;
      if (window.SRCrisis){ Object.keys(st.answers).some(function(k){ hit = window.SRCrisis.detectCrisis(st.answers[k]); return !!hit; }); }
      if (hit){ st.crisis = hit; render(true); return; }
      st.step = 2; render(true);
    });
  }
  function where(x){
    box.appendChild(heading(x.choice.prompt));
    var opts = el('div', 'gd-opts'); opts.setAttribute('role', 'group'); opts.setAttribute('aria-label', x.choice.prompt);
    var out = el('div'); out.setAttribute('aria-live', 'polite');
    x.choice.options.forEach(function(o, i){
      var b = btn('gd-opt', o.label, function(){
        st.choice = i;
        opts.querySelectorAll('.gd-opt').forEach(function(z){ z.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        showStep();
      });
      b.setAttribute('aria-pressed', st.choice === i ? 'true' : 'false');
      opts.appendChild(b);
    });
    function showStep(){
      out.textContent = '';
      if (st.choice == null) return;
      var d = el('div', 'gd-step'); d.appendChild(el('p', null, x.choice.options[st.choice].step)); d.lastChild.style.margin = '0';
      out.appendChild(d);
    }
    box.appendChild(opts); box.appendChild(out); showStep();
    stepNav(x, 'Continue', function(){ st.step = 3; render(true); });
  }
  function scripture(x){
    box.appendChild(heading('What Scripture says'));
    box.appendChild(el('p', 'gd-sub', 'From the King James Version. Read slowly, perhaps more than once.'));
    x.scriptures.forEach(function(v){
      var f = el('figure', 'gd-verse');
      var q = el('blockquote', null, v.text); q.setAttribute('translate', 'no'); q.lang = 'en';
      f.appendChild(q); f.appendChild(el('cite', null, v.ref + ' (KJV)'));
      box.appendChild(f);
    });
    stepNav(x, 'Continue', function(){ st.step = 4; render(true); });
  }
  function next(x){
    box.appendChild(heading('Your next steps'));
    if (st.choice != null){
      box.appendChild(el('h4', null, 'For where you are: ' + x.choice.options[st.choice].label));
      var d = el('div', 'gd-step'); d.appendChild(el('p', null, x.choice.options[st.choice].step)); d.lastChild.style.margin = '0'; box.appendChild(d);
    }
    box.appendChild(el('h4', null, 'This week'));
    var ul = el('ul', 'gd-list'); x.practice.forEach(function(t){ ul.appendChild(el('li', null, t)); }); box.appendChild(ul);
    if (x.resources && x.resources.length){
      box.appendChild(el('h4', null, 'Keep reading'));
      var rl = el('ul', 'gd-list');
      x.resources.forEach(function(r){ var li = el('li'); li.appendChild(link(r.href, r.label)); rl.appendChild(li); });
      box.appendChild(rl);
    }
    box.appendChild(el('h4', null, 'If you would like to talk it through'));
    var p = el('p', null, 'A real person on the team can read your request and reply. ');
    var sb = btn('gd-link', 'Speak to someone about this', function(){ speak(x.id); }); sb.style.padding = '0'; p.appendChild(sb); p.appendChild(document.createTextNode('. '));
    if (aiOn){ p.appendChild(document.createTextNode('You can also ')); var ab = btn('gd-link', 'ask the AI thinking partner', openAI); ab.style.padding = '0'; p.appendChild(ab); p.appendChild(document.createTextNode(', which is automated and clearly labelled.')); }
    box.appendChild(p);
    var status = el('p', 'gd-status'); status.setAttribute('role', 'status');
    nav([
      ['Back', function(){ st.step = 3; render(true); }],
      [st.savedId ? 'Update in My Space' : 'Save to My Space', function(){ saveNote('Clarity Desk: ' + x.title, notesText(x), status, this); }, 'cd-btn'],
      ['Copy my notes', function(){ copyText(notesText(x), status); }],
      ['Try another path', function(){ go('situations', {path: null}); }],
      ['Start over and clear', clearAll]
    ]);
    box.appendChild(status);
    box.appendChild(saveNotice());
  }

  /* ---------- safety ---------- */
  var CRISIS_TEXT = {
    self: 'What you wrote matters more than anything on this page, so the guided path can wait. If you might act on these thoughts, or you are in danger, please call your local emergency number now. If you can, tell someone near you (a family member, a friend, a pastor, a doctor) that you are not okay, and ask them to stay with you.',
    abuse: 'What you describe is serious, and it is not your fault. Your safety comes before anything else. If you are in immediate danger, call your local emergency number. If it is safe to do so, tell someone you trust, and look for a local domestic-violence, child-protection or victim-support service.',
    others: 'It sounds like you may be thinking about hurting someone. If anyone is in immediate danger, please call your local emergency number now. Step away from the person or place involved, and speak to someone you trust before you act.'
  };
  function crisisBlock(cat){
    var c = el('div', 'gd-crisis'); c.setAttribute('role', cat ? 'alert' : 'note');
    var t = el('strong', null, cat ? 'Please reach a real person now.' : 'In danger or crisis right now?');
    c.appendChild(t);
    c.appendChild(el('p', null, cat ? CRISIS_TEXT[cat] : 'Please contact your local emergency services first. Our messages are not monitored in real time.'));
    c.lastChild.style.margin = '10px 0 0';
    var res = (window.SRCrisis && window.SRCrisis.CRISIS_RESOURCES) || [];
    if (res.length){
      var ul = el('ul');
      res.forEach(function(r){ var li = el('li'); li.appendChild(el('strong', null, r.label + ': ')); li.appendChild(document.createTextNode(r.detail)); ul.appendChild(li); });
      c.appendChild(ul);
    }
    return c;
  }
  function crisisStep(x){
    box.appendChild(heading('Before anything else'));
    box.appendChild(crisisBlock(st.crisis));
    var p = el('p', null, 'When you are ready, you can '); p.style.marginTop = '16px';
    p.appendChild(link('edifying-room.html#edifying-room', 'write to a real person in the Edifying Room')); p.appendChild(document.createTextNode(' or '));
    p.appendChild(link('edifying-room.html#talk-to-a-person', 'reach the team directly')); p.appendChild(document.createTextNode('.'));
    box.appendChild(p);
    nav([['Return to the path', function(){ st.crisis = null; st.step = 2; render(true); }], ['Speak to someone', function(){ st.crisis = null; speak(x.id); }, 'cd-btn'], ['Start over and clear', clearAll]]);
  }

  /* ---------- actions ---------- */
  function nav(items){
    var n = el('div', 'gd-nav');
    items.forEach(function(it){ n.appendChild(btn(it[2] || 'cd-btn ghost', it[0], it[1])); });
    box.appendChild(n);
  }
  function meta(){
    var m = el('div', 'gd-meta');
    m.appendChild(el('span', null, 'Curated by Soul and Reason. Not AI, and not a live conversation.'));
    var r = el('span');
    var q = btn('gd-link cd-quick', 'Quick exit', quickExit); q.style.padding = '0';
    r.appendChild(q);
    if (st.view !== 'home'){ r.appendChild(document.createTextNode('  ·  ')); var h = btn('gd-link', 'Start over and clear', clearAll); h.style.padding = '0'; r.appendChild(h); }
    m.appendChild(r); box.appendChild(m);
  }
  function notesText(x){
    var L = [x.title, '', x['for'], ''];
    x.questions.forEach(function(q, i){ var a = (st.answers[i] || '').trim(); if (a){ L.push(q); L.push(a); L.push(''); } });
    if (st.choice != null){ var o = x.choice.options[st.choice]; L.push('Where I am: ' + o.label); L.push(o.step); L.push(''); }
    L.push('This week:'); x.practice.forEach(function(t){ L.push('- ' + t); }); L.push('');
    x.scriptures.forEach(function(v){ L.push(v.ref + ' (KJV): ' + v.text); }); L.push('');
    L.push('Soul and Reason Clarity Desk: curated guidance for reflection, not professional advice.');
    return L.join('\n');
  }
  function copyText(t, status){
    function done(ok){ status.textContent = ok ? 'Copied. Paste it somewhere private to keep it.' : 'Copying was blocked by your browser. Select the text below to copy it.'; if (!ok){ var pre = el('textarea'); pre.value = t; pre.readOnly = true; pre.rows = 10; pre.style.width = '100%'; pre.setAttribute('aria-label', 'Your notes'); box.insertBefore(pre, status.nextSibling); pre.select(); } }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(function(){ done(true); }, function(){ done(false); });
    else done(false);
  }
  function clearAll(){ st = fresh(); render(true); }
  function quickExit(){ clearAll(); try { window.location.replace(QUICK_EXIT_URL); } catch(e){ window.location.href = QUICK_EXIT_URL; } }

  /* ---------- begin a reflection ---------- */
  function reflection(){
    box.appendChild(el('span', 'gd-badge', 'Reflection'));
    box.appendChild(heading('Begin a reflection'));
    box.appendChild(el('p', 'gd-sub', 'Choose a question, then write for as long as you need. What you write stays on this page unless you choose to save it to My Space.'));
    var opts = el('div', 'gd-opts'); opts.setAttribute('role', 'group'); opts.setAttribute('aria-label', 'Choose a question');
    var lb = el('label', null, PROMPTS[st.prompt]); lb.htmlFor = 'gd-refl';
    PROMPTS.forEach(function(q, i){
      var b = btn('gd-opt', q, function(){
        st.prompt = i; lb.textContent = q;
        opts.querySelectorAll('.gd-opt').forEach(function(z){ z.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true'); ta.focus();
      });
      b.setAttribute('aria-pressed', st.prompt === i ? 'true' : 'false');
      opts.appendChild(b);
    });
    box.appendChild(opts);
    var w = el('div', 'gd-q'); w.style.marginTop = '20px';
    var ta = el('textarea'); ta.id = 'gd-refl'; ta.maxLength = 5000; ta.rows = 7; ta.value = st.refl;
    ta.addEventListener('input', function(){ st.refl = ta.value; });
    w.appendChild(lb); w.appendChild(ta); box.appendChild(w);
    var status = el('p', 'gd-status'); status.setAttribute('role', 'status');
    var sugg = el('div'); sugg.setAttribute('aria-live', 'polite');
    function text(){ return (st.refl || '').trim(); }
    function guard(){
      if (!text()){ status.textContent = 'Write something first.'; ta.focus(); return false; }
      var hit = window.SRCrisis ? window.SRCrisis.detectCrisis(text()) : null;
      if (hit){ st.crisis = hit; st.back = 'reflect'; go('crisis'); return false; }
      return true;
    }
    function full(){ return PROMPTS[st.prompt] + '\n\n' + text() + '\n\nWritten at the Soul and Reason Clarity Desk.'; }
    nav([
      ['Back', function(){ go('home'); }],
      [st.savedId ? 'Update in My Space' : 'Save to My Space', function(){ if (guard()) saveNote('Reflection: ' + PROMPTS[st.prompt], full(), status, this); }, 'cd-btn'],
      ['Copy', function(){ if (guard()) copyText(full(), status); }],
      ['Suggest a guided path', function(){
        if (!guard()) return;
        sugg.textContent = '';
        var found = search(text()).paths.slice(0, 3);
        sugg.appendChild(el('h4', null, found.length ? 'Paths that may help' : 'No close match'));
        if (!found.length){ sugg.appendChild(el('p', 'gd-sub', 'Nothing matched closely. You could explore the six pillars, or speak to someone.')); return; }
        var g = el('div', 'gd-grid');
        found.forEach(function(x){ g.appendChild(card(PILLARS[x.pillar].name, x.title, x['for'], function(){ go('path', {path: x.id}); })); });
        sugg.appendChild(g);
      }],
      ['Clear', function(){ st.refl = ''; st.savedId = null; render(true); }]
    ]);
    box.appendChild(status); box.appendChild(sugg); box.appendChild(saveNotice());
  }

  /* ---------- save to My Space (only when the visitor presses the button) ---------- */
  function signedIn(){ try { return !!(window.SRMember && window.SRMember.status().signedIn); } catch (e) { return false; } }
  function saveNotice(){
    var p = el('p', 'gd-private');
    p.appendChild(document.createTextNode('Saving keeps it with your other reflections in '));
    p.appendChild(link('space.html#sp-reflect', 'My Space'));
    p.appendChild(document.createTextNode(signedIn() ? ', on this device and in your account. ' : ', on this device only. '));
    p.appendChild(document.createTextNode('You can edit, export or delete it there at any time.'));
    return p;
  }
  function saveNote(title, txt, status, button){
    var S = window.SRStore;
    if (!S || !S.usable()){ status.textContent = 'Could not save: your browser is blocking storage on this site. Use Copy instead.'; return; }
    var d = S.get(), now = Date.now(), found = false;
    if (st.savedId) d.notes.forEach(function(n){ if (n.id === st.savedId){ n.title = title.slice(0, 120); n.txt = txt; n.u = now; found = true; } });
    if (!found){ st.savedId = now.toString(36) + Math.random().toString(36).slice(2, 7); d.notes.unshift({ id: st.savedId, title: title.slice(0, 120), txt: txt.slice(0, 20000), t: now, u: now }); }
    if (!S.put()){ status.textContent = 'Could not save: your browser is blocking storage on this site. Use Copy instead.'; return; }
    status.textContent = (found ? 'Updated in My Space' : 'Saved to My Space') + (signedIn() ? '. It will sync to your account shortly.' : ', on this device.');
    if (button) button.textContent = 'Update in My Space';
  }

  /* ---------- search: paths and further reading, all on this page ---------- */
  var STOP = ' a an and are am as at be but by can cant could do does dont for from get got has have how i im is it its just me my no not of on or so that the their them they this to too was we what when where which who why will with you your about feel feeling really very want need help ';
  var SYN = { anxious:'worry overwhelm settle', anxiety:'worry overwhelm settle', stress:'overwhelm settle tasks', stressed:'overwhelm settle tasks', worried:'worry', worry:'worries', panic:'settle worry', grief:'grieving ended season', grieving:'ended season', loss:'grieving ended season', died:'grieving ended', job:'decision purpose calling', career:'decision purpose calling', work:'decision purpose', marriage:'relationship strained', husband:'relationship', wife:'relationship', family:'relationship', friend:'relationship', friendship:'relationship', angry:'anger hurt react', anger:'hurt react', forgive:'forgiveness hurt', forgiveness:'hurt', betrayed:'hurt', tired:'weary empty', exhausted:'weary tired', burnout:'weary tired', lonely:'alone far forgotten', alone:'far forgotten', doubt:'believe doubts unseen', doubts:'believe unseen', faith:'believe god', pray:'prayer god far', prayer:'god far', identity:'who', confused:'decision circles', choice:'decision choose', choose:'decision', decide:'decision', purpose:'life', meaning:'meaningful real', pressure:'crowd conscience', temptation:'right integrity', guilt:'wrong', waiting:'season wait', change:'season', old:'time years', age:'time years', death:'time afraid', calling:'god obey', obey:'calling', bible:'scripture', suffering:'pain painful why', pain:'painful suffering' };
  var INDEX = DATA.paths.map(function(x){
    var pl = PILLARS[x.pillar] || {};
    return { x: x, title: x.title.toLowerCase(), lead: (x['for'] + ' ' + pl.name + ' ' + pl.question).toLowerCase(),
      body: [x.intro].concat(x.explain, x.questions, x.practice, x.choice.options.map(function(o){ return o.label + ' ' + o.step; }), x.scriptures.map(function(v){ return v.ref; })).join(' ').toLowerCase() };
  });
  function words(q){
    return String(q || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(function(w){ return w.length > 1 && STOP.indexOf(' ' + w + ' ') < 0; }).slice(0, 40);
  }
  function hit(text, w){
    if (text.indexOf(w) >= 0) return true;
    return w.length > 4 && text.indexOf(w.slice(0, -1)) >= 0; // "worries"/"worried" ~ "worrie"/"worri"
  }
  function search(q){
    var terms = [];
    words(q).forEach(function(w){ terms.push([w, 1]); (SYN[w] || '').split(' ').forEach(function(s){ if (s) terms.push([s, 0.6]); }); });
    var paths = [];
    if (terms.length) INDEX.forEach(function(it){
      var score = 0;
      terms.forEach(function(t){ var w = t[0], k = t[1]; if (hit(it.title, w)) score += 6 * k; if (hit(it.lead, w)) score += 3 * k; if (hit(it.body, w)) score += 1 * k; });
      if (score >= 1) paths.push({ x: it.x, score: score });
    });
    paths.sort(function(a, b){ return b.score - a.score; });
    if (paths.length) { var floor = paths[0].score * 0.3; paths = paths.filter(function(p){ return p.score >= floor; }); }
    var seen = {}, reading = [];
    words(q).forEach(function(w){ DATA.paths.forEach(function(x){ (x.resources || []).forEach(function(r){ if (!seen[r.href] && hit(r.label.toLowerCase(), w)){ seen[r.href] = 1; reading.push(r); } }); }); });
    return { paths: paths.map(function(p){ return p.x; }), reading: reading.slice(0, 6) };
  }
  function searchForm(){
    var f = el('form', 'gd-search'); f.setAttribute('role', 'search');
    var lb = el('label', 'sr-only', 'Search the guided paths'); lb.htmlFor = 'gd-q-in';
    var i = el('input'); i.type = 'search'; i.id = 'gd-q-in'; i.maxLength = 200; i.placeholder = 'Search, for example: worry, grief, a hard choice'; i.value = st.q; i.autocomplete = 'off';
    var b = el('button', 'cd-btn ghost', 'Search'); b.type = 'submit';
    f.appendChild(lb); f.appendChild(i); f.appendChild(b);
    f.addEventListener('submit', function(e){
      e.preventDefault();
      var q = i.value.trim(); if (!q){ i.focus(); return; }
      st.q = q;
      var c = window.SRCrisis ? window.SRCrisis.detectCrisis(q) : null;
      if (c){ st.crisis = c; st.back = 'home'; go('crisis'); return; }
      go('search');
    });
    return f;
  }
  function results(){
    var r = search(st.q);
    box.appendChild(badge());
    box.appendChild(heading('Search results'));
    box.appendChild(searchForm());
    var n = el('p', 'gd-sub'); n.setAttribute('role', 'status');
    n.textContent = r.paths.length ? (r.paths.length === 1 ? '1 guided path matches.' : r.paths.length + ' guided paths match.') : 'No guided path matches “' + st.q + '” yet.';
    box.appendChild(n);
    if (r.paths.length){
      var g = el('div', 'gd-grid');
      r.paths.slice(0, 8).forEach(function(x){ g.appendChild(card(PILLARS[x.pillar].name, x.title, x['for'], function(){ go('path', {path: x.id}); })); });
      box.appendChild(g);
    } else {
      var p = el('p', null, 'Try different words, ');
      var a = btn('gd-link', 'explore the six pillars', function(){ go('pillars'); }); a.style.padding = '0'; p.appendChild(a);
      p.appendChild(document.createTextNode(', '));
      var b = btn('gd-link', 'begin a reflection', function(){ st.prompt = 0; st.refl = ''; st.savedId = null; go('reflect'); }); b.style.padding = '0'; p.appendChild(b);
      p.appendChild(document.createTextNode(', or '));
      var c = btn('gd-link', 'speak to someone', function(){ go('human'); }); c.style.padding = '0'; p.appendChild(c);
      p.appendChild(document.createTextNode('.'));
      box.appendChild(p);
    }
    if (r.reading.length){
      box.appendChild(el('h4', null, 'Further reading on the site'));
      var ul = el('ul', 'gd-list'); r.reading.forEach(function(x){ var li = el('li'); li.appendChild(link(x.href, x.label)); ul.appendChild(li); }); box.appendChild(ul);
    }
    nav([['Back', function(){ go('home'); }]]);
  }
  function crisisView(){
    box.appendChild(heading('Before anything else'));
    box.appendChild(crisisBlock(st.crisis));
    var p = el('p', null, 'When you are ready, you can '); p.style.marginTop = '16px';
    p.appendChild(link('edifying-room.html#edifying-room', 'write to a real person in the Edifying Room')); p.appendChild(document.createTextNode(' or '));
    p.appendChild(link('edifying-room.html#talk-to-a-person', 'reach the team directly')); p.appendChild(document.createTextNode('.'));
    box.appendChild(p);
    nav([['Go back', function(){ st.crisis = null; go(st.back || 'home'); }], ['Speak to someone', function(){ st.crisis = null; speak(null); }, 'cd-btn'], ['Start over and clear', clearAll]]);
  }

  /* ---------- the optional AI ---------- */
  function openAI(){
    if (!aiOn || !aiBox) return;
    box.hidden = true; aiBox.hidden = false;
    var b = document.getElementById('cd-ai-back'); if (b) b.focus();
  }
  var back = document.getElementById('cd-ai-back');
  if (back) back.addEventListener('click', function(){ if (aiBox) aiBox.hidden = true; box.hidden = false; render(true); });
  root.addEventListener('cd:open-path', function(e){ var id = e && e.detail && e.detail.path; if (!PATHS[id]) return; if (aiBox) aiBox.hidden = true; box.hidden = false; go('path', {path:id}); });
  root.addEventListener('cd:open-ai', openAI);   // the workspace's "Ways to begin" questions (rooms.js)
  root.addEventListener('cd:ai', function(e){
    var on = !!(e && e.detail && e.detail.enabled);
    if (on === aiOn) return;
    aiOn = on;
    if (!on && aiBox){ aiBox.hidden = true; box.hidden = false; }
    if (st.view === 'home' || (st.view === 'path' && st.step === 4)) render(false);
  });

  render(false);
})();
