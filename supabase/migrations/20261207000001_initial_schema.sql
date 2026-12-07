-- ECLAT Cricket Live Score Website - Initial Database Schema
-- Covers all 15 core tables, constraints, indexes, and helper functions

create extension if not exists "pgcrypto";

-- 1. Users (linked to Supabase Auth)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text,
  employee_id text,
  role text not null default 'viewer' check (role in ('admin', 'scorer', 'viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Tournament
create table if not exists public.tournament (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  season text not null default '2026',
  organizer text not null default 'ECLAT Engineering Consultants',
  description text,
  start_date date,
  end_date date,
  status text not null default 'active' check (status in ('upcoming', 'active', 'completed')),
  created_at timestamptz not null default now()
);

-- 3. Teams
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  short_name text not null,
  department text,
  primary_color text not null default '#D4AF37',
  logo_url text,
  created_at timestamptz not null default now()
);

-- 4. Players
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references public.teams(id) on delete set null,
  full_name text not null,
  employee_id text not null unique,
  batting_style text not null default 'Right-hand bat',
  bowling_style text not null default 'Right-arm medium',
  playing_role text not null default 'All-rounder' check (playing_role in ('Batter', 'Bowler', 'All-rounder', 'Wicketkeeper')),
  jersey_number integer,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 5. Matches
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid references public.tournament(id) on delete set null,
  match_name text not null,
  team_a_id uuid not null references public.teams(id) on delete restrict,
  team_b_id uuid not null references public.teams(id) on delete restrict,
  match_date timestamptz not null,
  venue text not null,
  players_per_team integer not null default 11 check (players_per_team between 2 and 15),
  innings_per_team integer not null default 1 check (innings_per_team in (1, 2)),
  overs_per_innings integer not null default 20 check (overs_per_innings >= 1 and overs_per_innings <= 100),
  toss_winner_id uuid references public.teams(id) on delete set null,
  toss_decision text check (toss_decision in ('bat', 'bowl')),
  batting_first_team_id uuid references public.teams(id) on delete set null,
  bowling_first_team_id uuid references public.teams(id) on delete set null,
  status text not null default 'upcoming' check (status in ('upcoming', 'toss', 'live', 'paused', 'innings_break', 'completed', 'abandoned')),
  current_innings_number integer not null default 1 check (current_innings_number between 1 and 4),
  winner_team_id uuid references public.teams(id) on delete set null,
  result_summary text,
  win_margin_type text check (win_margin_type in ('runs', 'wickets', 'tie', 'no_result', 'abandoned', 'draw')),
  win_margin_value integer,
  player_of_match_id uuid references public.players(id) on delete set null,
  is_published boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint matches_different_teams check (team_a_id <> team_b_id)
);

-- 6. Playing XI (supports configurable squad size + substitutes)
create table if not exists public.playing_xi (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  batting_order integer not null check (batting_order >= 1),
  is_captain boolean not null default false,
  is_wicketkeeper boolean not null default false,
  is_substitute boolean not null default false,
  replaced_player_id uuid references public.players(id) on delete set null,
  unique (match_id, team_id, player_id)
);

-- 7. Match Innings
create table if not exists public.match_innings (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_number integer not null check (innings_number between 1 and 4),
  batting_team_id uuid not null references public.teams(id) on delete restrict,
  bowling_team_id uuid not null references public.teams(id) on delete restrict,
  total_runs integer not null default 0 check (total_runs >= 0),
  wickets integer not null default 0 check (wickets >= 0),
  legal_balls integer not null default 0 check (legal_balls >= 0),
  overs_display text not null default '0.0',
  extras_total integer not null default 0 check (extras_total >= 0),
  extras_wides integer not null default 0 check (extras_wides >= 0),
  extras_no_balls integer not null default 0 check (extras_no_balls >= 0),
  extras_byes integer not null default 0 check (extras_byes >= 0),
  extras_leg_byes integer not null default 0 check (extras_leg_byes >= 0),
  extras_penalty integer not null default 0 check (extras_penalty >= 0),
  target_runs integer,
  striker_id uuid references public.players(id) on delete set null,
  non_striker_id uuid references public.players(id) on delete set null,
  current_bowler_id uuid references public.players(id) on delete set null,
  previous_bowler_id uuid references public.players(id) on delete set null,
  status text not null default 'not_started' check (status in ('not_started', 'live', 'paused', 'completed', 'declared')),
  is_follow_on boolean not null default false,
  started_at timestamptz,
  completed_at timestamptz,
  unique (match_id, innings_number)
);

