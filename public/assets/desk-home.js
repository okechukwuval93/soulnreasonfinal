/* Clarity Desk landing: search of Soul and Reason's books, with the daily readings of The Word as support. Both are
   searched on our server and whole passages come back. Questions are not stored. A written answer appears only when the owner has switched it on. */
(function(){
  var form = document.getElementById('ch-form'); if (!form) return;
  var input = document.getElementById('ch-q'), out = document.getElementById('ch-results');
  // "Search by meaning": chosen by the visitor, because it downloads a model (then kept on the device).
  var M = window.SRMeaning, embed = null, meaningOn = false;
  var toggle = document.getElementById('ch-meaning'), note = document.getElementById('ch-mstate');
  function store(v){ try { if (v) localStorage.setItem('sr_meaning','1'); else localStorage.removeItem('sr_meaning'); } catch(e){} }
  function stored(){ try { return localStorage.getItem('sr_meaning')==='1'; } catch(e){ return false; } }
  function tell(t){ note.textContent=t; note.hidden=!t; }
  function turnOn(){
    meaningOn = true; toggle.setAttribute('aria-pressed','true'); toggle.textContent='Search by meaning: on';
    tell('Getting the model ready…');
    return M.load('assets/meaning/', function(n,of){ if(meaningOn && !embed) tell('Getting the model ready: '+n+' of '+of+' parts. The first time can take a few minutes.'); })
      .then(function(r){ embed=r; if(!meaningOn) return; store(true); tell('Ready. Your words stay on this device; only numbers made from them are sent to search the books.'); if(!out.hidden) submit(); })
      .catch(function(){ turnOff(); tell('Search by meaning could not start on this device or connection. The ordinary search still works.'); if(!out.hidden) submit(); });
  }
  function turnOff(){ meaningOn=false; store(false); toggle.setAttribute('aria-pressed','false'); toggle.textContent='Search by meaning'; tell(''); }
  function el(tag, cls, text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
  function btn(text, fn, cls){ var b=el('button', cls, text); b.type='button'; b.addEventListener('click', fn); return b; }
  function mode(){ var c=form.querySelector('input[name="ch-mode"]:checked'); return c?c.value:''; }
  function workspace(ev, detail){
    var root=document.getElementById('clarity-desk'); if(!root) return;
    root.dispatchEvent(new CustomEvent(ev,{detail:detail})); root.scrollIntoView({block:'start'});
  }
  var seq = 0, seenBooks = {};
  function show(q){
    var mine = ++seq;
    out.hidden=false; out.textContent='';
    var cat = window.SRCrisis && window.SRCrisis.detectCrisis(q);
    if (cat){
      var a=el('div','ch-alert'); a.setAttribute('role','alert');
      a.appendChild(el('strong',null,'Please read this first. You matter, and you do not have to face this alone. If you or someone else may be in danger, contact emergency services or someone you trust now.'));
      var ul=el('ul'); window.SRCrisis.CRISIS_RESOURCES.forEach(function(r){ ul.appendChild(el('li',null,r.label+': '+r.detail)); }); a.appendChild(ul);
      var l=el('a',null,'Reach the Soul and Reason team'); l.href='edifying-room.html#talk-to-a-person'; a.appendChild(l);
      out.appendChild(a); return;
    }
    var m=mode(), box=el('div'); out.appendChild(box);
    box.appendChild(el('p','ch-src','Searching the books and daily readings…'));
    var row=el('div','ch-row');
    var h=el('a','ch-btn','Talk it through in the Edifying Room'); h.href='edifying-room.html#start'; h.style.display='inline-flex'; h.style.alignItems='center'; row.appendChild(h);
    var root=document.getElementById('clarity-desk');
    if (root && root.getAttribute('data-ai')==='on') row.appendChild(btn('Reason it through with the AI thinking partner',function(){ workspace('cd:open-ai'); var t=document.getElementById('cd-input'); if(t){ t.value=q; t.dispatchEvent(new Event('input',{bubbles:true})); t.focus(); } }));
    row.appendChild(btn('New question',function(){ seq++; input.value=''; out.hidden=true; input.scrollIntoView({block:'center'}); input.focus(); }));
    out.appendChild(row);
    Promise.resolve(meaningOn && embed ? embed(q) : null).then(function(packed){ if (mine===seq) fromBooks(q, packed, m, box, mine); })
      .catch(function(){ if (mine===seq) fromBooks(q, null, m, box, mine); });
  }
  function api(body){
    return fetch('/api/clarity', {method:'POST', headers:{'content-type':'application/json','x-clarity-client':'1'}, body:JSON.stringify(body)})
      .then(function(r){ return r.json().then(function(j){ return {s:r.status, j:j}; }); });
  }
  // The written answer is asked for by the reader, because it sends the question to an AI company.
  function answerBlock(q, packed, m, mine){
    var wrap=el('div','ch-answer');
    var go=btn('Answer my question from these', function(){
      go.disabled=true; var wait=el('p','ch-src','Writing…'); wrap.appendChild(wait);
      var ask={books:'answer', q:q, mode:m}; if (packed) ask.v=packed;
      api(ask).then(function(r){
        if (mine!==seq) return;
        wait.remove();
        if (!(r.j && r.j.ok && r.j.answer)){ go.disabled=false; wrap.appendChild(el('p','ch-src',(r.j && r.j.error && r.j.error.message) || 'The books do not answer that directly.')); return; }
        go.remove(); wrap.textContent='';
        wrap.appendChild(el('h3',null,'An answer from what was found'));
        r.j.answer.split(/\n{2,}/).forEach(function(p){ wrap.appendChild(el('p',null,p)); });
        var ol=el('ol','ch-cites'); r.j.sources.forEach(function(x){ ol.appendChild(el('li',null,x.title+(x.chapter?', '+x.chapter:''))); }); wrap.appendChild(ol);
        wrap.appendChild(el('p','ch-src','Written by AI from the passages listed, so check it against them. It is not the author speaking, and not counselling.'));
      }).catch(function(){ if (mine!==seq) return; wait.remove(); go.disabled=false; wrap.appendChild(el('p','ch-src','The written answer could not be fetched. Please try again.')); });
    }, 'ch-go');
    wrap.appendChild(go);
    wrap.appendChild(el('p','ch-src','Sends your question and the passages to Anthropic, an AI company, to write the answer.'));
    return wrap;
  }
  // The books are searched on our server: their text is private, so only the matching passages come back.
  function fromBooks(q, packed, m, box, mine){
    var key = m+'|'+(packed ? 'm' : 'w')+'|'+q.toLowerCase();
    var ask = packed ? {books:'meaning', v:packed, mode:m} : {books:'search', q:q, mode:m};
    function say(msg){ if (mine!==seq) return; box.textContent=''; box.appendChild(el('p','ch-none',msg)); }
    function render(res){
      if (mine!==seq) return;
      box.textContent='';
      var days = res.daily || [];
      if (!res.hits.length && !days.length) return say('Neither the books nor the daily readings clearly answer this. Try other words, turn on Search by meaning, or talk it through with a person.');
      if (res.ai) box.appendChild(answerBlock(q, packed, m, mine));
      if (!res.hits.length) box.appendChild(el('p','ch-none','The books have nothing that clearly answers this. The daily readings below may help.'));
      else inBooks(res);
      if (days.length) fromWord(days);
    }
    function inBooks(res){
      var order=[], by={};
      res.hits.forEach(function(x){ if(!by[x.title]){ by[x.title]=[]; order.push(x.title); } by[x.title].push(x); });
      box.appendChild(el('h3',null,'In the books'));
      box.appendChild(el('p','ch-src',res.hits.length+(res.hits.length===1?' passage':' passages')+' from '+order.length+(order.length===1?' book':' books')+', the closest first.'));
      order.forEach(function(t){
        var h=el('article','ch-hit ch-bookhit'); h.appendChild(el('h4',null,t));
        by[t].forEach(function(x){ if (x.chapter) h.appendChild(el('span','ch-src',x.chapter)); h.appendChild(el('p',null,x.text)); });
        box.appendChild(h);
      });
    }
    function fromWord(days){
      box.appendChild(el('h3',null,'From the daily readings'));
      days.forEach(function(d){
        var h=el('article','ch-hit ch-bookhit'); h.appendChild(el('h4',null,d.title));
        var when=new Date(d.date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
        h.appendChild(el('span','ch-src','The Word, Day '+d.day+' · '+when));
        var long=d.verse.length>280;
        h.appendChild(el('p','ch-verse','“'+(long?d.verse.slice(0,260).replace(/\s+\S*$/,'')+'…':d.verse)+'” ('+d.ref+', KJV)'));
        var more=el('details','ch-reading'); more.appendChild(el('summary',null,'Read the whole reading'));
        if (long){ more.appendChild(el('h5',null,'The passage')); more.appendChild(el('p','ch-verse',d.verse)); }
        d.sections.forEach(function(s){ more.appendChild(el('h5',null,s[0])); s[1].forEach(function(p){ more.appendChild(el('p',null,p)); }); });
        h.appendChild(more); box.appendChild(h);
      });
    }
    if (seenBooks[key]) return render(seenBooks[key]);
    api(ask).then(function(r){
        if (r.j && r.j.ok && r.j.ready===false) return say('The books are not yet prepared for search by meaning. Turn it off to search them by words.');
        if (r.j && r.j.ok){ seenBooks[key]=r.j; return render(r.j); }
        if (r.s===429) return say('You have reached the limit for book searches for now. Please try again later.');
        say('The search did not work just now. Please try again in a moment.');
      }).catch(function(){ say('The books could not be searched. Check your connection and press Explore again.'); });
  }
  // A link such as clarity-desk.html#path-hurt opens that guided reflection.
  var wantPath = /^#path-([a-z-]+)$/.exec(location.hash);
  if (wantPath) window.addEventListener('load', function(){ workspace('cd:open-path',{path:wantPath[1]}); });
  function submit(){ var q=input.value.trim(); if(!q){ input.focus(); return; } show(q); }
  function reveal(){ if(!out.hidden) out.scrollIntoView({block:'start'}); }
  form.addEventListener('submit', function(e){ e.preventDefault(); submit(); reveal(); });
  input.addEventListener('keydown', function(e){ if(e.key==='Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); submit(); reveal(); } });
  form.addEventListener('change', function(){
    var c=form.querySelector('input[name="ch-mode"]:checked'), say=document.getElementById('ch-say');
    if (c){ say.textContent=c.getAttribute('data-say')+'.'; say.hidden=false; }
    if(!out.hidden) submit();
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-q]'), function(b){
    b.addEventListener('click', function(){ input.value=b.getAttribute('data-q'); submit(); reveal(); });
  });
  if (toggle && M && window.WebAssembly && window.BigInt64Array){
    toggle.hidden=false;
    toggle.addEventListener('click', function(){ if (meaningOn){ turnOff(); if(!out.hidden) submit(); } else turnOn(); });
    if (stored()) input.addEventListener('focus', function(){ if(!meaningOn) turnOn(); });
  }
  // The titles the server can search. Shown only if it answers with some.
  var all=document.getElementById('ch-all');
  if (all && window.IntersectionObserver){
    var io=new IntersectionObserver(function(es){
      if (!es.some(function(x){ return x.isIntersecting; })) return;
      io.disconnect();
      fetch('/api/clarity', {method:'POST', headers:{'content-type':'application/json','x-clarity-client':'1'}, body:'{"books":"titles"}'})
        .then(function(r){ return r.json(); })
        .then(function(j){
          if (!j || !j.ok || !j.titles.length) return;
          var ul=all.querySelector('ul'); j.titles.forEach(function(t){ ul.appendChild(el('li',null,t)); });
          all.querySelector('summary').textContent='Every book the search covers ('+j.titles.length+')'; all.hidden=false;
        }).catch(function(){});
    }, {rootMargin:'300px'});
    io.observe(document.getElementById('clarity-library'));
  }
})();
