# Accounts 2.0: audit and plan (2026-12-18)

The phase 1 audit from the "Unified Identity, Secure Authentication & Persistent User Sessions" directive. Nothing has been changed yet.

## What exists today

| Area | What is there | Verdict |
|---|---|---|
| Frontend | Static site built by `tools/build_site.py` into `public/` (84 pages). Plain JS, no framework. | Keep. Add account pages through the same builder. |
| Backend | Vercel serverless functions in `api/*.js`; logic in `lib/*.js`. Netlify adapters in `netlify/functions` mirror them. Node 18+, **no npm dependencies**. | Keep. Add to `lib/members.js` and `api/member.js` instead of a new system. |
| Database | Upstash Redis (REST). Live database holds **no member accounts** (checked 2026-12-18: 1 subscriber, nothing else). | Keep. No migration risk; no records to move. |
| Auth provider | Home-built, in `lib/members.js`: email-only "magic link" sign-in, no passwords, no usernames. | Extend. Same identity, add passwords. |
| Member session | Signed HttpOnly cookie `sr_session`, 30 days, refreshed after 15 days. "Sign out everywhere" bumps a version number. No list of devices; can't sign out one device. | Replace with server-side sessions (see below). |
| Visitor dashboard | `space.html` (My Space): continue reading, saved slides, reflections, The Word progress, export, delete account. Works on-device without an account; syncs when signed in. | Keep everything; add profile and security panels. |
| Counsellor dashboard | `counsellor-desk.html`: live chat queue, claim a chat, private notes. Sign-in by emailed link if the email is in the `COUNSELLORS` environment variable (12-hour session), or the older `CHAT_OPERATORS` name + access code. | Keep the desk; move counsellors to real accounts approved in the admin. |
| Admin | `admin.html`: one shared `ADMIN_KEY`, typed on each visit. Edifying Room requests, testimonies, subscribers; assigning requests to someone on `COUNSELLORS`. | Keep; add an Accounts tab. Make admin a role on an account. |
| Route protection | Every API checks origin plus the `x-clarity-client` header; member and desk APIs check the cookie on every request. Pages themselves are public shells. | Keep. All checks stay on the server. |
| Email | Resend, through `RESEND_API_KEY` + `MAIL_FROM` (also used for the daily Word emails). **Not set locally; not known whether it is set on Vercel.** | Reuse. Required: verification and password reset can't work without it. |
| Deploy | Vercel builds from `main`. The live domain still shows a placeholder. | Unchanged. |

## What is missing against the directive

- Usernames, passwords, password strength, show/hide, availability checks.
- Registration with terms acceptance and email verification before activation.
- Sign-in with username **or** email plus password; lockout after repeated failures.
- Forgot password / reset (single-use, 30-minute link) and change password; change email with re-verification.
- Per-device sessions: list them, sign one out, token rotation.
- Roles on one identity (member, counsellor, admin) and account status (pending, active, suspended, disabled).
- Admin tools: approve counsellors, suspend, reactivate, change role, revoke sessions, deactivate, with an audit log.
- Edifying Room requests assigned to a counsellor are visible only in the admin, not on that counsellor's desk.

## Proposed design

**One identity record per person** (`sr:u:<id>`), with id, full name, username, email, password hash, role, status, created, last sign-in, profile. Existing My Space data moves under it unchanged.

**Uniqueness enforced in the database, not the form.** Normalised username (lower case, `a-z 0-9 _ .`, 3 to 30 characters) and email (trimmed, lower case) each get an index key. A single atomic Redis script creates the user and both index keys together, or nothing at all. Two people can't take the same name even at the same moment.

**Passwords.** Hashed with scrypt from Node's built-in `crypto` (salted, memory-hard; no new dependency). At least 10 characters, checked against a list of common passwords, with strength feedback in the form. A password is never logged, returned or kept in the browser.

**Sign in with username or email.** The server looks up either index, then checks the password. Every failure gives the same "username/email or password is wrong" answer and takes the same time, so nobody can test which accounts exist. Limits per address and per account; after 8 failures the account needs 15 minutes or an emailed link.

**Sessions that last (the most important part).**
- A random session token in an HttpOnly, Secure, SameSite=Lax cookie. Only its hash is stored, as a server-side session record: device name, created, last seen.
- 60 days without a visit ends it (sliding); any visit renews it. Closing the browser, restarting the device or coming back weeks later all leave you signed in.
- The token rotates at most once a day. The old one keeps working for 2 minutes, so a dropped connection or two open tabs don't sign you out.
- Sign out ends that session on the server. Password reset, suspension and admin revocation end every session.
- My Space gets a "Signed-in devices" list with "Sign out" per device.
- Pages learn "signed in, as whom, which role" from one quick `me` call, with no username or token in localStorage.

**Roles and status** are set only by the server. Registration always creates a member. Counsellor and admin roles are given only in the admin, and every such change goes into an audit log.

**Counsellors.** A member applies, or the admin invites by email; the admin approves. The desk then works from the normal account session (12-hour desk timeout kept). A counsellor sees the live-chat queue, their own claimed chats, and the Edifying Room requests assigned to them, and nobody else's.

**Admin** becomes an account with the admin role. `ADMIN_KEY` stays as a break-glass sign-in until you retire it.

**Email.** Resend, already in the code: verify-your-email, reset password, password changed, email changed (to both addresses), new sign-in on a new device.

**Magic link** stays as "Email me a sign-in link", on the same account.

**What Redis can't do.** Upstash has no row-level security. Isolation is enforced in the API: every read is scoped to the signed-in user's id, the database token is server-only, and tests check that one account can't reach another's data.

## Decisions needed from the owner

1. Email: Resend account with soulandreason.com verified (free plan: 3,000 emails a month, 100 a day).
2. How the first admin account is made.
3. Whether the home page redirects signed-in people to their dashboard.
4. Whether members see their own Edifying Room requests in My Space now or later.
