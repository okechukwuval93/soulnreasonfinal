/* Clarity Desk landing: search of what Soul and Reason has published. The site's writing is searched in the browser; the books are searched on our server. Questions are not stored.
   This is keyword and related-word matching, not AI. */
(function(){
  var form = document.getElementById('ch-form'); if (!form) return;
  var input = document.getElementById('ch-q'), out = document.getElementById('ch-results');
  var STOP = ' a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my of on or our should so some something than that the their them there these they this to was we were what when where which who why will with would you your about am im get got make makes sometimes certain handle deal overcome stop keep people person thing things between difference mean means ';
  var RELATED = [['identity','self','purpose','temperament','becoming'],['decision','choose','choice','judgment','regret','bias'],['mind','thought','thinking','psychology','cognitive'],['emotion','feeling','anger','fear','anxiety'],['meaning','purpose','existence','life'],['wisdom','knowledge','understanding','discernment'],['faith','believe','trust','god','scripture'],['love','relationship','attachment','marriage','family'],['moral','right','wrong','ethics','character','justice'],['change','transformation','renew','growth','habit','pattern'],['greed','covetousness','money','inheritance'],['weary','tired','rest','burnout'],['suffering','pain','grief','loss']];
  var data = null, loading = null;
  function stem(w){ return w.replace(/(ations?|ingly|ing|edly|ed|ies|es|s|ness|ity|al|ly)$/,function(m){ return m==='ies'?'y':''; }).replace(/e$/,''); }
  function words(t){ return (String(t).toLowerCase().match(/[a-z']+/g)||[]).filter(function(w){ return w.length>2 && STOP.indexOf(' '+w+' ')<0; }); }
  function terms(t){ return words(t).map(function(w){ var s=stem(w); return s.length>2?s:w; }); }
  // One letter wrong, missing, extra or swapped.
  function near(a,b){
    if (Math.abs(a.length-b.length)>1) return false;
    var i=0; while(i<a.length && a[i]===b[i]) i++;
    return a.slice(i+1)===b.slice(i+1) || a.slice(i)===b.slice(i+1) || a.slice(i+1)===b.slice(i) || (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
  }
  function load(){
    if (loading) return loading;
    loading = fetch('assets/desk-index.json').then(function(r){ if(!r.ok) throw 0; return r.json(); }).then(function(j){
      var df = {};
      function prep(d, text){ d.tf = {}; terms(text).forEach(function(w){ d.tf[w]=(d.tf[w]||0)+1; }); Object.keys(d.tf).forEach(function(w){ df[w]=(df[w]||0)+1; }); }
      j.docs.forEach(function(d){ prep(d, d.t+' '+d.t+' '+d.x); });
      j.scriptures.forEach(function(d){ prep(d, d.x+' '+d.th); });
      j.paths.forEach(function(d){ prep(d, d.title+' '+d.x); });
      j.df = df; j.n = j.docs.length + j.scriptures.length + j.paths.length; data = j; return j;
    }).catch(function(e){ loading = null; throw e; });
    return loading;
  }
  function expand(q){
    var wanted = {};
    terms(q).forEach(function(w){
      var found = w;
      if (!data.df[w] && w.length>4) Object.keys(data.df).some(function(v){ if(near(w,v)){ found=v; return true; } return false; });
      wanted[found] = {w:1, own:true};
      RELATED.forEach(function(g){ var s=g.map(stem); if (s.indexOf(found)>=0) s.forEach(function(r){ if(!wanted[r]) wanted[r]={w:0.3, own:false}; }); });
    });
    return wanted;
  }
  // A result must share real words with the question; related words only affect the order.
  function rank(list, wanted){
    var own = Object.keys(wanted).filter(function(k){ return wanted[k].own; });
    return list.map(function(d){
      var s=0, hit=0;
      Object.keys(wanted).forEach(function(k){ var f=d.tf[k]; if(!f) return; s += wanted[k].w * Math.log(1+data.n/data.df[k]) * (f/(f+1.2)); if(wanted[k].own) hit++; });
      return {d:d, s:s*(own.length?0.4+hit/own.length:0), hit:hit};
    }).filter(function(x){ return x.hit >= Math.min(2, own.length) || (own.length < 3 && x.hit && x.s > 2.2); }).sort(function(a,b){ return b.s-a.s; }).map(function(x){ return x.d; });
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
    load().then(function(){
      if (mine!==seq) return;
      out.textContent='';
      var m=mode(), wanted=expand(q), seen={}, deep = m==='deep';
      var docs = rank(data.docs, wanted).filter(function(d){ seen[d.u]=(seen[d.u]||0)+1; return seen[d.u]<=(deep?2:1); }).slice(0, deep?8:(m==='quick'?2:4));
      var scr = rank(data.scriptures, wanted).slice(0, deep?4:(m==='quick'?1:2));
      var paths = rank(data.paths, wanted).slice(0,3);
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
      var books=el('div'); out.appendChild(books);
      function nothing(){ if (empty) books.appendChild(el('p','ch-none','I found nothing that answers this. Try other words, begin with a question below, or ask a person.')); }
      if (m==='reflect') nothing(); else fromBooks(q, m, books, mine, nothing);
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
  function fromBooks(q, m, box, mine, nothing){
    var key = m+'|'+q.toLowerCase();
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
    fetch('/api/clarity', {method:'POST', headers:{'content-type':'application/json','x-clarity-client':'1'}, body:JSON.stringify({books:'search', q:q, mode:m})})
      .then(function(r){ return r.json().then(function(j){ return {s:r.status, j:j}; }); })
      .then(function(r){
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
