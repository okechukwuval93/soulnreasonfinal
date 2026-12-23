/* Turns a .docx (word/document.xml) into cited passages, and ranks them. Shared by the server, the owner's upload page
   (public/assets/book-text.js, copied by tools/build_site.py) and the tests. No dependencies. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SRBookText = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function paragraphs(xml) {
    var out = [];
    (String(xml).match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).forEach(function (p) {
      var t = '';
      p.replace(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br)\b[^>]*\/>/g, function (m, s) { t += s === undefined ? ' ' : s; return m; });
      t = t.replace(/&(amp|lt|gt|quot|apos);/g, function (m, e) { return ENT[e]; })
        .replace(/&#(x?)([0-9a-f]+);/gi, function (m, x, n) { return String.fromCodePoint(parseInt(n, x ? 16 : 10)); })
        .replace(/\s+/g, ' ').trim();
      if (t) out.push(t);
    });
    return out;
  }
  var HEAD = /^((?:chapter|part|month|week)\s+([0-9]+|[ivxl]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen)\b.{0,80}|introduction|conclusion|epilogue|prologue|foreword|preface|author.{0,3}s preface|afterword)$/i;
  // A heading in the contents list is followed by other short lines; a real one is followed by the text.
  function passages(paras) {
    var out = [], chapter = '', month = '', buf = '';
    function flush() { if (buf.length > 60) out.push({ c: chapter, x: buf.trim() }); buf = ''; }
    function bare(t) { return String(t).replace(/^[—–\-\s]+|[—–\-\s]+$/g, ''); }        // "— CHAPTER 1 —"
    function numbered(t, i) { return t.length < 70 && /^\d{1,2}\.\s+[A-Z]/.test(t) && !/[.:;,]$/.test(t) && (paras[i + 1] || '').length > 200; }
    for (var i = 0; i < paras.length; i++) {
      var p = bare(paras[i]);
      if (numbered(p, i)) { flush(); chapter = 'Chapter ' + p; continue; }
      if (p.length < 110 && HEAD.test(p)) {
        var next = paras[i + 1] || '', alone = /^(chapter|part|month|week)\s+\S+$/i.test(p);
        var title = alone && next.length < 90 && !HEAD.test(bare(next)) && !/[.:;,”"]$/.test(next) ? next : '';
        if (paras.slice(i + 1, i + 8).some(function (q) { return q.length > 200; })) {
          flush();
          chapter = title ? p + ': ' + title : p;
          if (/^month\s/i.test(p)) month = p.match(/^month\s+\S+/i)[0].replace(/^month/i, 'Month');
          else if (/^week\s/i.test(p) && month) chapter = month + ', ' + chapter;
          if (title) i++;
          continue;
        }
      }
      if (p.length < 40) continue;                     // contents lines, sub-headings, page furniture
      buf += (buf ? ' ' : '') + p;
      if (buf.length >= 600) flush();
    }
    flush();
    return out;
  }
  var STOP = ' a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my of on or our should so some something than that the their them there these they this to was we were what when where which who why will with would you your about am im get got make makes sometimes certain people person thing things between difference mean means ';
  function stem(w) { var s = w.replace(/(ations?|ingly|ing|edly|ed|ies|es|s|ness|ity|al|ly)$/, function (m) { return m === 'ies' ? 'y' : ''; }).replace(/e$/, ''); return s.length > 2 ? s : w; }
  function terms(t) { return (String(t).toLowerCase().match(/[a-z]+/g) || []).filter(function (w) { return w.length > 2 && STOP.indexOf(' ' + w + ' ') < 0; }).map(stem); }
  function prepare(list) {
    var df = {};
    list.forEach(function (d) { d.tf = Object.create(null); terms(d.c + ' ' + d.x).forEach(function (w) { d.tf[w] = (d.tf[w] || 0) + 1; }); Object.keys(d.tf).forEach(function (w) { df['_' + w] = (df['_' + w] || 0) + 1; }); });
    return { list: list, df: df };
  }
  function excerpt(text, wanted, max) {
    if (text.length <= max) return text;
    var re = /[A-Za-z]+/g, m, at = 0;
    while ((m = re.exec(text))) if (wanted.indexOf(stem(m[0].toLowerCase())) >= 0) { at = m.index; break; }
    var start = Math.max(0, Math.min(at - 100, text.length - max)), cut = text.slice(start, start + max);
    if (start) cut = '…' + cut.replace(/^\S*\s/, '');
    if (start + max < text.length) cut = cut.replace(/\s+\S*$/, '') + '…';
    return cut;
  }
  function search(index, q, limit, max) {
    var wanted = terms(q).filter(function (w, i, a) { return a.indexOf(w) === i; }).slice(0, 12);
    if (!wanted.length) return [];
    var need = Math.min(2, wanted.length), per = {};
    var found = index.list.map(function (d) {
      var s = 0, hit = 0;
      wanted.forEach(function (w) { var f = d.tf[w]; if (!f) return; hit++; s += Math.log(1 + index.list.length / index.df['_' + w]) * (f / (f + 1.2)); });
      return { d: d, s: s * hit / wanted.length, hit: hit };
    });
    var strict = found.filter(function (x) { return x.hit >= need; });
    if (!strict.length && wanted.length === 2) strict = found.filter(function (x) { return x.hit; });
    return strict.sort(function (a, b) { return b.s - a.s; })
      .filter(function (x) { per[x.d.b] = (per[x.d.b] || 0) + 1; return per[x.d.b] <= 2; })
      .slice(0, limit)
      .map(function (x) { return { title: x.d.b, chapter: x.d.c, text: excerpt(x.d.x, wanted, max) }; });
  }
  return { paragraphs: paragraphs, passages: passages, terms: terms, prepare: prepare, search: search };
});
