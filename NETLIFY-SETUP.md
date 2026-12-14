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

## Member accounts (optional sign-in on My Space)

Visitors can sign in with a one-time emailed link so My Space and their place in The Word follow them across devices. It stays switched off, harmlessly, until these are set. Until then My Space works on the visitor's device only and the sign-in form explains that accounts are not switched on yet.

Set these environment variables (they are the same ones the daily email already needs, plus one):

| Variable | Why |
|---|---|
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Accounts must be durable, so there is no fallback without Upstash |
| `RESEND_API_KEY`, `MAIL_FROM` | Sends the sign-in link. `MAIL_FROM` must be on a domain verified in Resend |
| `SESSION_SECRET` | 24 or more random characters. Signs the login cookie. If empty, `UNSUBSCRIBE_SECRET` is used |
| `SITE_URL` | Your public address, so emailed links point at the real site |

Nothing else to deploy: `netlify/functions/member.mjs` (Netlify) and `api/member.js` (Vercel) are already in the project.
Test it after deploying: open My Space, enter your email, open the link from the email, save a reflection, then open My Space on another device and sign in there.
### Counsellor accounts

Set `COUNSELLORS` to `Name:email, Name:email`. Each person opens the desk page, enters their email, and receives a one-time link (needs `SESSION_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`, `SITE_URL`, Upstash). The desk session lasts 12 hours, uses its own strict cookie, and is checked against this list on every request, so removing a name locks that person out immediately. Addresses not on the list get the same reply and no email. Signing in never puts a counsellor on duty; reopening the desk returns them to the chat they had open. The older `CHAT_OPERATORS` name/access-code sign-in still works alongside.

Changing `SESSION_SECRET` signs everyone out (they just request a new link).
