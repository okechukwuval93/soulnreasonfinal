# Soul and Reason: go-live checklist

Tick these in order. Steps 1 to 3 put the site online. Steps 4 to 7 are needed before the Edifying Room and live chat are switched on. Nothing in steps 4 to 7 is required for the public site to run.

## 1. Put the site online (about 15 minutes)
1. Unzip `soul-and-reason-site.zip`. The project is the `build` folder.
2. Create a Vercel project from it (upload with the Vercel CLI, or push the folder to a GitHub repository and import it in Vercel). Framework preset: **Other**. Output directory is already set to `public` in `vercel.json`.
3. Deploy. The generated pages are already in `public/`, so no build command is needed.
4. If you change content later: edit `tools/src/` or `tools/build_site.py`, run `python3 tools/build_site.py`, then redeploy.

## 2. Check the live site
- Home page loads, intro video plays once, carousels swipe, My Space saves a slide.
- Edifying Room page shows the team (eight members, alphabetical) and **"Live chat is not open yet"**. That is correct until step 5.
- `/counsellor-desk.html` loads, and signing in says live chat is not switched on. That is also correct for now.
- Open the site on a phone.

## 3. Optional services for the rest of the site
- **Clarity Desk (AI):** set `ANTHROPIC_API_KEY` in Vercel > Project > Settings > Environment Variables. Without it the Clarity Desk says it is unavailable.
- **Newsletter sign-up and usage limits:** add Upstash Redis from the Vercel Marketplace (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`), then redeploy.
- **Rhythm line:** put a real day in `tools/src/rhythm.json` (`"publishDay": "Tuesday"`) only if you will keep to it, rebuild and redeploy.

## 4. People and paperwork (before anyone uses the Edifying Room)
For each of the eight team members, in `internal/team-roster.json`:
- [ ] Confirmed they agree to their photo and contact details being shown
- [ ] Signed a confidentiality agreement
- [ ] Accepted a code of conduct
- [ ] Completed safeguarding training
- [ ] Qualifications checked (only add qualifications to the site once confirmed)
Then decide who is the **service coordinator** (who reads requests and assigns people).

## 5. Safeguarding and legal (before switching anything on)
- [ ] Written protocol for someone in crisis or danger: who acts, what they say, who they call
- [ ] Verified emergency numbers for the countries you serve (the site lists none on purpose)
- [ ] Legal review of: retention period, consent wording, the limits of confidentiality, and handling children's information, since there is now no age question
- [ ] A rota, so the chat is only "on duty" when someone is really there

## 6. Switch on the request form and live chat
In Vercel environment variables:
- [ ] Upstash Redis added (see step 3)
- [ ] `TEARING_ROOM_KEY` = 64 random hex characters. Create with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. **Keep a safe copy: if it is lost, stored requests cannot be read.**
- [ ] `CHAT_OPERATORS` = `Name:AccessCode,Name:AccessCode`. One different code of 24 or more random characters per counsellor, shared with each privately. The name is what visitors see.
- [ ] `TEARING_ROOM_OPEN=1` when someone is ready to read written requests
- [ ] `CHAT_OPEN=1` when counsellors are ready to staff the chat
- [ ] Optional: `TEARING_ROOM_NOTIFY_WEBHOOK` (an https address that receives only "new request" or "someone is waiting", never content)
- [ ] Redeploy after changing any variable

### Testimonies (optional, switch on when someone will review them)
- [ ] `TESTIMONY_OPEN=1` (needs the same Upstash store and `TEARING_ROOM_KEY`)
- [ ] Review pending ones privately: `node scripts/read-testimonies.js`
- [ ] To publish one, only after checking with the sender where needed: `node scripts/read-testimonies.js --json TM-XXXXXXXXXX`, paste the result into `tools/src/testimonies.json`, run `python3 tools/build_site.py`, redeploy, then `--delete` the pending copy
- [ ] To remove a published one at the sender's request: delete its entry from `testimonies.json`, rebuild and redeploy
- Nothing is ever published automatically. Pending ones are deleted after 90 days.

## 7. Test it end to end (use two devices)
- [ ] Counsellor: open `/counsellor-desk.html`, sign in, press **Go on duty**
- [ ] Visitor: the Edifying Room page now says a counsellor is on duty; start a chat
- [ ] Counsellor: see the waiting chat, take it, reply; check the visitor receives it
- [ ] Visitor: end and delete the chat; check it disappears from the desk
- [ ] Send a written request; read it with `scripts/read-tearing-requests.js`
- [ ] Press **Go off duty** and confirm the visitor page says nobody is on duty
- [ ] Submit a test testimony, confirm it says it is NOT published, then read and delete it with the script
- [ ] On the Edifying Room page choose "Message us" > each option, and send a test WhatsApp and email to yourself: both should open with the line saying they come through the Soul and Reason Edifying Room
- [ ] Turn off `CHAT_OPEN` and confirm the page goes back to "not open yet"

## Day-to-day
- Counsellors: keep the desk tab open and visible while on duty, and go off duty when you stop.
- To remove someone's access: delete them from `CHAT_OPERATORS` and redeploy.
- To close the service quickly: clear `CHAT_OPEN` and/or `TEARING_ROOM_OPEN` and redeploy.
- Data is deleted automatically (chats after 24 hours, requests after 30 days, both adjustable).
