-- Security & Performance Hardening Migration
-- 1. Move handle_new_auth_user trigger function out of exposed public schema into app_auth
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_auth_user();

create or replace function app_auth.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'viewer'
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

revoke all on function app_auth.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_auth.handle_new_auth_user();

-- 2. Covering indexes for foreign keys
create index if not exists idx_audit_logs_actor_id on public.audit_logs(actor_id);
create index if not exists idx_ball_events_bowler_id on public.ball_events(bowler_id);
create index if not exists idx_ball_events_created_by on public.ball_events(created_by);
create index if not exists idx_ball_events_dismissed_player_id on public.ball_events(dismissed_player_id);
create index if not exists idx_ball_events_fielder_id on public.ball_events(fielder_id);
create index if not exists idx_ball_events_non_striker_id on public.ball_events(non_striker_id);
create index if not exists idx_ball_events_striker_id on public.ball_events(striker_id);
create index if not exists idx_batting_scorecards_bowler_id on public.batting_scorecards(bowler_id);
create index if not exists idx_batting_scorecards_fielder_id on public.batting_scorecards(fielder_id);
create index if not exists idx_batting_scorecards_match_id on public.batting_scorecards(match_id);
create index if not exists idx_bowling_scorecards_match_id on public.bowling_scorecards(match_id);
create index if not exists idx_fow_ball_event_id on public.fall_of_wickets(ball_event_id);
create index if not exists idx_fow_match_id on public.fall_of_wickets(match_id);
create index if not exists idx_fow_player_id on public.fall_of_wickets(player_id);
create index if not exists idx_fixtures_match_id on public.fixtures(match_id);
create index if not exists idx_fixtures_team_a_id on public.fixtures(team_a_id);
create index if not exists idx_fixtures_team_b_id on public.fixtures(team_b_id);
create index if not exists idx_match_innings_batting_team on public.match_innings(batting_team_id);
create index if not exists idx_match_innings_bowling_team on public.match_innings(bowling_team_id);
create index if not exists idx_match_innings_current_bowler on public.match_innings(current_bowler_id);
create index if not exists idx_match_innings_non_striker on public.match_innings(non_striker_id);
create index if not exists idx_match_innings_previous_bowler on public.match_innings(previous_bowler_id);
create index if not exists idx_match_innings_striker on public.match_innings(striker_id);
create index if not exists idx_matches_batting_first on public.matches(batting_first_team_id);
create index if not exists idx_matches_bowling_first on public.matches(bowling_first_team_id);
create index if not exists idx_matches_created_by on public.matches(created_by);
create index if not exists idx_matches_potm on public.matches(player_of_match_id);
create index if not exists idx_matches_team_a on public.matches(team_a_id);
create index if not exists idx_matches_team_b on public.matches(team_b_id);
create index if not exists idx_matches_toss_winner on public.matches(toss_winner_id);
create index if not exists idx_matches_winner_team on public.matches(winner_team_id);
create index if not exists idx_partnerships_batter1 on public.partnerships(batter1_id);
create index if not exists idx_partnerships_batter2 on public.partnerships(batter2_id);
create index if not exists idx_partnerships_match_id on public.partnerships(match_id);
create index if not exists idx_playing_xi_player_id on public.playing_xi(player_id);
create index if not exists idx_playing_xi_replaced_player on public.playing_xi(replaced_player_id);
create index if not exists idx_playing_xi_team_id on public.playing_xi(team_id);
create index if not exists idx_points_table_team_id on public.points_table(team_id);
