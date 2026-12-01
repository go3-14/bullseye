-- Trusted career statistics come from ESPNcricinfo (scraped for personal use)
-- or manual entry. Cricsheet-derived totals are incomplete for older careers,
-- so they must never be offered to the game.

alter type stat_source add value if not exists 'cricinfo';

alter table players add column cricinfo_id text unique;
alter table players add column search_text text;

-- Backfill: search on the lowercased name (the loader also adds aliases).
update players set search_text = lower(canonical_name) where search_text is null;
create index players_search_text_trgm_idx on players using gin (search_text gin_trgm_ops);

-- Same columns as before, plus a filter that excludes Cricsheet-derived rows.
create or replace view latest_stat_snapshots with (security_invoker = true) as
select distinct on (player_id, stat_type)
  id, player_id, stat_type, test_value, odi_value, t20i_value, total_value,
  source, is_manual, retrieved_at, cutoff_date
from stat_snapshots
where source <> 'cricsheet'
order by player_id, stat_type, retrieved_at desc, id;
