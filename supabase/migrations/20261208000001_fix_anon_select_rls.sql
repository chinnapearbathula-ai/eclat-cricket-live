-- Fix anonymous SELECT policies so anon never evaluates app_auth.is_admin()

-- 1. matches
drop policy if exists "public_read_published_matches" on public.matches;
create policy "anon_read_published_matches"
  on public.matches for select to anon
  using (is_published = true);
create policy "auth_read_matches"
  on public.matches for select to authenticated
  using (is_published = true or app_auth.is_admin());

-- 2. playing_xi
drop policy if exists "public_read_playing_xi" on public.playing_xi;
create policy "anon_read_playing_xi"
  on public.playing_xi for select to anon
  using (exists (select 1 from public.matches m where m.id = playing_xi.match_id and m.is_published = true));
create policy "auth_read_playing_xi"
  on public.playing_xi for select to authenticated
  using (exists (select 1 from public.matches m where m.id = playing_xi.match_id and (m.is_published = true or app_auth.is_admin())));

-- 3. match_innings
drop policy if exists "public_read_match_innings" on public.match_innings;
create policy "anon_read_match_innings"
  on public.match_innings for select to anon
  using (exists (select 1 from public.matches m where m.id = match_innings.match_id and m.is_published = true));
create policy "auth_read_match_innings"
  on public.match_innings for select to authenticated
  using (exists (select 1 from public.matches m where m.id = match_innings.match_id and (m.is_published = true or app_auth.is_admin())));

-- 4. ball_events
drop policy if exists "public_read_ball_events" on public.ball_events;
create policy "anon_read_ball_events"
  on public.ball_events for select to anon
  using (exists (select 1 from public.matches m where m.id = ball_events.match_id and m.is_published = true));
create policy "auth_read_ball_events"
  on public.ball_events for select to authenticated
  using (exists (select 1 from public.matches m where m.id = ball_events.match_id and (m.is_published = true or app_auth.is_admin())));

-- 5. batting_scorecards
drop policy if exists "public_read_batting_scorecards" on public.batting_scorecards;
create policy "anon_read_batting_scorecards"
  on public.batting_scorecards for select to anon
  using (exists (select 1 from public.matches m where m.id = batting_scorecards.match_id and m.is_published = true));
create policy "auth_read_batting_scorecards"
  on public.batting_scorecards for select to authenticated
  using (exists (select 1 from public.matches m where m.id = batting_scorecards.match_id and (m.is_published = true or app_auth.is_admin())));

-- 6. bowling_scorecards
drop policy if exists "public_read_bowling_scorecards" on public.bowling_scorecards;
create policy "anon_read_bowling_scorecards"
  on public.bowling_scorecards for select to anon
  using (exists (select 1 from public.matches m where m.id = bowling_scorecards.match_id and m.is_published = true));
create policy "auth_read_bowling_scorecards"
  on public.bowling_scorecards for select to authenticated
  using (exists (select 1 from public.matches m where m.id = bowling_scorecards.match_id and (m.is_published = true or app_auth.is_admin())));

-- 7. fall_of_wickets
drop policy if exists "public_read_fall_of_wickets" on public.fall_of_wickets;
create policy "anon_read_fall_of_wickets"
  on public.fall_of_wickets for select to anon
  using (exists (select 1 from public.matches m where m.id = fall_of_wickets.match_id and m.is_published = true));
create policy "auth_read_fall_of_wickets"
  on public.fall_of_wickets for select to authenticated
  using (exists (select 1 from public.matches m where m.id = fall_of_wickets.match_id and (m.is_published = true or app_auth.is_admin())));

-- 8. partnerships
drop policy if exists "public_read_partnerships" on public.partnerships;
create policy "anon_read_partnerships"
  on public.partnerships for select to anon
  using (exists (select 1 from public.matches m where m.id = partnerships.match_id and m.is_published = true));
create policy "auth_read_partnerships"
  on public.partnerships for select to authenticated
  using (exists (select 1 from public.matches m where m.id = partnerships.match_id and (m.is_published = true or app_auth.is_admin())));
