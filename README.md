# Cricket Game

A multiplayer cricket statistics guessing game for friends. Pick a cricketer nobody else has picked, guess their international career runs or wickets, and score points for being closest to the real number.

## Status

| Area | State |
| --- | --- |
| Scoring engine, combined-total logic | Done, unit tested |
| Database schema and migrations | Done, constraints verified on Postgres 16 |
| Cricsheet ingestion (runs and wickets) | Works on real data (dry run). **Totals are incomplete for older careers**, so do not load into a live game yet; see [data sources](docs/DATA_SOURCES.md). Supabase write path untested |
| Web UI: sessions, join by code, exclusions, picks, guesses, reveal, leaderboard | Built, compiles; not yet exercised end to end against a live Supabase project |
| Combined-total mode UI | Logic only, no screens yet |
| Session history screen, manual stat override UI | Not started |

See [`docs/`](docs) for the PRD, viability, data strategy, schema and roadmap.

## Game modes

- **Individual guessing (built):** each participant picks a unique cricketer per round and guesses a career total. Closest guess wins. Exact guess 10 points, then 5 / 3 / 1 by closeness, ties share a placement.
- **Combined totals (logic only):** sets of cricketers are summed and compared with a target.

Both support **international runs** and **international wickets** (Test + ODI + T20I).

## Stack

Next.js 15 (App Router, TypeScript) + Supabase Postgres. All database access happens in server code with the service role key. Row Level Security is enabled with no public policies, so browsers cannot read hidden guesses or career totals before the reveal. Pages poll every few seconds to show new picks.

## Setup

1. Create a Supabase project and apply the migrations in order:
   `supabase/migrations/0001_init.sql`, then `0002_rls_views_constraints.sql`
   (SQL editor, or `supabase db push` with the CLI).
2. Copy `.env.example` to `.env.local` and fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
   The service role key is a secret. Never expose it to the browser or commit it.
3. Load player statistics (see below).
4. Run the app:

```bash
npm install
npm run dev
```

## Loading statistics

```bash
# Preview the parse without a database. Add --file to use local Cricsheet zips.
npm run ingest -- --dry-run

# Download Cricsheet Test, ODI and T20I archives and write snapshots to Supabase.
npm run ingest
```

Each run inserts new immutable snapshots only for players whose totals changed. Sessions pin the snapshot used at pick time, so old results never change. Run it on a schedule (for example a daily GitHub Actions cron) to keep totals fresh. Cricsheet player names follow scorecards (for example `V Kohli`), so search with surnames.

Counting rules: men's internationals only by default (`--women` to include), Test + ODI + T20I, super overs excluded, wickets only for dismissals credited to the bowler.

## Development

```bash
npm test          # unit tests
npm run typecheck
npm run build
```

## Docs

- [Product requirements](docs/PRD.md)
- [Viability](docs/VIABILITY.md)
- [Stats data sources](docs/DATA_SOURCES.md)
- [Database schema](docs/SCHEMA.md)
- [Roadmap](docs/ROADMAP.md)

Statistics are derived from [Cricsheet](https://cricsheet.org) data. Please check its license terms and keep attribution before any public launch.
