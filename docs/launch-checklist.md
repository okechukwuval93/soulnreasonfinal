# Soul and Reason: switch-on checklist (Clarity Desk, Daily Word)

Nothing here has been run against the real services yet. Every test so far used stand-in servers, so do the final test step below with your own email address.

## 1. Deploy
- [ ] Put this folder in a Git repository and import it into Vercel (it reads `vercel.json` and serves `public/`; the `api/` folder becomes the server functions).
- [ ] Set your real domain, then rebuild: `SITE_URL=https://yourdomain python3 tools/build_site.py`.

## 2. Keys to add (Vercel > Project > Settings > Environment Variables)

| Feature | Variable | What to put | Needed? |
|---|---|---|---|
| Clarity Desk | `ANTHROPIC_API_KEY` | key from console.anthropic.com (set a monthly spend limit there too) | Required |
| Clarity Desk | `CLARITY_HASH_SALT` | any long random string | Recommended |
| Limits, sign-ups, feedback | Upstash Redis store | add from the Vercel Marketplace; it sets `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for you | Required for stored sign-ups; recommended for reliable limits |
| Daily Word email | `RESEND_API_KEY` | from resend.com | Required |
| Daily Word email | `MAIL_FROM` | `The Word <word@yourdomain.com>`; the domain must be verified in Resend | Required |
| Daily Word email | `UNSUBSCRIBE_SECRET` | 24+ random characters; signs the unsubscribe links | Required |
| Daily Word email | `CRON_SECRET` | any long random string; Vercel sends it to the daily job | Required |
| Daily Word email | `SITE_URL` | `https://yourdomain` (used in email links) | Required |
| Daily Word email | `MAIL_ADDRESS` | postal address for the email footer | Optional |
| Accounts | `RESEND_API_KEY`, `MAIL_FROM` | the same two as above; account emails come from `MAIL_FROM` (use `Soul and Reason <hello@soulandreason.org>`) | Required for accounts |
| Accounts | `OWNER_EMAILS` | your own email (comma-separated for more than one); that account becomes an administrator once confirmed | Required for the admin |
| Accounts | `COUNSELLORS` | optional `Name:email, Name:email`; or approve counsellors in the admin | Optional |

Make a random string with: `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`


## 2b. The Edifying Room, live chat, counsellor desk and testimonies (all OFF until you switch them on)
These are separate from the keys above and stay closed until every item for them is set. That is deliberate: do not open them until your counsellors are trained, consent forms are signed, emergency numbers are confirmed and your safeguarding protocol is approved.

| What | Variable | What to put |
|---|---|---|
| Private requests (the Edifying Room form) | `TEARING_ROOM_KEY` | 64 hex characters; encrypts requests. Needs Upstash. |
| | `TEARING_ROOM_OPEN` | `1` only when a trained person is ready to read requests |
| | `TEARING_ROOM_RETENTION_DAYS` | optional: days before auto-delete, 1 to 365. Leave it out to keep requests until you delete them |
| | `TEARING_ROOM_NOTIFY_WEBHOOK` | optional private https URL; receives only "new request TR-xxxx", never content |
| Live text chat | `CHAT_OPEN` | `1` only when counsellors are ready to staff the desk |
| | `CHAT_OPERATORS` | `Ada:<24+ random chars>,Ben:<24+ random chars>`: first name, then that person's own access code |
| | `CHAT_RESPONSE_TARGET_MIN`, `CHAT_RETENTION_HOURS` | reminder target (default 5) and auto-delete (default 24) |
| Testimonies | `TESTIMONY_OPEN` | `1` to accept submissions for your review; nothing publishes automatically |
| Admin page | `ADMIN_KEY` | optional break-glass key, 32+ random characters. Administrators normally sign in with their own account (see `OWNER_EMAILS`); the key is a fallback. Needs Upstash, and `TEARING_ROOM_KEY` to read requests and testimonies. |

- The counsellor desk is at `/counsellor-desk.html`: it is marked noindex, and each counsellor signs in with their own account (approved by an administrator, or listed in `COUNSELLORS`). The older access codes still work as a fallback.
- Test with two devices: send a request and a chat as a visitor from one, answer from the desk on the other, then confirm both are deleted after the retention period you set.
- Until these are set the site shows closed or "not switched on yet" states and stores nothing.

## 2c. Launch-day readiness (all checked in the build; confirm on the live site)
- [ ] Open every main page on your phone and on a laptop: Home, The Word, Journey, Philosophy, Books (three), each book page, Edifying Room, Support, About.
- [ ] Home clock: before 1 Jan 2027 it counts days to go and offers the Day 1 preview.
- [ ] Share the home page link in WhatsApp and check the preview card looks right (the preview image is `assets/img/og-banner.jpg`; replace it if you want another).
- [ ] Submit `https://yourdomain/sitemap.xml` in Google Search Console.
- [ ] Buy links go to Payhip: Y.O.U. (b/LA3g1), Codex (b/9L1zs), Human Continuum (b/5EG2X).
- [ ] The Bible text: the KJV passages were written from recall and still need your check (or attach a KJV file and I will verify).

