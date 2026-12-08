# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Layout

One npm workspace with a single root lockfile.

| Path | Package | What it is |
| --- | --- | --- |
| `apps/web` | `@cricket/web` | Multiplayer game: Next.js 15 (App Router) + Supabase Postgres. Players guess a cricketer's career total. |
| `apps/phone` | `@cricket/phone` | Phone game "Bullseye", the published version: Vite + React + Tailwind v4 + shadcn/ui, no server of its own. Players pick films or cricketers whose combined ratings or totals land closest to a target. |
| `packages/pipeline` | `@cricket/pipeline` | Fetches and builds player data. |
| `supabase/` | | Migrations for the web game. |

The phone app uses newer major versions of TypeScript and Vitest than the other two packages. No linter is configured.

## Commands

From the root:

```bash
npm install
npm run dev          # web app; needs apps/web/.env.local
npm run dev:phone    # phone app
npm run build        # both apps
npm run typecheck    # all packages
npm test             # all packages
npm test -w @cricket/web -- src/lib/scoring.test.ts            # one file
npm test -w @cricket/pipeline -- src/play/merge.test.ts -t "zero"
```

Data commands run in `packages/pipeline`, so relative paths in their arguments start there. Paths below are inside that package.

| Command | Input → output |
| --- | --- |
| `npm run build:play` | Cricsheet archives (or `--file a.zip`) + files in `data/` → `apps/phone/public/players.json` |
| `npm run fetch:lists` | Wikipedia per-country lists → `data/wiki-lists/players.json` |
| `npm run fetch:names` | Wikidata and Wikipedia → `data/player-names.json` |
| `npm run play:list` | Cricsheet → `data/current-players.csv` |
| `npm run scrape` | Cricinfo profiles → `data/scraped/stats.json`; `-- --probe 253802`, `--dry-run`, `--ids`, `--limit` |
| `npm run load` | `data/scraped/stats.json` → Supabase (credentials from the shell environment); `-- --dry-run` |
| `npm run play:refresh` | `play:list`, probe, scrape, `build:play` in sequence |
| `npm run ingest` | Cricsheet → Supabase; registers players only by default |

## Data pipeline

Parsing and merge logic lives in `src/` (tested next to the source); `scripts/` holds the I/O around it.

The two games trust different data:

- **Web game:** only Cricinfo or manual figures. Cricsheet is ball-by-ball data and undercounts careers from before the mid-2000s by thousands of runs, so it is used for identity and sanity checks only. The `latest_stat_snapshots` view excludes `cricsheet` rows.
- **Phone game:** `players.json` merges several sources and labels each figure with its origin; `src/play/merge.ts` (`pickStat`) decides which wins per statistic. Retired greats are listed in `src/play/legendIds.ts`, with their web-checked figures in `data/legends-verified.json`.

`players.json` is generated but committed; `.github/workflows/refresh-players.yml` regenerates it weekly (fetch:lists, fetch:names, build:play) and commits it. Its rows are positional arrays, written by `scripts/build-play-data.ts` (format documented at the top) and decoded in `apps/phone/src/game/data.ts`.

Cricinfo blocks cloud servers and the scraper's parser has not been verified against real Cricinfo pages. Scraping is for private use only (the `data/scraped`, `data/cache` and `data/probe` folders are gitignored).

## Web game

- All database access is server-side with the service role key (`src/server/`, `src/app/actions.ts`). RLS is enabled with no public policies. Never send totals to the client before a round is revealed; `src/server/view.ts` enforces this when building the session view.
- Identity is an httpOnly cookie per join code holding the participant id; there are no accounts. Server actions check membership and host rights themselves and return `ActionResult` (`{ ok, error }`).
- Pages poll to pick up other players' moves.
- Database constraints carry the game rules. `selectPlayer` maps Postgres error codes and constraint names to user messages, so keep them in step with `supabase/migrations/`.
- `stat_snapshots` rows are immutable, and each selection pins a `snapshot_id` so later data loads never change past results.
- Schema changes are new numbered files in `supabase/migrations/`.
- Combined-total mode exists only as logic (`src/lib/combined.ts`), with no screens.

## Phone game

- State is one localStorage entry (`cricket-target-games-v1`, shape in `src/game/types.ts`); changes must keep existing saved games loading, including ones written by the earlier single-file version.
- Game rules are plain functions in `src/game/rules.ts` that mutate the game; UI changes state through `commit` from `useStore`, which mutates, saves and re-renders.
- A game is `movies` or `cricket` (`Game.kind`; missing means cricket). Per-statistic labels, parsing, formatting and limits live in `src/game/metrics.ts`. Ratings are stored as whole tenths (4.3 -> 43) so sums and ties are exact.
- Movie data comes live from MDBList (`src/game/mdblist.ts`) using the user's own key, saved in localStorage (`src/game/apiKey.ts`). Never commit a key; `apps/phone/.env.local` holds one for manual testing only and the app does not read it.
- Use GET requests only with MDBList: it rejects the browser preflight, so its batch POST calls fail from the page. Read ratings from `score` (out of 100), because Letterboxd's `value` is out of 5 on single lookups and out of 10 on others.
- Never show ratings before the reveal. They are fetched then (`src/game/reveal.ts`) and saved on the picks.
- Search results carry only title and year. Tapping one opens a preview (`FilmPreview.tsx`) that loads the film's details for its poster, runtime, genres and plot; `parseInfo` in `mdblist.ts` reads no rating fields, so the preview cannot leak one. The poster and a summary line are saved on the pick (`Pick.poster`, `Pick.info`).
- Theme colours are variables in `src/index.css`; `data-game` on the root element switches the primary colour for cricket.
- Vite uses `base: "./"` and the app fetches `players.json` by relative path, because the published build is served from a sub-path: GitHub Pages at `/bullseye/` (repo `go3-14/bullseye`), built and deployed by `.github/workflows/pages.yml` on pushes to `main` and `feat/movie-game`.

## Further reading

`README.md` (setup, game rules, Cricinfo refresh steps) and `docs/`. Where docs differ from the code or migrations, the code is current.
