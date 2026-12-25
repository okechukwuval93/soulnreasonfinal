
  /* ---- SRStore: member data for My Space. Kept only on this device unless the visitor signs in, when member.js syncs it to their account. ---- */
  window.SRStore = (function(){
    var K = 'sr_space_v1', mem = null, ok = true;
    function blank(){ return { v: 1, saved: [], viewed: {}, notes: [] }; }
    function clean(o){
      var r = blank(); if (!o || typeof o !== 'object') return r;
      if (Array.isArray(o.saved)) o.saved.forEach(function(x){ if (x && typeof x.c === 'string' && /^[a-z0-9-]{1,60}$/.test(x.c) && +x.s > 0 && r.saved.length < 500) r.saved.push({ c: x.c, s: Math.floor(+x.s), t: +x.t || 0 }); });
      if (o.viewed && typeof o.viewed === 'object') Object.keys(o.viewed).slice(0, 100).forEach(function(k){ var x = o.viewed[k]; if (/^[a-z0-9-]{1,60}$/.test(k) && x && +x.s > 0) r.viewed[k] = { s: Math.floor(+x.s), max: Math.floor(+x.max || +x.s), t: +x.t || 0 }; });
      if (Array.isArray(o.notes)) o.notes.forEach(function(x){ if (x && typeof x.id === 'string' && typeof x.txt === 'string' && r.notes.length < 1000) r.notes.push({ id: x.id.slice(0, 40), title: String(x.title || '').slice(0, 120), txt: x.txt.slice(0, 20000), t: +x.t || 0, u: +x.u || 0 }); });
      return r;
    }
    function get(){ if (mem) return mem; try { var r = localStorage.getItem(K); mem = clean(r ? JSON.parse(r) : null); } catch (e) { mem = blank(); ok = false; } return mem; }
    function put(){ try { localStorage.setItem(K, JSON.stringify(mem)); ok = true; } catch (e) { ok = false; } return ok; }
    return {
      get: get, put: put, clean: clean, usable: function(){ get(); try { localStorage.setItem(K + '_t', '1'); localStorage.removeItem(K + '_t'); return true; } catch (e) { return false; } },
      view: function(c, s, n){ var d = get(), v = d.viewed[c] || { s: 1, max: 1, t: 0 }; v.s = s; v.max = Math.max(v.max || 1, s); v.t = Date.now(); d.viewed[c] = v; put(); },
      isSaved: function(c, s){ return get().saved.some(function(x){ return x.c === c && x.s === s; }); },
      toggle: function(c, s){ var d = get(), i = -1; d.saved.forEach(function(x, k){ if (x.c === c && x.s === s) i = k; }); if (i >= 0) d.saved.splice(i, 1); else d.saved.unshift({ c: c, s: s, t: Date.now() }); put(); return i < 0; },
      erase: function(){ mem = blank(); try { localStorage.removeItem(K); } catch (e) {} return true; }
    };
  })();


  // Sticky nav shrink
  const nav = document.getElementById('siteNav');
  if (nav) {
    window.addEventListener('scroll', () => {
      nav.classList.toggle('scrolled', window.scrollY > 40);
    }, { passive: true });
  }

  // Mobile menu is wired below
  // Global search panel
  // Client-side index of the site's sections — no backend needed since
  // everything lives on this one page. Add an entry here whenever a new
  // section/anchor is added to the site.
  const SEARCH_INDEX = [
    { title: 'The Reading Room', url: 'library.html', desc: 'The library: essays, reflections and series across the six disciplines.', tags: 'edifying room library read essays reflections philosophy psychology study' },
    { title: 'The Edifying Room: be heard', url: 'edifying-room.html', desc: 'Write privately to the Soul and Reason receiving team. A real person reads it.', tags: 'edifying room private room tearing support prayer pain grief heal talk counsellor counselor' },
    { title: 'Clarity Desk', url: 'clarity-desk.html', desc: 'Where questions meet understanding: guided paths and an AI thinking partner to reason a question through.', tags: 'ai chat clarity desk question inquiry idea plan decision assistant thinking' },
    { title: 'Talk to a person', url: 'edifying-room.html#talk-to-a-person', desc: 'WhatsApp or email, read by a real person.', tags: 'contact whatsapp email person help reach' },
    { title: 'Y.O.U. \u2014 the book', url: 'books.html#book', desc: 'Okechukwu Valentine\u2019s book on identity, purpose, and potential, with a free sample.', tags: 'book you buy purchase read sample identity purpose potential' },
    { title: 'The Word: a reading for every day', url: 'the-word.html', desc: 'One reading a day from 2027 into 2029: scripture, reflection, practical response and prayer. Twelve monthly volumes, each with its own theme.', tags: 'Daily reading' },
    { title: 'The Word, January 2027: The Nature of God', url: 'the-word-january.html', desc: 'One reading a day for January 2027. January 2027 opens the three-year journey of THE WORD. Its 31 readings examine the nature of God and the.', tags: 'Daily reading' },
    { title: 'The Word, February 2027: The Human Condition', url: 'the-word-february.html', desc: 'One reading a day for February 2027. February continues the first-year movement, THE AWAKENING. Having begun with the nature of God, this month.', tags: 'Daily reading' },
    { title: 'The Word, March 2027: Identity and Self-Discovery', url: 'the-word-march.html', desc: 'One reading a day for March 2027. March turns from the broad human condition towards the more personal question of identity. Who am I beneath.', tags: 'Daily reading' },
    { title: 'The Word, April 2027: The Architecture of Wisdom', url: 'the-word-april.html', desc: 'One reading a day for April 2027. April explores wisdom as the architecture of a well-lived life. It asks how knowledge becomes understanding,.', tags: 'Daily reading' },
    { title: 'The Word, May 2027: Purpose and Existence', url: 'the-word-may.html', desc: 'One reading a day for May 2027. May turns towards one of humanity\'s enduring questions: why are we here, and what makes a life meaningful?.', tags: 'Daily reading' },
    { title: 'The Word, June 2027: The Power of the Mind', url: 'the-word-june.html', desc: 'One reading a day for June 2027. June explores the inner life: attention, assumptions, listening, memory, discernment, fear, desire, anger,.', tags: 'Daily reading' },
    { title: 'The Word, July 2027: Faith and Spiritual Consciousness', url: 'the-word-july.html', desc: 'One reading a day for July 2027. July examines faith not as vague optimism or certainty about preferred outcomes, but as trust in God grounded.', tags: 'Daily reading' },
    { title: 'The Word, August 2027: Truth and Discernment', url: 'the-word-august.html', desc: 'One reading a day for August 2027. Truth is not always comfortable, and discernment is not always dramatic. Sometimes it means resisting a.', tags: 'Daily reading' },
    { title: 'The Word, October 2027: Time, Mortality and Eternity', url: 'the-word-october.html', desc: 'One reading a day for October 2027. October examines the limits of human time and the questions those limits raise. Through wisdom literature,.', tags: 'Daily reading' },
    { title: 'The Word, November 2027: The Human Heart', url: 'the-word-november.html', desc: 'One reading a day for November 2027. November turns our attention inward. Scripture uses the language of the heart to speak about more than.', tags: 'Daily reading' },
    { title: 'The Word, December 2027: Renewal and New Beginnings', url: 'the-word-december.html', desc: 'One reading a day for December 2027. December closes the first year of THE WORD — 1,096 DAYS OF WISDOM. After exploring the nature of God, the.', tags: 'Daily reading' },
    { title: 'The Word, September 2027: The Mystery of Creation', url: 'the-word-september.html', desc: 'One reading a day for September 2027. September considers creation as origin, order, goodness, variety, responsibility and promise. The aim is not to replace scientific investigation with…', tags: 'Daily reading' },
    { title: 'The Word, January 2028: Character and Integrity', url: 'the-word-january-2028.html', desc: 'One reading a day for January 2028. January opens the second year of THE WORD, titled THE REFINEMENT. The central question for 2028 is: What kind of person am I becoming? This volume…', tags: 'Daily reading' },
    { title: 'The Word, February 2028: Love, Relationships and Human Connection', url: 'the-word-february-2028.html', desc: 'One reading a day for February 2028. February continues THE REFINEMENT, the second year of THE WORD. Its central question remains: What kind of person am I becoming? This volume examines…', tags: 'Daily reading' },
    { title: 'The Word, March 2028: Emotional Intelligence and Self-Mastery', url: 'the-word-march-2028.html', desc: 'One reading a day for March 2028. March continues THE REFINEMENT, the second year of THE WORD. Its central question remains: What kind of person am I becoming? This volume explores…', tags: 'Daily reading' },
    { title: 'The Word, April 2028: Discipline and Personal Responsibility', url: 'the-word-april-2028.html', desc: 'One reading a day for April 2028. April continues THE REFINEMENT, the second year of THE WORD. Its central question remains: What kind of person am I becoming? This volume considers…', tags: 'Daily reading' },
    { title: 'The Word, May 2028: Morality, Justice and Righteousness', url: 'the-word-may-2028.html', desc: 'One reading a day for May 2028. May continues THE REFINEMENT, the second year of THE WORD. Its central question remains: What kind of person am I becoming? This volume examines…', tags: 'Daily reading' },
    { title: 'The Word, June 2028: Pride, Humility and the Ego', url: 'the-word-june-2028.html', desc: 'One reading a day for June 2028. June 2028 examines pride, humility and the ego as forces shaping how people listen, learn, lead, relate, worship and respond to correction. Scripture…', tags: 'Daily reading' },
    { title: 'The Word, July 2028: Trials, Pain and Resilience', url: 'the-word-july-2028.html', desc: 'One reading a day for July 2028. The seventh month of THE REFINEMENT examines suffering without reducing it to a formula. Scripture gives us lament as well as praise, questions as…', tags: 'Daily reading' },
    { title: 'The Word, August 2028: Forgiveness and Reconciliation', url: 'the-word-august-2028.html', desc: 'One reading a day for August 2028. Forgiveness is among the most demanding themes in Christian life because it touches memory, justice, guilt, trust, power and the possibility of…', tags: 'Daily reading' },
    { title: 'The Word, September 2028: Communication, Speech and Understanding', url: 'the-word-september-2028.html', desc: 'One reading a day for September 2028. Communication is one of the ordinary instruments through which human beings shape one another\'s lives. Words can clarify, comfort, teach and…', tags: 'Daily reading' },
    { title: 'The Word, October 2028: Temptation, Desire and Self-Control', url: 'the-word-october-2028.html', desc: 'One reading a day for October 2028. Desire is part of being human. It moves us towards food, intimacy, achievement, belonging, pleasure, security and meaning. Yet desire, left…', tags: 'Daily reading' },
    { title: 'The Word, November 2028: Money, Work and Stewardship', url: 'the-word-november-2028.html', desc: 'One reading a day for November 2028. November examines the place of money, work and material resources in a life shaped by Scripture. It considers earning, spending, saving, debt, generosity, employment,…', tags: 'Daily reading' },
    { title: 'The Word, December 2028: Community, Service and Belonging', url: 'the-word-december-2028.html', desc: 'One reading a day for December 2028. December examines the nature and responsibilities of shared life. It explores belonging, hospitality, friendship, mutual care, listening, unity, conflict, leadership,…', tags: 'Daily reading' },
    { title: 'The Word, January 2029: Purpose, Calling and Contribution', url: 'the-word-january-2029.html', desc: 'One reading a day for January 2029. January opens the third year of THE WORD: THE TRANSCENDENCE. The first year explored the foundations of existence, faith and human understanding. The second examined the…', tags: 'Daily reading' },
    { title: 'The Word, February 2029: Leadership, Influence and Responsibility', url: 'the-word-february-2029.html', desc: 'One reading a day for February 2029. Purpose becomes consequential when our lives begin to affect the choices, opportunities and wellbeing of other people. Leadership is therefore not limited to elected…', tags: 'Daily reading' },
    { title: 'The Word, March 2029: Service, Generosity and Sacrifice', url: 'the-word-march-2029.html', desc: 'One reading a day for March 2029. March examines the outward movement of a formed life. What we believe about God, humanity and purpose must shape how we treat others. Service is not a performance of…', tags: 'Daily reading' },
    { title: 'The Word, May 2029: Hope, Perseverance and the Future', url: 'the-word-may-2029.html', desc: 'One reading a day for May 2029. May examines hope when the future remains uncertain. Scripture does not promise that every plan will succeed, every illness will resolve, every relationship will be…', tags: 'Daily reading' },
    { title: 'The Word, April 2029: Suffering, Compassion and the Human Condition', url: 'the-word-april-2029.html', desc: 'One reading a day for April 2029. April faces one of humanity\'s most difficult realities: suffering. It explores grief, injustice, unanswered prayer, human vulnerability and the responsibility to accompany people in pain.…', tags: 'Daily reading' },
    { title: 'The Word, October 2029: The Life and Teachings of Jesus', url: 'the-word-october-2029.html', desc: 'One reading a day for October 2029. October turns our attention to Jesus Christ: His identity, birth, baptism, temptation, kingdom announcement, teaching, compassion, confrontations, suffering, death and resurrection. The aim…', tags: 'Daily reading' },
    { title: 'The Word, November 2029: The Church, Mission and the Witness of the Gospel', url: 'the-word-november-2029.html', desc: 'One reading a day for November 2029. November considers the community formed by Christ: its identity, teaching, fellowship, leadership, mission, public witness, spiritual gifts, care for the vulnerable and responsibility…', tags: 'Daily reading' },
    { title: 'The Word, December 2029: Eternity, Legacy and the Completion of the Journey', url: 'the-word-december-2029.html', desc: 'One reading a day for December 2029. ', tags: 'Daily reading' },
    { title: 'The Journey: three years of The Word', url: 'journey.html', desc: 'The whole road of The Word, 36 monthly volumes from 1 January 2027 to 31 December 2029, with your own place and progress on this device.', tags: 'Daily reading map progress' },
    { title: 'The Word, June 2029: Wisdom, Decision-Making and Discernment', url: 'the-word-june-2029.html', desc: 'One reading a day for June 2029. June examines the practice of discernment: how to make sound decisions when information is incomplete, opinions conflict, emotions are strong and consequences matter.…', tags: 'Daily reading' },
    { title: 'The Word, July 2029: Faithfulness, Trust and Spiritual Maturity', url: 'the-word-july-2029.html', desc: 'One reading a day for July 2029. July explores what it means to remain faithful through changing feelings, circumstances, responsibilities and seasons. Trust is not blind optimism, faithfulness is not…', tags: 'Daily reading' },
    { title: 'The Word, August 2029: Spiritual Gifts, Service and the Body of Christ', url: 'the-word-august-2029.html', desc: 'One reading a day for August 2029. August examines spiritual gifts as entrusted capacities for the common good. The New Testament does not present giftedness as a contest for status or a private…', tags: 'Daily reading' },
    { title: 'The Word, September 2029: The Kingdom of God and the Way of Christ', url: 'the-word-september-2029.html', desc: 'One reading a day for September 2029. September explores the kingdom announced by Jesus: God\'s reign, revealed in Christ, expressed through a transformed way of life and awaiting its full consummation. The…', tags: 'Daily reading' },
    { title: 'Insights, news and carousels', url: 'daily.html', desc: 'Today\'s reading, what is new, and every swipeable carousel.', tags: 'daily today news carousel carousels series swipe' },
    { title: 'The Human Continuum (the idea)', url: 'subjects.html#human-continuum', desc: 'Human development is interconnected, multidimensional, and ongoing: the foundational idea that joins the six subjects and informs The Becoming and The Academy.', tags: 'human continuum philosophy foundational idea interconnected becoming academy principles' },
    { title: 'The Human Continuum', url: 'human-continuum.html', desc: 'A clear study of human existence, formation and transformation: five parts, twenty chapters, sixty reflective questions. By Okechukwu Valentine O.', tags: 'human continuum book whole person existence formation transformation buy sample' },
    { title: 'The Mind Declutter Codex', url: 'codex.html', desc: 'A twelve-month, Scripture-anchored journey from inner noise to lasting legacy.', tags: 'codex mind declutter book twelve months buy sample' },
    { title: 'Y.O.U. \u2014 book page', url: 'you.html', desc: 'Five chapters on identity and purpose, a free sample and the author.', tags: 'you book buy sample chapters identity' },
    { title: 'Latest carousel: When the LORD is your Shepherd', url: 'read-when-the-lord-is-your-shepherd.html', desc: 'A fourteen-slide, verse-by-verse reflection on Psalm 23.', tags: 'carousel newest latest psalm 23 shepherd tiktok follow over psalm 23 gratitude new latest' },
    { title: 'Books in preparation', url: 'books.html#in-preparation', desc: 'Print-ready titles awaiting a release date.', tags: 'books coming god\u2019s plan for revival the soul essence of manhood dragon within unseen battle you are the poem dying to live lord is my shepherd bedlam adullam the sling' },
    { title: 'Books by Okechukwu Valentine', url: 'books.html#bibliography', desc: 'The wider bibliography.', tags: 'books bibliography author' },
    { title: 'The Institution', url: 'institution.html', desc: 'Publishing House, Academy, Research Institute, and what exists today.', tags: 'institution houses publishing academy research library community' },
    { title: 'Academy', url: 'institution.html#academy', desc: 'Ten schools: philosophy, psychology, leadership, character, faith, and more.', tags: 'academy courses learning schools study' },
    { title: 'Research Institute', url: 'institution.html#research', desc: 'Research across philosophy, psychology, theology, ethics, and society.', tags: 'research institute theology ethics scholarship fellows archive events' },
    { title: 'Roadmap', url: 'institution.html#roadmap', desc: 'Eight phases, and where we are today.', tags: 'roadmap timeline phases future plans long view' },
    { title: 'In preparation', url: 'institution.html#in-preparation', desc: 'What does not exist yet.', tags: 'coming soon not yet fellows archive events scholarships accounts' },
    { title: 'Our idea: where the mind meets the soul', url: 'about.html#where-mind-meets-soul', desc: 'Philosophy of life, psychology, metaphysics, spirituality, morality and Scripture, together.', tags: 'philosophy psychology metaphysics spirituality morality biblical integration romans 12:2' },
    { title: 'Mission', url: 'about.html#mission', desc: 'The mission, vision and values.', tags: 'mission vision values' },
    { title: 'The Soul & Reason Philosophy', url: 'about.html#philosophy', desc: 'The six pillars.', tags: 'philosophy pillars psychology metaphysics spirituality morality ethics biblical integration' },
    { title: 'The Framework \u2014 Circle of Human Flourishing', url: 'about.html#framework', desc: 'Awareness, Inquiry, Formation, Practice, Community, Legacy.', tags: 'framework circle flourishing awareness inquiry formation practice community legacy' },
    { title: 'Founder\u2019s Letter', url: 'about.html#letter', desc: 'A personal letter from the founder.', tags: 'letter founder story personal' },
    { title: 'About the Founder', url: 'about.html#about-founder', desc: 'Okechukwu Valentine\u2019s background and work.', tags: 'founder about bio okechukwu valentine' },
    { title: 'FAQ', url: 'about.html#faq', desc: 'Frequently asked questions.', tags: 'faq questions answers help' },
    { title: 'Carousel & newsletter sign-up', url: 'join.html#newsletter', desc: 'Each new carousel, and the monthly letter, sent to your inbox.', tags: 'newsletter carousel subscribe email inbox updates sign up' },
    { title: 'Ways to support', url: 'join.html#support', desc: 'Buy the book, spread the word, or partner with us.', tags: 'support give help donate contribute partner ngo' },
    { title: 'Membership', url: 'join.html#membership', desc: 'My Space: a free account for your saved slides and reflections.', tags: 'membership account dashboard join' },
    { title: 'Privacy Policy', url: 'legal.html#privacy-policy', desc: 'What data is collected, how it\u2019s used, and your choices.', tags: 'privacy policy data cookies analytics gdpr personal information' },
    { title: 'Terms of Use', url: 'legal.html#terms', desc: 'Terms covering content, purchases, and site use.', tags: 'terms conditions legal use purchases' },
    { title: 'Accessibility Statement', url: 'legal.html#accessibility-statement', desc: 'Our accessibility measures and how to report issues.', tags: 'accessibility statement wcag screen reader keyboard' },
    { title: 'Contact', url: '#contact', desc: 'Email or WhatsApp.', tags: 'contact email whatsapp reach out' },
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

    let discoverLoaded = false;
    const loadDiscover = () => { if (discoverLoaded) return; discoverLoaded = true; fetch('assets/discover.json').then((r) => r.json()).then((a) => { a.forEach((i) => SEARCH_INDEX.push(i)); if (searchInput.value) renderResults(searchInput.value); }).catch(() => {}); };
    searchInput.addEventListener('focus', loadDiscover);
    searchToggle.addEventListener('click', loadDiscover);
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
  window.SR_REVEAL = 1;  // tells the head script the reveal is wired up, so it keeps sections hidden until scrolled to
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

  // Email sign-up (every form[data-signup]: the home/books bar and the full Join form).
  // Posts to /api/subscribe. If the online list is not switched on, or the site is on a static host,
  // it falls back to opening the visitor's email app with a pre-filled sign-up message.
  (function(){
    var NEWSLETTER_INBOX = 'soulandreason2026@gmail.com';
    function label(lists){
      var news = lists.indexOf('carousel') > -1 || lists.indexOf('letter') > -1, word = lists.indexOf('word') > -1;
      return news && word ? 'news, new carousels and The Word each morning' : word ? 'The Word each morning' : 'news and new carousels';
    }
    function done(email, lists){
      var word = lists.indexOf('word') > -1, news = lists.length > (word ? 1 : 0);
      var when = Date.now() < Date.UTC(2026, 11, 31, 23) ? ' from 1 January 2027' : ' each morning';
      return "You're on the list, " + email + '.' + (word ? ' The Word will reach you' + when + '.' : '') + (news ? ' We will write when there is something new.' : '');
    }
    document.querySelectorAll('form[data-signup]').forEach(function(form){
      var scope = form.closest('[data-signup-scope]') || form.parentElement;
      var note = scope.querySelector('.news-note'), btn = form.querySelector('button[type="submit"]');
      var emailInput = form.querySelector('input[type="email"]'), hp = form.querySelector('input[name="website"]');
      if (!note || !btn || !emailInput) return;
      var busy = false, btnText = btn.textContent;
      function say(msg, ok){ note.textContent = msg; note.classList.add('show'); note.classList.toggle('ok', !!ok); }
      function chosen(){
        var boxes = scope.querySelectorAll('input[name="lists"]');
        if (boxes.length) return Array.prototype.map.call(scope.querySelectorAll('input[name="lists"]:checked'), function(i){ return i.value; }).join(',').split(',').filter(Boolean);
        return (scope.getAttribute('data-lists') || 'carousel').split(',');
      }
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
              say(x.json.pending ? "Almost done. We've emailed a link to " + email + '. Press the button in it to confirm. Check your spam folder too.' : done(email, lists), true);
              form.reset(); return;
            }
            var err = x.json && x.json.error, code = err && err.code;
            if (code === 'bad_email' || code === 'no_list' || code === 'burst'){ say(err.message); return; }
            viaEmail(email, lists);
          }, function(){ clearTimeout(timer); viaEmail(email, lists); })
          .then(function(){ busy = false; btn.disabled = false; btn.textContent = btnText; });
      });
    });
  })();

  // Open a <details> notice when it is linked to by hash (e.g. #privacy-policy).
  (function(){
    function openFromHash(){ var id=(location.hash||'').slice(1); if(!id) return; var d=document.getElementById(id); if(d&&d.tagName==='DETAILS'){ d.open=true; d.scrollIntoView(); } }
    window.addEventListener('hashchange',openFromHash); openFromHash();
  })();

  // Offline support: the service worker is optional; the site works fully without it.
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js').catch(() => {});
    });
  }


  // Christmas 2026: everything seasonal switches itself off at 6:00 pm Lagos time on 31 December.
  var XMAS_END = Date.parse('2026-12-31T18:00:00+01:00'), XMAS_ON = Date.now() < XMAS_END;
  (function(){
    if (!XMAS_ON) return;
    var sec = document.getElementById('christmas'), bar = document.getElementById('latestBar'), key = 'sr-xmas-2026';
    function layout(){ try { document.dispatchEvent(new Event('sr:layout')); } catch (e) {} }
    function drop(){ if (bar && bar.classList.contains('is-xmas')) { bar.hidden = true; document.body.classList.remove('has-banner'); layout(); } }
    setTimeout(function(){ if (sec) sec.hidden = true; drop(); }, XMAS_END - Date.now());
    // Away from the homepage, a slim bar points to the greeting.
    var closed = false; try { closed = localStorage.getItem(key) === 'closed'; } catch (e) {}
    if (bar && !sec && !closed) {
      var ll = document.getElementById('latestLink'); ll.href = 'index.html#christmas'; ll.removeAttribute('target'); ll.removeAttribute('rel');
      document.getElementById('latestLabel').textContent = 'Merry Christmas';
      document.getElementById('latestText').textContent = 'A greeting from Soul and Reason';
      ll.querySelector('.lb-go').textContent = 'Open \u2192';
      bar.classList.add('is-xmas'); bar.hidden = false; document.body.classList.add('has-banner'); layout();
      document.getElementById('latestClose').addEventListener('click', function(){ drop(); try { localStorage.setItem(key, 'closed'); } catch (e) {} });
    }
    if (!sec) return;
    if (location.hash === '#christmas') sec.scrollIntoView();
    var btn = document.getElementById('xmasShare'), said = document.getElementById('xmasSaid'), file = null;
    var text = 'Merry Christmas from Soul and Reason. https://www.soulandreason.org';
    if (window.File && window.fetch) fetch('assets/img/christmas-2026.jpg').then(function(r){ return r.ok ? r.blob() : null; }).then(function(b){ if (b) file = new File([b], 'merry-christmas-soul-and-reason.jpg', { type: 'image/jpeg' }); }).catch(function(){});
    btn.addEventListener('click', function(){
      var data = file && navigator.canShare && navigator.canShare({ files: [file] }) ? { files: [file], text: text } : { text: text };
      if (navigator.share) { navigator.share(data).catch(function(e){ if (e && e.name !== 'AbortError') said.textContent = 'Sharing did not open. Save the picture and send it from your phone.'; }); return; }
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    });
  })();

  // "New carousel on TikTok" notice. The owner edits assets/latest.json when a new carousel is posted.
  // Nothing here talks to TikTok; it only reads our own file, so it can never show something that was not set.
  (function(){
    var bar = document.getElementById('latestBar');
    if (!bar || !window.fetch) return;
    fetch('assets/latest.json', { cache: 'no-cache' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(d){
      if (!d || d.active !== true) return;
      var local = /^read-[a-z0-9-]+\.html$/.test(d.url || '');
      var url = local || /^https:\/\/(www\.)?tiktok\.com\//.test(d.url || '') ? d.url : 'https://www.tiktok.com/@soulandreason2026';
      var key = 'sr-latest-dismissed', dismissed = false;
      try { dismissed = localStorage.getItem(key) === String(d.id); } catch (e) {}
      var label = String(d.label || 'New carousel on TikTok').slice(0, 60), text = String(d.text || '').slice(0, 140);
      var card = document.getElementById('latest-card');
      if (card) {
        card.hidden = false;
        var lc = document.getElementById('latestCardLink'); lc.href = url; if (local) { lc.removeAttribute('target'); lc.removeAttribute('rel'); }
        document.getElementById('latestCardTitle').textContent = label;
        document.getElementById('latestCardText').textContent = text;
      }
      if (dismissed || XMAS_ON) return;
      var ll = document.getElementById('latestLink'); ll.href = url;
      if (local) { ll.removeAttribute('target'); ll.removeAttribute('rel'); var go = ll.querySelector('.lb-go'); if (go) go.textContent = 'Read \u2192'; }
      document.getElementById('latestLabel').textContent = label;
      document.getElementById('latestText').textContent = text;
      bar.hidden = false; document.body.classList.add('has-banner'); try { document.dispatchEvent(new Event('sr:layout')); } catch (e) {}
      document.getElementById('latestClose').addEventListener('click', function(){
        bar.hidden = true; document.body.classList.remove('has-banner');
        try { localStorage.setItem(key, String(d.id)); } catch (e) {}
      });
    }).catch(function(){});
  })();


  // Carousels: native scroll-snap per viewer (swipe works everywhere); buttons, keys, counter and the tab switcher sit on top.
  (function(){
    var sec = document.getElementById('latest-carousel'); if (!sec) return;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sec.querySelectorAll('.cs-viewer').forEach(function(v){
      var track = v.querySelector('.cs-track'), prev = v.querySelector('.cs-prev'), next = v.querySelector('.cs-next'), count = v.querySelector('.cs-count');
      var n = track.querySelectorAll('.cs-slide').length;
      function idx(){ return Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / (track.clientWidth || 1)))); }
      function go(i){ i = Math.max(0, Math.min(n - 1, i)); track.scrollTo({ left: i * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' }); }
      var panel = v.closest('.cs-panel'), cid = panel ? panel.id.replace(/^panel-/, '') : '', saveBtn = panel && panel.querySelector('.cs-save'), saveMsg = panel && panel.querySelector('.cs-savemsg');
      function paintSave(){ if (!saveBtn) return; var i = idx() + 1, on = window.SRStore.isSaved(cid, i); saveBtn.hidden = false; saveBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); saveBtn.textContent = on ? 'Saved (slide ' + i + ') \u2713' : 'Save this slide to My Space'; }
      if (saveBtn) saveBtn.addEventListener('click', function(){ var i = idx() + 1, on = window.SRStore.toggle(cid, i); paintSave(); if (saveMsg) saveMsg.innerHTML = on ? 'Slide ' + i + ' saved on this device. <a href="space.html">Open My Space</a>' : 'Removed from My Space.'; });
      var vt; function noteView(){ clearTimeout(vt); vt = setTimeout(function(){ window.SRStore.view(cid, idx() + 1, n); }, 700); }
      function sync(){ var i = idx(); paintSave(); count.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0'); prev.disabled = i === 0; next.disabled = i === n - 1; }
      prev.addEventListener('click', function(){ go(idx() - 1); });
      next.addEventListener('click', function(){ go(idx() + 1); });
      track.addEventListener('keydown', function(e){ if (e.key === 'ArrowRight') { e.preventDefault(); go(idx() + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx() - 1); } });
      var t; track.addEventListener('scroll', function(){ clearTimeout(t); t = setTimeout(function(){ sync(); if (track.clientWidth) noteView(); }, 60); }, { passive: true });
      window.addEventListener('resize', sync); v._sync = sync; sync();
    });
    var tabs = sec.querySelectorAll('.cs-tab');
    function show(tab, focus){
      tabs.forEach(function(b){ var on = b === tab; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
      sec.querySelectorAll('.cs-panel').forEach(function(p){ p.classList.toggle('is-active', p.id === tab.getAttribute('data-panel')); });
      sec.querySelectorAll('.cs-panel.is-active .cs-viewer').forEach(function(v){ if (v._sync) v._sync(); });
      if (focus) tab.focus();
    }
    sec.classList.add('cs-tabs-on');
    (function(){ var m = /^#cs-([a-z0-9-]+)-(\d+)$/.exec(location.hash); if (!m) return; var tb = sec.querySelector('#tab-' + m[1]); if (!tb) return; show(tb);
      var tr = sec.querySelector('#panel-' + m[1] + ' .cs-track'); sec.scrollIntoView(); setTimeout(function(){ if (tr) tr.scrollTo({ left: (Math.max(1, +m[2]) - 1) * tr.clientWidth }); }, 80); })();
    tabs.forEach(function(b, i){
      b.tabIndex = b.classList.contains('is-active') ? 0 : -1;
      b.addEventListener('click', function(){ show(b); });
      b.addEventListener('keydown', function(e){
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
        e.preventDefault(); show(tabs[(i + d + tabs.length) % tabs.length], true);
      });
    });
  })();

  /* ---- Reading series: open a carousel from a series card or a "read next" button; device-local progress ---- */
  (function(){
    var sec = document.getElementById('latest-carousel'); if (!sec) return;
    var rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function open(id){ var tab = sec.querySelector('#tab-' + id); if (!tab) return; tab.click(); var p = sec.querySelector('#panel-' + id); var tg = sec.querySelector('.cs-tabs'); (tg || p).scrollIntoView({ behavior: rm ? 'auto' : 'smooth', block: 'start' }); var tr = p && p.querySelector('.cs-track'); if (tr) tr.scrollLeft = 0; }
    sec.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-open]'); if (b) { e.preventDefault(); open(b.getAttribute('data-open')); } });
    sec.querySelectorAll('.cs-readnext').forEach(function(b){ b.hidden = false; });
    function paint(){
      var d = window.SRStore ? window.SRStore.get() : { viewed: {} }, cat = {};
      sec.querySelectorAll('.cs-panel').forEach(function(p){ cat[p.id.replace(/^panel-/, '')] = +p.getAttribute('data-count') || 0; });
      sec.querySelectorAll('.cs-ser').forEach(function(card){
        var items = card.querySelectorAll('.cs-ser-item'), started = 0, done = 0;
        items.forEach(function(b){ var id = b.getAttribute('data-open'), v = d.viewed[id]; if (v) started++; var fin = v && cat[id] && v.max >= cat[id]; b.classList.toggle('is-done', !!fin); if (fin) done++; });
        var pr = card.querySelector('.cs-ser-prog'); pr.textContent = started ? (done + ' of ' + items.length + ' finished, ' + started + ' started (on this device)') : '';
      });
    }
    paint(); sec.addEventListener('click', function(){ setTimeout(paint, 900); }); sec.addEventListener('scroll', function(){ setTimeout(paint, 900); }, true);
  })();

/* Reading pages: share and copy link (no third-party scripts) */
(function () {
  var sh = document.querySelector('[data-share]'); if (sh && navigator.share) sh.hidden = false;
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-share],[data-copy]') : null; if (!b) return;
    var url = b.getAttribute('data-url') || location.href, say = document.querySelector('.rd-copied');
    function done(m) { if (say) { say.textContent = m; setTimeout(function () { say.textContent = ''; }, 3500); } }
    if (b.hasAttribute('data-share')) { navigator.share({ title: b.getAttribute('data-title') || document.title, url: url }).catch(function () {}); return; }
    function fallback() { var t = document.createElement('textarea'); t.value = url; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (x) { /* blocked */ } document.body.removeChild(t); done(ok ? 'Link copied.' : 'Copy this address: ' + url); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { done('Link copied.'); }, fallback); else fallback();
  });
})();


