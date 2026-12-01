-- Initial schema for the cricket guessing game.

create extension if not exists pgcrypto;

create type stat_type as enum ('runs', 'wickets');
create type game_mode as enum ('individual', 'combined');
create type session_status as enum ('setup', 'active', 'completed');
create type round_status as enum ('open', 'locked', 'revealed');
create type stat_source as enum ('cricsheet', 'manual', 'provider');

create table players (
  id uuid primary key default gen_random_uuid(),
  canonical_name text not null,
  aliases text[] not null default '{}',
  country text,
  active boolean not null default false,
  external_id text unique
);
create index players_name_idx on players (lower(canonical_name));

-- Immutable statistic snapshots. Never update or delete rows.
create table stat_snapshots (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id),
  stat_type stat_type not null,
  test_value integer not null default 0 check (test_value >= 0),
  odi_value integer not null default 0 check (odi_value >= 0),
  t20i_value integer not null default 0 check (t20i_value >= 0),
  total_value integer generated always as (test_value + odi_value + t20i_value) stored,
  source stat_source not null,
  is_manual boolean not null default false,
  retrieved_at timestamptz not null default now(),
  cutoff_date date not null
);
create index stat_snapshots_latest_idx
  on stat_snapshots (player_id, stat_type, retrieved_at desc);

create function forbid_snapshot_mutation() returns trigger as $$
begin
  raise exception 'stat_snapshots rows are immutable';
end;
$$ language plpgsql;

create trigger stat_snapshots_immutable
  before update or delete on stat_snapshots
  for each row execute function forbid_snapshot_mutation();

create table participants (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  created_at timestamptz not null default now()
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  join_code text not null unique,
  game_mode game_mode not null default 'individual',
  stat_type stat_type not null default 'runs',
  status session_status not null default 'setup',
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);

create table session_participants (
  session_id uuid not null references sessions(id) on delete cascade,
  participant_id uuid not null references participants(id),
  is_host boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (session_id, participant_id)
);

create table session_exclusions (
  session_id uuid not null references sessions(id) on delete cascade,
  player_id uuid not null references players(id),
  created_at timestamptz not null default now(),
  primary key (session_id, player_id)
);

create table rounds (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  round_number integer not null check (round_number > 0),
  stat_type stat_type not null,
  target_value integer check (target_value >= 0),
  target_rule text check (target_rule in ('exact', 'closest', 'under', 'over', 'highest')),
  status round_status not null default 'open',
  created_at timestamptz not null default now(),
  unique (session_id, round_number)
);

create table selections (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  round_id uuid not null references rounds(id) on delete cascade,
  participant_id uuid not null references participants(id),
  player_id uuid not null references players(id),
  snapshot_id uuid references stat_snapshots(id),
  selected_at timestamptz not null default now(),
  -- A cricketer can be selected only once per session, across all rounds,
  -- participants and statistics.
  constraint selections_one_player_per_session unique (session_id, player_id)
);

create function reject_excluded_selection() returns trigger as $$
begin
  if exists (
    select 1 from session_exclusions
    where session_id = new.session_id and player_id = new.player_id
  ) then
    raise exception 'Player is excluded from this session'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$ language plpgsql;

create trigger selections_reject_excluded
  before insert on selections
  for each row execute function reject_excluded_selection();

create table guesses (
  id uuid primary key default gen_random_uuid(),
  selection_id uuid not null unique references selections(id) on delete cascade,
  value integer not null check (value >= 0),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table scores (
  round_id uuid not null references rounds(id) on delete cascade,
  selection_id uuid not null references selections(id) on delete cascade,
  participant_id uuid not null references participants(id),
  abs_difference integer not null check (abs_difference >= 0),
  placement integer not null check (placement > 0),
  points integer not null default 0,
  primary key (round_id, selection_id)
);

-- Friendly selection RPC: maps the unique violation to a clear message.
create function select_player(
  p_session uuid,
  p_round uuid,
  p_participant uuid,
  p_player uuid,
  p_snapshot uuid
) returns uuid as $$
declare
  new_id uuid;
begin
  insert into selections (session_id, round_id, participant_id, player_id, snapshot_id)
  values (p_session, p_round, p_participant, p_player, p_snapshot)
  returning id into new_id;
  return new_id;
exception
  when unique_violation then
    raise exception 'Player already selected in this session'
      using errcode = 'unique_violation';
end;
$$ language plpgsql;