-- 8. Ball Events (source of truth for ball-by-ball replay and undo)
create table if not exists public.ball_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  sequence_number integer not null check (sequence_number >= 1),
  over_number integer not null check (over_number >= 0),
  ball_in_over integer not null check (ball_in_over >= 0 and ball_in_over <= 6),
  is_legal_delivery boolean not null default true,
  striker_id uuid not null references public.players(id) on delete restrict,
  non_striker_id uuid not null references public.players(id) on delete restrict,
  bowler_id uuid not null references public.players(id) on delete restrict,
  runs_off_bat integer not null default 0 check (runs_off_bat >= 0),
  extra_type text check (extra_type in ('wide', 'no_ball', 'bye', 'leg_bye', 'penalty')),
  extra_runs integer not null default 0 check (extra_runs >= 0),
  secondary_extra_type text check (secondary_extra_type in ('bye', 'leg_bye')),
  secondary_extra_runs integer not null default 0 check (secondary_extra_runs >= 0),
  total_runs integer not null default 0 check (total_runs >= 0),
  is_boundary_four boolean not null default false,
  is_boundary_six boolean not null default false,
  is_wicket boolean not null default false,
  dismissal_type text check (dismissal_type in (
    'bowled', 'caught', 'lbw', 'run_out', 'stumped', 'hit_wicket',
    'retired_out', 'retired_hurt', 'obstructing_field', 'timed_out',
    'hit_twice', 'handled_ball'
  )),
  dismissed_player_id uuid references public.players(id) on delete set null,
  fielder_id uuid references public.players(id) on delete set null,
  lbw_review jsonb,
  commentary text not null default '',
  client_submission_id text,
  is_undone boolean not null default false,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (innings_id, sequence_number),
  unique (innings_id, client_submission_id)
);

-- 9. Batting Scorecards
create table if not exists public.batting_scorecards (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  batting_position integer not null default 1,
  runs integer not null default 0,
  balls_faced integer not null default 0,
  fours integer not null default 0,
  sixes integer not null default 0,
  strike_rate numeric(6,2) not null default 0,
  is_out boolean not null default false,
  is_retired_hurt boolean not null default false,
  dismissal_type text,
  dismissal_text text not null default 'not out',
  bowler_id uuid references public.players(id) on delete set null,
  fielder_id uuid references public.players(id) on delete set null,
  unique (innings_id, player_id)
);

-- 10. Bowling Scorecards
create table if not exists public.bowling_scorecards (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  bowling_order integer not null default 1,
  legal_balls integer not null default 0,
  overs_display text not null default '0.0',
  maidens integer not null default 0,
  runs_conceded integer not null default 0,
  wickets integer not null default 0,
  wides integer not null default 0,
  no_balls integer not null default 0,
  dots integer not null default 0,
  economy numeric(6,2) not null default 0,
  unique (innings_id, player_id)
);

-- 11. Fall of Wickets
create table if not exists public.fall_of_wickets (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  wicket_number integer not null check (wicket_number >= 1),
  score_at_fall integer not null check (score_at_fall >= 0),
  over_display text not null,
  player_id uuid not null references public.players(id) on delete cascade,
  ball_event_id uuid references public.ball_events(id) on delete set null,
  dismissal_text text not null default '',
  unique (innings_id, wicket_number)
);

