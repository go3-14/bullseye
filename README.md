# Cricket Game

A multiplayer cricket statistics guessing game for friends. Pick a cricketer nobody else has picked, guess their international career runs or wickets, and score points for being closest to the real number.

## Status

Planning and core game logic. See [`docs/`](docs) for the product requirements, viability assessment, data source strategy, schema design and roadmap.

## Game modes

- **Individual guessing (primary):** each participant picks a unique cricketer and guesses a career total. Closest guess wins the round.
- **Combined totals (optional):** sets of cricketers are summed and compared with a target.

Both modes support **international runs** and **international wickets** (Test + ODI + T20I).

## Stack

Next.js (TypeScript) + Supabase (Postgres, Realtime). Pure game logic lives in `src/lib` and is tested with Vitest.

## Development

```bash
npm install
npm test
```

## Docs

- [Product requirements](docs/PRD.md)
- [Viability](docs/VIABILITY.md)
- [Stats data sources](docs/DATA_SOURCES.md)
- [Database schema](docs/SCHEMA.md)
- [Roadmap](docs/ROADMAP.md)