/* Header dropdowns, footer year */
(function(){
  var dds=[].slice.call(document.querySelectorAll('[data-dd]'));
  function setOpen(dd,on){dd.classList.toggle('open',on);var b=dd.querySelector('.dd-btn');if(b)b.setAttribute('aria-expanded',on?'true':'false');}
  function closeAll(except){dds.forEach(function(d){if(d!==except)setOpen(d,false);});}
  dds.forEach(function(dd){
    var btn=dd.querySelector('.dd-btn'),panel=dd.querySelector('.dd-panel'),t;
    btn.addEventListener('click',function(e){e.stopPropagation();var open=dd.classList.contains('open');if(open&&dd._hov){dd._hov=false;dd._pin=true;return;}var on=!open;dd._pin=on;closeAll(dd);setOpen(dd,on);if(on){var f=panel.querySelector('a');if(f&&e.detail===0)f.focus();}});
    dd.addEventListener('mouseenter',function(){if(!window.matchMedia('(hover:hover)').matches)return;clearTimeout(t);closeAll(dd);if(!dd.classList.contains('open'))dd._hov=true;setOpen(dd,true);});
    dd.addEventListener('mouseleave',function(){if(!window.matchMedia('(hover:hover)').matches)return;dd._hov=false;if(dd._pin)return;t=setTimeout(function(){setOpen(dd,false);},160);});
    dd.addEventListener('focusout',function(e){if(!dd.contains(e.relatedTarget)){dd._pin=false;setOpen(dd,false);}});
    dd.addEventListener('keydown',function(e){
      var items=[].slice.call(panel.querySelectorAll('a'));var i=items.indexOf(document.activeElement);
      if(e.key==='Escape'&&dd.classList.contains('open')){setOpen(dd,false);btn.focus();e.stopPropagation();}
      else if(e.key==='ArrowDown'){e.preventDefault();if(!dd.classList.contains('open')){closeAll(dd);setOpen(dd,true);}(items[i+1]||items[0]).focus();}
      else if(e.key==='ArrowUp'&&dd.classList.contains('open')){e.preventDefault();(items[i-1]||items[items.length-1]).focus();}
    });
  });
  document.addEventListener('click',function(e){if(!e.target.closest||!e.target.closest('[data-dd]')){dds.forEach(function(d){d._pin=false;});closeAll();}});
  var y=String(new Date().getFullYear());[].forEach.call(document.querySelectorAll('[data-year]'),function(n){n.textContent=y;});
})();


