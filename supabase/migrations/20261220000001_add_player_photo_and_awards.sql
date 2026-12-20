-- Add optional player photograph URL and match awards summary snapshot
-- Non-destructive: preserves all existing teams, players, matches, innings, and ball_events

alter table public.players
  add column if not exists photo_url text;

alter table public.matches
  add column if not exists best_batsman_id uuid references public.players(id) on delete set null,
  add column if not exists best_bowler_id uuid references public.players(id) on delete set null,
  add column if not exists awards_summary jsonb;

create index if not exists idx_matches_best_batsman on public.matches(best_batsman_id);
create index if not exists idx_matches_best_bowler on public.matches(best_bowler_id);
