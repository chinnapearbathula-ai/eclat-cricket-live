-- AI Telugu Cricket Commentary System tables, indexes, RLS, and Realtime

-- 1. Commentary settings (global master config + per-match enable/disable overrides)
create table if not exists public.telugu_commentary_settings (
  id uuid primary key default gen_random_uuid(),
  scope text not null unique check (scope = 'global'),
  is_enabled boolean not null default true,
  match_filter_mode text not null default 'all' check (match_filter_mode in ('all', 'selected')),
  selected_match_ids uuid[] not null default '{}',
  disabled_match_ids uuid[] not null default '{}',
  style text not null default 'balanced' check (style in ('comedy', 'professional', 'mass', 'balanced')),
  comedy_intensity text not null default 'medium' check (comedy_intensity in ('low', 'medium', 'high')),
  serious_frequency text not null default 'medium' check (serious_frequency in ('low', 'medium', 'high')),
  player_humour boolean not null default true,
  situation_humour boolean not null default true,
  family_safe boolean not null default true,
  language_mode text not null default 'telugu_english' check (language_mode in ('telugu_only', 'telugu_english')),
  total_generated integer not null default 0,
  ai_requests_count integer not null default 0,
  failed_requests_count integer not null default 0,
  last_success_at timestamptz,
  last_error_message text,
  last_provider text,
  updated_at timestamptz not null default now()
);

-- Seed default global configuration idempotently
insert into public.telugu_commentary_settings (scope)
values ('global')
on conflict (scope) do nothing;

-- 2. Commentary history (persisted per match & unique ball/event key)
create table if not exists public.telugu_commentary_history (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid references public.match_innings(id) on delete cascade,
  innings_number integer not null default 1,
  over_number integer not null default 0,
  ball_number integer not null default 0,
  ball_event_id uuid references public.ball_events(id) on delete cascade,
  event_key text not null,
  striker_id uuid references public.players(id) on delete set null,
  bowler_id uuid references public.players(id) on delete set null,
  striker_name text,
  bowler_name text,
  category text not null default 'general',
  commentary_text text not null,
  style_used text not null default 'balanced',
  language_mode text not null default 'telugu_english',
  provider text not null default 'fallback',
  generation_status text not null default 'success' check (generation_status in ('success', 'fallback', 'failed')),
  error_message text,
  created_at timestamptz not null default now(),
  unique (match_id, event_key)
);

create index if not exists idx_telugu_history_match_created
  on public.telugu_commentary_history (match_id, created_at desc);

create index if not exists idx_telugu_history_match_over
  on public.telugu_commentary_history (match_id, innings_number, over_number, ball_number);

create index if not exists idx_telugu_history_ball_event
  on public.telugu_commentary_history (ball_event_id);

-- 3. Visitor commentary preferences (persisted by anonymous visitor token)
create table if not exists public.user_commentary_preferences (
  visitor_id text primary key,
  commentary_enabled boolean not null default true,
  voice_enabled boolean not null default false,
  is_muted boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Enable RLS
alter table public.telugu_commentary_settings enable row level security;
alter table public.telugu_commentary_history enable row level security;
alter table public.user_commentary_preferences enable row level security;

-- RLS policies: telugu_commentary_settings
drop policy if exists "anon_read_telugu_settings" on public.telugu_commentary_settings;
create policy "anon_read_telugu_settings"
  on public.telugu_commentary_settings for select to anon
  using (true);

drop policy if exists "auth_read_telugu_settings" on public.telugu_commentary_settings;
create policy "auth_read_telugu_settings"
  on public.telugu_commentary_settings for select to authenticated
  using (true);

drop policy if exists "admin_insert_telugu_settings" on public.telugu_commentary_settings;
create policy "admin_insert_telugu_settings"
  on public.telugu_commentary_settings for insert to authenticated
  with check (app_auth.is_admin());

drop policy if exists "admin_update_telugu_settings" on public.telugu_commentary_settings;
create policy "admin_update_telugu_settings"
  on public.telugu_commentary_settings for update to authenticated
  using (app_auth.is_admin())
  with check (app_auth.is_admin());

-- RLS policies: telugu_commentary_history
drop policy if exists "anon_read_telugu_history" on public.telugu_commentary_history;
create policy "anon_read_telugu_history"
  on public.telugu_commentary_history for select to anon
  using (exists (select 1 from public.matches m where m.id = telugu_commentary_history.match_id and m.is_published = true));

drop policy if exists "auth_read_telugu_history" on public.telugu_commentary_history;
create policy "auth_read_telugu_history"
  on public.telugu_commentary_history for select to authenticated
  using (exists (select 1 from public.matches m where m.id = telugu_commentary_history.match_id and (m.is_published = true or app_auth.is_admin())));

drop policy if exists "admin_write_telugu_history" on public.telugu_commentary_history;
create policy "admin_write_telugu_history"
  on public.telugu_commentary_history for insert to authenticated
  with check (app_auth.is_admin());

drop policy if exists "admin_update_telugu_history" on public.telugu_commentary_history;
create policy "admin_update_telugu_history"
  on public.telugu_commentary_history for update to authenticated
  using (app_auth.is_admin())
  with check (app_auth.is_admin());

drop policy if exists "admin_delete_telugu_history" on public.telugu_commentary_history;
create policy "admin_delete_telugu_history"
  on public.telugu_commentary_history for delete to authenticated
  using (app_auth.is_admin());

-- RLS policies: user_commentary_preferences (public visitor session preferences)
drop policy if exists "public_read_user_commentary_prefs" on public.user_commentary_preferences;
create policy "public_read_user_commentary_prefs"
  on public.user_commentary_preferences for select to anon, authenticated
  using (true);

drop policy if exists "public_insert_user_commentary_prefs" on public.user_commentary_preferences;
create policy "public_insert_user_commentary_prefs"
  on public.user_commentary_preferences for insert to anon, authenticated
  with check (char_length(visitor_id) between 8 and 100);

drop policy if exists "public_update_user_commentary_prefs" on public.user_commentary_preferences;
create policy "public_update_user_commentary_prefs"
  on public.user_commentary_preferences for update to anon, authenticated
  using (char_length(visitor_id) between 8 and 100)
  with check (char_length(visitor_id) between 8 and 100);

-- Add to Realtime publication
do $$
begin
  alter publication supabase_realtime add table public.telugu_commentary_settings;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.telugu_commentary_history;
exception when duplicate_object then null;
end $$;
