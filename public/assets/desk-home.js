/* Clarity Desk landing: search of what Soul and Reason has published. The site's writing is searched in the browser; the books are searched on our server. Questions are not stored.
   This is keyword and related-word matching from a hand-made list, not AI. */
(function(){
  var form = document.getElementById('ch-form'); if (!form) return;
  var input = document.getElementById('ch-q'), out = document.getElementById('ch-results');
  var text = window.SRBookText; // the same word and idea matching the server uses for the books
  var data = null, loading = null;
  // "Search by meaning": chosen by the visitor, because it downloads a model (then kept on the device).
  var M = window.SRMeaning, embed = null, meaningOn = false, vectors = null;
  var toggle = document.getElementById('ch-meaning'), note = document.getElementById('ch-mstate');
  function store(v){ try { if (v) localStorage.setItem('sr_meaning','1'); else localStorage.removeItem('sr_meaning'); } catch(e){} }
  function stored(){ try { return localStorage.getItem('sr_meaning')==='1'; } catch(e){ return false; } }
  function tell(t){ note.textContent=t; note.hidden=!t; }
  function loadVectors(){
    return load().then(function(){
      if (vectors) return;
      return fetch('assets/desk-vectors.json').then(function(r){ if(!r.ok) throw 0; return r.json(); }).then(function(j){
        ['docs','scriptures','paths'].forEach(function(k){ if (j[k].length!==data[k].length) throw 0; j[k].forEach(function(v,i){ data[k][i].v=M.unpack(v); }); });
        vectors = true;
      });
    });
  }
  function turnOn(){
    meaningOn = true; toggle.setAttribute('aria-pressed','true'); toggle.textContent='Search by meaning: on';
    tell('Getting the model ready…');
    return Promise.all([M.load('assets/meaning/', function(n,of){ if(meaningOn && !embed) tell('Getting the model ready: '+n+' of '+of+' parts. The first time can take a few minutes.'); }), loadVectors()])
      .then(function(r){ embed=r[0]; if(!meaningOn) return; store(true); tell('Ready. Your words stay on this device; only numbers made from them are sent to search the books.'); if(!out.hidden) submit(); })
      .catch(function(){ turnOff(); tell('Search by meaning could not start on this device or connection. The ordinary search still works.'); if(!out.hidden) submit(); });
  }
  function turnOff(){ meaningOn=false; store(false); toggle.setAttribute('aria-pressed','false'); toggle.textContent='Search by meaning'; tell(''); }
  function byMeaning(list, v){
    return list.map(function(d){ return {d:d, s:M.near(v,d.v)}; }).filter(function(x){ return x.s>=M.CLOSE; }).sort(function(a,b){ return b.s-a.s; }).map(function(x){ return x.d; });
  }
  // One letter wrong, missing, extra or swapped.
  function near(a,b){
    if (Math.abs(a.length-b.length)>1) return false;
    var i=0; while(i<a.length && a[i]===b[i]) i++;
    return a.slice(i+1)===b.slice(i+1) || a.slice(i)===b.slice(i+1) || a.slice(i+1)===b.slice(i) || (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
  }
  function load(){
    if (loading) return loading;
    loading = fetch('assets/desk-index.json').then(function(r){ if(!r.ok) throw 0; return r.json(); }).then(function(j){
      var df = Object.create(null);
      function prep(d, body){ d.tf = Object.create(null); text.terms(body).forEach(function(w){ d.tf[w]=(d.tf[w]||0)+1; }); Object.keys(d.tf).forEach(function(w){ df[w]=(df[w]||0)+1; }); }
      j.docs.forEach(function(d){ prep(d, d.t+' '+d.t+' '+d.x); });
      j.scriptures.forEach(function(d){ prep(d, d.x+' '+d.th); });
      j.paths.forEach(function(d){ prep(d, d.title+' '+d.x); });
      j.df = df; j.n = j.docs.length + j.scriptures.length + j.paths.length; data = j; return j;
    }).catch(function(e){ loading = null; throw e; });
    return loading;
  }
  function expand(q){
    return text.ideas(text.terms(q).map(function(w){
      var found = w;
      if (!data.df[w] && w.length>4) Object.keys(data.df).some(function(v){ if(near(w,v)){ found=v; return true; } return false; });
      return found;
    }));
  }
  // A result must touch two ideas in the question (or the only one). With two ideas, one strong match will do if nothing has both.
  function rank(list, wanted){
    var df = function(w){ return data.df[w]; };
    var all = list.map(function(d){ var m = text.match(d.tf, wanted, df, data.n); return {d:d, s:m.s, hit:m.hit, idea:m.idea}; });
    var need = Math.min(2, wanted.length);
    var found = all.filter(function(x){ return x.hit && x.hit >= need; });
    if (!found.length && wanted.length === 2) found = all.filter(function(x){ return x.idea; });
    return found.sort(function(a,b){ return b.s-a.s; }).map(function(x){ return x.d; });
  }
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
      var l=el('a',null,'Reach the Soul and Reason team'); l.href='be-heard.html#talk-to-a-person'; a.appendChild(l);
      out.appendChild(a); return;
    }
    out.appendChild(el('p',null,'Searching…'));
    var useMeaning = meaningOn && embed && vectors;
    load().then(function(){ return useMeaning ? embed(q) : null; }).then(function(packed){
      if (mine!==seq) return;
      out.textContent='';
      var m=mode(), wanted=packed ? null : expand(q), v=packed ? M.unpack(packed) : null, seen={}, deep = m==='deep';
      function find(list){ return packed ? byMeaning(list, v) : rank(list, wanted); }
      var docs = find(data.docs).filter(function(d){ seen[d.u]=(seen[d.u]||0)+1; return seen[d.u]<=(deep?2:1); }).slice(0, deep?8:(m==='quick'?2:4));
      var scr = find(data.scriptures).slice(0, deep?4:(m==='quick'?1:2));
      var paths = find(data.paths).slice(0,3);
      function pathBlock(){
        if(!paths.length) return;
        out.appendChild(el('h3',null,'Guided reflection'));
        var r=el('div','ch-row'); paths.forEach(function(p){ r.appendChild(btn(p.title,function(){ workspace('cd:open-path',{path:p.id}); })); }); out.appendChild(r);
      }
      var empty = !docs.length && !scr.length && !paths.length;
      if (!empty){
        if (m==='reflect') pathBlock();
        if (docs.length){
          out.appendChild(el('h3',null,'From Soul and Reason'));
          docs.forEach(function(d){
            var h=el('article','ch-hit'), a=el('a',null,d.t); a.href=d.u; h.appendChild(a);
            h.appendChild(el('span','ch-src',' · '+d.k+(d.s?', '+d.s:'')));
            h.appendChild(el('p',null, d.x.length>(deep?700:320) ? d.x.slice(0,deep?700:320).replace(/\s+\S*$/,'')+'…' : d.x));
            out.appendChild(h);
          });
        }
        if (scr.length){
          out.appendChild(el('h3',null,'Scripture (KJV)'));
          scr.forEach(function(s){ var h=el('article','ch-hit'); h.appendChild(el('p',null,'“'+s.x+'”')); h.appendChild(el('span','ch-src',s.ref)); out.appendChild(h); });
        }
        if (m!=='reflect') pathBlock();
      }
      var books=el('div'); out.insertBefore(books, packed ? out.firstChild : null); // by meaning, the books are the strongest matches: show them first
      function nothing(){ if (empty) books.appendChild(el('p','ch-none','I found nothing that answers this. Try other words, begin with a question below, or ask a person.')); }
      if (m==='reflect') nothing(); else fromBooks(q, packed, m, books, mine, nothing);
      var root=document.getElementById('clarity-desk');
      out.appendChild(el('h3',null,'Go further'));
      var row=el('div','ch-row');
      if (root && root.getAttribute('data-ai')==='on') row.appendChild(btn('Reason it through with the AI thinking partner',function(){ workspace('cd:open-ai'); var t=document.getElementById('cd-input'); if(t){ t.value=q; t.dispatchEvent(new Event('input',{bubbles:true})); } }));
      var h=el('a','ch-btn','Ask a person'); h.href='be-heard.html#talk-to-a-person'; h.style.display='inline-flex'; h.style.alignItems='center'; row.appendChild(h);
      row.appendChild(btn('New question',function(){ seq++; input.value=''; out.hidden=true; input.scrollIntoView({block:'center'}); input.focus(); }));
      out.appendChild(row);
    }).catch(function(){ out.textContent=''; out.appendChild(el('p',null,'Search could not load. Check your connection and press Explore again. The guided paths below still work.')); });
  }
  // The books are searched on our server: their text is private, so only short excerpts come back.
  function fromBooks(q, packed, m, box, mine, nothing){
    var key = m+'|'+(packed ? 'm' : 'w')+'|'+q.toLowerCase();
    var ask = packed ? {books:'meaning', v:packed, mode:m} : {books:'search', q:q, mode:m};
    function render(hits){
      if (mine!==seq) return;
      box.textContent='';
      if (!hits.length) return nothing();
      box.appendChild(el('h3',null,'From the books'));
      hits.forEach(function(x){
        var h=el('article','ch-hit'); h.appendChild(el('strong',null,x.title));
        if (x.chapter) h.appendChild(el('span','ch-src',' · '+x.chapter));
        h.appendChild(el('p',null,x.text)); box.appendChild(h);
      });
    }
    if (seenBooks[key]) return render(seenBooks[key]);
    box.appendChild(el('p','ch-src','Searching the books…'));
    function failed(msg){ if (mine!==seq) return; box.textContent=''; nothing(); if (msg) box.appendChild(el('p','ch-src',msg)); }
    fetch('/api/clarity', {method:'POST', headers:{'content-type':'application/json','x-clarity-client':'1'}, body:JSON.stringify(ask)})
      .then(function(r){ return r.json().then(function(j){ return {s:r.status, j:j}; }); })
      .then(function(r){
        if (r.j && r.j.ok && r.j.ready===false) return failed('The books are not yet prepared for search by meaning. Turn it off to search them by words.');
        if (r.j && r.j.ok){ seenBooks[key]=r.j.hits; return render(r.j.hits); }
        if (r.s===429) return failed('You have reached the limit for book searches for now. Please try again later.');
        failed(r.s===503 ? '' : 'The books could not be searched just now.');
      }).catch(function(){ failed('The books could not be searched just now.'); });
  }
  function submit(){ var q=input.value.trim(); if(!q){ input.focus(); return; } show(q); }
  function reveal(){ if(!out.hidden) out.scrollIntoView({block:'start'}); }
  form.addEventListener('submit', function(e){ e.preventDefault(); submit(); reveal(); });
  input.addEventListener('keydown', function(e){ if(e.key==='Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); submit(); reveal(); } });
  input.addEventListener('focus', function(){ load().catch(function(){}); }, {once:true});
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
