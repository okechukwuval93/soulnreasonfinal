# Soul and Reason: everything in one place

**Switch-on keys and a final test list: docs/launch-checklist.md**

| Folder / file | What it is |
|---|---|
| `public/` | **The website.** This is what gets served. Upload/deploy this project to Vercel. |
| `api/`, `lib/`, `vercel.json`, `netlify/`, `netlify.toml` | The server side: Clarity Desk, sign-up, Edifying Room requests, live chat. |
| `docs/go-live-checklist.md` | **Read first.** Step-by-step to put the site online and switch on the services. |
| `docs/live-chat-setup.md` | How the live chat and counsellor desk work, and what switches them on. |
| `docs/tearing-room-implementation-notes.md` | What was built for the Edifying Room and what was deliberately not. |
| `docs/soul-and-reason-assessment.md` | The assessment report. |
| `previews/` | Single-file previews of every page you can open in a browser without deploying (start with `soul-and-reason-index-preview.html`). Rebuild with `python3 scripts/make-previews.py`. |
| `brand/` | Transparent logo. |
| `tools/` | Source for the generator: edit `tools/src/` (team.json, series.json, rhythm.json, scripts, styles), then run `python3 tools/build_site.py` to rebuild `public/`. |
| `internal/` | PRIVATE team roster and checklist. Never served. Do not publish. |
| `scripts/` | Command-line tools: read Edifying Room requests, and review/approve testimonies. |
| `test/` | Automated tests (need `npm i playwright`; `node --test test/` runs the unit tests). |
| `tools/src/testimonies.json` | Approved testimonies shown on the Edifying Room page. Empty by default. Only add ones the sender has agreed to. |
| `docs/keeping-the-site-fresh.md` | How to update the home page's thought for today, What's new and Coming up (`tools/src/daily.json`, `daily-extra.txt` for adding verses as plain lines, `whats-new.json`, `events.json`). |
| `.env.example` | Every setting the services need. Real values go in Vercel, never in files. |

The counsellor desk is `public/counsellor-desk.html` (served at `/counsellor-desk.html`). It is not linked from the site.

## The 300 scriptures
`public/scriptures.html` quotes all 300 of your passages (data in `tools/src/scriptures.json`). Read `docs/the-300-scriptures.md` first: the verse text was written by me and must be checked against your KJV before launch.
