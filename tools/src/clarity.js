
/* ===== CLARITY DESK (client) =====
   All model calls go to /api/clarity on our own server; no key or provider URL exists in this page.
   The conversation lives only in the `st` variable below. Nothing is written to storage, cookies or any database. */
(function(){
  var root = document.getElementById('clarity-desk');
  if (!root) return;
  var $ = function(id){ return document.getElementById(id); };
  var API = '/api/clarity', FB = '/api/clarity-feedback';
  var QUICK_EXIT_URL = 'https://www.google.com/';
  var IDLE_WARN_MS = 13*60*1000, IDLE_CLEAR_MS = 15*60*1000;
  var TOPICS = [['decision','A decision'],['overwhelm','Overwhelm'],['purpose','Purpose'],['relationships','Relationships'],['work','Work'],['faith','Faith'],['other','Something else']];
  var WHEN = {today:'Today',this_week:'This week',this_month:'This month',later:'Later'};
  var els = {notice:$('cd-notice'),ack:$('cd-ack'),begin:$('cd-begin'),app:$('cd-app'),banner:$('cd-banner'),topics:$('cd-topics'),log:$('cd-log'),follow:$('cd-follow'),status:$('cd-status'),actions:$('cd-actions'),planBtn:$('cd-plan-btn'),planwrap:$('cd-planwrap'),form:$('cd-form'),input:$('cd-input'),send:$('cd-send'),counter:$('cd-counter'),usage:$('cd-usage'),reset:$('cd-reset'),quick:$('cd-quick'),fb:$('cd-fb'),fbText:$('cd-fb-text'),fbSend:$('cd-fb-send')};
  var st = {enabled:null, topic:'other', msgs:[], busy:false, ctl:null, plan:null, planText:'', locked:false, lockReason:'', rating:null, fbSent:false, offline:false, warn:false, epoch:0};
  var canStream = !!(window.TextDecoder && window.ReadableStream && window.AbortController);
  var smooth = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  function el(tag, cls, text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
  function scroll(){ els.log.scrollTop = els.log.scrollHeight; }
  function say(text, cls, who){
    var m = el('div','cd-msg '+cls);
    if (who){ m.appendChild(el('span','cd-who',who)); }
    m.appendChild(document.createTextNode(text));
    els.log.appendChild(m); scroll(); return m;
  }
  function setStatus(t){ els.status.textContent = t || ''; }

  /* ---- busy / lock state. While busy, the Send button becomes Stop. ---- */
  function renderControls(){
    els.send.textContent = st.busy ? 'Stop' : 'Send';
    els.send.disabled = st.locked && !st.busy;
    els.send.classList.toggle('stop', st.busy);
    els.input.disabled = st.locked;
    els.input.readOnly = st.busy;
    els.planBtn.disabled = st.busy || st.locked;
  }
  function setBusy(b){ st.busy = b; if(!b) st.ctl = null; renderControls(); }
  function lock(msg, reason){ st.locked = true; st.lockReason = reason || 'limit'; renderControls(); if(msg) setStatus(msg); }
  function unlock(){ st.locked = false; st.lockReason = ''; renderControls(); }
  function setUsage(u){
    if(!u) return;
    els.usage.textContent = u.remaining + ' of ' + u.limit + ' messages left today';
    if (u.remaining <= 0) lock("You've reached today's limit. It resets at midnight UTC.", 'limit');
    else if (st.locked && st.lockReason === 'limit'){ unlock(); setStatus(''); }
  }
  function setBanner(){
    var t = st.offline ? "You're offline. You can keep typing, then send once you're back online." : (st.warn ? 'For your privacy this conversation will clear in 2 minutes unless you continue. Copy your plan now if you want to keep it.' : '');
    els.banner.textContent = t; els.banner.hidden = !t;
  }

  /* ---- is the desk switched on? Also used to refresh the live usage counter. ---- */
  function getStatus(){
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var t = setTimeout(function(){ if(ctl) ctl.abort(); }, 6000);
    return fetch(API, {method:'GET', headers:{'accept':'application/json'}, cache:'no-store', signal: ctl?ctl.signal:undefined})
      .then(function(r){ if(!r.ok) throw 0; return r.json(); })
      .then(function(j){ clearTimeout(t); if(!(j && j.ok)) throw 0; return j; }, function(e){ clearTimeout(t); throw e; });
  }
  /* The AI is optional. The guided paths (guide.js) are the desk; this only tells them whether to offer the AI. */
  function probe(){
    getStatus().then(function(j){ st.enabled = !!j.enabled; if(j.usage) setUsage(j.usage); }, function(){ st.enabled = false; })
      .then(function(){
        root.setAttribute('data-ai', st.enabled ? 'on' : 'off');
        try { root.dispatchEvent(new CustomEvent('cd:ai', {detail:{enabled:st.enabled}})); } catch(e){}
      });
  }
  function refreshUsage(){ if(els.app.hidden) return; getStatus().then(function(j){ if(j.usage) setUsage(j.usage); }, function(){}); }

  /* ---- consent gate ---- */
  els.ack.addEventListener('change', function(){ els.begin.disabled = !els.ack.checked; });
  els.begin.addEventListener('click', function(){
    if(!els.ack.checked) return;
    els.notice.hidden = true; els.app.hidden = false; init(); touch(); els.input.focus();
  });
  document.addEventListener('click', function(e){
    var a = e.target.closest && e.target.closest('[data-open]'); if(!a) return;
    var d = document.getElementById(a.getAttribute('data-open')); if(d && d.tagName==='DETAILS') d.open = true;
  });

  function init(){
    if (els.topics.children.length) return;
    TOPICS.forEach(function(t){
      var b = el('button','cd-chip',t[1]); b.type='button'; b.setAttribute('aria-pressed','false'); b.dataset.t=t[0];
      b.addEventListener('click', function(){
        st.topic = (st.topic===t[0]) ? 'other' : t[0];
        Array.prototype.forEach.call(els.topics.children, function(c){ c.setAttribute('aria-pressed', String(c.dataset.t===st.topic)); });
      });
      els.topics.appendChild(b);
    });
    say("Hello. I'm an AI thinking partner. Tell me about one situation you'd like to get clear on, in your own words. I'll ask a few questions, then we can turn it into a short plan.", 'ai', 'Clarity Desk · AI');
  }

  /* ---- input niceties: auto-grow, live character counter, Enter to send ---- */
  var MAXC = 1200;
  function updateInput(){
    els.input.style.height = 'auto';
    els.input.style.height = Math.min(els.input.scrollHeight, 160) + 'px';
    var n = els.input.value.length;
    els.counter.textContent = n >= 900 ? (n + ' / ' + MAXC) : '';
    els.counter.classList.toggle('warn', n >= 1150);
  }
  function setInput(v){ els.input.value = v; updateInput(); }
  els.input.addEventListener('input', updateInput);
  var finePointer = !!(window.matchMedia && matchMedia('(pointer:fine)').matches);
  els.input.addEventListener('keydown', function(e){
    if (e.key !== 'Enter' || e.isComposing) return;
    if ((finePointer && !e.shiftKey) || e.ctrlKey || e.metaKey){ e.preventDefault(); if(!st.busy) sendMessage(els.input.value); }
  });

  /* ---- networking ---- */
  function jsonHeaders(){ return {'content-type':'application/json','x-clarity-client':'1'}; }
  // Plain request/response (plans, feedback, and the non-streaming fallback).
  function post(url, payload, ctl){
    var timer = setTimeout(function(){ if(ctl) ctl.abort(); }, 45000);
    return fetch(url, {method:'POST', headers:jsonHeaders(), body:JSON.stringify(payload), signal: ctl?ctl.signal:undefined})
      .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ return {status:r.status, json:j}; }); })
      .then(function(x){ clearTimeout(timer); return x; }, function(err){ clearTimeout(timer); throw err; });
  }
  // Streaming chat: the server answers with newline-delimited JSON events (d = text so far, f = final, e = error).
  function postStream(payload, ctl, onDelta){
    var timer = setTimeout(function(){ ctl.abort(); }, 45000);
    return fetch(API, {method:'POST', headers:jsonHeaders(), body:JSON.stringify(payload), signal:ctl.signal}).then(function(r){
      var ct = r.headers.get('content-type') || '';
      if (!r.ok || ct.indexOf('ndjson') === -1 || !r.body || !r.body.getReader){
        return r.json().catch(function(){ return null; }).then(function(j){ return {status:r.status, json:j}; });
      }
      var reader = r.body.getReader(), dec = new TextDecoder(), buf = '', fin = null, err = null;
      function handle(line){
        if(!line) return; var o; try{ o = JSON.parse(line); }catch(e){ return; }
        if (o.t === 'd') onDelta(o.x); else if (o.t === 'f') fin = o; else if (o.t === 'e') err = o.error;
      }
      function pump(){
        return reader.read().then(function(x){
          if (x.done){ buf += dec.decode(); handle(buf); return; }
          buf += dec.decode(x.value, {stream:true});
          var i; while ((i = buf.indexOf('\n')) >= 0){ handle(buf.slice(0, i)); buf = buf.slice(i + 1); }
          return pump();
        });
      }
      return pump().then(function(){
        if (fin) return {status:200, json:Object.assign({ok:true}, fin)};
        return {status:502, json:{ok:false, error: err || {code:'bad_output', message:'That reply got cut off. Please try again.'}}};
      });
    }).then(function(x){ clearTimeout(timer); return x; }, function(e){ clearTimeout(timer); throw e; });
  }
  function errText(x){
    if (!x) return (navigator.onLine === false) ? "You appear to be offline. Your message is still here. Reconnect and try again." : "I couldn't reach the Clarity Desk. Check your connection and try again.";
    var e = x.json && x.json.error;
    return (e && e.message) || 'Something went wrong. Please try again.';
  }

  function showCrisis(j){
    var m = el('div','cd-msg crisis'); m.setAttribute('role','alert');
    m.appendChild(el('span','cd-who','Please read this first'));
    m.appendChild(document.createTextNode(j.reply));
    var ul = el('ul');
    (j.resources||[]).forEach(function(r){ var li=el('li'); li.appendChild(el('strong',null,r.label+': ')); li.appendChild(document.createTextNode(r.detail)); ul.appendChild(li); });
    m.appendChild(ul); els.log.appendChild(m); scroll();
    els.follow.textContent=''; els.actions.hidden=true;
  }
  function showFollow(list){
    els.follow.textContent='';
    (list||[]).forEach(function(q){
      var b = el('button','cd-chip',q); b.type='button';
      // The question is quoted into the draft so the answer arrives with its context.
      b.addEventListener('click', function(){ setInput('Re: "' + q + '" — '); els.input.focus(); els.input.setSelectionRange(els.input.value.length, els.input.value.length); });
      els.follow.appendChild(b);
    });
  }

  /* ---- sending ---- */
  function canChat(){ return st.msgs.length <= 22; }
  function stop(){ if (st.ctl) st.ctl.abort(); }
  function sendMessage(text){
    if (st.busy || st.locked) return;
    text = (text||'').trim(); if(!text){ setStatus('Please write a message first.'); return; }
    if (!canChat()){ setStatus('This conversation is getting long. Build your plan, or start over.'); els.actions.hidden=false; return; }
    touch(); setStatus(''); els.follow.textContent='';
    st.msgs.push({role:'user', content:text});
    var userEl = say(text, 'me'); setInput('');
    var typing = el('div','cd-typing','Thinking…'); els.log.appendChild(typing); scroll();
    var aiEl = null, aiText = null, stopped = false;
    st.ctl = ('AbortController' in window) ? new AbortController() : null;
    var ctl = st.ctl, epoch = st.epoch;
    setBusy(true); els.log.setAttribute('aria-busy','true');
    function onDelta(t){
      if (!aiEl){ typing.remove(); aiEl = say('', 'ai', 'Clarity Desk · AI'); aiText = aiEl.lastChild; }
      aiText.data += t; scroll();
    }
    var payload = {acknowledged:true, mode:'chat', topic:st.topic, messages:st.msgs, stream:canStream};
    var req = canStream ? postStream(payload, ctl, onDelta) : post(API, payload, ctl);
    ctl && ctl.signal.addEventListener('abort', function(){ stopped = true; });
    req.then(function(x){
      typing.remove(); if (epoch !== st.epoch) return; var j = x.json;
      if (x.status===200 && j && j.ok && j.kind==='crisis'){ st.msgs.pop(); if(aiEl) aiEl.remove(); showCrisis(j); return; }
      if (x.status===200 && j && j.ok && j.kind==='reply'){
        st.msgs.push({role:'assistant', content:j.reply});
        if (aiEl) aiText.data = j.reply; else say(j.reply, 'ai', 'Clarity Desk · AI');
        showFollow(j.followups); els.actions.hidden = !(j.offer_plan || st.msgs.length >= 5);
        setUsage(j.usage); return;
      }
      failSend(x, text, userEl, aiEl);
    }, function(){
      typing.remove(); if (epoch !== st.epoch) return;
      if (stopped){ rollback(text, userEl, aiEl); setStatus('Stopped. Your message is back in the box.'); }
      else failSend(null, text, userEl, aiEl);
    }).then(function(){ els.log.removeAttribute('aria-busy'); setBusy(false); if(!st.locked) els.input.focus(); scroll(); });
  }
  function rollback(text, userEl, aiEl){ st.msgs.pop(); userEl && userEl.remove(); aiEl && aiEl.remove(); setInput(text); }
  function failSend(x, text, userEl, aiEl){
    rollback(text, userEl, aiEl);
    var e = x && x.json && x.json.error;
    say(errText(x), 'sys');
    if (e && e.code==='daily_limit') lock("You've reached today's limit.", 'limit');
    if (e && e.code==='too_long') els.actions.hidden = false;
    if (e && e.code==='consent_required'){ els.app.hidden = true; els.notice.hidden = false; }
  }
  els.form.addEventListener('submit', function(e){ e.preventDefault(); if (st.busy) stop(); else sendMessage(els.input.value); });

  /* ---- action plan ---- */
  function planToText(p){
    var L = [p.title, '='.repeat(Math.min(p.title.length,60)), '', 'SITUATION', p.situation, ''];
    if (p.what_matters.length){ L.push('WHAT MATTERS MOST'); p.what_matters.forEach(function(w){ L.push('- '+w); }); L.push(''); }
    L.push('NEXT STEPS');
    p.steps.forEach(function(s,i){ L.push((i+1)+'. '+s.action+' ['+WHEN[s.timeframe]+']'); if(s.why) L.push('   Why: '+s.why); });
    if (p.questions_to_sit_with.length){ L.push('', 'QUESTIONS TO SIT WITH'); p.questions_to_sit_with.forEach(function(q){ L.push('- '+q); }); }
    if (p.reflection) L.push('', 'REFLECTION', p.reflection);
    if (p.professional_note) L.push('', 'WORTH ASKING A PROFESSIONAL', p.professional_note);
    L.push('', 'Created with the Soul and Reason Clarity Desk (AI-generated, for reflection only; not professional advice).');
    return L.join('\n');
  }
  function renderPlan(p){
    var box = el('div','cd-plan'); box.setAttribute('tabindex','-1');
    box.appendChild(el('h3',null,p.title));
    box.appendChild(el('p',null,p.situation));
    if (p.what_matters.length){ box.appendChild(el('h4',null,'What matters most')); var u=el('ul'); p.what_matters.forEach(function(w){ u.appendChild(el('li',null,w)); }); box.appendChild(u); }
    box.appendChild(el('h4',null,'Next steps'));
    var ol=el('ol'); p.steps.forEach(function(s){ var li=el('li'); li.appendChild(document.createTextNode(s.action)); li.appendChild(el('span','cd-when',WHEN[s.timeframe])); if(s.why) li.appendChild(el('span','cd-why',s.why)); ol.appendChild(li); }); box.appendChild(ol);
    if (p.questions_to_sit_with.length){ box.appendChild(el('h4',null,'Questions to sit with')); var q=el('ul'); p.questions_to_sit_with.forEach(function(w){ q.appendChild(el('li',null,w)); }); box.appendChild(q); }
    if (p.reflection){ box.appendChild(el('h4',null,'Reflection')); box.appendChild(el('p',null,p.reflection)); }
    if (p.professional_note){ box.appendChild(el('h4',null,'Worth asking a professional')); box.appendChild(el('p',null,p.professional_note)); }
    var row = el('div','cd-actions'); row.style.padding='20px 0 0';
    var copy = el('button','cd-btn','Copy summary'); copy.type='button';
    var dl = el('button','cd-btn ghost','Download .txt'); dl.type='button';
    var pr = el('button','cd-btn ghost','Print'); pr.type='button';
    row.appendChild(copy); row.appendChild(dl); row.appendChild(pr); box.appendChild(row);
    copy.addEventListener('click', function(){
      var done = function(ok){ copy.textContent = ok ? 'Copied ✓' : 'Press Ctrl/Cmd+C'; setTimeout(function(){ copy.textContent='Copy summary'; }, 2200); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(st.planText).then(function(){ done(true); }, function(){ fallbackCopy(done); });
      else fallbackCopy(done);
    });
    dl.addEventListener('click', function(){
      try { var b = new Blob([st.planText], {type:'text/plain;charset=utf-8'}); var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'my-action-plan.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000); } catch(e){ setStatus('Download is not supported here. Use Copy instead.'); }
    });
    pr.addEventListener('click', function(){ window.print(); });
    els.planwrap.textContent=''; els.planwrap.appendChild(box); els.planwrap.hidden=false;
    box.focus(); box.scrollIntoView({behavior: smooth ? 'smooth' : 'auto', block:'start'});
  }
  function fallbackCopy(done){
    var ta = document.createElement('textarea'); ta.value = st.planText; ta.setAttribute('readonly',''); ta.style.cssText='position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(ta); ta.select(); var ok=false; try{ ok = document.execCommand('copy'); }catch(e){} ta.remove(); done(ok);
  }
  els.planBtn.addEventListener('click', function(){
    if (st.busy || st.locked || !st.msgs.length) return;
    touch();
    var hist = st.msgs.slice();
    if (hist.length % 2 === 0) hist.push({role:'user', content:'Please build my action plan now.'});
    var ctl = ('AbortController' in window) ? new AbortController() : null; st.ctl = ctl; var stopped = false, epoch = st.epoch;
    ctl && ctl.signal.addEventListener('abort', function(){ stopped = true; });
    setStatus('Building your plan… (press Stop to cancel)'); setBusy(true);
    post(API, {acknowledged:true, mode:'plan', topic:st.topic, messages:hist}, ctl).then(function(x){
      if (epoch !== st.epoch) return; var j = x.json;
      if (x.status===200 && j && j.ok && j.kind==='crisis'){ showCrisis(j); setStatus(''); return; }
      if (x.status===200 && j && j.ok && j.kind==='plan'){
        st.plan = j.plan; st.planText = planToText(j.plan); renderPlan(j.plan); setUsage(j.usage); setStatus(''); els.fb.hidden=false; return;
      }
      setStatus(errText(x)); if (x.json && x.json.error && x.json.error.code==='daily_limit') lock('', 'limit');
    }, function(){ if (epoch !== st.epoch) return; setStatus(stopped ? 'Stopped.' : errText(null)); }).then(function(){ setBusy(false); });
  });

  /* ---- feedback (rating + optional note; never the conversation) ---- */
  Array.prototype.forEach.call(els.fb.querySelectorAll('[data-r]'), function(b){
    b.addEventListener('click', function(){
      st.rating = b.getAttribute('data-r');
      Array.prototype.forEach.call(els.fb.querySelectorAll('[data-r]'), function(c){ c.setAttribute('aria-pressed', String(c===b)); });
      els.fbText.hidden=false; els.fbSend.hidden=false;
    });
  });
  els.fbSend.addEventListener('click', function(){
    if(!st.rating || st.fbSent) return;
    els.fbSend.disabled = true;
    post(FB, {rating:st.rating, topic:st.topic, hadPlan:!!st.plan, comment:els.fbText.value.slice(0,500)}).then(function(x){
      if (x.status===200 && x.json && x.json.ok){ st.fbSent=true; $('cd-fb-q').textContent='Thank you. Your feedback was sent (rating and note only, never your conversation).'; els.fb.querySelectorAll('[data-r]').forEach(function(c){ c.hidden=true; }); els.fbText.hidden=true; els.fbSend.hidden=true; }
      else { els.fbSend.disabled=false; setStatus(errText(x)); }
    }, function(){ els.fbSend.disabled=false; setStatus('Feedback could not be sent. Please try again.'); });
  });

  /* ---- wipe: clears everything held in memory ---- */
  function wipe(note){
    st.epoch++; stop();
    st.msgs=[]; st.plan=null; st.planText=''; st.rating=null; st.fbSent=false; st.topic='other'; st.warn=false;
    if (st.lockReason !== 'limit') unlock();
    els.log.textContent=''; els.follow.textContent=''; els.planwrap.textContent=''; els.planwrap.hidden=true; els.actions.hidden=true; els.fb.hidden=true;
    els.fbText.value=''; els.fbText.hidden=true; els.fbSend.hidden=true; els.fbSend.disabled=false; $('cd-fb-q').textContent='Was this helpful?';
    els.fb.querySelectorAll('[data-r]').forEach(function(c){ c.hidden=false; c.setAttribute('aria-pressed','false'); });
    els.topics.textContent=''; setInput(''); setStatus(''); setBanner(); setBusy(false);
    init(); if (note) say(note, 'sys');
  }
  els.reset.addEventListener('click', function(){ wipe(); touch(); els.input.focus(); });

  /* ---- quick exit: for shared or watched devices. Button, or press Esc three times quickly. ---- */
  function quickExit(){
    wipe(); clearTimeout(idleWarn); clearTimeout(idleClear);
    try { window.location.replace(QUICK_EXIT_URL); } catch(e){ window.location.href = QUICK_EXIT_URL; }
  }
  els.quick.addEventListener('click', quickExit);
  var escTimes = [];
  root.addEventListener('keydown', function(e){
    if (e.key !== 'Escape') return;
    var now = Date.now(); escTimes = escTimes.filter(function(t){ return now - t < 1500; }); escTimes.push(now);
    if (escTimes.length >= 3) quickExit();
  });

  /* ---- privacy: clear an unattended conversation ---- */
  var idleWarn, idleClear;
  function touch(){
    if (els.app.hidden) return;
    clearTimeout(idleWarn); clearTimeout(idleClear);
    if (st.warn){ st.warn = false; setBanner(); }
    idleWarn = setTimeout(function(){ if(!st.busy){ st.warn = true; setBanner(); } }, IDLE_WARN_MS);
    idleClear = setTimeout(function(){
      if (st.busy){ touch(); return; }
      if (!st.msgs.length && !st.plan){ touch(); return; }
      wipe('Cleared after 15 minutes of inactivity, to protect your privacy.'); touch();
    }, IDLE_CLEAR_MS);
  }
  ['keydown','pointerdown','touchstart','input'].forEach(function(ev){ root.addEventListener(ev, touch, {passive:true, capture:true}); });

  /* ---- connection awareness ---- */
  window.addEventListener('offline', function(){ st.offline = true; setBanner(); });
  window.addEventListener('online', function(){ st.offline = false; setBanner(); refreshUsage(); });
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) refreshUsage(); });
  if (navigator.onLine === false){ st.offline = true; }

  probe();
})();
