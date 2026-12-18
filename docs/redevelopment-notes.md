# Redevelopment notes: "The Architecture of Human Consciousness"

Written against *Soul and Reason: Definitive Website Redevelopment Specification*. This file says what was built, what was deliberately not, and what still needs a human or a real device. Nothing here has been deployed.

## What was built

| Spec area | What exists |
|---|---|
| Signature hero (section 5B) | **The Threshold**: receding gold arches (Reason) lit by warm light and slow ribbons (Soul), meeting at a vanishing point. Hand-written WebGL fragment shader, `tools/src/threshold.js` (about 4 KB). On desktop the message sits left and the scene right, so 3D never sits behind body text. |
| Fallbacks (section 3, critical rule) | Layered CSS 3D arches (`.th-css`) are always in the page and are the whole experience when WebGL is missing, the connection is slow or save-data is on, or the visitor prefers reduced motion. In those cases `threshold.js` is never requested. Mobile uses 5 arches at 0.6 resolution. Rendering pauses off-screen and in hidden tabs. |
| Convergence metaphor | The "Idea" section: Soul, Reason and a convergence mark (arch plus flowing line), followed by an honest ledger of what is open today and what is in preparation. |
| Hero actions | One primary (Find your path), one exploration (Explore the six subjects). Support stays one line below the buttons, in the nav and in the bottom bar. |
| Secondary immersive scene | The existing "open Word" WebGL scene stays as the single additional immersive experience. It is lazy-loaded and has its own fallback. |
| Discovery (section 7) | `subjects.html` hub with search and subject filter; six subject pages; one stable page per carousel (`read-<id>.html`) with the full text, every slide with alt text, series position, next-in-series and related pieces; three reading pathways from `series.json`; structured data; sitemap; header search merges the whole index. |
| Content infrastructure | `tools/src/subjects.json` (taxonomy and assignments) and `tools/src/articles/_TEMPLATE.json` (copy it to add a real article; the build validates it and makes its page, search entry and sitemap line). Author and date appear only when you supply them. |
| Honest status | Metaphysics has no published material, and its page says so. |
| Palette, type, logo | Unchanged: the existing tokens, fonts and logo. Nothing new was introduced. |
| Architecture | `public/`, `tools/src/`, `tools/build_site.py`, `vercel.json`, `api/`, `lib/` all preserved. No backend, consent, privacy or storage behaviour was touched. |

## Decisions recorded

* **No Three.js.** The spec says Three.js/WebGL. The hero needs one full-screen shader, so a library would add roughly 600 KB for no visual gain. The existing Bible scene is also library-free. Revisit if a later scene needs meshes or loaders.
* **Flat page names**, not folders (`read-x.html`, not `/reading/x/`). The generator emits relative asset paths and `cleanUrls` is false; flat names keep every page working with no rewrite rules.
* **The 300 Scriptures page stays unlinked and noindex**, as before. It is held back pending KJV verification, so the new pages do not link to it.
* **Subject assignments are editorial judgement** and live in `subjects.json`. Change them freely.

## Not done, and why

* **Performance targets are not measured.** LCP, INP and CLS need real devices and a throttled network. The hero text paints before the canvas loads, and layout space is reserved, but this is unverified.
* **Inner pages were not individually redesigned.** About, Books, Institution, Join, Support, My Space and Legal share the new navigation, footer and design tokens, but their layouts are the earlier ones. A page-by-page pass is the natural next phase.
* **Tearing Room untouched** by design: no 3D, no new motion.
* **Screen-reader and keyboard testing** was automated only (focus, labels, roles, tap sizes). It has not been tried with VoiceOver, TalkBack or NVDA.
* **Verse text** is still unverified against an authoritative KJV, as flagged before.

## Adding real material

1. A new carousel: add it to `CAROUSELS`, `series.json` and `subjects.json` (the build stops with a clear message if one is missing).
2. An article: copy `tools/src/articles/_TEMPLATE.json`, fill every required field with real text, run `python3 tools/build_site.py`.

## 2026-11-23: home page simplified
- Home is now: hero, the idea, start-here paths, a compact Y.O.U. + Codex pair (covers, $5 / $12, sample and buy), six subjects, a "daily" hint, support, sign-up, about. Size 279 KB to 33 KB.
- New page `daily.html` ("Daily", in the nav): the open-Bible scene, thought for today, what's new, all 14 carousels and reading series. Tests, My Space links, search and service worker point to it.
- The institution teaser left the home page (still in the nav, footer and the Idea block).
- Finishing pass: the idea centrepiece is now the logo emblem inside a gold arch; header (wordmark, gold hairline, active state, compact stacked wordmark under 420px) and footer (centred brand block, quiet columns, refined commitments row) restyled. Today's scripture also sits on the home page after the idea block.

## 2026-11-23: real-time translation (French, Spanish, Portuguese, Arabic)
- Header globe button (phones: a row in the menu) opens a language sheet. `tools/src/i18n.js` translates the page in place; English restores instantly. `?lang=fr` links work. A browser set to fr/es/pt/ar is offered its language once, in that language.
- Server: `api/translate.js` + `lib/translate.js`. Same-origin only, strict validation, per-visitor and global limits, every sentence cached server-side (Upstash if configured, else memory) and in the visitor's browser. Honest failure: the page stays English and says so.
- Only the page's own public text is sent; nothing a visitor types. No cookies; language and translations live in localStorage. Privacy Policy updated.
- Not translated: wordmark, designer credit, hero/Today scripture, Tearing Room and chat transcripts, form fields' typed content. Carousel text versions ARE machine-translated, including any verse inside them.
- Arabic: dir=rtl, no letter-spacing/capitals/italics, hero mirrored, off-screen helpers parked right.
- Env: ANTHROPIC_API_KEY (required), TRANSLATE_MODEL, TRANSLATE_BURST, TRANSLATE_DAILY_VISITOR, TRANSLATE_GLOBAL_DAILY.
- Verified here with a stand-in translator only: no real Anthropic call was made, so real translation quality, latency and cost are unmeasured. Have a fluent reader of each language review before launch.

## Redevelopment brief (Soul_and_Reason_Website_Redevelopment_Prompt.txt)

Added: Codex-first publications block (Payhip links), ivory editorial Insights (3 cards, reading time), Academy section (honest: Phase III, not open), AI assistant entry (labelled, no invented Scripture; prompt rules 11-12), closing statement, reading-page share tools (Share where supported, WhatsApp, Copy link), brief design tokens.

Not adopted: Next.js/React/TypeScript/Three.js/GSAP (brief says preserve the existing stack where appropriate; site stays static HTML + hand-written WebGL). Navy/gold kept as the owner's stated palette; brief palette added as tokens.

Nav mapping: Philosophy -> Explore + about.html#philosophy; Insights -> daily.html; Publications -> Books; Academy -> institution.html#academy; AI Assistant -> support.html#clarity-desk; Contact -> support + join.

Performance (throttled Chromium, mobile, uncompressed dev server; NOT Lighthouse, NOT real devices): LCP home 2436 ms, daily 3084 ms, books 2284 ms, you 1392 ms, read page 1832 ms; CLS <= 0.011. Daily is dominated by a 259 KB uncompressed HTML document; Vercel compression should reduce this but it is unmeasured.

Still outstanding: KJV verification, counselor consent, verified emergency numbers, legal review, API keys, deployment, real device/screen-reader tests, native-speaker review of translations.

## Header and footer system (Master UI/UX brief) + Payhip

