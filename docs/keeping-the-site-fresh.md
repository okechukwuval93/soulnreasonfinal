# Keeping the home page fresh

The home page has a strip under the hero with three cards. You edit small files in `tools/src/`, run `python3 tools/build_site.py`, and redeploy.

## 1. Thought for today (`tools/src/daily.json`)
Changes by itself every day (by the visitor's own date) and cycles through the list. Starts with 103 King James Version verses, shuffled (public domain). Add or replace entries:

    { "text": "…", "ref": "Book 1:1" }

Only use text you have the right to use. Scripture in the KJV is public domain; other translations and quotations may not be. The same thought returns after as many days as there are entries (103 days now).

### Reaching 365 days
The list has 103 verses, so there are 262 to go before a full year passes with no repeat. The easiest way to add them is the plain text file `tools/src/daily-extra.txt`: one verse per line, written as `Reference | verse text`. No code and no JSON. They are added after the existing verses, a reference already in the list is skipped, and the build prints how many you still need (for example "103 of 365"). When the total reaches 365, no verse repeats for a whole year.

## 2. What's new (`tools/src/whats-new.json`)
Shows the newest three items (by `date`), with a link. Add a line when you post something:

    { "title": "New carousel on TikTok", "text": "One line about it.", "url": "https://…", "date": "2026-12-01", "kind": "Carousel" }

Only https links are shown. If the file is empty the card is hidden. (The top banner "New carousel on TikTok" still comes from `public/assets/latest.json`, as before.)

## 3. Coming up (`tools/src/events.json`)
Live sessions, Q&As, prayer or teaching times. **Always include the time zone offset** (Lagos is `+01:00`); an event without one is ignored. Visitors see it converted to their own time zone, with "Add to calendar", and "Live now" while it runs. It disappears by itself when it ends.

    { "id": "jan-qa", "title": "Open Q&A", "start": "2027-01-09T18:00:00+01:00", "end": "2027-01-09T19:00:00+01:00",
      "where": "Online", "description": "Bring your questions.", "link": "https://…", "linkLabel": "Join" }

If no end time is given, 90 minutes is assumed. Only https links are used. The file starts empty, so the page says "No live sessions are scheduled right now."

## Honest limits
- The site updates when you redeploy, not the moment you save a file. Past events hide themselves automatically, but new ones need a redeploy.
- Do not add an event unless it will really happen, and remove it if it is cancelled. A stale schedule hurts trust more than an empty one.
