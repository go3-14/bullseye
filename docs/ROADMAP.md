# Roadmap

## Milestone 0: Foundations (this repo state)
- PRD, viability, data strategy, schema.
- Scoring and combined-total logic with tests.

## Milestone 1: Data (ingestion script built, needs a live run)
- Supabase project and migrations applied.
- Cricsheet ingestion script producing `stat_snapshots` for runs and wickets.
- Validation against a hand-checked list of well-known players.
- Player search with alias matching.

## Milestone 2: Sessions and selection (built, polling instead of realtime)
- Create session, add participants, join by code.
- Exclusion management screen.
- Player selection screen with Available / Selected / Excluded states.
- Realtime updates when a cricketer is taken.

## Milestone 3: Rounds and guessing (built)
- Round setup for runs or wickets.
- Hidden guess submission and editing until lock.
- Host locks round, reveal screen, scores persisted.

## Milestone 4: Leaderboard and history (leaderboard built, history screen pending)
- Session leaderboard, per-round breakdown.
- Session history with pinned snapshots.

## Milestone 5: Combined-total mode
- Sets of N cricketers, target and rule selection, results screen.

## Milestone 6: Polish and launch
- Mobile UI polish, accessibility pass, error states.
- Manual stat override with visible flag.
- Deploy to Vercel, scheduled ingestion job.
- Confirm data license and add attribution.

## Later
- Accounts, invite links, additional statistics (centuries, catches, sixes), alternative scoring modes.
