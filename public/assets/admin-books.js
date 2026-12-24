/* Owner's upload page. Reads each .docx in this browser, then sends the passages to the private library. */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var picked = [];
  function say(t){ $('lb-status').textContent = t; }
  function el(tag, text){ var e=document.createElement(tag); if(text!=null) e.textContent=text; return e; }
  function api(body){
    var h={'content-type':'application/json','x-clarity-client':'1'}, k=$('lb-key').value.trim(); if(k) h['x-admin-key']=k;
    return fetch('/api/clarity',{method:'POST',headers:h,body:JSON.stringify(body)}).then(function(r){
      return r.json().then(function(j){ if(!j.ok) throw new Error(j.error.message); return j; });
    });
  }
  // A .docx is a zip file; this finds word/document.xml and unpacks it.
  function documentXml(buf){
    var v=new DataView(buf), end=buf.byteLength-22;
    while (end>=0 && v.getUint32(end,true)!==0x06054b50) end--;
    if (end<0) return Promise.reject(new Error('Not a Word file'));
    var at=v.getUint32(end+16,true), n=v.getUint16(end+10,true);
    for (var i=0;i<n;i++){
      var method=v.getUint16(at+10,true), size=v.getUint32(at+20,true), nl=v.getUint16(at+28,true), local=v.getUint32(at+42,true);
      var name=new TextDecoder().decode(new Uint8Array(buf,at+46,nl));
      if (name==='word/document.xml'){
        var start=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true), data=new Blob([new Uint8Array(buf,start,size)]);
        if (method===0) return data.text();
        return new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      }
      at+=46+nl+v.getUint16(at+30,true)+v.getUint16(at+32,true);
    }
    return Promise.reject(new Error('No text found'));
  }
  function slug(t){ return t.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60); }
  $('lb-files').addEventListener('change', function(){
    picked=[]; $('lb-pick').textContent=''; $('lb-send').disabled=true; say('Reading…');
    Array.prototype.reduce.call(this.files, function(chain, f){
      return chain.then(function(){ return f.arrayBuffer().then(documentXml).then(function(xml){
        var list=SRBookText.passages(SRBookText.paragraphs(xml));
        var li=el('li'), input=el('input'); input.type='text'; input.value=f.name.replace(/\.docx$/i,'').replace(/_/g,' '); input.setAttribute('aria-label','Book title');
        var chapters=list.map(function(p){ return p.c; }).filter(function(c,i,a){ return c && a.indexOf(c)===i; }).length;
        li.appendChild(input); li.appendChild(el('div', list.length+' passages, '+chapters+' chapter headings found'));
        $('lb-pick').appendChild(li); if(list.length) picked.push({input:input,list:list,li:li});
      }).catch(function(e){ $('lb-pick').appendChild(el('li', f.name+': could not be read ('+e.message+')')); }); });
    }, Promise.resolve()).then(function(){ $('lb-send').disabled=!picked.length; say(picked.length?'Check the titles, then press Upload.':'Nothing to upload.'); });
  });
  // Each passage gets its "meaning numbers" here, so visitors can search by meaning.
  function prepare(book, embed, title){
    return book.list.reduce(function(c, p, i){
      return c.then(function(){
        if (i % 20 === 0) say('Preparing '+title+' for search by meaning: '+i+' of '+book.list.length+'. Keep this page open.');
        return embed(title+'. '+p.c+'. '+p.x).then(function(v){ p.v=v; });
      });
    }, Promise.resolve());
  }
  $('lb-send').addEventListener('click', function(){
    var btn=this; btn.disabled=true;
    say('Loading the language model (about 35 MB, first time only)…');
    SRMeaning.load('assets/meaning/').then(function(embed){ return picked.reduce(function(chain, book){
      return chain.then(function(){
        var title=book.input.value.trim(), id=slug(title), parts=[];
        for (var i=0;i<book.list.length;i+=150) parts.push(book.list.slice(i,i+150));
        return prepare(book, embed, title).then(function(){ say('Uploading '+title+'…'); return parts.reduce(function(c, part, n){ return c.then(function(){ return api({books:'chunk',id:id,n:n,passages:part}); }); }, Promise.resolve())
          .then(function(){ return api({books:'publish',id:id,title:title,chunks:parts.length}); })
          .then(function(j){ book.li.appendChild(el('strong','Added: '+j.passages+' passages')); }); });
      });
    }, Promise.resolve()); }).then(function(){ say('Done.'); list(); }).catch(function(e){ say(e.message); btn.disabled=false; });
  });
  function list(){
    api({books:'list'}).then(function(j){
      var ul=$('lb-books'); ul.textContent='';
      if (!j.books.length) ul.appendChild(el('li','No books in the search yet.'));
      j.books.forEach(function(b){
        var li=el('li', b.title+' ('+b.passages+' passages) '), x=el('button','Remove'); x.type='button';
        x.addEventListener('click', function(){ if(confirm('Remove “'+b.title+'” from the search?')) api({books:'remove',id:b.id}).then(list).catch(function(e){ say(e.message); }); });
        li.appendChild(x); ul.appendChild(li);
      });
    }).catch(function(e){ say(e.message); });
  }
  $('lb-list').addEventListener('click', list);
})();