/* Reach out to a counsellor: a small sheet with WhatsApp / email (a short hello is pre-filled) and the counsellors page. Without JS the buttons simply go to the counsellors. */
(function () {
  'use strict';
  var sheet = document.getElementById('reachSheet'); if (!sheet) return;
  var card = sheet.querySelector('.reach-card'), last = null;
  function open(e) { if (e) e.preventDefault(); last = document.activeElement; sheet.hidden = false; document.body.classList.add('reach-open'); setTimeout(function () { if (card) card.focus(); }, 30); }
  function close() { sheet.hidden = true; document.body.classList.remove('reach-open'); if (last && last.focus) last.focus(); }
  Array.prototype.forEach.call(document.querySelectorAll('[data-reach]'), function (b) { b.addEventListener('click', open); });
  Array.prototype.forEach.call(sheet.querySelectorAll('[data-reach-close]'), function (b) { b.addEventListener('click', close); });
  sheet.addEventListener('click', function (e) { if (e.target === sheet) close(); });
  document.addEventListener('keydown', function (e) {
    if (sheet.hidden) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Tab') { var f = sheet.querySelectorAll('a[href],button'); if (!f.length) return; var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
})();

// The floating "Talk to someone" button shrinks to an icon once the visitor has scrolled, so it never covers the text; it grows back on hover or focus.
(() => {
  const fab = document.getElementById('trFab'); if (!fab) return;
  let t = false;
  const upd = () => { t = false; fab.classList.toggle('is-compact', window.scrollY > 420); fab.classList.toggle('at-top', window.scrollY <= 420); };
  window.addEventListener('scroll', () => { if (!t) { t = true; requestAnimationFrame(upd); } }, { passive: true }); upd();
})();

/* designer signature: draw the flourish once when it scrolls into view, follow the pointer with a soft glow, sign the console */
(function () {
  try {
    var el = document.querySelector('.footer-credit'); if (!el) return;
    document.documentElement.classList.add('cr-js');
    if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { el.classList.add('in'); io.disconnect(); } }); }, { threshold: .6 }); io.observe(el); } else el.classList.add('in');
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - r.left) + 'px'); el.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
    if (window.console && console.log) console.log('%cSoul and Reason%c  designed by Okechukwu Valentine', 'font:italic 600 15px Georgia,serif;color:#D2B570;background:#0B132B;padding:6px 10px', 'font:12px Georgia,serif;color:#8F8A74');
  } catch (e) {}
})();

