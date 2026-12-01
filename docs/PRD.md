# Product Requirements Document

## 1. Overview

A multiplayer cricket statistics guessing game. Friends join a session, each selects a cricketer, guesses that cricketer's international career total (runs or wickets), and earns points for accuracy once the round is revealed.

Supported statistics at launch:

- **International runs** = Test + ODI + T20I
- **International wickets** = Test + ODI + T20I

Excluded unless explicitly enabled: IPL and other franchise leagues, domestic, first-class, List A, youth and unofficial matches.

## 2. Goals

- Competitive, quick gameplay for any number of friends (no fixed limit of three).
- A cricketer can be selected only once per session.
- Hosts can exclude cricketers from a session.
- Statistics are retrieved automatically, with source and cut-off date shown.
- Scores, differences and rankings are calculated automatically.
- Past sessions are stored and never change.

## 3. Game formats

### A. Individual guessing (primary)

Each participant selects a cricketer and submits a guess. When the host locks the round, actual totals are revealed and points awarded by closeness (absolute difference).

### B. Combined totals (optional)

Participants build sets of N cricketers (N configurable). Set totals are compared with a target using a host-chosen rule: exact, closest, stay under, exceed, or highest total.

## 4. Sessions

A session is one complete game for one group. It owns its participants, exclusions, selections, rounds, guesses, scores and history. Starting a new session releases all cricketers again; old sessions are never overwritten.

Host can: create a session, name it, add or remove participants, choose game mode and statistic, manage exclusions, start and lock rounds.

## 5. Participants

Dynamic number of participants. Each has a display name, unique ID, selections, guesses, points and rank. MVP uses names only (no accounts). Later: join by link or session code.

## 6. Player selection and uniqueness

- A cricketer selected by anyone cannot be selected again in the same session, across all participants, rounds, and both statistics, via any method (manual or random).
- Enforced in the database with `UNIQUE (session_id, player_id)`, not only in the UI. Concurrent attempts must fail cleanly for the loser.
- Search results show each cricketer as **Available**, **Selected** or **Excluded**.

## 7. Exclusions

Host can search, add, remove and bulk-exclude cricketers. Statuses are distinct:

| Status | Meaning |
| --- | --- |
| Available | Can be selected |
| Selected | Already picked in this session |
| Excluded | Removed from the pool by the host |

Excluding an already-selected cricketer requires a host decision about the existing selection. Removing an exclusion makes a cricketer available only if not already selected.

## 8. Guessing

- Guesses are non-negative integers.
- One final guess per selection.
- Editable until the round is locked (if the host allows).
- Hidden from others until reveal, unless open play is enabled.
- After lock, changes need a host correction.
- `difference = guess - actual`, `absolute difference = |guess - actual|`.

## 9. Scoring

Configurable, default closest-guess scoring:

| Result | Points |
| --- | --- |
| Exact guess | 10 |
| Closest | 5 |
| Second closest | 3 |
| Third closest | 1 |
| Others | 0 |

Ties share the same placement and award the same points. MVP ships only exact and closest-guess scoring. Points accumulate in a session leaderboard that updates after each reveal.

## 10. Statistics data

- Retrieve per-format runs and wickets and compute totals.
- Every statistic stores source, retrieval timestamp, cut-off date, format breakdown and total.
- Host can enter or correct a statistic manually; manual entries are visibly marked.
- **Historical stability:** a session pins the statistic snapshots it uses; later changes to a player's career totals never alter past results.
- Unverified data must show a warning.

Future statistics (only when reliable data exists): centuries, half-centuries, catches, sixes, fours, per-format runs and wickets.

## 11. Screens (mobile-first)

1. Home (new session, recent sessions, history)
2. Create session
3. Manage excluded players
4. Round setup (statistic, scoring, guess visibility, target if combined mode)
5. Player selection (Available / Selected / Excluded clearly distinguished)
6. Guess submission
7. Reveal results
8. Leaderboard
9. Session history

## 12. Non-functional

- Mobile-first, fast, usable in one hand.
- Realtime updates so all participants see selections and leaderboard changes.
- Data integrity enforced at database level.
- Attribution for data providers where required.

## 13. Data model

See [SCHEMA.md](SCHEMA.md).
