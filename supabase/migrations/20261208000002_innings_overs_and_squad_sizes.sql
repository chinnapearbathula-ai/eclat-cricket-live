-- Add per-innings independent over limits and per-team squad sizes
-- Non-destructive: preserves all existing match, team, player, and ball data

alter table public.matches
  add column if not exists innings_overs jsonb not null default '{}'::jsonb,
  add column if not exists team_a_players_count integer check (team_a_players_count is null or team_a_players_count between 2 and 15),
  add column if not exists team_b_players_count integer check (team_b_players_count is null or team_b_players_count between 2 and 15);

alter table public.match_innings
  add column if not exists overs_limit integer check (overs_limit is null or (overs_limit >= 1 and overs_limit <= 100));

-- Backfill existing innings with their match's configured overs_per_innings
update public.match_innings mi
set overs_limit = m.overs_per_innings
from public.matches m
where mi.match_id = m.id
  and mi.overs_limit is null;

-- Backfill matches.innings_overs map where empty
update public.matches
set innings_overs = case
  when innings_per_team = 2 then jsonb_build_object(
    '1', overs_per_innings,
    '2', overs_per_innings,
    '3', overs_per_innings,
    '4', overs_per_innings
  )
  else jsonb_build_object(
    '1', overs_per_innings,
    '2', overs_per_innings
  )
end
where innings_overs = '{}'::jsonb;