/* continue where you left off: remembered on this device only */
(function () {
  function fill() {
    try {
      var slot = document.getElementById('resumeSlot'); if (!slot) return;
      var v = JSON.parse(localStorage.getItem('sr-word-last') || 'null'); if (!v || !v.n || !v.s || !/^[a-z]+(-\d{4})?$/.test(v.s)) { slot.hidden = true; return; }
      var a = slot.querySelector('a'), t = slot.querySelector('.rs-t');
      a.href = 'the-word-' + v.s + '.html#day-' + v.n; t.textContent = 'Day ' + v.n + (v.t ? ' \u00b7 ' + v.t : '');
      slot.hidden = false;
      var x = slot.querySelector('.rs-x'); if (x && !x._bound) { x._bound = 1; x.addEventListener('click', function () { try { localStorage.removeItem('sr-word-last'); } catch (e) {} slot.hidden = true; }); }
    } catch (e) {}
  }
  fill();
  document.addEventListener('sr:member-synced', fill);   // a signed-in visitor's place from another device
})();

/* Install to the home screen: the browser's own prompt where it exists; short instructions on iPhone/iPad. */
(function () {
  var ev = null, std = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone, ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !std;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ev = e; document.dispatchEvent(new Event('sr-install-ready')); });
  window.addEventListener('appinstalled', function () { ev = null; document.dispatchEvent(new Event('sr-install-ready')); });
  window.srInstall = {
    can: function () { return !std && (!!ev || ios); },
    go: function () { if (ev) { ev.prompt(); ev = null; } else if (ios) alert('To add this site to your home screen: tap the Share button in Safari, then “Add to Home Screen”.'); }
  };
})();

