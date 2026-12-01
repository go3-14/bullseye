# Viability Assessment

**Verdict: viable.** The game rules are simple and well defined. The hard parts are data and concurrency, both solvable.

## What is easy

- Scoring and combined-total logic are small pure functions.
- A session-based friends game needs no accounts in the MVP.
- Next.js plus Supabase covers the UI, Postgres and realtime on free tiers.

## Risks and mitigations

| Risk | Severity | Mitigation |
| --- | --- | --- |
| No official free ICC or Cricinfo API for career stats | High | Cricsheet alone proved incomplete for older careers (see DATA_SOURCES.md). Use a verified source or curated list for correctness; keep the provider behind an interface; support manual host override |
| Data licensing and terms of service | High | Prefer open data with attribution; avoid scraping Cricinfo or Cricbuzz; verify license before any public or commercial launch |
| Two players picking the same cricketer simultaneously | Medium | `UNIQUE (session_id, player_id)` constraint plus a transactional RPC |
| Name matching and aliases (e.g. "Virat Kohli" vs "V Kohli") | Medium | Canonical player table with aliases and a stable external ID from Cricsheet's people register |
| Stats drift after a session | Medium | Immutable snapshots pinned per session |
| Data lag after a match | Low | Show cut-off date next to every figure |
| Scope creep in scoring variations | Low | MVP supports exact and closest only |

## Effort estimate

Roughly 3 to 5 weekends for one developer to reach a playable MVP: schema and ingestion (1), session and selection flow (1), guessing, reveal and leaderboard (1), polish and deployment (1 to 2).

## Cost

Free tiers of Supabase and Vercel are sufficient for friend groups. Paid statistics APIs are optional and only worth it if open data proves too laggy.

## Open questions

- Confirm Cricsheet license wording and attribution requirements.
- Decide whether women's and associate-nation internationals are in scope.
- Decide whether to accept Cricsheet's coverage gaps for very old matches (for example early Tests) or backfill from another source.
