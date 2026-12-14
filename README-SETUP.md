# Soul and Reason — site and Clarity Desk setup

This folder is a ready-to-deploy Vercel project. The website is in `public/`; the AI runs in `api/` on the server, so your AI key never reaches a visitor's browser.

**Hosting on Netlify? Read `NETLIFY-SETUP.md` first.** `netlify/` and `netlify.toml` are the Netlify version of the server side; the Vercel steps below apply only if you deploy there.

## The site is now seven pages

`public/` holds `index.html` (home), `support.html` (Edifying Room, Clarity Desk, talk to a person), `books.html`, `institution.html`, `about.html`, `join.html` and `legal.html`, plus `assets/` (shared CSS, JS and images). The old single file `soul-and-reason_whole.html` redirects to the home page.

**Editing content:** the pages are generated. Edit `tools/src/` (the content pieces live in `tools/build_site.py`, styles in `tools/src/new.css` and `site.base.css`), then run `python3 tools/build_site.py`. You can also edit the HTML in `public/` directly, but a rebuild will overwrite it.

**Before launch, replace these placeholders:**
- Real domain: set `SITE_URL=https://yourdomain python3 tools/build_site.py` (it feeds canonical, og:url, og:image and the sitemap), and edit `public/sitemap.xml` and `robots.txt` if you build by hand. They currently use `https://www.soulandreason.com`.
- Social image: `public/assets/img/og-banner.jpg` is a simple generated 1200x630 banner. Swap in your own design with the same name.
- Analytics: pages include Vercel Web Analytics (cookieless, no consent banner needed for it). It only counts once you turn it on in Vercel: Project, Analytics, Enable. Until then the script does nothing.
- Content only you can supply: team names and bios, testimonials or reviews, real journal essays (the Journal was removed because its three articles were placeholders), and partner account details (the "being finalized" note on the Join page stays until you drop them).

## Deploy (about 10 minutes)

1. Create an Anthropic API key at console.anthropic.com. Set a monthly spend limit there too.
2. Put this folder in a Git repo and import it into Vercel (or run `vercel` from this folder). Vercel reads `vercel.json` and serves `public/`.
3. In Vercel > Project > Settings > Environment Variables, add:
   - `ANTHROPIC_API_KEY` (required)
   - `CLARITY_HASH_SALT` (any long random string)
   - Optional but recommended: add an Upstash Redis store from the Vercel Marketplace. It sets `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (or the `KV_REST_API_*` equivalents). That makes the daily limits and feedback list durable.
4. Redeploy. Open the site, scroll to the Clarity Desk, accept the notice and send a message.

Until the key is set, the Desk shows a friendly "not switched on yet" panel and points visitors to the Edifying Room. The same happens on a static-only host with no `api/` folder.

## What protects visitors and your budget

| Layer | What it does |
|---|---|
| Server-side key | Only the server reads `ANTHROPIC_API_KEY`. |
| Crisis pre-check | Messages about suicide, self-harm, abuse or harming others get a fixed, caring reply with emergency resources. The AI is not called and no quota is used. Pattern list is in `lib/clarity-core.js` (`CRISIS_PATTERNS`). It is English keyword matching, so it can miss phrasing. The system prompt also tells the model to stop planning and urge help. |
| Limits | Per visitor: 6 messages/minute and 20/day. Whole site: 1500/day. Change with `CLARITY_BURST_LIMIT`, `CLARITY_DAILY_LIMIT`, `CLARITY_GLOBAL_DAILY_LIMIT`. Without Upstash, counters live in warm function memory, so treat them as best-effort. |
| Fair usage | If the AI provider fails or returns unusable output, the visitor's message is refunded from their daily quota. |
| Input rules | Max 1,200 characters per message, 25 turns, consent required, same-origin only plus a custom header. |
| Output rules | The model must answer through two fixed tools; its output is validated, clipped and shown as plain text only. |
| Privacy | The conversation is held only in the visitor's page. Server logs record outcome, topic, turn count and timing, never message text or IP addresses. Feedback stores a rating, topic and optional note only. |

## Live features visitors get

- Replies stream in word by word, with a **Stop** button (it cancels the AI call and puts the person's text back in the box).
- Live character counter, Enter to send (desktop), live "messages left today" that refreshes when they return to the tab.
- **Quick exit** (button, or Esc three times) wipes the conversation and leaves for google.com. Change `QUICK_EXIT_URL` in the Clarity Desk script if you prefer another page.
- An unattended conversation warns at 13 minutes and clears itself at 15, so a plan or story is not left on a shared screen.
- An offline banner appears if the connection drops; typed text is never lost on a failed send.

Streaming needs Node 18+ on Vercel (the default). If a browser cannot stream, the Desk falls back to a normal request.

## Carousel and newsletter sign-up

The "Get the latest carousel in your inbox" section posts to `/api/subscribe`. Visitors tick **New carousels** (pre-ticked) and/or **The monthly letter**.

- **It needs the Upstash Redis store** (step 3 above). Without it the API answers "not switched on" and the page falls back to opening the visitor's email app with a pre-filled sign-up message, so no sign-up is lost. The same fallback runs on a static host.
- Subscribers are stored in one Redis hash named `sr:subs`: field = email (lower-case), value = `{"lists":["carousel","letter"],"t":"first signup","u":"last update"}`. Re-signing up merges lists and never creates a duplicate row.
- **To get your list:** Upstash console > your database > Data Browser > `sr:subs`, or run `HGETALL sr:subs` in its CLI. Copy the emails into your mailing tool.
- Protections: hidden honeypot field for bots, 5 sign-ups per minute / 20 per day per visitor, same-origin only, email addresses are never written to logs.
- **This stores the list; it does not send emails.** Sending each new carousel (and the letter) is still done by you or by a mailing service you connect later (for example Buttondown, MailerLite or Resend). Keep to the promise on the page: visitors are told each new carousel is sent to them, and that replying "unsubscribe" removes them. Remove anyone who asks.
- The consent line and Privacy Policy wording were updated to match. Have them reviewed for NDPR/GDPR (for the UK/EU, a confirmation email before adding someone is the safer practice).

## Reading feedback

With Upstash connected, feedback is kept in the Redis list `cd:feedback` (newest first, last 1,000). Without it, each feedback item is written to Vercel's function logs as a `clarity_feedback` line.

## Things to know

- Anthropic processes what visitors type; the privacy notice on the site says so. Review Anthropic's current data-retention terms for your account before launch and adjust the wording if needed.
- The site's privacy and terms text was extended for the Desk. It is not legal advice; have it reviewed for your audience (NDPR in Nigeria, GDPR in the UK/EU).
- The default model is `claude-sonnet-5-5`; change it with `CLARITY_MODEL`.
- The service worker is now network-first for pages and never touches `/api/`, so installed app users get updates. Rename of cache to `v2` forces a refresh.
- `vercel.json` now sends a Content-Security-Policy: the page may only talk to itself and Google Fonts. If you later add analytics, a chat widget or an embed, add its domain there or the browser will block it.
- Canonical and social-preview tags in the page point to `www.soulandreason.com` and an `og-banner.jpg` that is not in this folder. Update them to your real domain and upload the image before sharing links widely.
- Tests: `npm test` (37 unit tests), `node test/e2e.js` (65 browser checks) and `node test/e2e-signup.js` (23 sign-up checks), `node test/e2e-site.js` (47 site-structure checks); the browser tests need Playwright. They run against a mock AI server. The live API has not been called.
