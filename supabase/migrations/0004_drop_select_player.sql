-- The app inserts into `selections` directly and maps constraint errors itself,
-- so this function from 0001 was never called.
drop function if exists select_player(uuid, uuid, uuid, uuid, uuid);