/* About: the mark film. Plays once when it scrolls into view; Replay on demand. Reduced motion or data saver: the still logo, with a Play button. */
(function(){
  var f=document.querySelector('[data-markfilm]');if(!f)return;
  var v=f.querySelector('.mf-vid'),b=f.querySelector('.mf-btn');if(!v||!b)return;
  var calm=false;try{calm=matchMedia('(prefers-reduced-motion: reduce)').matches||!!(navigator.connection&&navigator.connection.saveData);}catch(e){}
  function play(){f.classList.remove('mf-done','mf-still');try{v.currentTime=0;}catch(e){}var r=v.play();if(r&&r.catch)r.catch(function(){f.classList.add('mf-still');});}
  v.addEventListener('ended',function(){f.classList.add('mf-done');});
  b.addEventListener('click',play);
  if(calm||!('IntersectionObserver' in window)){f.classList.add('mf-still');b.innerHTML='<span aria-hidden="true">&#9654;</span> Play';b.setAttribute('aria-label','Play the mark film');return;}
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting&&e.intersectionRatio>=.6){io.disconnect();play();}});},{threshold:[0,.6]});io.observe(f);
})();

/* The Edifying Room's old address (#tearing-room) still works */
// Old links to the library's sections now that the Edifying Room is the counselling room.
(function(){ var go = function(){ if (/edifying-room(\.html)?$/.test(location.pathname) && /^#er-/.test(location.hash)) location.replace('library.html' + location.hash); else if (/edifying-room(\.html)?$/.test(location.pathname) && location.hash === '#tearing-room') location.replace(location.pathname + location.search + '#edifying-room'); }; go(); window.addEventListener('hashchange', go); })();
(function(){ if (location.hash === '#tearing-room') { try { history.replaceState(null, '', location.pathname + location.search + '#edifying-room'); } catch (e) {} var t = document.getElementById('edifying-room'); if (t && t.scrollIntoView) t.scrollIntoView(); } })();

/* Section links (#tr-team, #clarity-desk ...): the browser jumps before the announcement bar, images and the desk have settled,
   so the section can end up under the header. Re-align once things settle, unless the visitor has already scrolled. */
(function(){
  if (location.hash.length < 2 || /=/.test(location.hash)) return;
  var moved = false, stop = function(){ moved = true; };
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function(e){ window.addEventListener(e, stop, { passive: true, once: true }); });
  function realign(){
    if (moved) return; var t = null;
    try { t = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) {}
    if (t && t.getClientRects().length) t.scrollIntoView({ block: 'start' });
  }
  document.addEventListener('sr:layout', function(){ setTimeout(realign, 30); });
  window.addEventListener('load', function(){ realign(); setTimeout(realign, 700); });
})();

/* Phone bottom bar: the red highlight (bb-primary) follows where the visitor actually is, never just the last button tapped.
   Each button stands for pages (data-bb-match, else its own href) and, on the support page, a section of it.
   Kept in step on load, taps (same-page jumps), back/forward, bfcache returns, scrolling between sections, and the account
   swap of the third button (member.js changes its href). Exactly one button is highlighted; off its pages the Edifying Room keeps it. */
(function(){
  var bar = document.querySelector('.bottombar'); if (!bar) return;
  var links = Array.prototype.slice.call(bar.querySelectorAll('a'));
  if (!links.length) return;
  function pageOf(path){ var f = String(path).replace(/[?#].*$/, '').replace(/\/+$/, ''); f = f.slice(f.lastIndexOf('/') + 1).replace(/\.html$/, ''); return f || 'index'; }
  function tokens(a){
    var m = a.getAttribute('data-bb-match');
    if (m) return m.split(/\s+/).filter(Boolean).map(function(t){ var i = t.indexOf('#'); return i < 0 ? { page: t, sec: '' } : { page: t.slice(0, i), sec: t.slice(i + 1) }; });
    return [{ page: pageOf(a.getAttribute('href') || ''), sec: '' }];
  }
  var forced = '', forcedUntil = 0;
  function sectionsHere(here){
    var ids = [];
    links.forEach(function(a){ tokens(a).forEach(function(t){ if (t.page === here && t.sec && ids.indexOf(t.sec) < 0 && document.getElementById(t.sec)) ids.push(t.sec); }); });
    return ids;
  }
  function sectionInView(ids){
    if (!ids.length) return '';
    var h = location.hash.slice(1);
    if (forced && Date.now() < forcedUntil && ids.indexOf(forced) >= 0) return forced;   // just jumped there: show it at once
    var line = window.innerHeight * 0.5, cur = '';
    ids.map(function(id){ return document.getElementById(id); })
      .sort(function(x, y){ return x.getBoundingClientRect().top - y.getBoundingClientRect().top; })
      .forEach(function(el){ if (el.getBoundingClientRect().top <= line) cur = el.id; });
    if (!cur && ids.indexOf(h) >= 0) cur = h;
    return cur || ids[0];
  }
  function sync(){
    var here = pageOf(location.pathname), ids = sectionsHere(here), sec = sectionInView(ids), best = null, kind = '';
    links.forEach(function(a){
      tokens(a).forEach(function(t){
        if (t.page !== here) return;
        if (t.sec) { if (t.sec === sec && kind !== 'location') { best = a; kind = 'location'; } }
        else if (!best) { best = a; kind = 'page'; }
      });
    });
    var on = best || links[0];
    links.forEach(function(a){
      var is = a === on;
      if (a.classList.contains('bb-primary') !== is) a.classList.toggle('bb-primary', is);
      if (is && best) a.setAttribute('aria-current', kind); else a.removeAttribute('aria-current');
    });
  }
  // A tap on a button for a section of this page: highlight it now, before the scroll arrives.
  links.forEach(function(a){
    a.addEventListener('click', function(){
      var here = pageOf(location.pathname);
      tokens(a).forEach(function(t){ if (t.page === here && t.sec && document.getElementById(t.sec)) { forced = t.sec; forcedUntil = Date.now() + 1500; } });
      requestAnimationFrame(sync);
    });
  });
  window.addEventListener('hashchange', function(){
    var h = location.hash.slice(1); if (h && sectionsHere(pageOf(location.pathname)).indexOf(h) >= 0) { forced = h; forcedUntil = Date.now() + 1500; }
    sync();
  });
  window.addEventListener('popstate', sync);
  window.addEventListener('pageshow', sync);            // back/forward from the cache
  var ticking = false;
  function onScroll(){ if (ticking) return; ticking = true; requestAnimationFrame(function(){ ticking = false; sync(); }); }
  if (sectionsHere(pageOf(location.pathname)).length) { window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onScroll); window.addEventListener('scrollend', function(){ forcedUntil = 0; sync(); });
    if (window.ResizeObserver) new ResizeObserver(onScroll).observe(document.body); }   // content above growing moves the sections without a scroll event
  if (window.MutationObserver) new MutationObserver(sync).observe(bar, { subtree: true, attributes: true, attributeFilter: ['href'] });
  // Opened straight at a section (a link, a refresh): trust the address until the browser has scrolled there.
  var h0 = location.hash.slice(1); if (h0 && sectionsHere(pageOf(location.pathname)).indexOf(h0) >= 0) { forced = h0; forcedUntil = Date.now() + 2500; }
  sync();
})();

// A link such as edifying-room.html#carry-hurt opens that card.
(function(){ var open = function(){ if (!/^#carry-[a-z-]+$/.test(location.hash)) return; var d = document.getElementById(location.hash.slice(1)); if (d && d.tagName === 'DETAILS') { d.open = true; d.scrollIntoView({ block: 'start' }); } }; open(); window.addEventListener('hashchange', open); })();

// The founding scripture is lit word by word as the reader scrolls to it. Without script, or for anyone who asks for
// less motion, it is simply shown. Words once lit stay lit.
(function(){
  var q = document.querySelector('.foundation:not(.fd-compact) .fd-text');
  if (!q || !window.requestAnimationFrame || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  if (q.getBoundingClientRect().top < innerHeight * 0.6) return;
  var spans = [], words = q.textContent.split(/(\s+)/);
  q.textContent = '';
  words.forEach(function (w) { if (!w.trim()) return q.appendChild(document.createTextNode(w)); var s = document.createElement('span'); s.textContent = w; spans.push(s); q.appendChild(s); });
  q.classList.add('fd-lit');
  var lit = 0, waiting = false;
  function light(){
    waiting = false;
    var t = q.getBoundingClientRect().top, share = (innerHeight * 0.92 - t) / (innerHeight * 0.55);
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) share = 1;
    var n = Math.min(spans.length, Math.max(lit, Math.ceil(share * spans.length)));
    while (lit < n) spans[lit++].classList.add('on');
    if (lit === spans.length) removeEventListener('scroll', soon);
  }
  function soon(){ if (!waiting) { waiting = true; requestAnimationFrame(light); } }
  addEventListener('scroll', soon, { passive: true }); light();
})();
