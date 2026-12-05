# Cricket Game

Two games for friends about landing closest to a number: a multiplayer cricket statistics guessing game (`apps/web`), and [Bullseye](#phone-game-bullseye-appsphone), a one-phone game for movies and cricket (`apps/phone`). The status and setup sections below are about the web game.

## Status

| Area | State |
| --- | --- |
| Scoring engine, combined-total logic | Done, unit tested |
| Database schema and migrations | Done, constraints verified on Postgres 16 |
| Cricinfo scraper and loader (runs and wickets) | Logic, queue, validation and DB migration tested; exercised against a local fake server. **Not yet verified against real Cricinfo pages or a live Supabase project** |
| Cricsheet ingestion | Works on real data; identity and cross-check only, because its totals are incomplete for older careers |
| Web UI: sessions, join by code, exclusions, picks, guesses, reveal, leaderboard | Built, compiles; not yet exercised end to end against a live Supabase project |
| Combined-total mode UI | Logic only, no screens yet |
| Session history screen, manual stat override UI | Not started |

See [`docs/`](docs) for the PRD, viability, data strategy, schema and roadmap.

## Game modes

- **Individual guessing (built):** each participant picks a unique cricketer per round and guesses a career total. Closest guess wins. Exact guess 10 points, then 5 / 3 / 1 by closeness, ties share a placement.
- **Combined totals (logic only):** sets of cricketers are summed and compared with a target.

Both support **international runs** and **international wickets** (Test + ODI + T20I).

## Layout

One npm workspace; run `npm install` once at the root.

| Folder | What it is |
| --- | --- |
| `apps/web` | Multiplayer guessing game (Next.js + Supabase) |
| `apps/phone` | Bullseye, the single-phone movie and cricket game (Vite + React) |
| `packages/pipeline` | Scripts that fetch and build player data; its inputs are in `packages/pipeline/data` |
| `supabase/` | Database migrations for the web game |
| `docs/` | Requirements, data sources, schema, roadmap |

## Stack

Next.js 15 (App Router, TypeScript) + Supabase Postgres. All database access happens in server code with the service role key. Row Level Security is enabled with no public policies, so browsers cannot read hidden guesses or career totals before the reveal. Pages poll every few seconds to show new picks.

## Setup

1. Create a Supabase project and apply the migrations in order:
   `0001_init.sql`, `0002_rls_views_constraints.sql`, `0003_cricinfo_source.sql`, then `0004_drop_select_player.sql` (all in `supabase/migrations/`)
   (SQL editor, or `supabase db push` with the CLI).
2. Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
   The service role key is a secret. Never expose it to the browser or commit it.
3. Load player statistics (see below).
4. Run the app:

```bash
npm install
npm run dev
```

## Loading statistics

Career totals come from ESPNcricinfo, scraped on **your own machine** for private use with friends. Cricsheet alone is incomplete for older careers, so the game never uses Cricsheet totals. Scraping may breach the site's terms: keep it personal, do not redistribute the data.

```bash
# 1. Check that the parser works on a real page (fetches ONE page, saves the HTML).
npm run scrape -- --probe 253802

# 2. Try a few players without writing anything.
npm run scrape -- --ids 253802,50710,10617 --dry-run

# 3. Scrape. Most-capped players first; resumable (pages are cached in packages/pipeline/data/cache).
npm run scrape -- --limit 100
npm run scrape

# 4. Load into Supabase (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY exported in your shell).
npm run load -- --dry-run
npm run load
```

- The parser is **not yet verified against real Cricinfo pages**. If `--probe` reports incomplete parsing, it prints a description of the page structure to adjust the parser.
- Anchors: Sangakkara (50710) must come out at 12,400 Test, 14,234 ODI and 1,382 T20I runs. Mismatching anchor players are rejected.
- The scraper is slow on purpose (one request at a time) and stops if the site starts refusing requests.
- Older players who are not in Cricsheet: add their Cricinfo ids to `packages/pipeline/data/extra-players.csv`. File paths passed to pipeline commands are relative to `packages/pipeline`.
- `npm run ingest` (Cricsheet) only registers players by default. Its totals are incomplete and never used by the game.

## Phone game: Bullseye (`apps/phone`)

A separate app for playing on one phone, no server of its own. It has two kinds of game, movies and cricket. Games are saved on the phone (localStorage).

- Saved games list; each game has its own players, number of picks per player (N) and rounds.
- Each round: choose what to add up and a target. Picking is free: tap any player who still has an empty slot and pick for them. Each cricketer or film can be picked once per statistic in a game: once for runs and once for wickets, or once for Letterboxd and once for IMDb.
- Each player's picks are added up; closest to the target wins the round, and ties share the win. At the reveal a line shows who landed under or over the target.
- Any figure can be fixed after the reveal.
- Light or dark following the phone, built with React, Tailwind and [shadcn/ui](https://ui.shadcn.com).
- Published at https://gopi.is-a.dev/bullseye/ by `.github/workflows/pages.yml` on every push to `main` or `feat/movie-game` that touches the phone app.
- `npm run dev:phone` runs it locally; `npm run build` writes the static site to `apps/phone/dist/`.

### Movie games

Players pick films whose **Letterboxd** (out of 5) or **IMDb** (out of 10) ratings add up closest to the target.

- You need a free key from [mdblist.com](https://mdblist.com/preferences/) (Preferences, API). Paste it on the home screen once; it is stored only on that phone and never goes in this repository. The free key allows 1,000 requests a day: each search uses one to three, and each film revealed uses one.
- Movie games need an internet connection, and a host that lets the page call `api.mdblist.com`.
- Search matches titles from their first word. Adding a year ("heat 1995") narrows it down.
- Ratings are fetched at the reveal and saved with the round. They are MDBList's copy of the two sites, which can be days old, or months for some films. Each result links to the film on Letterboxd.
- Films with no rating yet, or that search can't find, can be typed in.

### Cricket games

Players pick cricketers whose international runs or wickets (Test + ODI + T20I) add up closest to the target. This works offline. Cricketers not in the list can be typed in, with their total entered at the end.

Player figures refresh automatically every Monday (`.github/workflows/refresh-players.yml`), which commits any changes and republishes the site; it can also be run by hand from the repository's Actions tab. Search shows each player's country and last year played.

`npm run build:play` rebuilds `apps/phone/public/players.json` from Wikipedia's per-country Test / ODI / T20I lists, Cricsheet ball-by-ball data and checked figures for retired greats (see the sources note in the game).

### Getting accurate Cricinfo figures (run on your own computer)

Cricinfo blocks cloud servers, so this has to run from your own internet connection. It covers the current men's players of the 12 full-member nations (everyone who has played an international since 1 Jan 2024, about 611 players). It takes about 25 to 40 minutes.

1. Install Node.js (version 20 or later) from https://nodejs.org and Git from https://git-scm.com.
2. Open a terminal (Windows: "Terminal" or "Command Prompt"; Mac: "Terminal") and run:
   ```bash
   git clone https://github.com/go3-14/bullseye.git
   cd bullseye
   npm install
   npm run play:refresh
   ```
3. It first checks one page (Virat Kohli). If it stops there, copy what it printed (not the saved HTML file) and send it to Claude so the page reader can be adjusted.
4. You can stop it with Ctrl+C at any time and run it again; pages already fetched are cached and skipped.
5. When it finishes, push the new data. GitHub Pages republishes the game a minute or two later:
   ```bash
   git add apps/phone/public/players.json
   git commit -m "data: refresh player figures from Cricinfo"
   git push
   ```

Notes: figures are as of the day you run it, and each total in the game shows its source and date. Players whose Cricinfo figures look impossible (lower than the ball-by-ball record) are left out of the update and keep their old figures. Scraping may breach Cricinfo's terms of service; keep it for private use and don't share the data. Try `npm run play:refresh -- --limit 20` first if you want a quick test.


## Development

```bash
npm test          # unit tests
npm run typecheck
npm run build
```

## Docs

- [Product requirements](docs/PRD.md)
- [Stats data sources](docs/DATA_SOURCES.md)
- [Database schema](docs/SCHEMA.md)
- [Roadmap](docs/ROADMAP.md)

Statistics are derived from [Cricsheet](https://cricsheet.org) data. Please check its license terms and keep attribution before any public launch.
