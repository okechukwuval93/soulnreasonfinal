/* Home page "today" strip: today's reading of The Word (by the visitor's own date, running on from 1 January 2027) and upcoming sessions (shown in the visitor's own time zone,
   hidden automatically once they are over). No tracking, no network calls. */
(function () {
  'use strict';
  function data(id) { var n = document.getElementById(id); if (!n) return null; try { return JSON.parse(n.textContent); } catch (e) { return null; } }
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }

  var SLUG = ['', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  var MON = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var d = data('dailyData'), q = document.getElementById('tdQuote'), r = document.getElementById('tdRef');
  if (d && d.items && d.items.length && q && r) {
    var n = new Date(), y = n.getFullYear(), mo = n.getMonth() + 1, dd = n.getDate(), by = {};
    var iso = y + '-' + (mo < 10 ? '0' : '') + mo + '-' + (dd < 10 ? '0' : '') + dd;
    d.items.forEach(function (x) { by[x.d] = x; });
    var mode = y < 2027 ? 'preview' : 'live', t = mode === 'preview' ? d.items[0] : by[iso], gap = !t;
    var kick = document.getElementById('tdKick'), ttl = document.getElementById('tdTitle'), rd = document.getElementById('tdRead'), dt = document.getElementById('tdDate'), dots = document.querySelectorAll('.ws-dots li');
    var mnum = mode === 'preview' ? 1 : mo, ynum = mode === 'preview' ? 2027 : y;
    if (dt) { try { dt.textContent = n.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) {} }
    var dim = new Date(ynum, mnum, 0).getDate();
    for (var di = 0; di < dots.length; di++) { var dn = +dots[di].getAttribute('data-d'); dots[di].hidden = dn > dim; dots[di].className = (!gap && mode !== 'preview' && dn === dd) ? 'now' : (mode !== 'preview' && dn < dd ? 'done' : ''); }
    var btn = document.getElementById('tdExpand'), sh = document.getElementById('tdShare');
    if (gap) {
      if (kick) kick.textContent = 'The Word · ' + MON[mo] + ' ' + y;
      if (ttl) ttl.textContent = 'This volume is on its way';
      q.textContent = 'The ' + MON[mo] + ' ' + y + ' volume has not been added yet. Every volume that has been added is open to read.';
      r.textContent = 'THE WORD · ON ITS WAY';
      if (rd) { rd.setAttribute('href', 'the-word.html#volumes'); rd.textContent = 'Browse the volumes →'; }
      if (sh) sh.hidden = true;
    } else {
      var art = document.getElementById('tdArt'); if (art) { var ai = (t.a != null ? t.a : t.n % 13); art.setAttribute('data-a', ai); art.src = (window.__SR_ART && window.__SR_ART[ai]) || 'assets/scripture/art' + ai + '.jpg'; }
      var tp = t.d.split('-'), href = 'the-word-' + SLUG[+tp[1]] + (+tp[0] === 2027 ? '' : '-' + tp[0]) + '.html#day-' + t.n;
      if (kick) kick.textContent = mode === 'preview' ? 'The Word · Opens 1 January 2027' : 'The Word of today · Day ' + t.n;
      if (ttl) ttl.textContent = t.t;
      if (rd) rd.setAttribute('href', href);
      var verse = t.k === 'verse', full = verse ? '“' + t.q + '”' : t.q, short = null;
      r.textContent = (verse ? '' : 'Primary scripture · ') + t.r + ' · ' + (d.label || 'KJV');
      if (verse && t.q.length > 320) {
        var cut = t.q.slice(0, 300), k = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '), cut.lastIndexOf(': ')); if (k < 120) k = cut.lastIndexOf(' ');
        short = '“' + cut.slice(0, k + 1).replace(/[\s;:,]+$/, '') + '…';
      }
      q.classList.toggle('is-question', !verse);
      q.textContent = short || full;
      if (short && btn) {
        btn.hidden = false;
        btn.addEventListener('click', function () { var open = btn.getAttribute('aria-expanded') === 'true'; btn.setAttribute('aria-expanded', open ? 'false' : 'true'); btn.textContent = open ? 'Read more' : 'Show less'; q.textContent = open ? short : full; });
      }
      if (sh) sh.addEventListener('click', function () {
        var msg = (verse ? full + ' — ' : '') + t.r + ' (KJV)\nThe Word: ' + t.t + '\n' + location.origin + location.pathname.replace(/[^/]*$/, '') + href;
        var done = function (m) { var o = sh.textContent; sh.textContent = m; setTimeout(function () { sh.textContent = o; }, 2200); };
        if (navigator.share) { navigator.share({ text: msg }).catch(function () {}); return; }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).then(function () { done('Copied'); }, function () { done('Could not copy'); });
        else done('Could not copy');
      });
    }
  }

  var events = data('eventsData') || [], list = document.getElementById('tdEvs'), empty = document.getElementById('tdEvEmpty'), card = document.getElementById('td-events');
  if (!list || !card) return;
  var fmt, day;
  try { fmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }); } catch (e) { fmt = null; }
  function dayWord(ms) { var a = new Date(), b = new Date(ms); var da = Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000); return da === 0 ? 'Today' : da === 1 ? 'Tomorrow' : ''; }
  function ics(e) {
    function z(ms) { return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
    function esc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
    return 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Soul and Reason//EN\r\nBEGIN:VEVENT\r\nUID:' + e.id + '-' + z(Date.parse(e.start)) + '@soulandreason\r\nDTSTAMP:' + z(Date.now()) + '\r\nDTSTART:' + z(Date.parse(e.start)) + '\r\nDTEND:' + z(Date.parse(e.end)) + '\r\nSUMMARY:' + esc(e.title) + '\r\n' + (e.where ? 'LOCATION:' + esc(e.where) + '\r\n' : '') + 'DESCRIPTION:' + esc((e.description ? e.description + '\n' : '') + (e.link || '')) + '\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
  }
  function paint() {
    var now = Date.now(), shown = 0; list.textContent = '';
    events.forEach(function (e) {
      var s = Date.parse(e.start), en = Date.parse(e.end); if (isNaN(s) || isNaN(en) || en <= now) return; shown++;
      var li = el('li', 'td-ev'), live = s <= now;
      if (live) li.appendChild(el('span', 'td-live', 'Live now'));
      li.appendChild(el('strong', '', e.title));
      var w = (dayWord(s) ? dayWord(s) + ' \u00B7 ' : '') + (fmt ? fmt.format(new Date(s)) : e.start) + ' (your time)';
      li.appendChild(el('span', '', w));
      if (e.where) li.appendChild(el('span', '', e.where));
      if (e.description) li.appendChild(el('span', 'td-desc', e.description));
      var acts = el('span', 'td-acts');
      if (e.link) { var a = el('a', 'btn btn-ghost', e.linkLabel || 'Join'); a.href = e.link; a.target = '_blank'; a.rel = 'noopener'; acts.appendChild(a); }
      var c = el('a', 'td-cal', 'Add to calendar'); c.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics(e)); c.download = (e.id || 'event') + '.ics'; acts.appendChild(c);
      li.appendChild(acts); list.appendChild(li);
    });
    if (empty) empty.hidden = shown > 0;
  }
  paint(); setInterval(paint, 60000);
})();
