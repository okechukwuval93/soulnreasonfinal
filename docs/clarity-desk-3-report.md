# Clarity Desk: implementation report, stage 1 (23 December 2026)

Branch `clarity-desk-landing`. Not on the live site.

## Audit (Phase 1)
Static site built by `tools/build_site.py`; serverless functions in `api/`; Upstash Redis; Netlify and Vercel configs.
The desk already had guided paths (no AI needed), an optional Claude thinking partner and a browser and server crisis check. All are kept.

## Built and tested
- Landing page: welcome, inquiry field, three optional modes, guided questions, six subjects, Clarity Library (3 books).
- Search in the browser over carousel text, subject and book pages, the 300 Scriptures and guided paths. Questions are not sent or stored.
- Crisis check before any search. Honest "nothing found" message. Route to a person.
- Search is keyword and related-word matching with one-letter typo tolerance. It is **not** AI, semantic search or RAG.
- Questions and Library entries are edited in `tools/src/desk-home.json`.

## Not built
| Item | What it needs |
|---|---|
| Ingestion and indexing of the 13 books, page and chapter citations | The book files; private storage (books must not go in a public repo) |
| Semantic search (embeddings) | An embeddings provider and vector store (new cost; Anthropic has no embeddings API) |
| AI answers grounded in the books, source levels, external research | `ANTHROPIC_API_KEY`, plus the two items above |
| Admin: publications, questions, analytics, knowledge gaps | Server work and a privacy notice update |
| Saved and named conversations | Member accounts extended to the desk; consent wording |
| Backups, rate limits for new endpoints, deployment checks | Comes with the server work |

## Known limitations
- Search only knows what is on the site, so many questions will find little.
- Search answers show passages; they do not write an answer.
- `test/e2e-rooms.js` has one page-error failure (view transition) that also happens without these changes.

## Stage 2: private book search (23 December 2026)
- Owner uploads Word files at `/admin-books.html` (admin account or `ADMIN_KEY`). Text is stored in Upstash, never in this repository.
- The desk shows short excerpts (about 400 characters) with title and chapter. No page numbers.
- Limits: 10 searches a minute and 40 a day per visitor, 3,000 a day in total. A determined person could still collect many excerpts over time.
- Word matching only. Tested with a local stand-in database, not yet with the live one.
- Needs `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and an admin sign-in or `ADMIN_KEY` set on the host.
