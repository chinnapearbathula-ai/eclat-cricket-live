-- ECLAT Cricket Live Score Website - Row Level Security & Realtime Configuration

-- Helper function to check if current authenticated user is an authorized Admin (or Scorer)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users
    where id = auth.uid()
      and role in ('admin', 'scorer')
  );
$$;

-- Enable Row Level Security on ALL 15 tables
alter table public.users enable row level security;
alter table public.tournament enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.playing_xi enable row level security;
alter table public.match_innings enable row level security;
alter table public.ball_events enable row level security;
alter table public.batting_scorecards enable row level security;
alter table public.bowling_scorecards enable row level security;
alter table public.fall_of_wickets enable row level security;
alter table public.partnerships enable row level security;
alter table public.fixtures enable row level security;
alter table public.points_table enable row level security;
alter table public.audit_logs enable row level security;

-- USERS: users can read own profile; admins can read/manage all
drop policy if exists "users_select_own_or_admin" on public.users;
create policy "users_select_own_or_admin"
  on public.users for select
  using (auth.uid() = id or public.is_admin());

drop policy if exists "users_admin_manage" on public.users;
create policy "users_admin_manage"
  on public.users for all
  using (public.is_admin())
  with check (public.is_admin());

-- PUBLIC READ-ONLY + ADMIN WRITE POLICIES
-- Tournament
drop policy if exists "public_read_tournament" on public.tournament;
create policy "public_read_tournament" on public.tournament for select using (true);
drop policy if exists "admin_write_tournament" on public.tournament;
create policy "admin_write_tournament" on public.tournament for all
  using (public.is_admin()) with check (public.is_admin());

-- Teams
drop policy if exists "public_read_teams" on public.teams;
create policy "public_read_teams" on public.teams for select using (true);
drop policy if exists "admin_write_teams" on public.teams;
create policy "admin_write_teams" on public.teams for all
  using (public.is_admin()) with check (public.is_admin());

-- Players
drop policy if exists "public_read_players" on public.players;
create policy "public_read_players" on public.players for select using (true);
drop policy if exists "admin_write_players" on public.players;
create policy "admin_write_players" on public.players for all
  using (public.is_admin()) with check (public.is_admin());

-- Matches (public sees published matches; admin sees all)
drop policy if exists "public_read_published_matches" on public.matches;
create policy "public_read_published_matches" on public.matches for select
  using (is_published = true or public.is_admin());
drop policy if exists "admin_write_matches" on public.matches;
create policy "admin_write_matches" on public.matches for all
  using (public.is_admin()) with check (public.is_admin());

-- Playing XI
drop policy if exists "public_read_playing_xi" on public.playing_xi;
create policy "public_read_playing_xi" on public.playing_xi for select
  using (
    exists (
      select 1 from public.matches m
      where m.id = playing_xi.match_id and (m.is_published = true or public.is_admin())
    )
  );
drop policy if exists "admin_write_playing_xi" on public.playing_xi;
create policy "admin_write_playing_xi" on public.playing_xi for all
  using (public.is_admin()) with check (public.is_admin());

-- Match Innings
drop policy if exists "public_read_match_innings" on public.match_innings;
create policy "public_read_match_innings" on public.match_innings for select
  using (
    exists (
      select 1 from public.matches m
      where m.id = match_innings.match_id and (m.is_published = true or public.is_admin())
    )
  );
drop policy if exists "admin_write_match_innings" on public.match_innings;
create policy "admin_write_match_innings" on public.match_innings for all
  using (public.is_admin()) with check (public.is_admin());

-- Ball Events
drop policy if exists "public_read_ball_events" on public.ball_events;
create policy "public_read_ball_events" on public.ball_events for select
  using (
    exists (
      select 1 from public.matches m
      where m.id = ball_events.match_id and (m.is_published = true or public.is_admin())
    )
  );
drop policy if exists "admin_write_ball_events" on public.ball_events;
create policy "admin_write_ball_events" on public.ball_events for all
  using (public.is_admin()) with check (public.is_admin());

-- Batting Scorecards
drop policy if exists "public_read_batting_scorecards" on public.batting_scorecards;
create policy "public_read_batting_scorecards" on public.batting_scorecards for select
  using (
    exists (
      select 1 from public.matches m
      where m.id = batting_scorecards.match_id and (m.is_published = true or public.is_admin())
    )
  );
drop policy if exists "admin_write_batting_scorecards" on public.batting_scorecards;
create policy "admin_write_batting_scorecards" on public.batting_scorecards for all
  using (public.is_admin()) with check (public.is_admin());

-- Bowling Scorecards
drop policy if exists "public_read_bowling_scorecards" on public.bowling_scorecards;
create policy "public_read_bowling_scorecards" on public.bowling_scorecards for select
  using (
    exists (
      select 1 from public.matches m
      where m.id = bowling_scorecards.match_id and (m.is_published = true or public.is_admin())
    )
  );
drop policy if exists "admin_write_bowling_scorecards" on public.bowling_scorecards;
create policy "admin_write_bowling_scorecards" on public.bowling_scorecards for all
  using (public.is_admin()) with check (public.is_admin());

-- Fall of Wickets
drop policy if exists "public_read_fall_of_wickets" on public.fall_of_wickets;
create policy "public_read_fall_of_wickets" on public.fall_of_wickets for select
  using (
    exists (
      select 1 from public.matches m
      where m.id = fall_of_wickets.match_id and (m.is_published = true or public.is_admin())
    )
  );
drop policy if exists "admin_write_fall_of_wickets" on public.fall_of_wickets;
create policy "admin_write_fall_of_wickets" on public.fall_of_wickets for all
  using (public.is_admin()) with check (public.is_admin());

-- Partnerships
drop policy if exists "public_read_partnerships" on public.partnerships;
create policy "public_read_partnerships" on public.partnerships for select
  using (
    exists (
      select 1 from public.matches m
      where m.id = partnerships.match_id and (m.is_published = true or public.is_admin())
    )
  );
drop policy if exists "admin_write_partnerships" on public.partnerships;
create policy "admin_write_partnerships" on public.partnerships for all
  using (public.is_admin()) with check (public.is_admin());

-- Fixtures
drop policy if exists "public_read_fixtures" on public.fixtures;
create policy "public_read_fixtures" on public.fixtures for select using (true);
drop policy if exists "admin_write_fixtures" on public.fixtures;
create policy "admin_write_fixtures" on public.fixtures for all
  using (public.is_admin()) with check (public.is_admin());

-- Points Table
drop policy if exists "public_read_points_table" on public.points_table;
create policy "public_read_points_table" on public.points_table for select using (true);
drop policy if exists "admin_write_points_table" on public.points_table;
create policy "admin_write_points_table" on public.points_table for all
  using (public.is_admin()) with check (public.is_admin());

-- Audit Logs (Admin-only read & write)
drop policy if exists "admin_only_audit_logs" on public.audit_logs;
create policy "admin_only_audit_logs" on public.audit_logs for all
  using (public.is_admin()) with check (public.is_admin());

-- Enable Supabase Realtime on live scoring & standings tables
do $$
begin
  alter publication supabase_realtime add table public.matches;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.match_innings;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.ball_events;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.batting_scorecards;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.bowling_scorecards;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.fall_of_wickets;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.partnerships;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.fixtures;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.points_table;
exception when duplicate_object then null;
end $$;
