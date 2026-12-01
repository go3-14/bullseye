# Database Schema

PostgreSQL via Supabase. The executable version is in `supabase/migrations/0001_init.sql`.

## Tables

### players
`id`, `canonical_name`, `aliases text[]`, `country`, `active`, `external_id` (Cricsheet person ID, unique), `cricinfo_id` (unique), `search_text` (lowercased full name plus aliases, searched by the app).

### stat_snapshots
Immutable. `id`, `player_id`, `stat_type` (`runs` | `wickets`), `test_value`, `odi_value`, `t20i_value`, `total_value` (generated = sum), `source` (`cricsheet` | `manual` | `provider` | `cricinfo`), `is_manual`, `retrieved_at`, `cutoff_date`.

### participants
`id`, `display_name`, `created_at`.

### sessions
`id`, `name`, `description`, `join_code` (unique), `game_mode` (`individual` | `combined`), `stat_type`, `status` (`setup` | `active` | `completed`), `created_at`, `started_at`, `completed_at`.

### session_participants
`session_id`, `participant_id`, `is_host`, `joined_at`. PK `(session_id, participant_id)`.

### session_exclusions
`session_id`, `player_id`, `created_at`. PK `(session_id, player_id)`.

### rounds
`id`, `session_id`, `round_number`, `stat_type`, `target_value` (combined mode), `target_rule`, `status` (`open` | `locked` | `revealed`), `created_at`. Unique `(session_id, round_number)`.

### selections
`id`, `session_id`, `round_id`, `participant_id`, `player_id`, `snapshot_id`, `selected_at`.

Key constraints:

- `UNIQUE (session_id, player_id)` enforces one selection of a cricketer per session across all rounds, participants and statistics.
- A trigger rejects a selection if the player is in `session_exclusions` for that session.

### guesses
`id`, `selection_id` (unique, one final guess per selection), `value` (`CHECK (value >= 0)`), `submitted_at`, `updated_at`.

### scores
`round_id`, `participant_id`, `selection_id`, `abs_difference`, `placement`, `points`. PK `(round_id, selection_id)`.

The `latest_stat_snapshots` view returns the newest snapshot per player and statistic and excludes `cricsheet` rows, because Cricsheet totals are incomplete for older careers.

## Derived status

A cricketer's status in a session is derived, never stored:

1. In `session_exclusions` -> Excluded
2. Else in `selections` -> Selected
3. Else -> Available

## Integrity notes

- Selection happens through an RPC that inserts inside a transaction and maps a unique violation to a friendly "already selected" error.
- Snapshot rows are never updated or deleted, so history is stable.
- Row Level Security: participants may read their session's data; hidden guesses are only readable by their owner until the round is revealed.