## 2d. Support the Movement: crypto donations and sponsorships (added December 2026)
The page is `/support-the-movement` (linked from the About menu, the phone menu, the footer and Join). It shows Soul and Reason's wallet addresses (changed on 22 December 2026; Bitcoin, Ethereum and BNB Smart Chain, Solana), checks every submitted transaction on the public blockchain, and counts nothing until the blockchain confirms it. It never holds keys and never moves money.

- **Works with no new keys.** It uses free public services: mempool.space (Bitcoin), PublicNode (Ethereum and BNB Smart Chain), the Solana public RPC, and CoinGecko for US$ estimates. Upstash is the store, as for the rest of the site.
- **Emails** (payment details, submitted, confirmed, failed, sponsorship replies, owner alerts) need `RESEND_API_KEY`, `MAIL_FROM` and `OWNER_EMAILS`, the same as accounts. Without them the page still works and says nothing about emails.
- **Daily re-check** of payments still waiting uses `CRON_SECRET` (already in the list above) at 04:30 UTC.
- **Optional, recommended before real volume:** keyed providers, because the free public ones are rate-limited.

| Variable | What it is | Default |
|---|---|---|
| `BTC_API_URL` | An Esplora-style Bitcoin API | `https://mempool.space/api` |
| `ETH_RPC_URL` | An Ethereum mainnet JSON-RPC URL (for example from Alchemy or Infura) | PublicNode |
| `BSC_RPC_URL` | A BNB Smart Chain mainnet JSON-RPC URL | PublicNode |
| `SOL_RPC_URL` | A Solana mainnet RPC URL (for example from Helius) | the Solana Foundation public RPC |
| `BTC_CONFIRMATIONS` | Bitcoin confirmations before a gift counts | 3 |
| `TREASURY_TOLERANCE_BP` | Allowed difference before a payment is under- or overpaid, in hundredths of a percent | 100 (1%) |
| `TREASURY_PRICES` | `off` to stop US$ estimates | on |
| `PRICE_API_URL` | Another CoinGecko-compatible price URL | CoinGecko |
| `TREASURY_OFF` | `1` pauses all new contributions | not set |

- **Quidax is not connected.** Its API needs a verified business account and keys that are not set up. Transfers to Quidax, conversions and naira withdrawals are done by an authorised person on Quidax itself, then recorded in Admin > Treasury > Quidax and movements. Never put a Quidax key, a wallet recovery phrase or a private key in Vercel or anywhere on the site.
- **Admin > Treasury** shows totals, every record with its transaction, a CSV download, reconciliation against the blockchain, sponsorships, asset switches, address changes and a chained log. Refunds, Quidax records and address changes need an administrator account and its password (the admin key cannot do them). An address change waits 24 hours, emails every owner and can be cancelled.
- [ ] Scan each QR code on the live page with Trust Wallet on a phone and check the address it reads matches, character by character.
- [ ] Send a small real test (for example a few dollars of USDC on Solana), submit its signature, and watch it confirm in Admin > Treasury.
- [ ] Have someone qualified read the contribution terms on the legal page (`legal.html#contribution-terms`). The site makes no tax-deductibility claim.

## 2e. Happy New Year 2027 (added December 2026)

Nothing to switch on for the website: the flyer appears by itself on **1 January 2027 at 12:00 AM Lagos time (WAT)** and is hidden again from 1 January 2028. The server decides from its own clock, so a visitor's device clock or time zone makes no difference, and before midnight nothing about it (not even the picture) is served. Visitors see it once in a pop-up; after that it stays one click away all year (a footer link on every page and a card on the home page).

The email goes by itself to everyone on **The Letter** list (not to people who chose only The Word or only carousels: the sign-up box promises them "nothing else"). It needs, in Vercel, before 31 December:

| Variable | Needed for |
|---|---|
| `RESEND_API_KEY`, `MAIL_FROM` | Sending (MAIL_FROM on the verified soulandreason.org domain) |
| `UNSUBSCRIBE_SECRET` | The unsubscribe link in the email (24+ random characters; the same one The Word uses) |
| `CRON_SECRET` | Lets Vercel run the scheduled send |

