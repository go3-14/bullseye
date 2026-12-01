-- Lock tables down, add a latest-snapshot view, and tighten selection rules.

-- The app talks to Postgres only through server code using the service role
-- key, which bypasses RLS. Enabling RLS with no policies denies direct access
-- with the public anon key, so hidden guesses cannot be read from a browser.
alter table players enable row level security;
alter table stat_snapshots enable row level security;
alter table participants enable row level security;
alter table sessions enable row level security;
alter table session_participants enable row level security;
alter table session_exclusions enable row level security;
alter table rounds enable row level security;
alter table selections enable row level security;
alter table guesses enable row level security;
alter table scores enable row level security;

-- One cricketer per participant per round (a participant may not pick twice).
alter table selections
  add constraint selections_one_per_participant_per_round unique (round_id, participant_id);

-- Latest snapshot per player and statistic.
create view latest_stat_snapshots with (security_invoker = true) as
select distinct on (player_id, stat_type)
  id, player_id, stat_type, test_value, odi_value, t20i_value, total_value,
  source, is_manual, retrieved_at, cutoff_date
from stat_snapshots
order by player_id, stat_type, retrieved_at desc, id;

-- Fast case-insensitive player search.
create extension if not exists pg_trgm;
create index players_name_trgm_idx on players using gin (canonical_name gin_trgm_ops);
