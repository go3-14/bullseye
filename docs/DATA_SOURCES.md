# Statistics Data Sources and Update Strategy

## Is there a public API?

There is no official, free, public ICC or ESPNcricinfo API for career statistics. Realistic options:

| Option | Cost | Notes |
| --- | --- | --- |
| [Cricsheet](https://cricsheet.org/downloads) open data | Free | Ball-by-ball JSON for men's and women's Tests, ODIs and T20Is. Career totals are derived by summing matches. Attribution expected; confirm license text on the site. |
| Sportmonks Cricket API | Freemium | Free plan is limited (leagues and call rate). Confirm career-by-format coverage before relying on it. |
| CricketData (cricapi) | Freemium | Free plan has a small daily hit limit. Confirm career stats coverage. |
| Scrapers of Cricinfo or Cricbuzz | Varies | Terms of service risk. Not used. |
| Manual entry by host | Free | Always available as a fallback, visibly flagged. |

Coverage and limits of paid or freemium providers were not verified in depth and must be checked on each provider's site before adoption.

## Original approach (superseded, see "Current approach" below)

1. **Primary:** ingest Cricsheet international matches and compute per-format career runs and wickets per player.
2. **Fallback:** manual host override per statistic.
3. **Optional later:** a paid API behind the same `StatsProvider` interface.

## Ingestion pipeline

1. Scheduled job (daily) downloads the Cricsheet international JSON archives.
2. Parse each match: batting runs per batter, wickets per bowler. Only count dismissal kinds credited to the bowler (exclude run out, retired hurt, obstructing the field, etc.).
3. Map Cricsheet person IDs to the `players` table using the Cricsheet people register.
4. Aggregate by player and format (Test, ODI, T20I). Total = sum.
5. Write a new immutable row to `stat_snapshots` with `source`, `retrieved_at`, `cutoff_date` and per-format values. Never update old rows.
6. Validate against a small hand-verified list of well-known players and fail the job on large discrepancies.

## Snapshot pinning

When a session starts it records the latest snapshot ID for each cricketer at selection time (`selections.snapshot_id`). Reveal and history always read that snapshot, so later ingestion runs never change past results.

## Definition of "international"

Test, ODI and T20I matches played by full-member and associate national teams as recorded by Cricsheet. Excluded: franchise leagues, domestic, first-class, List A, youth and unofficial matches. This definition must be shown in the app.

## Measured coverage (first real-data run, December 2026)

A dry run over the real Cricsheet archives counted 7,188 matches (men only: 905 Tests, 2,626 ODIs, 3,657 T20Is). Comparing against published career totals showed that **Cricsheet alone is not accurate enough for a game where the exact total is the answer**, because it is ball-by-ball data and many matches have no ball-by-ball record.

| Check | Cricsheet-derived | Published | Verdict |
| --- | --- | --- | --- |
| Sangakkara Test runs | 8,489 | 12,400 | Off by about 3,900 (older matches missing) |
| Sangakkara ODI runs | 11,640 | 14,234 | Off by about 2,600 |
| Sangakkara T20I runs | 1,382 | 1,382 | Exact |
| Kohli Test runs | 9,230 | 9,230 | Exact (123 Tests in both) |
| Kohli T20I runs | 3,963 | 4,188 | Off by 225 (118 of 125 matches present) |

Pattern: careers that began before roughly the mid-2000s are materially undercounted in Tests and ODIs, and even modern careers can miss a few matches. Sangakkara and Kohli figures were checked on 2026-12-01 against figures quoted in web search results (Sportskeeda, ESPNcricinfo player pages and news coverage); other players were not checked.

Consequences:

- Do not present Cricsheet-derived totals as the "actual" answer without a coverage safeguard.
- Decision: scrape ESPNcricinfo for personal, local use (see "Current approach"). Cricsheet snapshots are never offered to the game.

## Current approach (decided December 2026)

Career totals come from **ESPNcricinfo player profile pages**, scraped on the owner's own machine for personal use with friends. Cricsheet is kept for player identity (its `people.csv` maps players to Cricinfo ids) and as a sanity check.

Flow:

1. `npm run scrape` builds a player list (Cricsheet players with at least 15 internationals, mapped to Cricinfo ids, plus `data/extra-players.csv`), fetches one profile page at a time with a delay, caches the HTML, parses Test, ODI and T20I runs and wickets, and writes `data/scraped/stats.json`.
2. `npm run load` upserts players and inserts immutable `stat_snapshots` with `source = 'cricinfo'`. Only changed totals create new rows.
3. The app reads `latest_stat_snapshots`, which excludes `cricsheet` rows.

Safeguards:

- A profile is rejected unless both a batting and a bowling table were found (a missing table is never read as zero).
- Scraped per-format totals must be at least Cricsheet's (Cricsheet is a subset of reality).
- Anchor players with published, unchanging totals (Sangakkara, Kohli Tests and T20Is) must match exactly, otherwise the run is rejected for them.
- The scraper stops after 5 consecutive 403 or 429 responses instead of hammering the site.

Limits and responsibilities:

- **The parser has not been verified against real Cricinfo pages** (the site is blocked in the development environment). Run `npm run scrape -- --probe 253802` first and adjust the parser if the output is incomplete.
- Older players who are not in Cricsheet must be added by Cricinfo id in `data/extra-players.csv`. Automatic discovery is not built.
- Scraping may breach the site's terms of service. This setup is intended only for private local use; do not redistribute the scraped data or expose it as a public service.

## Known caveats

- Cricsheet lags real life by hours to days.
- Older matches are missing (see measured coverage above). This is a blocker for accuracy, not a minor caveat.
- Totals may differ slightly from Cricinfo for edge cases (substitute fielders do not affect these stats, but abandoned or awarded matches may).