- **When it goes:** the Vercel Cron `0 23 31 12 *` (23:00 UTC on 31 December = midnight in Lagos). On the Hobby plan Vercel runs a cron at some point *within* that hour, so emails arrive between 12:00 and 1:00 AM Lagos time. (Pro runs it within the minute.)
- **Never twice:** each address is recorded once Resend accepts it; a repeated or overlapping run skips it.
- **If something goes wrong** (Resend down, the daily email limit, time running out): what is left waits. The daily email job (05:00 Lagos) carries it on each day for a week, and the admin's **Campaigns** tab has a button to send to whoever is still waiting. An address Resend refuses three times is given up on and listed there.
- **Resend's free plan allows 100 emails a day.** On 1 January The Word (Day 1) also goes out, so with more than about 50 people on both lists some emails will wait for the next day. Check the count in Campaigns, or upgrade Resend for the day.
- **Test it:** Admin > Campaigns > *Send a test to one address* (it does not count; before midnight its picture will not load yet). To see the site as it will look, open a Vercel **preview** deployment (or the local test server) with `?sr-clock=2027-01-01T00:00:00%2B01:00` at the end of the address. The live site ignores that.
- **The flyer** is in `lib/campaign/` (the original WebP for the site, a JPEG copy for email). The repository is public, so anyone browsing GitHub can see it once it is pushed.

## 3. What each feature does until its keys are in
- **Clarity Desk:** shows a "not switched on yet" panel and points to the Edifying Room.
- **Sign-up form:** without Upstash, opens the visitor's own email app with a pre-filled message, so nothing is lost but nothing is stored.
- **Daily Word:** nothing is sent.

## 4. Daily Word: how it runs
- The schedule is in `vercel.json`: every day at 04:00 UTC (05:00 in Lagos), calling `/api/send-daily`.
- It sends only on dates that have a reading: 1 January 2027 to 31 December 2029 (all 1,096 days, the complete three-year journey). After 31 December 2029 it skips and sends nothing. Plan what follows before that date.
- Vercel's free Hobby plan allows roughly 5,000 addresses per run. A longer list needs the run resumed or a paid plan.
- Your list lives in Upstash under the hash `sr:subs` (Upstash console > Data Browser). Each email carries a one-click unsubscribe link.

## 5. Test after deploying (use your own address)
- [ ] Open the Clarity Desk, accept the notice, and send a message.
- [ ] Sign up with your own email; confirm it appears in `sr:subs`.
- [ ] Trigger a send once by hand and read the email in your inbox (check the unsubscribe link works). Remember readings exist only from 1 January 2027, so before then the engine previews Day 1.
- [ ] Check Vercel's function logs for any error from the Anthropic, Upstash or Resend calls.

## 6. Still open from earlier
Counsellor consent and contacts, emergency numbers, legal review of the privacy text (NDPR/GDPR), device testing, and the KJV text check. The KJV text for the 2027 passages that had only a reference, and for all 2028 passages, was written from recall and has not been verified against a KJV file.

## Translation
The site no longer has its own language menu or translation API. Visitors use their browser's built-in translation (Chrome, Edge and Safari offer it automatically for an English page). Scripture quotations are marked translate="no" so the KJV wording stays exact.

## Google: analytics and search (added December 2026)

The site lives at https://www.soulandreason.org (soulandreason.org redirects there). Since 18 December 2026 every canonical link, social preview, the sitemap and robots.txt use that address; before then they pointed at soulandreason.com, which serves a separate placeholder page, so Google would have treated .com as the real copy. To change the address later, set SITE_URL when building (it feeds all of these) and edit public/robots.txt.

Google Analytics 4 (free):
1. At analytics.google.com create a property for Soul and Reason and a Web data stream for https://www.soulandreason.org. Copy the Measurement ID (G-...).
2. Paste it into tools/build_site.py: GA_ID = (os.environ.get('GA_MEASUREMENT_ID') or 'G-YOURID').strip().upper()
3. Run python tools/build_site.py, bump CACHE_NAME in public/service-worker.js, deploy.
4. Visitors see "May we count your visit?" and nothing from Google loads until they choose Allow. The choice can be changed from "Analytics choice" in the footer. Never on My Space, admin or the counsellor desk. The privacy policy gains a Google Analytics paragraph automatically when an ID is set.
5. In GA, Admin > Data settings > Data retention: pick what you want (2 months is the default). Leave Google signals off.

Google Search Console (free; this is what gets the site into Google search):
1. At search.google.com/search-console add a Domain property for soulandreason.org and verify it with the DNS TXT record it gives you (add it in Cloudflare DNS). Nothing changes in the site.
   (Or a URL-prefix property with the HTML tag method: paste only the content value into GSC_VERIFY in tools/build_site.py and rebuild.)
2. Sitemaps > submit https://www.soulandreason.org/sitemap.xml
3. URL Inspection > the home page > Request indexing. Do the same for about.html, books.html and support.html.
4. Indexing usually starts within days; ranking for "Soul and Reason" follows once Google has crawled the site. Links from the Facebook, Instagram and TikTok profiles to https://www.soulandreason.org help.
