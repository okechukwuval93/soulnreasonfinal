# Deploying Soul and Reason on Netlify

The site (`public/`) is plain static files, so it works on Netlify as is. The server side (Clarity Desk, sign-up, Edifying Room requests, live chat, translation, the daily Word email) runs as Netlify Functions in `netlify/functions/`. They call the same code in `api/` and `lib/`, so nothing about how they behave changes. `netlify.toml` holds the publish folder, security headers, redirects and the daily schedule.

## Steps
1. Put this folder in a Git repo (GitHub, GitLab or Bitbucket) and choose "Add new site > Import an existing project" in Netlify. Netlify reads `netlify.toml`: publish directory `public`, functions in `netlify/functions`. No build command is needed.
   (Or from this folder: `npm i -g netlify-cli`, `netlify login`, `netlify deploy --prod`.)
2. Site configuration > Environment variables: add every value listed in `.env.example` (Anthropic key, Resend key and sender, Upstash URL and token, `CRON_SECRET`, `UNSUBSCRIBE_SECRET`, `SITE_URL` set to your real https address). Redeploy after adding them.
3. Upstash Redis: create a free database at upstash.com (Netlify has no built-in Redis), and paste its REST URL and token into the variables above. Without it, daily limits and sign-ups only live in memory and reset.
4. Resend: verify your sending domain, then set `MAIL_FROM`.
5. Daily email: the scheduled function `send-daily-cron` runs at 04:00 UTC every day (Functions tab shows it). Scheduled functions run only on the published (production) deploy.

## Differences from Vercel to know about
- Function time limit: Netlify allows about 26 seconds per call on standard plans (the AI and translate calls are built to fit).
- The pages include a Vercel Web Analytics script tag. On Netlify it simply does nothing (a harmless 404 in the browser console). If you want visitor counts, enable Netlify Analytics, or add another cookieless tool and allow its domain in the Content-Security-Policy in `netlify.toml`. Update the wording in the Legal page's analytics sentence to match whatever you choose.
- `vercel.json` and `api/` are kept so the project still runs on Vercel; Netlify ignores them.
- Visitor IP for rate limiting comes from Netlify's `x-nf-client-connection-ip` header.

## Checking it after deploy
- Open `/api/clarity` in the browser: you should see a JSON reply ("enabled": true once the key is set).
- Try the newsletter sign-up with your own email, and the Clarity Desk with one message.
- Netlify > Functions > each function > Logs shows errors by name only (no message text is logged).

## Accounts: members, counsellors and administrators

One account per person, with a username, email and password. Visitors create an account on `/account.html`, confirm their email, and then stay signed in on that device for up to 60 days after their last visit (closing the browser or restarting the device does not sign them out). The session is a private HttpOnly cookie that renews itself and rotates daily; nothing secret is kept in the browser's storage. Roles: **member** (My Space, The Word, their Edifying Room requests), **counsellor** (the counsellor desk and the requests assigned to them) and **administrator** (`/admin.html`). Nobody can choose their own role.

| Variable | Why |
|---|---|
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Accounts must be durable; without Upstash, sign-up and sign-in stay switched off |
| `RESEND_API_KEY` | Sends confirmation, password-reset and security emails |
| `MAIL_FROM` | `Soul and Reason <hello@soulandreason.org>`. The domain must be verified in Resend (soulandreason.org is) |
| `SITE_URL` | Your public https address, so emailed links point at the real site |
| `OWNER_EMAILS` | Comma-separated emails that are always administrators once that person has created an account and confirmed it. This is how the first admin is made |
| `COUNSELLORS` | Optional. `Name:email, Name:email`. Anyone listed here is a counsellor once they create an account with that email. You can also approve counsellors in the admin instead (Accounts > Asking to join the care team) |
| `ADMIN_KEY` | Optional break-glass key (32+ characters) for the admin page. With an admin account you no longer need it; remove it when you are comfortable |

`SESSION_SECRET` is no longer used. Existing My Space data from the earlier email-link sign-in is adopted automatically the first time that person signs in with the same email.

After deploying: create your own account with an email listed in `OWNER_EMAILS`, confirm it from your inbox, and open `/admin.html`. Then create a second, ordinary account in another browser and check that it opens My Space but not the admin.

### Counsellors

A counsellor signs in on `/account.html` (or the desk page sends them there) and lands on `/counsellor-desk.html`. The desk shows the live chat queue when `CHAT_OPEN=1`, and always shows the Edifying Room requests an administrator has assigned to them, and nobody else's. Suspending a counsellor, changing their role or removing them from `COUNSELLORS` locks them out on their next request. The older `CHAT_OPERATORS` name and access code still works, under "Use a name and access code instead".
