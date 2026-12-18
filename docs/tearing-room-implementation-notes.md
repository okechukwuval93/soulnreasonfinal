# The Edifying Room: what was built, what was not, and what is still needed

The specification asks for a full counselling platform: live chat, voice calls, a counsellor workspace, an administration and supervision workspace, appointments, and safeguarding operations. Those need authentication, a real-time messaging service, a voice/TURN service, a database, trained staff and legal approvals. None of that exists in this project. The spec also says never to simulate messages, calls or availability, so I built only the parts that are real and left the rest out.

## 1. Built and tested (works today)

| Spec area | What exists |
|---|---|
| Floating entry button | "Talk to someone" on all 9 pages. It is a real link to the Edifying Room page, so it works with JavaScript off. 44px tall, sits above the mobile bottom bar. |
| Welcome message | Your exact text, shown in an accessible dialog (focus trapped, Esc closes, background inert, screen-reader labelled). |
| Confidentiality and boundary notice | Shown before anything is typed: not clinical treatment, not an emergency service, confidentiality has limits. |
| Four options | Request text conversation, request voice conversation, ask for appointment, and "I am not ready to talk" (collects nothing). The first three appear only when intake is switched on. |
| Minimal intake | Required: age confirmation, reply email, consent. Optional: name, previous contact, message, accessibility needs, preferred times. The message can be empty. |
| Consent step | Plain-language points (nature of service, who reads it, storage, limits of confidentiality, safeguarding exception, how to end or ask for someone else). Consent version and time are recorded. |
| Honest failure handling | Store down: "NOT received", message kept on screen, email fallback. Network down: "NOT sent". Duplicate submit: same reference, stored once. Rate limits. |
| Minors | A separate pathway. Under-18s are not accepted into the adult workflow, and nothing they enter is sent or stored. |
| Privacy | Requests are encrypted (AES-256-GCM) before storage, kept until the team deletes them (set `TEARING_ROOM_RETENTION_DAYS` to auto-delete instead), never logged, never in the URL or browser storage, no drafts saved. Not used for advertising, profiling or AI training. |
| Service page | `edifying-room.html`: what it is and is not (listening, counselling, pastoral guidance, clinical care), a table of what is and is not available today, privacy in plain language, limits and safety, the conduct principles. |
| Privacy notice | Updated to describe exactly what the Edifying Room form stores. |
| Receiving side (interim) | `scripts/read-tearing-requests.js`: an authorised person lists and decrypts pending requests and deletes handled ones. Optional webhook sends only "new request TR-xxxx" (no content). |

**Intake is OFF by default.** It opens only when all three exist: `TEARING_ROOM_OPEN=1`, a `TEARING_ROOM_KEY`, and a durable store (Upstash). Until then the dialog says "Online requests are not open yet. Nothing you type here can be sent," and offers email, which a person reads.

## 2. Not built (and why)

| Spec item | Status | What it needs |
|---|---|---|
| Live text chat (real-time, delivery/read/typing) | Not built | A real-time service (for example a managed WebSocket/pub-sub provider), authentication for users and counsellors, message storage with encryption and retention rules. |
| Voice calls (WebRTC) | Not built | A signalling server, TURN/STUN service, consent flow, call-state storage. Do not announce voice until tested end to end. |
| Appointment scheduling | Not built | A calendar/availability model per counsellor, reminders, a no-sensitive-detail notification channel. |
| Counsellor workspace | Not built | Counsellor accounts, role-based access, assignment engine, status controls, case notes. |
| Administration and supervision workspace | Not built | Separate roles (technical admin, coordination, supervision, safeguarding lead, data-protection), audit logs, exceptional-access controls. |
| Assignment engine, availability statuses | Not built | Depends on the counsellor accounts above. Statuses must come from a controlled system, never "logged in". |
| Member-dashboard integration (appointments, reassignment, complaints) | Not built | Needs member accounts (see the My Space notes: today My Space is device-local only). |
| Notifications | Not built | An email provider with neutral subject lines and user preferences. |
| Feedback after a conversation | Not built | Needs the conversation system first. |

## 3. Decisions only you and the institution can make before opening intake

1. **Safeguarding protocol and a named safeguarding lead.** Required by the spec before launch. Not written here, because it needs your institution's approval and legal input.
2. **Who reads requests, and how fast.** Intake must not be switched on until a trained person checks it on a routine. A request nobody reads is worse than no form.
3. **Verified emergency and referral contacts for each country you serve.** I did not invent any numbers. The site tells people to call their local emergency services.
4. **Minors.** Legal requirements, guardian involvement and mandatory reporting for Nigeria and elsewhere need to be settled before accepting anyone under 18.
5. **Data-protection compliance.** Check the form against the Nigeria Data Protection Act and its registration and breach-notification duties. I did not verify legal compliance, and this is not legal advice.
6. **Counsellor eligibility, scope of practice, confidentiality agreements, conduct code, supervision, complaints procedure.** The principles are published on the page, but the formal documents do not exist yet.
7. **The "twelve-person receiving team".** I did not publish a number or any names. Please confirm what may be said publicly.
8. **Email provider.** The reply-to path currently relies on a person emailing back from their own mailbox.

## 4. To switch intake on (after the decisions above)

1. Add the Upstash database (Vercel Marketplace) and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
2. Generate a key: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and set `TEARING_ROOM_KEY`. Store a backup safely: without it, requests cannot be read.
3. Optional: `TEARING_ROOM_NOTIFY_WEBHOOK` (a private https URL) for a content-free alert.
4. Set `TEARING_ROOM_OPEN=1`, redeploy, and test with a real request. Read it using `scripts/read-tearing-requests.js` on a private machine.

## 5. Verification

Tests passed locally: 11 backend tests (encryption, minors, limits, duplicates, failures, no-content logging), 34 browser tests (dialog, accessibility, closed and open states, failures, mobile), plus all earlier suites unchanged. **Not verified:** the live Upstash service, a real deployment, real-device behaviour, and any legal or clinical adequacy. Nothing is deployed.
