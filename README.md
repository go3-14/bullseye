<div align="center">

<img src="apps/phone/public/icon.svg" alt="Bullseye" width="96" height="96">

# Bullseye

**Land closest to the number.** A pass-the-phone party game for movies and cricket, plus a multiplayer cricket-stats guessing game.

[![Deploy](https://github.com/go3-14/bullseye/actions/workflows/pages.yml/badge.svg)](https://github.com/go3-14/bullseye/actions/workflows/pages.yml)
[![Play](https://img.shields.io/badge/play-gopi.is--a.dev%2Fbullseye-2ea44f)](https://gopi.is-a.dev/bullseye/)
![React](https://img.shields.io/badge/React-Vite-61dafb)
![Next.js](https://img.shields.io/badge/Next.js-15-black)

</div>

## Contents

- [Games](#games)
- [Bullseye (phone)](#bullseye-phone)
- [Online private rooms](#online-private-rooms)
- [Cricket Guess (web)](#cricket-guess-web)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Data pipeline](#data-pipeline)
- [Docs](#docs)

## Games

| | Bullseye | Cricket Guess |
| --- | --- | --- |
| **Where** | [gopi.is-a.dev/bullseye](https://gopi.is-a.dev/bullseye/) | Self-hosted |
| **Play** | One phone, passed around | Each player on their own device |
| **Idea** | Pick films or cricketers whose ratings or totals add up closest to a target | Pick a cricketer and guess their career total; closest guess wins |
| **Built with** | Vite, React, Tailwind, shadcn/ui | Next.js 15, Supabase Postgres |
| **Code** | `apps/phone` | `apps/web` |

## Bullseye (phone)

Single-phone play needs no server. Games are saved on the phone (localStorage), and it follows the phone's light or dark theme. Online rooms, below, are the only part that uses a server.

- Saved games list; each game has its own players, picks per player (N) and rounds.
- Each round: choose what to add up and a target. Tap any player with an empty slot and pick for them.
- Each cricketer or film can be picked once **per statistic** in a game: once for runs and once for wickets, or once for Letterboxd and once for IMDb.
- Closest total to the target wins the round; ties share the win. The reveal shows who landed under or over, and any figure can be fixed afterwards.

### Movie games

Players pick films whose **Letterboxd** (out of 5) or **IMDb** (out of 10) ratings add up closest to the target.

- You need a free key from [mdblist.com](https://mdblist.com/preferences/) (Preferences, API). Paste it on the home screen once; it is stored only on that phone and never goes in this repository. The free key allows 1,000 requests a day: each search uses one to three, and each film revealed uses one.
- Needs an internet connection, and a host that lets the page call `api.mdblist.com`.
- Search matches titles from their first word; add a year ("heat 1995") to narrow it. Tapping a result previews the film (poster, runtime, genres, plot) without showing any rating.
- Ratings are fetched at the reveal and saved with the round. They are MDBList's copy of the two sites, which can be days old, or months for some films. Each result links to the film on Letterboxd.
- Films with no rating yet, or that search can't find, can be typed in.

### Cricket games

Players pick cricketers whose international runs or wickets (Test + ODI + T20I) add up closest to the target. Works offline. Cricketers not in the list can be typed in, with their total entered at the end.

Player figures refresh every Monday (`.github/workflows/refresh-players.yml`), which commits any changes and republishes the site; it can also be run by hand from the Actions tab. Search shows each player's country and last year played.

## Online private rooms

Up to 8 friends join one room by link or code and each plays on their own phone. Rooms play cricketers only; films come later.

- The room server is a Cloudflare Worker (`apps/server`) with one Durable Object per room. The message format and room rules are shared with the phone in `packages/shared` (`src/protocol.ts`, `src/room.ts`).
- The phone's online screens are in `apps/phone/src/online`. A production build has no online play unless it is built with `VITE_SERVER_URL` set to the room server's address; `.github/workflows/pages.yml` does this for the published site. The server is deployed by hand: `npm run deploy -w @cricket/server`, before publishing a phone build that needs the change.
- Run the server locally with `npm run dev -w @cricket/server` (port 8787). The dev script also accepts phones on the same Wi-Fi; the deployed server does not.
- Tests: `npm test -w @cricket/server` and `npm test -w @cricket/shared`.

## Cricket Guess (web)

Each participant picks a unique cricketer per round and guesses a career total (international runs or wickets). Closest guess wins: an exact guess scores 10 points, then 5 / 3 / 1 by closeness, and ties share a placement. A combined-totals mode exists as logic only.

Next.js 15 (App Router, TypeScript) + Supabase Postgres. All database access happens in server code with the service role key. Row Level Security is enabled with no public policies, so browsers cannot read hidden guesses or career totals before the reveal. Pages poll every few seconds to show new picks.

### Status

| Area | State |
| --- | --- |
| Scoring engine, combined-total logic | Done, unit tested |
| Database schema and migrations | Done, constraints verified on Postgres 16 |
| Cricinfo scraper and loader (runs and wickets) | Tested against a local fake server. **Not yet verified against real Cricinfo pages or a live Supabase project** |
| Cricsheet ingestion | Works on real data; identity and cross-check only, because its totals are incomplete for older careers |
| Web UI: sessions, join by code, exclusions, picks, guesses, reveal, leaderboard | Built, compiles; not yet exercised end to end against a live Supabase project |
| Combined-total mode UI | Logic only, no screens yet |
| Session history screen, manual stat override UI | Not started |

## Repository layout

One npm workspace with a single root lockfile.

| Path | What it is |
| --- | --- |
| `apps/phone` | Bullseye, the single-phone movie and cricket game |
| `apps/server` | Online room server (Cloudflare Worker) |
| `apps/web` | Multiplayer cricket guessing game |
| `packages/pipeline` | Scripts that fetch and build player data; inputs in `packages/pipeline/data` |
| `packages/shared` | Online room messages, room rules and the cricketer list decoder, shared by the server and the phone |
| `supabase/` | Database migrations for the web game |
| `docs/` | Requirements, data sources, schema, roadmap |

## Getting started

```bash
npm install
npm run dev:phone    # Bullseye
npm run dev          # web game (needs apps/web/.env.local)
npm run dev -w @cricket/server   # online room server, port 8787 (optional)
npm test             # unit tests
npm run typecheck
npm run build        # both apps; phone output in apps/phone/dist/
```

Bullseye is published to GitHub Pages by `.github/workflows/pages.yml` on every push to `main` or `feat/movie-game` that touches the phone app.

### Setting up the web game

1. Create a Supabase project and apply the migrations in `supabase/migrations/` in order (`0001_init.sql` through `0004_drop_select_player.sql`), via the SQL editor or `supabase db push`.
2. Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The service role key is a secret: never expose it to the browser or commit it.
3. Load player statistics (below), then `npm run dev`.

## Data pipeline

### Loading statistics for the web game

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
- Older players who are not in Cricsheet: add their Cricinfo ids to `packages/pipeline/data/extra-players.csv`. Paths passed to pipeline commands are relative to `packages/pipeline`.
- `npm run ingest` (Cricsheet) only registers players by default.

### Building the phone game's player list

`npm run build:play` rebuilds `apps/phone/public/players.json` from Wikipedia's per-country Test / ODI / T20I lists, Cricsheet ball-by-ball data and checked figures for retired greats (see the sources note in the game).

### Getting accurate Cricinfo figures for the phone game (run on your own computer)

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

## Docs

- [Product requirements](docs/PRD.md)
- [Stats data sources](docs/DATA_SOURCES.md)
- [Database schema](docs/SCHEMA.md)
- [Roadmap](docs/ROADMAP.md)

Statistics are derived from [Cricsheet](https://cricsheet.org) data. Please check its license terms and keep attribution before any public launch.