Header (wordmark lockup: emblem, hairline divider, SOUL and REASON at 20-23px, gold descriptor; desktop nav shows from 1340px, hamburger below): Home, About, Philosophy, The Journal, Books & Publications, Academy, with dropdowns (About, Philosophy, The Journal, Books). Primary CTA "Explore the Movement" -> join.html. Transparent over the home hero, glass blur once scrolled; understated underline hover; active-page indicator; keyboard (Arrow keys, Escape, Tab out), visible focus; reduced-motion support; mobile = full-screen accordion menu. "Get support" remains in the header at >=1520px, in the mobile menu, bottom bar, footer and floating button.
Footer: newsletter "Thoughts Worth Keeping." (one form per page; replaces the old signup bars; subscribes to carousel + monthly letter; Join page keeps its own full form), brand statement, Explore / Discover / Connect / Legal columns, verified socials, commitments, "Clarity Within. Purpose Without.", dynamic year, large logo imprint (kept to the footer so the zip stays under the size limit).
Payhip (https://payhip.com/okechukwuvalentine): Books dropdown, new Store band on books.html (explains Payhip handles payment), home books block, footer Discover column, mobile menu. Opens in a new tab with rel=noopener. No third-party Payhip script is embedded (keeps "no tracking" claim true); per-book buy buttons keep their product links.
Left out because the page does not exist: Podcast, Resources, Community, Collaborations, Partnerships, Cookie Policy. Add them when real.
Socials: TikTok @soulandreason2026, plus Instagram and Facebook (theokechukwuvalentine) that were already on the site: confirm these are the accounts you want shown.
Tests: test/e2e-header.js (41 checks: dropdowns, keyboard, mobile menu, scroll glass, reduced motion, newsletter states, no dead header/footer links, no overflow 320-1920px).

## 2026-11-25: eight more translation languages
Added Russian, German, Dutch, Danish, Yoruba, Swahili, Zulu and Aramaic (Syriac script, right to left, marked beta) to lib/translate.js, tools/src/i18n.js and the language menu (now a two-column list). Yoruba, Swahili, Zulu and Aramaic are low-resource for machine translation: the toast says "less reliable" and Aramaic is labelled beta; the model is told to return the English item rather than guess in Aramaic. Aramaic displays only on devices with a Syriac font. Auto-offer by browser language covers the seven new non-Aramaic languages. Native-speaker review is strongly advised before promoting any of them, especially Aramaic, Yoruba and Zulu. Quality/cost with the real API remains unmeasured.

Update 2026-11-25: Aramaic replaced by Greek (el, Modern Greek, left to right, standard reliability notice, offered automatically to Greek browsers). The Syriac font rules were removed. Greek wording of the offer prompt is mine and should get a native check.

Update 2026-11-25: Zulu replaced by Afrikaans (af, left to right, standard reliability notice, offered automatically to Afrikaans browsers). Current set: French, Spanish, Portuguese, Arabic, Russian, German, Dutch, Danish, Yoruba, Swahili, Afrikaans, Greek. Yoruba and Swahili still carry the "less reliable" notice.

## The Word, Volume 001 (January 2027: The Nature of God)

**What changed.** The January 2027 volume replaces the daily-scripture rotation. Every surface that showed "a thought for today" now shows today's reading of The Word.
- **New page `the-word.html`.** A full reading per day: verse, biblical context, reflection, connection, practice, soul examination, study, closing meditation, declaration, prayer. It also has a 31-day calendar, an email sign-up and an About-this-volume section. The Soul and Reason look: ivory reading paper on navy, gold rules, crimson accents, the logo imprint. Print shows only the reading.
- **Home and Daily pages.** The strip shows today's title, verse and a "Read today's reading" link. Navigation: Journal → The Word, Insights and news, My Space. The Daily page is retitled "Insights".
- **Which reading is shown.** Reading number = days since 1 Jan 2027 mod 31, using the visitor's own date on the site and the Africa/Lagos date for email. Before 1 Jan 2027 and after 31 Jan 2027 the 31 readings repeat in a loop; the page says so. A February volume needs a new file: `python3 tools/parse_word.py <file.docx>`.
- **Source.** `tools/src/word/the-word-2027-01.docx` → `tools/parse_word.py` → `tools/src/the-word.json` and `lib/the-word.json`. The parser fails if any part of a day is missing.

**Daily email (not yet sent for real).**
- Vercel Cron calls `/api/send-daily` at 04:00 UTC (05:00 Lagos) with `Authorization: Bearer CRON_SECRET`.
- It sends to the Redis `word` list through the Resend batch API, 100 per batch, with an Idempotency-Key, and records who has been sent per day, so a re-run never double-sends and a time-limited run resumes.
- Every email has a visible unsubscribe link and RFC 8058 one-click headers. The signed link opens a confirm page, because a page view alone never unsubscribes.
- Test one address: `/api/send-daily?to=you@example.org&date=2027-01-09` (same Bearer header). It marks nobody as sent.
- Environment variables are in `.env.example`: RESEND_API_KEY, MAIL_FROM (a verified domain), UNSUBSCRIBE_SECRET (24+ characters), CRON_SECRET, SITE_URL, optional MAIL_ADDRESS (postal address in the footer), and the WORD_SEND_* tuning.
- `previews/the-word-email-sample.html` is the Day 9 email as it will render.
- Subscribers must opt in to "The Word" on the site; existing carousel/letter subscribers are not enrolled automatically.
- Vercel Hobby caps a function run at about 60 seconds, so one run reaches roughly 5,000 addresses; a second cron slot or a paid plan covers more.

**Honest limits.**
- Verses and text are exactly as in the supplied file; they have not been checked against a KJV.
- Only 31 days exist (not the full 1,096).
- Machine translation applies to the page when the site language changes; verses stay in English.
- Privacy policy now mentions The Word and Resend as the email provider.

## Home page uncrowded; Word of today redesigned; "Reach out to a counsellor"

- **Home is now seven sections:** hero, The Word of today, the six subjects, books, support, an "Also here" row, and the closing statement (it was twelve). Moved, each with a hint left on the home page:
  - The idea → `about.html#the-idea` (hint card)
  - Find your path → `join.html#paths` (hero button "Find your path")
  - Insights (reflections) → `daily.html#insights` (hint card)
  - The Academy → `institution.html#academy` (hint card, "not open yet")
  - Soul and Reason AI → `support.html#clarity-desk` (hint card, labelled as an AI)
- **Reach out to a counsellor:** a hero button opens a small sheet (WhatsApp, email, Meet the counsellors, Enter the Tearing Room, and a not-an-emergency-service line). The support section has the same direct links. With JavaScript off, the button goes to the counsellors page.
- **The custom message:** every counsellor and team WhatsApp or email link now opens with "Hello there, I'm reaching out to you from Soul and Reason Tearing Room" (email subject "Soul and Reason Tearing Room"). This includes the footer's WhatsApp and Email Us links. It is one constant, `REACH_MSG` in `tools/build_site.py`.
- **The Word of today:** an arched photographic frame with a gold double border and slow light, a drifting aurora in gold, crimson and blue, serif title and verse, a 31-dot progress line with today lit, and the date. Motion stops for visitors who prefer reduced motion. The surrounding sections use the same night-sky palette with gold hairline dividers.
- **Tests:** new `test/e2e-reach.js`; `e2e-brief`, `e2e-today`, `e2e-extras`, `e2e-tearing` and `e2e-scriptures` updated for the new structure and message. `e2e-space` is slow (about 90 seconds) but passes.

## The Word, full year (eleven volumes supplied)
- Eleven monthly volumes are integrated: January, February, March, April, May, June, July, August, October, November, December = 335 readings. **September has not been supplied**; the hub, month tabs, home strip and email all say so honestly, and no email is sent on September dates.
- Pipeline: `tools/parse_word.py` (January) and `tools/parse_volume.py` (Feb to Dec, via pandoc) write `tools/src/word/vol-MM.json`; `tools/build_word_data.py` combines them into `tools/src/the-word.json`, `lib/the-word.json` and `tools/src/word-today.json` and validates day numbers and leftover markup. Then `python3 tools/build_site.py`. To add September: parse its .docx with `parse_volume.py`, rerun the two steps above.
- Pages: hub `the-word.html` (sends today's date to the right month/day; before 2027 it shows Day 1 as a preview; after 2027 it repeats the same date; September shows a notice) plus `the-word-<month>.html`. Reading is keyed to the exact 2027 date (day of year).
- Only January and February supply verse text. The other months supply the KJV reference only, so those pages and emails say "open your Bible" and no verse text was invented. If a KJV text file is supplied the text can be added.
- Email (`lib/word.js`, cron `0 4 * * *` to `/api/send-daily`): sends only on 1 Jan to 31 Dec 2027 dates that have a reading; otherwise 200 `{skipped:true}`. Never run live yet (needs Resend, MAIL_FROM on a verified domain, UNSUBSCRIBE_SECRET, CRON_SECRET, SITE_URL, Upstash). Subscribers must opt in to the "word" list.
- Fixed this round: search broke because new index entries used `tag:` instead of `tags:`; verse blocks now carry `translate="no"`; service worker cache v14.
- Tests updated for the exact-date model: word.test.js, e2e-word, e2e-today, e2e-scriptures.

### Update: September added (all twelve volumes, 365 readings)
- `the-word-2027-09.docx` ("The Mystery of Creation", 30 days) parsed with `parse_volume.py`; combined data now covers the full year with no missing months. The "gap" handling in the code stays as a safety net but is no longer triggered in 2027.
- September, like March to December, supplies the KJV reference only (no verse text), so its pages say "open your Bible".
- Fixed: two hard-coded `null` September entries in `the-word.js` and `today.js`; tests updated to 365.

### Update: full KJV text for every reading
- Months March to December supplied only a KJV reference. The 306 passages (about 1,500 verses) were written out in KJV wording and stored in `tools/src/word/kjv-text.json`; `build_word_data.py` fills them in only where a volume has no verse text, and asserts each reference matches. Every day now has its passage; the "Open your Bible" note no longer appears.
- IMPORTANT: no KJV file was available offline, so this text was written from recall, not copied from a file. Verse counts for every passage were checked against the reference, but wording has not been compared with a printed KJV. Two passages were flagged by the writer as least certain: Daniel 6:3-10 (verse 7, Day 90) and Ecclesiastes 12:1-7 (verses 3-5, Day 280). A proof-read against the user's KJV before 1 Jan 2027 is recommended. Replacing the text is one file (`kjv-text.json`) plus `python3 tools/build_word_data.py && python3 tools/build_site.py`.
- Source typo corrected: the October volume lists Day 292 as "1 Corinthians 15:42– fame"; it is shown as 1 Corinthians 15:42–44 (fix recorded in `parse_volume.py`, `REF_FIXES`).
- Long passages (over 450 characters) use a smaller, left-aligned verse style.

### Update: readings open only on their own day
- The month pages no longer let visitors browse every reading. By the visitor's own date, only today's reading is open (`reveal: "day"`); closed days show a "Not open yet" card, and the calendar shows only the date for them (no titles). Before 1 Jan 2027 only Day 1 is open as a preview. After 2027 the same calendar date repeats.
- Setting: `tools/src/word-settings.json` → `"reveal": "day" | "week" | "all"` (week = the current Monday-Sunday week). Rebuild with `python3 tools/build_site.py`.
- Review switch for the owner: add `?all=1` to any The Word address (e.g. `the-word-march.html?all=1`) to open everything on that device; `?all=0` turns it off. This is a convenience, not a lock.
- HONEST LIMIT: this hides readings on screen only. The pages are static, so the text of every day is still in the page source and is visible to anyone who views the source or has scripting turned off. True hiding would need each reading served by a server function on its day (not built; can be added).
- Not affected: the daily email, the home/Daily strip (already today only), search.

### Update: design critique pass
Fixed: widow words in headings/paragraphs (`text-wrap: balance/pretty`); content column 1440 → 1280 px, and Tearing Room/Support cards capped at 1080 px so text no longer floats in half-empty cards; Books "what you'll learn" cards were turning lavender (glass effect overriding ivory) and are ivory again; floating "Talk to someone" button now shrinks to an icon after scrolling (desktop) and sits at the right edge on mobile instead of covering text; mobile section spacing reduced; hero tagline no longer wraps between rules on mobile; day dots stay on one row; footer links, chips and day buttons get 44 px touch targets on mobile; newsletter fine print aligned; Y.O.U. kicker contrast raised; "The Word of today" title is now an h2 (heading order); narrow intro paragraphs widened.
Known, not changed: the tagline "Where the Mind Meets the Soul" appears four times on the home page; many pages stack 3 to 4 calls to action in the hero; main nav labels are 11 px caps; in-paragraph links are small touch targets; no text is machine-translated for headings in non-English layouts have not been reviewed.

### Update: hero simplified
- Hero now has two buttons (Find your path; Reach out to a counsellor) plus one quiet line: "Explore the six subjects · Carrying something heavy? Enter the Tearing Room". "Talk to a person" was dropped from the hero (the counsellor button covers it; it remains on the Support page and in the footer).
- On phones the floating "Talk to someone" button stays hidden at the very top of the page (the hero already offers counsellor access) and appears after scrolling.
- Tagline: the dropdown repeat was removed. The remaining uses (logo lockup, headline, closing statement, footer) are kept because the redevelopment brief requires the closing statement and footer to carry it.

### Update: footer sign-off and credit
- The footer closing line "Clarity Within. Purpose Without." is replaced by the brand tagline "Where the Mind Meets the Soul." (also in the daily email sign-off).
- "Designed by Okechukwu Valentine O." is now an arch-shaped gold plaque (echoing the brand arch motif) with a diamond ornament, spaced label and a larger gold italic name; it no longer sits on one line with the floating buttons, and on phones it has clearance above the bottom bar. Styles: `tools/src/credit.css` (shared by every page, including Books/Y.O.U./Codex).

### Update: footer redesigned
- Structure: newsletter, brand + four link columns (hover glide), commitments strip, a closing signature (gold diamond rule + "Where the Mind Meets the Soul."), then one base row: copyright left, "Designed by" signature right. On phones/tablets the base row stacks (credit first, copyright below) with clearance above the bottom bar so floating buttons never cover it.
- "Designed by" is now a pill with a monogram seal ("OV" for Okechukwu Valentine), a spaced label, and the name in shimmering gold italic (static for reduced motion). Styles: `tools/src/credit.css` (all pages) and `tools/src/footer.css`.
- The tagline appears once in the footer now (the brand block no longer repeats it). The extra gap above the newsletter was removed.

### Update: footer credit wording
- The credit now reads "Okechukwu Valentine" (no trailing initial) and the monogram seal shows "SR" (Soul and Reason). To change the letters, edit the `fcr-seal` span in the two credit markup lines in `tools/build_site.py`, then rebuild.

### Update: footer alignment
- Removed the closing "Where the Mind Meets the Soul." line (the brand tagline remains in the header lockup, the home headline and the closing statement of the home page).
- Everything in the footer now shares the same left and right edges: commitments are a left-aligned icon-and-text grid (5 columns on desktop, 3 on tablet, 2 on phones) instead of a centred strip; base row has the copyright left and the credit right on desktop, both left-aligned and stacked on phones.

## Year two: The Refinement (January to May 2028)
- Five volumes added (Days 366-517: 152 readings): January Character and Integrity, February Love, Relationships and Human Connection (29 days, leap year), March Emotional Intelligence and Self-Mastery, April Discipline and Personal Responsibility, May Morality, Justice and Righteousness. Sources: `tools/src/word2028/the-word-2028-MM.docx`; output `tools/src/word/vol-2028-MM.json`.
- `parse_volume.py` now reads the year from the file name, accepts the year-two heading (`# DAY 366 --- Title`, date derived from the day number, checked against the calendar), and splits the month-end paragraph into its questions. Day numbers run on from 1 January 2027 (2028 starts at Day 366).
- Page slugs: 2027 unchanged (`the-word-january.html`); 2028 adds the year (`the-word-january-2028.html`). The hub lists both years; December 2027 steps on to January 2028 and back.
- Date rule (page, home strip, email): a date with a volume shows/sends its reading; a date with no volume yet (June 2028 onward) is a plain "has not been added yet" gap; email is skipped with 200 `{skipped:true}`. Year one is no longer repeated after 2027.
- KJV text for all 152 passages was written from recall, not from a supplied file, so it is UNVERIFIED (doubtful days listed in `tools/src/word/kjv-2028-uncertain.txt`: 441, 420, 418, 442, 452, 484, 497 and others). Replace with a checked KJV file when available (`kjv-text.json`, keyed by day number).
- Reveal rule unchanged (one reading per day; `?all=1` review switch). Tests: 93 unit + 1 new, e2e-word 46.
- Footer: the 'Designed by Okechukwu Valentine' credit was removed from every page at the owner's request (2026-12-01).

## Designer signature ("The Signet"), 2026-12-01
- Restored, redesigned and made subtler: a small gold seal whose ring text ("DESIGNED BY · OKECHUKWU VALENTINE ·") turns slowly (faster on hover/focus), an "OV" monogram, the label "Designed by", the name in gold italic, and a hand-drawn flourish that draws itself once when the footer scrolls into view. A soft gold glow follows the pointer. Reduced-motion and no-JS safe (flourish stays drawn); print-safe.
- Where it appears: the footer of every site page, the footer of the book landing pages (same markup via `CREDIT_HTML`), the daily email (footer line in HTML and plain text), `<meta name="author">` on every page, `public/humans.txt`, and a one-line console signature.
- Source: `tools/src/credit.css` (sliced into `new.css` after the `/* designed-by signature */` marker), `CREDIT_HTML` in `build_site.py`, a small block at the end of `site.js`.
- Language menu: added a browser-translate fallback note (Chrome/Edge right-click Translate; Safari aA menu), because Google's free Website Translator widget was retired on 1 Oct 2026 (per WP Hive report). The AI translator still needs ANTHROPIC_API_KEY, which can be added after deploying; until then the menu shows 'not switched on' plus this note.

## Year two continued: June to October 2028
- Five more volumes (Days 518-670, 153 readings): June Pride, Humility and the Ego; July Trials, Pain and Resilience; August Forgiveness and Reconciliation; September Communication, Speech and Understanding; October Temptation, Desire and Self-Control. Sources `tools/src/word2028/the-word-2028-06..10.docx`.
- These five use three different layouts (title in a `#` line under a dated heading; label and text on one line; the day heading carrying the title with a `KJV READING:` line). `parse_volume.py` now handles all of them (inline labels, `PRIMARY SCRIPTURE --- KJV:` and `KJV READING:` forms, case-insensitive month-end/closing/looking-ahead headings, the running head before "next volume" is dropped).
- The last reading of June, July and August is itself titled "Month-End Examination: ..." (as in the sources) and is followed by the examination questions.
- KJV text for all 153 new passages written from recall: UNVERIFIED (doubtful days appended to `tools/src/word/kjv-2028-uncertain.txt`).
- The pages, hub, email and daily strip now run to 31 October 2028; November 2028 onward is the plain "not added yet" gap and no email is sent. Unit tests 95; e2e-word 46; e2e-scriptures 16.

## Key scriptures quoted (2 Dec 2026)
- Audit: The Word (670 readings, primary scripture), the 300 Scriptures page and the Daily page already quote their key verses in full. Supporting scriptures (the cross-reference lists in The Word) stay as references only, as requested.
- Added: the 27 key scriptures on the Codex page (month cards) now show their KJV text; the About page's founding verse (Romans 12:2) now reads in the KJV and is labelled KJV (it was a modern-version wording). KJV text written from recall, unverified.
- Not changed (your own articles and carousels): they quote scripture in mixed versions. Psalm 23:1-6 on the shepherd carousel is labelled NKJV, and several quotes (Jeremiah 29:11, Proverbs 3:5-6, Ephesians 2:10, 2 Corinthians 5:17, Isaiah 41:10, Romans 12:1-2) read as a modern version such as NIV without a label; a few carousel slides give only a reference (the five pillar verses on the spiritual roles carousel). Decide whether to keep them, label the version, or swap in KJV. Modern-version quotation is subject to the publisher's permission limits.

## Header/footer/UX audit (2 Dec 2026), phone 390, tablet 820, desktop 1366
- No horizontal scroll on any audited page at any width; no script errors.
- Fixed: the floating "Talk to someone" button covered the hero's "Explore the six subjects" link on desktop (it now hides at the very top of the page on every width, as it already did on phones); dark smudges behind the footer commitments (a blur filter smeared the watermark) removed; the footer privacy line had an oversized line gap on phones; the Word/other page-head chips ("Today / All days / By email") were clipped on phones and now wrap.
- Known and left: footer inline text links are 16px tall (inline in a sentence); the header's dropdown chevron buttons are 20px wide on desktop (the labels beside them are the main targets).

## Round: November 2028 – March 2029 (Days 671–821)
- Added five volumes: Nov 2028 Money, Work and Stewardship (671–700); Dec 2028 Community, Service and Belonging (701–731); Jan 2029 Purpose, Calling and Contribution (732–762); Feb 2029 Leadership, Influence and Responsibility (763–790, 28 days); Mar 2029 Service, Generosity and Sacrifice (791–821). Jan 2029 opens Year three: The Transcendence.
- Total now 821 readings (1 Jan 2027 – 31 Mar 2029). Daily email, Today strip, hub, month tabs, search and nav highlighting extended; hub shows three years.
- KJV text for Days 671–821 written from recall (not from a verified KJV file); two days flagged lower confidence (723 Esther 4:11, 729 Nehemiah 4:16–17) in tools/src/word/kjv-2028-11-to-2029-03-uncertain.txt. Replace with a verified KJV file if you have one.
- From 1 April 2029 the site shows "not added yet" and no email is sent until the April 2029 volume is added.
- Service worker cache v16. Tests: unit 95, e2e all green.
- Zip size: the original 2028–2029 .docx source volumes are not in the zip (the parsed JSON data is); keep your own copies.

## Round: response to the outside critique
- Relabelled the unbuilt houses as "Becoming": institution page is now "The Becoming" (roadmap, not product); home Academy section eyebrow "Becoming · The Academy".
- "Continue where you left off": the Word remembers the last day opened on this device (localStorage `sr-word-last`) and the home page offers it; dismissible; nothing leaves the device.
- Reading paths: every subject page and every reading page links into three months of The Word (WORD_PATH in build_site.py).
- Weekly digest: the Sunday daily email carries "This week in The Word" (last six readings) and tomorrow's title; no second send or cron. Daily subject now ends with the scripture reference.
- Not done (needs you): weekly live teaching/calendar, counsellor safeguarding checks, staffing/response times, verified KJV file.
- Replaced Promise Madu's counsellor photo (JPG + transparent cut-out with the white outline) from a photo you supplied. The cut-out was made automatically, so the edge near the neck is slightly soft; send a cleaner cut-out if you want it perfect. Consent to publish this photo is still yours to confirm.

## Round: counsellor desk, phase one
- The desk (/counsellor-desk.html, unlinked, noindex) already had per-counsellor sign-in (name + access code from CHAT_OPERATORS), a live queue, claim/hand-back and on-duty status. Phase one added to it:
  - Personal dashboard tiles: waiting, longest wait (turns red past the response target), chats with you now, chats you took today. Each counsellor sees only their own figures. Target = CHAT_RESPONSE_TARGET_MIN (default 5 minutes).
  - Private notes per chat: only the counsellor who holds the chat can read or write them; encrypted with the Tearing Room key; expire with the chat's retention; deleted if the visitor erases the chat. Never shown to the visitor or colleagues, never logged.
- Not built (phase two, needs your decisions): safeguarding escalation button, handover to a named colleague, email-link sign-in, admin screen to add/remove counsellors, per-counsellor history.
- Still required before opening: CHAT_OPEN=1 only after the safeguarding, consent and qualification checks, with real staffing.

## Round: The Edifying Room and the new founding scripture
- "The Tearing Room" is now "The Edifying Room" in all visible text: page title, menus, bottom bar, search (old name "tearing" still finds it), emails, Clarity Desk and legal text, docs, tests. The page is edifying-room.html; the old tearing-room.html address redirects permanently (vercel.json). Internal names were left alone on purpose so nothing breaks: the /api/tearing-room route, TEARING_ROOM_* environment variables, scripts/read-tearing-requests.js, the #tearing-room anchor and CSS classes.
- Founding scripture is now 3 John 1:2 (KJV): "Beloved, I wish above all things that thou mayest prosper and be in health, even as thy soul prospeth." Changed on the hero and the About page. Romans 12:2 stays where it is used as a daily reading or a carousel quote.
- Fixed a build gap: the CSS for the resume strip and the counsellor dashboard tiles was in footer.css, which is not built into the site; it now lives in new.css.

## Round: May – September 2029 (Days 852–1004)
- Added five volumes: May 2029 Hope, Perseverance and the Future (852–882); June Wisdom, Decision-Making and Discernment (883–912); July Faithfulness, Trust and Spiritual Maturity (913–943); August Spiritual Gifts, Service and the Body of Christ (944–974); September The Kingdom of God and the Way of Christ (975–1004).
- April 2029 (Days 822–851, Volume 28) was NOT supplied. The site shows it as "on its way", no email is sent for those dates, nothing repeats, and the Previous/Next month links do not jump across the gap (March 2029 ends, May 2029 begins). Supply it and run the data build to fill the gap.
- 974 readings in all. KJV text for the new 153 passages is written from recall (unverified); two days flagged lower confidence: 859 and 888 (tools/src/word/kjv-2029-05-to-09-uncertain.txt).
- Search, hub, tabs, email engine, Today strip and tests extended; service worker cache v20.

## Round: the journey is complete (April and October – December 2029, corrected February 2027)
- Added April 2029 (Days 822–851, Suffering, Compassion and the Human Condition), October (Days 1005–1035, The Life and Teachings of Jesus), November (1036–1065, The Church, Mission and the Witness of the Gospel) and December 2029 (1066–1096, Eternity, Legacy and the Completion of the Journey). Together with the earlier volumes the site now holds all 1,096 days, 1 January 2027 to 31 December 2029, with no gaps. The April gap handling stays in the code for any future gap.
- Replaced February 2027 with the CORRECTED file. The readings were identical to what was already on the site; the difference was the four weekly movements, whose day numbers in the source ("Days 1–7") count within the month, so I converted them to the site's project numbering (Days 32–38 and so on).
- New in the October–December volumes and handled: weekly movements written as "Week 1 — Discovery"; an "A note on…" section (shown after the pillars); December's "Final examination" and closing, ending with the three-years line.
- Fixed a real bug: links to a day with a four-digit number (Day 1000 onward) opened the wrong day because the page read only three digits. Day 1000 to 1096 now open correctly.
- KJV text for the 122 new passages is written from recall (unverified). Notes on lower-confidence days: tools/src/word/kjv-2029-04-and-10-to-12-uncertain.txt (none flagged).
- The zip leaves out the original .docx source volumes and the larger preview pages to stay under 30 MB.

## Round: the unconventional redesign (Home and The Word)
Kept: navy, gold, ivory, crimson; Cormorant Garamond and Georgia. New: composition and behaviour.
- **Living Word clock** (home, `living.js`): three rings for the three years, "Day N of 1,096", this month's theme, a link straight to today's reading. Before 1 Jan 2027 it counts days to go and links to the Day 1 preview; after 31 Dec 2029 it says the journey is complete. The hero and clock take a dawn, day, dusk or night tone from the visitor's own clock.
- **Scripture-reactive hero** (`living.js`): the 3 John 1:2 verse arrives word by word and glows near the pointer or finger. Skipped entirely under reduced motion; the text itself is unchanged.
- **Journey map** (`journey.html`, `journey.js`): all 36 months on one winding road, a ring per month filled from days sealed on this device, "You are here", and a gold line that draws as you scroll. Single column on phones.
- **Read in stillness** (`the-word.js`): a full-screen ritual: breathe, read the title, verse and declaration, then pray and **Seal this day**. Sealed days live only in this browser (`sr-sealed`); nothing is sent. Focus is trapped, Escape closes, reduced motion is static.
- Also: search entries for April and October to December 2029 and for the Journey; sitemap lists the Journey; the hub links to it. Service worker cache is v22. New test: `test/e2e-unconventional.js` (34 checks).
- Not done: other pages only inherit the existing look. Sealed progress does not sync between devices (no accounts, by design).
- Icon fix: the teardrop (left over from "The Tearing Room") on the Edifying Room button in the mobile bottom bar, and the large mark on the support page's Edifying Room section, are now a house with a rising arrow (edify = build up).

## Founding scripture: Romans 12:2, supported by 3 John 1:2
- Hero: Romans 12:2 (KJV) is the headline verse; a line beneath reads "Supported by 3 John 1:2" (with the verse text on larger screens, reference only on phones to keep both buttons above the fold). About page: Romans 12:2 labelled "the founding scripture", 3 John 1:2 beneath it labelled "the scripture that supports it". Both are left untranslated like other Scripture. Romans 12:2 text is the KJV as already used in the Codex and carousels (still from recall, unverified).

## Round: habit and return-visit features
On every reading of The Word (all on this device, nothing sent anywhere):
- **Listen**: reads the day aloud with the device's own voice (browser speech; voice quality varies by phone; hidden if unsupported). Not a recorded human voice.
- **Picture to share**: makes a 1080x1350 image of the day's title, verse and reference to share or save.
- **Daily reminder**: downloads a calendar file that repeats every day at the chosen time until 31 Dec 2029 (starts 1 Jan 2027 or tomorrow). This is a calendar reminder, not a push notification.
- **One line for today**: a private journal line per day (`sr-journal`, 280 characters), with "Download my lines".
- **If this spoke to you**: links to the related subjects, the Journey, the Edifying Room and Insights.
- **Milestones** at 7, 30, 100, 365 and 1,096 sealed days, and "N of the last 7 days" on seal and on the home clock.
- **Add to home screen**: browser install prompt where supported, plain instructions on iPhone/iPad; also on the home clock. (The site was already installable: manifest + service worker.)
Not built, and why: real push notifications (need a push service and keys), recorded audio (needs recording or a paid voice service), a testimony wall (needs consent and your moderation; no invented testimonies), live Q&A and a steady publishing rhythm (these are yours to run). Service worker cache v23.

## Round: The Human Continuum added
- New page `human-continuum.html`, hosted the same way as Y.O.U. and the Codex (your landing page, images pulled out of the file into `assets/books/`, brand link home, site footer links, canonical, sitemap). Buy link https://payhip.com/b/5EG2X, $6 (regular $9).
- Added to: the Books menu (first, as the newest), the home page books strip (now three books), the Books page (full section with 5 parts / 20 chapters / 60 questions), the bibliography, search, the "Open today" list. New checks in `e2e-discovery` and `e2e-header`.
- **Corrected from the manuscript (.docx):** the landing page quoted the Prologue "exactly as written", but the wording differs from the final manuscript. All four sample passages, the "Why this book exists" lines, the five "Lines worth underlining" and the epilogue quote now use the manuscript's wording. The epilogue quote is now "No single achievement, experience, discovery or stage of development exhausts human existence." Also: the page said six appendices and listed "research references"; the manuscript has five appendices (A to E) and no references appendix, so it now says five.
- **Open question, not changed:** the book's Appendix C lists seven pillars of Soul and Reason (Philosophy, Psychology, Spirituality, Ethics, Leadership, Culture, Education); the site shows six subjects (Philosophy of life, Human psychology, Metaphysics, Spirituality, Morality, Biblical integration), and the daily-scripture project dropped Education. The book's author bio also lists "philosophy, psychology, spirituality, morality, metaphysics and the Bible". These need one agreed list.
- Service worker cache v24. To stay under the 30 MB zip limit the zip leaves out the Human Continuum, Legal, Space, Subjects, Institution and Scriptures previews; `python3 scripts/make-previews.py` regenerates them.
- Author pull-quote on the book page now uses the Preface wording: "I ask you to test every claim, to disagree wherever you have a good reason, and to let the inquiry reach into your own life."

## Round: The Human Continuum as an idea on the Philosophy page
- **Where:** `subjects.html` (the Philosophy page), a new editorial section `#human-continuum` between the six-subject cards and the reading library. A "The Human Continuum" link was added to that page's in-page strip only. No new top-level navigation item; no seventh pillar (the six existing subjects are shown, each linking to its own page).
- **Content:** title, subtitle ("Human development is interconnected. Becoming is ongoing.") and the central proposition exactly as you gave them. **The "approved editorial copy from the project brief" was not in the files I was sent**, so the body copy is taken word for word from the manuscript (the two meanings of the continuum, the plain-words statement, the "claim about connection" paragraph, the four movements, the educational question, and the eight foundational principles from Appendix A). Four short connecting sentences are mine (the lede above the six subjects, and one each introducing The Becoming and The Academy); please check them. When you send the approved copy, it replaces the `HC_*` constants at the top of the section in `tools/build_site.py`; layout and styles stay.
- **Becoming and Academy** are described as informed by the Continuum and not replaced by it; links go to `read-the-becoming.html` and `institution.html#academy`.
- **Technical note:** the site is a static generator (HTML, CSS, small scripts on Vercel), not Next.js; I kept that architecture and reused its section, heading and colour conventions. No new dependencies, no images, no animation beyond the site's existing reveal. 
- **Checks:** new `test/e2e-continuum.js` (17 checks: exact title/subtitle/proposition, one h1, no skipped heading levels, 16px+ body text, no sideways scroll at 390px and 1280px, every link resolves, no new nav item, no page errors). Existing suites still pass. Service worker cache v25.
- **Seven pillars (2026-12-08):** at your request the Human Continuum section now shows the book's seven pillars of Soul and Reason, with the book's own central question for each: Philosophy, Psychology, Spirituality, Ethics, Leadership, Culture, Education (Appendix C). These are plain text; the six reading subjects (Philosophy of Life, Human Psychology, Morality and Ethics, Metaphysics, Spirituality, Biblical Integration) still file the library and The Word, and still appear in the cards above the section. **Not changed:** the About page "pillars" block and the Word's daily pillar tags still use the six. Say the word if you want those moved to the seven (it touches About, the hero chips, every day's tags, and the reading library filters). Service worker cache v26.

## Round: launch readiness audit (2026-12-08)
Checked across all 75 pages, at phone and laptop width (148 page loads): no script errors, no failed requests, no broken links or in-page anchors, no sideways scrolling, one h1 per page, every image has alt text, every form field has a label, pages declare a language, and the only outside hosts are your own domain and Google Fonts (allowed by the site's security policy). Security headers, noindex on the counsellor desk and 404, robots.txt and the sitemap (72 pages; includes the Journey and the Human Continuum) are in place.
Fixed: 32 search titles and descriptions that were too long for Google (The Word month pages, the home of The Word, and the Human Continuum page); an unlabelled feedback box on the Clarity Desk; and a real gap in `docs/launch-checklist.md`, which did not list any of the Edifying Room, live chat, counsellor desk or testimony settings. New section 2b lists each one, and 2c is a launch-day checklist. Service worker cache v27.
Cannot be checked from here: the real Resend, Upstash and Anthropic services, your domain, and real phones. The checklist covers those.

## Final polish: logo intro, colour alignment
- The video intro (reveal.mp4 + poster, ~1.5 MB) is removed. The home page now opens with a ~1.9 s logo intro: the official emblem and the typeset "Soul and Reason" wordmark on brand navy. No media requests, no sound/skip controls, no scroll lock beyond the intro itself.
- It shows once per session, on the home page only. Click, tap or any key dismisses it. It is skipped for reduced motion, deep links (#hash) and ?nointro.
- Colour pass: near-duplicate hex/rgb values across CSS, JS canvas and inline styles mapped to the brand tokens (navy, crimson, gold, ivory, sage). Deliberately darker golds on light backgrounds were left for contrast.
- Service worker cache bumped to v28. test/e2e-intro.js rewritten for the logo intro. All suites pass (99 unit, 13 e2e suites).

## Selar store links
- Added Selar alongside Payhip (Payhip unchanged): store https://selar.com/m/okechukwu-valentine1; Codex https://selar.com/wj7676m793; Y.O.U. https://selar.com/7176e63066; The Human Continuum https://selar.com/13l72q622c.
- Books page store band now offers "Visit the Payhip store" and "Visit the Selar store"; Books menu, mobile Quick doors, footer and home "more" line list the Selar store.
- Each book gets an "or on Selar" link beside its Buy button (home cards, Books page, Y.O.U. section) and a "Prefer Selar?" / "or buy on Selar" line on the three hosted landing pages. FAQ and legal wording now name both providers. Service worker cache v29.
- Each book card/section also has a 'Visit the landing page' link (codex.html, you.html, human-continuum.html) beside 'or on Selar'.
- Y.O.U. landing (youlandingpage.vercel.app) reviewed: already matches the hosted you.html (chapters, 43 questions, 11 exercises, sample, FAQ, socials). Added its 'Visit our stores' section (Payhip + Selar + link to books.html) to all three hosted landing pages.
- The Word of today picture blend: one colour grade (navy colour layer + desaturation) so the art sits in the brand palette, soft vignette and gold glow instead of a hard frame, rays confined to the top, reference line in gold, mobile quote mark removed from the title. Service worker v30.
- Removed the 'Visit the landing page' links from the books (Selar links stay).
- Founder's letter (About) rewritten around the origin: a question born of imbalance, a quest for balance, the totality of the human being, six pillars consolidated into one answer, thorough research and discovery, and it continues. Home line and the Idea lede on Philosophy aligned to it. Letter now stacks on tablet/phone (it was squeezed into a narrow column). SW v31.

## The Word of today: 13 new pictures matched to the scripture
- Replaced the earlier 10 pictures with the 13 supplied ones (seed and roots, open door, lantern path, scales, dove over the sea, fire, light from a book, golden tree of knowledge, hand of God, brain, haloed figure, tree of life, climbers helping each other). Same brand colour grade, arch and soft edges as before; per-picture focal points set.
- Each of the 1,096 days now has its own picture, chosen by what the day is about (title, scripture text and pillars), not by day number. The map is tools/src/art-map.json (day -> picture 0-12); no picture repeats on consecutive days, and each is used 6-12% of days. To change a day, edit its number in that file and rebuild. Service worker v32.

## New carousel: The Crowd Is Not Always Right
- Added the 10-slide carousel as the newest one on Insights (daily.html), with its own reading page (read-the-crowd-is-not-always-right.html), the last part of the "Wisdom and clear thinking" series (so it leads on to "Purpose and calling"), and listed under Morality and Ethics and Philosophy of Life. The home "New on the site" notice now points to it.
- Slides are 1080x1350 JPEGs with alt text and a full text version. The slideshow video was removed on request; the carousel is slides only (the code path for an optional video remains but is unused).
- Slide 7 quotes Romans 12:2 in the wording on the slide (NIV style), not KJV; the Word and the rest of the site use KJV. Decide whether to re-cut the slide.
- Tests updated for 15 carousels / 174 slides, and the home books strip (three books). SW v33.

## Cognitive Biases carousel (2026-12-10)
- 10 slides (2160px sources downscaled to 1080 JPG) at `public/assets/carousel/cognitive-biases/`; newest tab, reading page `read-cognitive-biases.html`.
- Placed in the Wisdom series right after Confirmation Bias; subjects: Human Psychology and Biblical Integration. "New on the site" bar updated.
- FLAG: slide 9 quotes Proverbs 12:15 in NIV wording ("The way of fools seems right to them, but the wise listen to advice."). The KJV reads "The way of a fool is right in his own eyes: but he that hearkeneth unto counsel is wise." Confirm the preferred translation.
- Tests updated: 16 carousels / 184 slides. Service worker v35.

## About the Author rewrite (2026-12-11)
- About page founder section replaced with the supplied "About the Author" write-up (eyebrow, h2 "Okechukwu Valentine.", role line, two chips, four paragraphs) and a six-item "Areas of enquiry" list replacing "At a Glance". The old history paragraph (Computer Science, FLASK, Mind Declutter, 2026 relaunch) was removed as part of the replacement; say if you want it kept elsewhere. "Today" and "Founder & Visionary" blocks kept.
- (2026-12-11, later) Author section superseded by the longer supplied version: role line "Author | Writer | Independent Intellectual Contributor", Nigerian-writer lede, six paragraphs; chips removed; areas list kept.
- (2026-12-11) Netlify support added: netlify.toml, netlify/functions (adapter around api/*.js, streaming kept, daily scheduled send), NETLIFY-SETUP.md; clientIp reads x-nf-client-connection-ip. Not deployed or tested on real Netlify; adapter tested locally.

## The Nature of Reality carousel (2026-12-11)
- 9 slides (mind and matter, the mind-body problem; Descartes, physicalism, Spinoza, property dualism, idealism; 1 Thessalonians 5:23 KJV) at `public/assets/carousel/the-nature-of-reality/`; newest tab, reading page `read-the-nature-of-reality.html`.
- First piece in the Metaphysics subject (it previously said "In preparation"); also in Philosophy of Life, Human Psychology and Biblical Integration. Wisdom series, placed first. "New on the site" bar updated.
- 1 Thessalonians 5:23 as quoted matches the KJV. Tests updated (17 carousels / 193 slides, Metaphysics now lists one piece). Service worker v38.

## Time carousel (2026-12-11)
- 9 slides at `public/assets/carousel/time-and-reality/` (tab "Time"); newest tab; reading page `read-time-and-reality.html`. Wisdom series, first; subjects Metaphysics, Philosophy of Life, Biblical Integration. "New on the site" bar updated.
- Scripture on slide 7 (Ecclesiastes 3:1 and Psalm 90:4, KJV) matches the KJV wording.
- Tests: 18 carousels / 202 slides; Metaphysics now lists two pieces. Service worker v39.

## Infinity carousel (2026-12-11)
- 9 slides at `public/assets/carousel/infinity/` (tab "Infinity"); newest; reading page `read-infinity.html`. Wisdom series, first; subjects Metaphysics (now three pieces), Philosophy of Life, Biblical Integration. "New on the site" bar updated.
- Slide 7 scripture (Psalm 147:5, Isaiah 40:28, KJV) matches the KJV wording.
- Tests: 19 carousels / 211 slides. Service worker v40.

## Consciousness carousel (2026-12-11)
- 9 slides at `public/assets/carousel/consciousness/` (tab "Consciousness"); newest; reading page `read-consciousness.html`. Wisdom series, first; subjects Metaphysics (four pieces), Philosophy of Life, Human Psychology, Biblical Integration. Slide 7 scripture (1 Corinthians 2:11, Proverbs 20:27, KJV) matches the KJV wording. Tests: 20 carousels / 220 slides. Service worker v41.
- Zip size: to stay under the limit, the zip no longer carries duplicate copies: `tools/src/the-word.json` (the build now falls back to `lib/the-word.json`), `tools/src/scripture-img/` (identical files live in `public/assets/scripture/`) and the unused older `tools/src/monolith.html` (the build uses `monolith.ext.html`). A rebuild without them was checked and produced identical output.

## Reality carousel (2026-12-11)
- 9 slides, id `reality`, reading page `read-reality.html`; first in "Wisdom and clear thinking" (series.json).
- Subjects: Metaphysics (now 5), Philosophy of Life, Human Psychology, Biblical Integration (15).
- 1 Samuel 16:7 (KJV excerpt) on slide 7. Service worker v42. Tests: unit 99, site 78, discovery 27, brief 14.

## Typographic identity and colour clarity (2026-12-12)
- New final stylesheet layer `tools/src/typography.css`, appended last to `assets/site.css`. Tokens: --font-display (Cormorant Garamond), --font-body (Manrope), --font-mono (JetBrains Mono), --color-white, plus text-colour roles. Legacy --serif/--quote/--display/--body/--mono now resolve to these.
- Google Fonts link replaced (build_site.py and monolith.ext.html) with one request: Cormorant 500/600/700 (+500 italic), Manrope 400-800, JetBrains Mono 400/500. Source Serif 4, Inter and EB Garamond are no longer requested by the site pages.
- Nav, buttons, forms, chips, footer links now Manrope in natural case; mono kept for eyebrows, dates, counts, references.
- Pure white on dark headings; ivory-section headings use the existing obsidian token; Selar links on light book sections darkened (was 1.3:1). Focus ring 3px gold (navy on light).
- Not changed: landing pages for the books (own design), canvas text in stage3d.js, logo.
- Limits: fonts could not be downloaded in the build sandbox, so rendering was checked with fallback fonts only.

## Author/founder photo (2026-12-12)
- New portrait replaces founder-photo.jpg, letter-portrait.jpg, team/okechukwu-valentine.jpg, the team cut-out webp (now an opaque crop, no background removal available offline) and the three book landing portraits (codex, continuum, you). Service worker v44.

## Space carousel (2026-12-12)
- 9 slides, id `space`, read-space.html; first in Wisdom; Metaphysics (6), Philosophy of Life, Biblical Integration (16). 1 Kings 8:27 and Jeremiah 23:24 (KJV) checked against the KJV. Service worker v45.

## Heavier Cormorant (2026-12-12)
- Quotations, scripture and small display text now weight 600; h3 and brand name 700; italic 600 added to the font request. Service worker v46.

## Footer sign-up now includes The Word (2026-12-12)
- Footer form lists: carousel, letter, word; copy and success/mailto messages updated; button in Manrope, placeholder contrast and clipping fixed. Tests updated. Service worker v47.

## Member accounts, phase one (2026-12-12)
- Magic-link sign-in (no passwords). `lib/members.js`, `api/member.js`, `netlify/functions/member.mjs`; adapter now passes several Set-Cookie headers. Needs Upstash + Resend + SESSION_SECRET (documented in NETLIFY-SETUP.md); without them the form says accounts are not switched on.
- Tokens: random, only the hash stored, 15 min, single use. Session: signed HttpOnly cookie, 30 days, refreshed past half-way; "sign out everywhere" bumps a version number.
- Synced per key, last write wins, deletions kept as markers: My Space (viewed positions, saved slides, reflections) and The Word (place, days read, lines written). `tools/src/member.js` loads on every page and does nothing unless signed in.
- My Space page is the member dashboard: account panel (sign in / sync / export / sign out / sign out everywhere / delete / email me The Word), new The Word card; notice, legal text, roadmap copy and cookie wording updated to match.
- Home "continue" slot refreshes after a sync. Footer and test fixtures updated.
- Tests: unit 112; new e2e-member.js (20, real handler in a real browser, two devices) ; space 27, site 78, discovery 27, brief 14, header 45, today 24.
- Not done (phase two): counsellor accounts and role-based dashboards.
- Lesson: never run the e2e suites in parallel or kill one mid-run; e2e-today rewrites tools/src/events.json and restores it at the end.


## Counsellor accounts, phase two
- `COUNSELLORS` env allow-list; emailed one-time desk links (`next:'desk'`), separate `sr_desk` cookie (12 h, SameSite=Strict, domain-separated HMAC, revocable, re-checked against the list each request).
- `lib/live-chat.js`: cookie identity accepted beside legacy operator secrets; `resume_get`/`resume_set` reopen the chat a counsellor had open (only if still active and theirs); resume never sets on-duty.
- `tools/src/chat-desk.js`: email sign-in, sign out / everywhere, welcome-back note.
- Tests: members (+6), live-chat (+2), `test/e2e-desk-accounts.js` (13). Nothing live-tested against real Upstash/Resend.

## Animated intro
- Home intro is now the supplied animated logo (SVG parts + CardoLogo fonts as assets/fonts/*.woff). Source in tools/src/intro/. Plays once per session, ~5 s, Skip button, click/key/touch dismisses; skipped for reduced motion, hash links, ?nointro. CSP font-src now allows self. No video file.

## Mark film and readability pass
- About "Where the mind meets the soul" now carries the supplied logo film as a portrait 4:5 (assets/video/logo-reveal-portrait.mp4, 720x900, ~170 KB, muted, plays once in view, Play/Replay; no autoplay for reduced motion or data saver). Landscape version not shipped.
- Regression fixed: Day pages titles were white on cream (typography.css list); now dark ink. Calendar numbers/locked days, Journey day ranges, join small print and strike prices brightened.

## Swap: intro video and About animation
- Home intro is now the supplied logo VIDEO (landscape 1024x576 ~135 KB, portrait 720x900 ~170 KB for phones; muted, Skip, ends by itself ~10 s, abandons after 3 s if it has not started, off for reduced motion / data saver / 2g / deep links). About page now plays the animated SVG mark in a portrait 4:5 frame with Replay. Both builds kept intact: tools/src/intro/{stage.svg,intro.css.html,intro.js.html} (SVG) and video.*.html (video).

## UX audit (5 viewports x all pages)
- No horizontal scroll, broken images, script errors or 404s found. Fixed: phone-menu tagline size, 44px touch targets for menu items and subscribe options, footer credit floor 11px.

## Final touches
- Legal analytics wording made host-neutral (Netlify); Get the carousel card now names The Word. Still open for the owner: Proverbs 12:15 NIV-vs-KJV on Cognitive Biases slide 9; Resend/Upstash/Anthropic keys.

- Cognitive Biases slide 9 now shows Proverbs 12:15 in KJV (image redrawn; alt text updated). Service worker bypasses video/range requests (Safari needs real 206 answers).

- Intro video faster: 7.2 s cut (was 10.6), 75 KB each (was 135/170), early preload of the right cut, instant branded wordmark while it loads, skipped on 3g/2g/slow links (downlink<1.3) so slow phones just get the site; cached 7 days. Measured on throttled slow-4G with gzip: first moving frame ~2.0 s (was 4+ s); desktop 0.8 s.

- Payhip store address changed to https://payhip.com/okechukwuvalentine everywhere (81 pages, sources, tests).

- Intro no longer skipped on "slow" connections (unreliable browser estimate hid it for real users); waits up to 7 s to start, shows the wordmark meanwhile; yoursite/?intro replays it. Still once per browser tab session by design.

## Six pillars everywhere; Edifying Room address
- Edifying Room anchor is now support.html#edifying-room (old #tearing-room still redirects client-side); /tearing-room.html -> /edifying-room.html redirects kept.
- Site-wide the pillars are the six subjects. About "Philosophy" section and nav label now "The six pillars" (links to the six subject pages); Human Continuum section shows the six with the subjects own questions. Human Continuum body copy (meanings, caveat, four movements) re-taken verbatim from the uploaded manuscript; title, subtitle and proposition kept as you gave them. Manuscript Appendix C still lists seven pillars: corrected copy supplied as The_Human_Continuum_six-pillars.docx.

## Accounts 2.0 (December 2026)
- One identity per person: `lib/accounts.js` (served by `api/member.js`). Username + email + scrypt password; email confirmation; roles member, counsellor, admin (stored role, raised by `COUNSELLORS` / `OWNER_EMAILS` for confirmed emails). The audit is in `docs/accounts-2-audit.md`.
- Sessions: random token in an HttpOnly, SameSite=Lax, Secure cookie `sr_sid` (60 days, sliding), stored server-side as a hash in `sr:s:*`; rotated daily with a 10-minute grace so a lost reply never signs anyone out. Logout, password change/reset, suspension and admin revocation end sessions on the server.
- Pages: `account.html` (sign in, create account, forgot/reset, email links, settings, devices, care-team application, delete with password); header "Sign in" / first-name link; My Space shows linked Edifying Room requests; the counsellor desk signs in with the account and lists assigned requests; the admin signs in with an admin account (the key is a fallback) and has Accounts and Audit log tabs.
- Removed: the email-link-only member sign-in and the separate desk cookie (`SESSION_SECRET` no longer used). Old `sr:m:*` My Space data is adopted on first sign-in.
- Tests: `test/accounts.test.js` (34), full unit suite 161/161; `test/e2e-accounts.js` (67, real handlers in a real browser with a mock Upstash and captured email; replaces e2e-member.js and e2e-desk-accounts.js). Not yet run against the real Upstash or Resend.

