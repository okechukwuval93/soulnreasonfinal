# Live text chat: how it works and how to switch it on

## What was built
- **Visitor chat** on the Edifying Room page ("Live text chat" section). There is no age question or age limit. Visitors see an honest state: closed, open but nobody on duty, or open with a counsellor on duty.
- **Counsellor desk** at `/counsellor-desk.html` (not linked anywhere, `noindex`, not in the sitemap). Counsellors sign in, press **Go on duty**, see waiting chats, take one, reply, hand it back to the team, or end it.
- **Honest availability.** The site only says someone is on duty if a counsellor's desk has checked in within the last 90 seconds. Close the tab or press **Go off duty** and availability disappears. Nobody is ever shown as available because of a setting.
- **One counsellor per chat.** The first to take it holds it; colleagues cannot read or reply to it unless it is handed back.
- **Privacy.** Messages are encrypted before storage (AES-256-GCM, same key as the Edifying Room), expire automatically (default 24 hours), are never written to logs, and the visitor can end the chat and delete it immediately. The notification webhook says only "someone is waiting".
- **Not instant.** It checks for new messages every 3 seconds (Vercel cannot hold a live connection), so replies arrive within a few seconds.

## To switch it on (all required)
1. Upstash Redis added to the Vercel project (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`).
2. `TEARING_ROOM_KEY` (64 hex characters): `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
3. `CHAT_OPERATORS` = `Name:AccessCode,Name:AccessCode` (each code 24+ random characters, one per counsellor, shared with them privately).
4. `CHAT_OPEN=1` (only when someone is ready to staff it).
5. Redeploy. Optional: `TEARING_ROOM_NOTIFY_WEBHOOK` for a ping when someone is waiting; `CHAT_RETENTION_HOURS`.

Visitors will still see "no counsellor is on duty" until a counsellor signs in to the desk and goes on duty.

## Before you go live (not something code can decide)
- A written safeguarding protocol for crisis moments, and the roster checklist done for every counsellor (consent, confidentiality agreement, safeguarding training).
- A rota, so the chat is not "on duty" with nobody actually watching. Keep the desk tab open and visible while on duty.
- Verified emergency contacts for your region (none are invented on the site).
- Legal review of the retention period and of how you handle someone at risk.
- Changing a counsellor's access code means editing `CHAT_OPERATORS` and redeploying; removing a person removes their access.

## Age
No age limit and no age question, by the owner's decision. Children's information may need extra legal care (for example parental consent) in some places, so please have the retention period, consent wording and safeguarding protocol reviewed with that in mind.

## Known limits
- No push notification: counsellors see a waiting count in the tab title and list. Audible alerts can be added.
- Chats are text only. No files, images or voice.
- Anyone can start a chat while someone is on duty (three per ten minutes per connection). If abuse appears, add a bot check or require a first message.
- Tested with the mock store and two simulated browsers; the live Upstash service has not been called.
