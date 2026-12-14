# Soul and Reason: switch-on checklist (translation, Clarity Desk, Daily Word)

Nothing here has been run against the real services yet. Every test so far used stand-in servers, so do the final test step below with your own email address.

## 1. Deploy
- [ ] Put this folder in a Git repository and import it into Vercel (it reads `vercel.json` and serves `public/`; the `api/` folder becomes the server functions).
- [ ] Set your real domain, then rebuild: `SITE_URL=https://yourdomain python3 tools/build_site.py`.

## 2. Keys to add (Vercel > Project > Settings > Environment Variables)

| Feature | Variable | What to put | Needed? |
|---|---|---|---|
| Translation and Clarity Desk | `ANTHROPIC_API_KEY` | key from console.anthropic.com (set a monthly spend limit there too) | Required |
| Clarity Desk | `CLARITY_HASH_SALT` | any long random string | Recommended |
| Limits, sign-ups, feedback | Upstash Redis store | add from the Vercel Marketplace; it sets `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for you | Required for stored sign-ups; recommended for reliable limits |
| Daily Word email | `RESEND_API_KEY` | from resend.com | Required |
| Daily Word email | `MAIL_FROM` | `The Word <word@yourdomain.com>`; the domain must be verified in Resend | Required |
| Daily Word email | `UNSUBSCRIBE_SECRET` | 24+ random characters; signs the unsubscribe links | Required |
| Daily Word email | `CRON_SECRET` | any long random string; Vercel sends it to the daily job | Required |
| Daily Word email | `SITE_URL` | `https://yourdomain` (used in email links) | Required |
| Daily Word email | `MAIL_ADDRESS` | postal address for the email footer | Optional |
| Translation | `TRANSLATE_MODEL`, `TRANSLATE_BURST`, `TRANSLATE_DAILY_VISITOR`, `TRANSLATE_GLOBAL_DAILY` | tuning only | Optional |

Make a random string with: `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`


## 2b. The Edifying Room, live chat, counsellor desk and testimonies (all OFF until you switch them on)
These are separate from the keys above and stay closed until every item for them is set. That is deliberate: do not open them until your counsellors are trained, consent forms are signed, emergency numbers are confirmed and your safeguarding protocol is approved.

| What | Variable | What to put |
|---|---|---|
| Private requests (the Edifying Room form) | `TEARING_ROOM_KEY` | 64 hex characters; encrypts requests. Needs Upstash. |
| | `TEARING_ROOM_OPEN` | `1` only when a trained person is ready to read requests |
| | `TEARING_ROOM_RETENTION_DAYS` | days before auto-delete (default 30) |
| | `TEARING_ROOM_NOTIFY_WEBHOOK` | optional private https URL; receives only "new request TR-xxxx", never content |
| Live text chat | `CHAT_OPEN` | `1` only when counsellors are ready to staff the desk |
| | `CHAT_OPERATORS` | `Ada:<24+ random chars>,Ben:<24+ random chars>`: first name, then that person's own access code |
| | `CHAT_RESPONSE_TARGET_MIN`, `CHAT_RETENTION_HOURS` | reminder target (default 5) and auto-delete (default 24) |
| Testimonies | `TESTIMONY_OPEN` | `1` to accept submissions for your review; nothing publishes automatically |

- The counsellor desk is at `/counsellor-desk.html`: it is not linked anywhere, is marked noindex, and each counsellor signs in with their own code.
- Test with two devices: send a request and a chat as a visitor from one, answer from the desk on the other, then confirm both are deleted after the retention period you set.
- Until these are set the site shows closed or "not switched on yet" states and stores nothing.

## 2c. Launch-day readiness (all checked in the build; confirm on the live site)
- [ ] Open every main page on your phone and on a laptop: Home, The Word, Journey, Philosophy, Books (three), each book page, Edifying Room, Support, About.
- [ ] Home clock: before 1 Jan 2027 it counts days to go and offers the Day 1 preview.
- [ ] Share the home page link in WhatsApp and check the preview card looks right (the preview image is `assets/img/og-banner.jpg`; replace it if you want another).
- [ ] Submit `https://yourdomain/sitemap.xml` in Google Search Console.
- [ ] Buy links go to Payhip: Y.O.U. (b/LA3g1), Codex (b/9L1zs), Human Continuum (b/5EG2X).
- [ ] The Bible text: the KJV passages were written from recall and still need your check (or attach a KJV file and I will verify).

## 3. What each feature does until its keys are in
- **Translation:** the language menu says translation is not switched on yet.
- **Clarity Desk:** shows a "not switched on yet" panel and points to the Edifying Room.
- **Sign-up form:** without Upstash, opens the visitor's own email app with a pre-filled message, so nothing is lost but nothing is stored.
- **Daily Word:** nothing is sent.

## 4. Daily Word: how it runs
- The schedule is in `vercel.json`: every day at 04:00 UTC (05:00 in Lagos), calling `/api/send-daily`.
- It sends only on dates that have a reading: 1 January 2027 to 31 December 2029 (all 1,096 days, the complete three-year journey). After 31 December 2029 it skips and sends nothing. Plan what follows before that date.
- Vercel's free Hobby plan allows roughly 5,000 addresses per run. A longer list needs the run resumed or a paid plan.
- Your list lives in Upstash under the hash `sr:subs` (Upstash console > Data Browser). Each email carries a one-click unsubscribe link.

## 5. Test after deploying (use your own address)
- [ ] Open the site, choose another language, and confirm the page translates.
- [ ] Open the Clarity Desk, accept the notice, and send a message.
- [ ] Sign up with your own email; confirm it appears in `sr:subs`.
- [ ] Trigger a send once by hand and read the email in your inbox (check the unsubscribe link works). Remember readings exist only from 1 January 2027, so before then the engine previews Day 1.
- [ ] Check Vercel's function logs for any error from the Anthropic, Upstash or Resend calls.

## 6. Still open from earlier
Counsellor consent and contacts, emergency numbers, legal review of the privacy text (NDPR/GDPR), device testing, and the KJV text check. The KJV text for the 2027 passages that had only a reference, and for all 2028 passages, was written from recall and has not been verified against a KJV file.
