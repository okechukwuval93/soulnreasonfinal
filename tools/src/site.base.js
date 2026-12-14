
  // Sticky nav shrink
  const nav = document.getElementById('siteNav');
  if (nav) {
    window.addEventListener('scroll', () => {
      nav.classList.toggle('scrolled', window.scrollY > 40);
    }, { passive: true });
  }

  // Mobile menu
  // Share the emblem image data across hero + footer to avoid embedding it twice
  const heroEmblem = document.getElementById('emblemMarkSrc');
  const footerEmblem = document.getElementById('footerEmblemMark');
  if (heroEmblem && footerEmblem) {
    const applyEmblem = () => {
      if (heroEmblem.src) footerEmblem.src = heroEmblem.src;
    };
    if (heroEmblem.complete && heroEmblem.naturalWidth) {
      applyEmblem();
    } else {
      heroEmblem.addEventListener('load', applyEmblem, { once: true });
      // Fallback in case the image is already cached or load already fired
      applyEmblem();
    }
  }

  // Share the large decorative watermark image across all sections that use it,
  // instead of embedding the same ~260KB base64 image three separate times
  const logoImprintSrc = document.getElementById('logoImprintSrc');
  const logoImprintCopies = document.querySelectorAll('img.logo-imprint:not(#logoImprintSrc)');
  if (logoImprintSrc && logoImprintCopies.length) {
    const applyImprint = () => {
      if (logoImprintSrc.src) {
        logoImprintCopies.forEach(img => { img.src = logoImprintSrc.src; });
      }
    };
    if (logoImprintSrc.complete && logoImprintSrc.naturalWidth) {
      applyImprint();
    } else {
      logoImprintSrc.addEventListener('load', applyImprint, { once: true });
      applyImprint();
    }
  }

  // Global search panel
  // Client-side index of the site's sections — no backend needed since
  // everything lives on this one page. Add an entry here whenever a new
  // section/anchor is added to the site.
  const SEARCH_INDEX = [
    { title: 'Clarity Desk', url: '#clarity-desk', desc: 'An AI thinking partner: talk a situation through and get a short action plan you can copy.', tags: 'ai chat clarity desk plan decision overwhelm assistant thinking' },
    { title: 'Y.O.U. — the book', url: '#book', desc: 'Okechukwu Valentine\u2019s book on identity, purpose, and potential.', tags: 'book you buy purchase read sample identity purpose potential' },
    { title: 'Founder\u2019s Letter', url: '#letter', desc: 'A personal letter from the founder.', tags: 'letter founder story personal' },
    { title: 'About the Founder', url: '#about-founder', desc: 'Okechukwu Valentine\u2019s background and work.', tags: 'founder about bio okechukwu valentine' },
    { title: 'Books by Okechukwu Valentine', url: '#bibliography', desc: 'The wider bibliography, including forthcoming titles.', tags: 'books bibliography god\u2019s plan for revival mind declutter codex the soul essence of manhood dragon within unseen battle you are the poem dying to live lord is my shepherd bedlam in adullam the sling' },
    { title: 'Academy', url: '#academy', desc: 'Courses in philosophy, psychology, leadership, character, faith, and more.', tags: 'academy courses learning philosophy psychology leadership purpose character faith communication civilization publishing research education' },
    { title: 'Research Institute', url: '#research', desc: 'Research across philosophy, psychology, theology, ethics, and society.', tags: 'research institute philosophy psychology theology biblical studies leadership ethics civilization education human flourishing publishing technology society think tank' },
    { title: 'Institutes', url: '#institutes', desc: 'Breakdown of the Research Institute\u2019s structure.', tags: 'institutes research breakdown structure' },
    { title: 'Fellows', url: '#fellows', desc: 'Research fellows and contributors.', tags: 'fellows researchers contributors' },
    { title: 'Research Archive', url: '#archive', desc: 'Archived research and past work.', tags: 'archive past research' },
    { title: 'Events', url: '#events', desc: 'Upcoming and past events.', tags: 'events calendar talks' },
    { title: 'Journal', url: '#journal', desc: 'Essays and writing from Soul & Reason.', tags: 'journal blog essays writing articles' },
    { title: 'The Soul & Reason Philosophy', url: '#philosophy', desc: 'The six pillars: philosophy of life, human psychology, morality and ethics, metaphysics, spirituality, biblical integration.', tags: 'philosophy psychology spirituality ethics leadership culture education pillars' },
    { title: 'The Framework — Circle of Human Flourishing', url: '#framework', desc: 'Awareness, Inquiry, Formation, Practice, Community, Legacy.', tags: 'framework circle of human flourishing awareness inquiry formation practice community legacy' },
    { title: 'Five Houses', url: '#institutions', desc: 'Publishing House, Academy, Research Institute, Digital Library, Community.', tags: 'institutions houses publishing academy research digital library community' },
    { title: 'Digital Library', url: '#library', desc: 'Philosophy & Ethics, Psychology & Character, Faith & Scripture.', tags: 'library digital shelf books philosophy ethics psychology character faith scripture' },
    { title: 'Community', url: '#belong', desc: 'Ways to find your place in the Soul & Reason community.', tags: 'community belong join people' },
    { title: 'Membership', url: '#membership', desc: 'Membership tiers and what\u2019s coming with accounts and portals.', tags: 'membership sign in account join the movement subscribe' },
    { title: 'Support', url: '#support', desc: 'Ways to support the mission.', tags: 'support give help donate contribute' },
    { title: 'Roadmap', url: '#roadmap', desc: 'What\u2019s built and what\u2019s coming next.', tags: 'roadmap timeline future plans' },
    { title: 'FAQ', url: '#faq', desc: 'Frequently asked questions.', tags: 'faq questions answers help' },
    { title: 'Carousel & Newsletter Sign-up', url: '#newsletter', desc: 'Get each new carousel, and the monthly letter, sent to your inbox.', tags: 'newsletter carousel carousels subscribe email inbox updates sign up instagram letter' },
    { title: 'Contact', url: '#contact', desc: 'Get in touch by email or WhatsApp.', tags: 'contact email whatsapp reach out' },
    { title: 'Mission', url: '#mission', desc: 'The mission behind Soul & Reason.', tags: 'mission about institution' },
    { title: 'Privacy Policy', url: '#privacy-policy', desc: 'What data is collected, how it\u2019s used, and your choices.', tags: 'privacy policy data cookies gdpr personal information' },
    { title: 'Terms of Use', url: '#terms', desc: 'Terms covering content, purchases, and site use.', tags: 'terms conditions legal use purchases' },
    { title: 'Accessibility Statement', url: '#accessibility-statement', desc: 'Our current accessibility measures and how to report issues.', tags: 'accessibility statement wcag screen reader keyboard' },
  ];

  const searchToggle = document.getElementById('navSearchToggle');
  const searchPanel = document.getElementById('navSearchPanel');
  const searchClose = document.getElementById('navSearchClose');
  const searchInput = document.getElementById('navSearchInput');
  const searchResults = document.getElementById('navSearchResults');
  if (searchToggle && searchPanel && searchClose && searchInput && searchResults) {
    const openSearch = () => {
      searchPanel.classList.add('open');
      searchToggle.setAttribute('aria-expanded', 'true');
      searchInput.focus();
    };
    const closeSearch = () => {
      searchPanel.classList.remove('open');
      searchToggle.setAttribute('aria-expanded', 'false');
      searchToggle.focus();
      searchInput.value = '';
      renderResults('');
    };
    searchToggle.addEventListener('click', () => {
      searchPanel.classList.contains('open') ? closeSearch() : openSearch();
    });
    searchClose.addEventListener('click', closeSearch);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && searchPanel.classList.contains('open')) closeSearch();
    });

    const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

    const renderResults = (query) => {
      const q = query.trim().toLowerCase();
      searchResults.innerHTML = '';
      if (!q) {
        searchResults.classList.remove('has-results');
        return;
      }
      const matches = SEARCH_INDEX.filter(item =>
        item.title.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.tags.toLowerCase().includes(q)
      ).slice(0, 8);

      if (matches.length === 0) {
        const li = document.createElement('li');
        li.innerHTML = `<div class="nav-search-empty">No matches for \u201c${escapeHtml(query.trim())}\u201d — try a broader term, or <a href="#contact" style="color:var(--gold);">reach out</a> if you can\u2019t find what you\u2019re after.</div>`;
        searchResults.appendChild(li);
      } else {
        matches.forEach(item => {
          const li = document.createElement('li');
          const a = document.createElement('a');
          a.href = item.url;
          a.innerHTML = `<div class="r-title">${escapeHtml(item.title)}</div><div class="r-desc">${escapeHtml(item.desc)}</div>`;
          a.addEventListener('click', closeSearch);
          li.appendChild(a);
          searchResults.appendChild(li);
        });
      }
      searchResults.classList.add('has-results');
    };

    searchInput.addEventListener('input', () => renderResults(searchInput.value));
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const first = searchResults.querySelector('a');
        if (first) window.location.href = first.getAttribute('href');
      }
    });
  }

  const toggle = document.getElementById('menuToggle');
  const panel = document.getElementById('mobilePanel');
  const close = document.getElementById('mobileClose');
  if (toggle && panel && close) {
    const openPanel = () => {
      panel.classList.add('open');
      toggle.setAttribute('aria-expanded', 'true');
      close.focus();
    };
    const closePanel = () => {
      panel.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus();
    };
    toggle.addEventListener('click', openPanel);
    close.addEventListener('click', closePanel);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && panel.classList.contains('open')) closePanel();
    });
    panel.querySelectorAll('a').forEach(a => a.addEventListener('click', closePanel));
  }

  // Scroll progress bar
  const progressFill = document.getElementById('scrollProgressFill');
  const progressTrack = document.getElementById('scrollProgress');
  const backToTop = document.getElementById('backToTop');
  if (progressFill && progressTrack) {
    let ticking = false;
    const updateProgress = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      progressFill.style.width = pct + '%';
      progressTrack.setAttribute('aria-valuenow', Math.round(pct));
      if (backToTop) {
        backToTop.classList.toggle('visible', scrollTop > 600);
      }
      ticking = false;
    };
    updateProgress();
    window.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(updateProgress);
        ticking = true;
      }
    }, { passive: true });
    window.addEventListener('resize', updateProgress);
  }

  // Scroll reveal
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && revealEls.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('in'); });
    }, { threshold: 0.1, rootMargin: '0px 0px 150px 0px' });
    revealEls.forEach(el => io.observe(el));
  } else {
    revealEls.forEach(el => el.classList.add('in'));
  }

  // Colonnade columns
  const colonnade = document.getElementById('colonnade');
  if (colonnade) {
    for (let i = 0; i < 14; i++) {
      const d = document.createElement('div');
      d.className = 'col';
      colonnade.appendChild(d);
    }
  }

  // Newsletter / carousel sign-up
  // Posts to /api/subscribe (our own server). If the online list is not switched on, or the visitor is on a
  // static host, it falls back to opening their email app with a pre-filled sign-up message.
  (function(){
    var NEWSLETTER_INBOX = 'soulandreason2026@gmail.com';
    var form = document.getElementById('newsForm'), note = document.getElementById('newsNote');
    if (!form || !note) return;
    var btn = document.getElementById('newsBtn'), emailInput = document.getElementById('newsEmail'), hp = document.getElementById('newsHp');
    var busy = false;
    function say(msg, ok){ note.textContent = msg; note.classList.add('show'); note.classList.toggle('ok', !!ok); }
    function chosen(){
      return Array.prototype.map.call(document.querySelectorAll('#newsletter input[name="lists"]:checked'), function(i){ return i.value; });
    }
    function label(lists){ return lists.length === 2 ? 'new carousels and the monthly letter' : (lists[0] === 'letter' ? 'the monthly letter' : 'new carousels'); }
    function viaEmail(email, lists){
      var subject = encodeURIComponent('Sign-up \u2014 Soul & Reason');
      var body = encodeURIComponent('Please add me to receive ' + label(lists) + ' from Soul & Reason.\n\nEmail: ' + email);
      say("Opening your email app \u2014 send the message and you're on the list.", true);
      window.location.href = 'mailto:' + NEWSLETTER_INBOX + '?subject=' + subject + '&body=' + body;
    }
    form.addEventListener('submit', function(e){
      e.preventDefault();
      if (busy) return;
      var email = (emailInput.value || '').trim();
      var lists = chosen();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email)){ say('Please enter a valid email address.'); emailInput.setAttribute('aria-invalid','true'); emailInput.focus(); return; }
      emailInput.removeAttribute('aria-invalid');
      if (!lists.length){ say('Please choose at least one thing to receive.'); return; }
      busy = true; btn.disabled = true; btn.textContent = 'Signing you up\u2026'; note.classList.remove('show');
      var ctl = ('AbortController' in window) ? new AbortController() : null;
      var timer = setTimeout(function(){ if (ctl) ctl.abort(); }, 12000);
      fetch('/api/subscribe', {method:'POST', headers:{'content-type':'application/json','x-clarity-client':'1'}, body: JSON.stringify({email:email, lists:lists, consent:true, website:hp ? hp.value : ''}), signal: ctl ? ctl.signal : undefined})
        .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ return {status:r.status, json:j}; }); })
        .then(function(x){
          clearTimeout(timer);
          if (x.status === 200 && x.json && x.json.ok){
            say("You're on the list. " + (lists.indexOf('carousel') > -1 ? 'The next carousel will come to ' : 'Our next letter will come to ') + email + '.', true);
            form.reset(); return;
          }
          var err = x.json && x.json.error, code = err && err.code;
          if (code === 'bad_email' || code === 'no_list' || code === 'burst'){ say(err.message); return; }
          viaEmail(email, lists); // not switched on, blocked, or server trouble: never lose the sign-up
        }, function(){ clearTimeout(timer); viaEmail(email, lists); })
        .then(function(){ busy = false; btn.disabled = false; btn.textContent = 'Sign me up'; });
    });
  })();

  // Open a <details> notice when it is linked to by hash (e.g. #privacy-policy).
  (function(){
    function openFromHash(){ var id=(location.hash||'').slice(1); if(!id) return; var d=document.getElementById(id); if(d&&d.tagName==='DETAILS'){ d.open=true; d.scrollIntoView(); } }
    window.addEventListener('hashchange',openFromHash); openFromHash();
  })();