-- 12. Partnerships
create table if not exists public.partnerships (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  wicket_number integer not null check (wicket_number >= 1),
  batter1_id uuid not null references public.players(id) on delete cascade,
  batter2_id uuid not null references public.players(id) on delete cascade,
  batter1_runs integer not null default 0,
  batter2_runs integer not null default 0,
  extras_runs integer not null default 0,
  total_runs integer not null default 0,
  balls integer not null default 0,
  is_unbroken boolean not null default true,
  unique (innings_id, wicket_number)
);

-- 13. Fixtures
create table if not exists public.fixtures (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid references public.tournament(id) on delete set null,
  match_id uuid references public.matches(id) on delete set null,
  fixture_number integer not null,
  stage text not null default 'Group Stage' check (stage in ('Group Stage', 'Quarter Final', 'Semi Final', 'Third Place', 'Final')),
  team_a_id uuid references public.teams(id) on delete set null,
  team_b_id uuid references public.teams(id) on delete set null,
  scheduled_at timestamptz not null,
  venue text not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed', 'cancelled')),
  notes text,
  created_at timestamptz not null default now()
);

-- 14. Points Table
create table if not exists public.points_table (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid references public.tournament(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  played integer not null default 0,
  won integer not null default 0,
  lost integer not null default 0,
  tied integer not null default 0,
  no_result integer not null default 0,
  points integer not null default 0,
  runs_scored integer not null default 0,
  balls_faced integer not null default 0,
  runs_conceded integer not null default 0,
  balls_bowled integer not null default 0,
  net_run_rate numeric(7,3) not null default 0,
  updated_at timestamptz not null default now(),
  unique (tournament_id, team_id)
);

-- 15. Audit Logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Performance Indexes
create index if not exists idx_players_team_id on public.players(team_id);
create index if not exists idx_matches_status_date on public.matches(status, match_date);
create index if not exists idx_matches_tournament_id on public.matches(tournament_id);
create index if not exists idx_playing_xi_match_team on public.playing_xi(match_id, team_id);
create index if not exists idx_match_innings_match_id on public.match_innings(match_id, innings_number);
create index if not exists idx_ball_events_innings_seq on public.ball_events(innings_id, sequence_number) where is_undone = false;
create index if not exists idx_ball_events_match_id on public.ball_events(match_id);
create index if not exists idx_batting_scorecards_innings on public.batting_scorecards(innings_id, batting_position);
create index if not exists idx_batting_scorecards_player on public.batting_scorecards(player_id);
create index if not exists idx_bowling_scorecards_innings on public.bowling_scorecards(innings_id, bowling_order);
create index if not exists idx_bowling_scorecards_player on public.bowling_scorecards(player_id);
create index if not exists idx_fow_innings on public.fall_of_wickets(innings_id, wicket_number);
create index if not exists idx_partnerships_innings on public.partnerships(innings_id, wicket_number);
create index if not exists idx_fixtures_tournament on public.fixtures(tournament_id, scheduled_at);
create index if not exists idx_points_table_ranking on public.points_table(tournament_id, points desc, net_run_rate desc);
create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);

-- Updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists trg_matches_updated_at on public.matches;
create trigger trg_matches_updated_at
  before update on public.matches
  for each row execute function public.set_updated_at();

drop trigger if exists trg_points_table_updated_at on public.points_table;
create trigger trg_points_table_updated_at
  before update on public.points_table
  for each row execute function public.set_updated_at();

-- Automatically sync auth.users signup into public.users (always as viewer by default)
create or replace function public.handle_new_auth_user()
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Seed default ECLAT Annual Day tournament if none exists
insert into public.tournament (name, season, organizer, description, status)
select
  'ECLAT Annual Day Cricket Championship',
  '2026',
  'ECLAT Engineering Consultants',
  'Official corporate cricket championship for ECLAT Engineering Consultants Annual Day Sports Event.',
  'active'
where not exists (select 1 from public.tournament);
