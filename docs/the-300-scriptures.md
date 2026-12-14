# The 300 scriptures: how they are on the site, and what you must check

**Where they appear**
- `scriptures.html` ("The 300 Scriptures"): ten themes, 300 cards, each with the number, reference, your theme line and the passage quoted in full. Search box filters by word, reference or theme. Linked from the footer, the home "Thought for today" card, the site search, the sitemap and the offline cache.
- Daily thought: passages with text join the daily pool (365 total, a full year with no repeat); long ones show an excerpt with a "Read more" button. The 300 list page is hidden: no links, not in search or sitemap, noindex. Duplicates of verses already in the pool are skipped.

**IMPORTANT: verify the wording before launch**
The file you uploaded had references and theme lines only. I wrote the KJV text out myself. I could not check it against a printed or online KJV from my workspace. I am confident of most of it, but a long passage can carry a slipped word. Please compare against your own KJV, starting with the long passages (e.g. 110, 121, 136, 140, 155, 161, 204, 225, 255, 268, 291, 299).
Verse numbers are omitted so each passage reads as one piece; the KJV spelling and capitalisation (LORD, Spirit) are kept.

**Twelve passages are link-only** (long, and I would not risk misquoting them): 122 Leviticus 19:11–18, 181 Exodus 23:1–9, 185 Deuteronomy 24:14–22, 186 1 Samuel 12:3–5, 188 2 Chronicles 19:5–7, 189 Job 29:12–17, 210 James 2:1–9, 218 1 Kings 3:5–14, 228 Isaiah 49:5–6, 230 Jeremiah 29:4–14, 233 Matthew 25:14–30, 295 2 Corinthians 4:7–18.
Each shows a "Read this passage in full" link to the KJV text. To quote one in full: add a line `N|text` to `tools/src/kjv-text.txt` (N = its number) and run `python3 scripts/make-scriptures.py tools/src/the-300-list.txt tools/src/kjv-text.txt`, then rebuild. Any line you correct in `kjv-text.txt` is fixed the same way.

## Scripture frame and pictures
The home "Thought for today" is a framed card with one of ten photographs (`tools/src/scripture-img/art0..9.jpg`, one per theme of The 300 in the order: God and Existence, The Human Mind, Truth and Knowledge, The Soul and Identity, Character and Virtue, Love and Humanity, Justice and Society, Purpose and Stewardship, Faith and Spiritual Formation, Growth and Transformation) and a Share button. To swap a photo, replace its file and rebuild. Confirm you hold the rights to each photograph before launch.
