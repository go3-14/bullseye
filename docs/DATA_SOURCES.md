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

## Chosen approach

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

## Known caveats

- Cricsheet lags real life by hours to days.
- Older matches may be missing, so very old careers may be incomplete. Show a data-quality flag.
- Totals may differ slightly from Cricinfo for edge cases (substitute fielders do not affect these stats, but abandoned or awarded matches may).
