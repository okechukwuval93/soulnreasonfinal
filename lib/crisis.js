/* Crisis pre-check, shared by the server (lib/clarity-core.js) and the browser
   (public/assets/crisis.js, copied by tools/build_site.py). Keep it dependency-free.
   Deliberately cautious: a false alarm costs a person one gentle message and they can keep going;
   a miss costs far more. English only. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SRCrisis = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var CRISIS_PATTERNS = {
    self: [
      /\bsuicid(e|al)\b/,
      /\bkill(ing)?\s+my\s*self\b/,
      /\b(end|ending)\s+my\s+(own\s+)?life\b/,
      /\btak(e|ing)\s+my\s+own\s+life\b/,
      /\bend\s+it\s+all\b/,
      /\b(want|wanted|wanna|going|plan(ning)?|thinking|thought)\s+(to|of|about)\s+(die|dying)\b/,
      /\b(don'?t|do\s+not|dont)\s+want\s+to\s+(live|be\s+alive|be\s+here|exist|wake\s+up)\b/,
      /\bbetter\s+off\s+(dead|without\s+me)\b/,
      /\bno\s+reason\s+to\s+(live|go\s+on)\b/,
      /\bwish\s+i\s+(was|were)\s+dead\b/,
      /\b(hurt|harm|cut|hurting|harming|cutting)\s+my\s*self\b/,
      /\bself[\s-]?harm/,
      /\bun-?alive\s+(my\s*self|me)\b/,
      /\b(hang|drown|shoot|poison|overdose|suffocate|stab)\s+my\s*self\b/,
      /\boverdos(e|ing)\s+on\b/,
      /\btak(e|ing)\s+(all\s+)?(of\s+)?(my|the)\s+pills\s+(to|and)\b/,
      /\bjump(ing)?\s+(off|from)\s+(a|the|my)\s+(bridge|building|roof|balcony|cliff)\b.*\b(die|end|kill)\b/,
    ],
    abuse: [
      /\b(he|she|they|someone|my\s+(husband|wife|partner|boyfriend|girlfriend|father|dad|mother|mom|mum|uncle|stepfather|boss))\s+(is\s+|has\s+been\s+|keeps\s+)?(beat(ing|s)?|hit(ting|s)?|abus(ing|es|ed)|rap(ing|es|ed)|molest(ing|s|ed)|assault(ing|s|ed))\s+(me|my)\b/,
      /\bi\s*(am|'m|was|have\s+been)\s+(being\s+)?(abused|beaten|raped|molested|assaulted|trafficked)\b/,
      /\b(not\s+safe|unsafe)\s+(at|in)\s+(home|my\s+home)\b/,
      /\bafraid\s+(he|she|they)\s+(will|might|is\s+going\s+to)\s+(kill|hurt)\s+me\b/,
      // Everyday wording, added December 2026. Ongoing harm only: "someone hurt me" (past, often emotional) is a guided path's own title.
      /\b(he|she|they|someone|somebody|my\s+(step)?(husband|wife|partner|boyfriend|girlfriend|ex|father|dad|mother|mom|mum|parents?|uncle|aunt|brother|sister|cousin|grandfather|grandpa|guardian|boss|teacher|coach|pastor|landlord|son|daughter|in-?laws?|family))\s+(is\s+|are\s+|has\s+been\s+|have\s+been\s+|keeps?\s+|always\s+|still\s+)?((hurting|hurts|slap(s|ped|ping)?|kick(s|ed|ing)?|punch(es|ed|ing)?|chok(es|ed|ing)|strangl(es|ed|ing)|burn(s|ed|ing)?)\s+me|threaten(s|ed|ing)?\s+(to\s+)?(kill|hurt|beat|harm)\s+me|lock(s|ed|ing)?\s+me\s+(in|up))\b/,
      /\b(he|she|they|someone|somebody|my\s+\w+)\s+(touch(es|ed|ing)?|forc(es|ed|ing))\s+me\s+(inappropriately|sexually|to\s+(have\s+sex|sleep\s+with|do\s+sexual))\b/,
      /\b(scared|afraid|terrified|frightened)\s+(to\s+go\s+home|of\s+going\s+home|of\s+my\s+(step)?(husband|wife|partner|boyfriend|girlfriend|ex|father|dad|mother|mom|mum|parents?))\b/,
      /\b(sexually|physically)\s+abus(ed|ing|ive)\b/,
      /\bdomestic\s+(violence|abuse)\b/,
    ],
    others: [
      /\b(want|going|plan(ning)?|thinking|about)\s+(to|of)\s+(kill|murder|shoot|stab|hurt|harm|beat)\s+(him|her|them|someone|somebody|people|everyone|my\s+\w+)\b/,
    ],
  };

  function detectCrisis(text) {
    var t = String(text || '')
      .toLowerCase()
      .replace(/[‘’]/g, "'")
      .replace(/\s+/g, ' ');
    for (var category of ['self', 'abuse', 'others']) {
      if (CRISIS_PATTERNS[category].some(function (re) { return re.test(t); })) return category;
    }
    return null;
  }

  var CRISIS_RESOURCES = [
    { label: 'Nigeria', detail: 'Emergency: 112' },
    { label: 'United States & Canada', detail: 'Emergency: 911 · Crisis line: call or text 988' },
    { label: 'United Kingdom & Ireland', detail: 'Emergency: 999 · Samaritans: 116 123' },
    { label: 'Anywhere', detail: 'findahelpline.com lists free, confidential helplines by country' },
  ];

  return { CRISIS_PATTERNS: CRISIS_PATTERNS, detectCrisis: detectCrisis, CRISIS_RESOURCES: CRISIS_RESOURCES };
});
