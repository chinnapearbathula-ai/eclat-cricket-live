export type UserRole = "admin" | "scorer" | "viewer";

export type MatchStatus =
  | "upcoming"
  | "toss"
  | "live"
  | "paused"
  | "innings_break"
  | "completed"
  | "abandoned";

export type InningsStatus =
  | "not_started"
  | "live"
  | "paused"
  | "completed"
  | "declared";

export type ExtraType = "wide" | "no_ball" | "bye" | "leg_bye" | "penalty";
export type SecondaryExtraType = "bye" | "leg_bye";

export type DismissalType =
  | "bowled"
  | "caught"
  | "lbw"
  | "run_out"
  | "stumped"
  | "hit_wicket"
  | "retired_out"
  | "retired_hurt"
  | "obstructing_field"
  | "timed_out"
  | "hit_twice"
  | "handled_ball";

export type LbwPitching = "in_line" | "outside_off" | "outside_leg";
export type LbwImpact = "in_line" | "outside_off" | "outside_leg";
export type LbwWickets = "hitting" | "umpires_call" | "missing";

export interface LbwReview {
  isNoBall: boolean;
  pitched: LbwPitching;
  hitBatFirst: boolean;
  impact: LbwImpact;
  playingShot: boolean;
  wicketsProjection: LbwWickets;
  umpireDecision: "out" | "not_out";
  lawEvaluationPassed: boolean;
  evaluationReason: string;
}

export interface Team {
  id: string;
  name: string;
  short_name: string;
  department: string | null;
  primary_color: string;
  logo_url: string | null;
  created_at?: string;
}

export interface Player {
  id: string;
  team_id: string | null;
  full_name: string;
  employee_id: string;
  batting_style: string;
  bowling_style: string;
  playing_role: "Batter" | "Bowler" | "All-rounder" | "Wicketkeeper";
  jersey_number: number | null;
  photo_url?: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface PlayingXIEntry {
  id: string;
  match_id: string;
  team_id: string;
  player_id: string;
  batting_order: number;
  is_captain: boolean;
  is_wicketkeeper: boolean;
  is_substitute: boolean;
  replaced_player_id: string | null;
  player?: Player;
}

export interface Match {
  id: string;
  tournament_id: string | null;
  match_name: string;
  team_a_id: string;
  team_b_id: string;
  match_date: string;
  venue: string;
  players_per_team: number;
  team_a_players_count?: number | null;
  team_b_players_count?: number | null;
  innings_per_team: 1 | 2;
  overs_per_innings: number;
  innings_overs?: Record<string, number>;
  toss_winner_id: string | null;
  toss_decision: "bat" | "bowl" | null;
  batting_first_team_id: string | null;
  bowling_first_team_id: string | null;
  status: MatchStatus;
  current_innings_number: number;
  winner_team_id: string | null;
  result_summary: string | null;
  win_margin_type: "runs" | "wickets" | "tie" | "no_result" | "abandoned" | "draw" | null;
  win_margin_value: number | null;
  player_of_match_id: string | null;
  best_batsman_id?: string | null;
  best_bowler_id?: string | null;
  awards_summary?: MatchAwardsSummary | null;
  is_published: boolean;
  started_at: string | null;
  completed_at: string | null;
  created_at?: string;
  updated_at?: string;
  team_a?: Team;
  team_b?: Team;
  toss_winner?: Team | null;
  winner_team?: Team | null;
  player_of_match?: Player | null;
}

export interface MatchInnings {
  id: string;
  match_id: string;
  innings_number: number;
  batting_team_id: string;
  bowling_team_id: string;
  total_runs: number;
  wickets: number;
  legal_balls: number;
  overs_display: string;
  extras_total: number;
  extras_wides: number;
  extras_no_balls: number;
  extras_byes: number;
  extras_leg_byes: number;
  extras_penalty: number;
  overs_limit?: number | null;
  target_runs: number | null;
  striker_id: string | null;
  non_striker_id: string | null;
  current_bowler_id: string | null;
  previous_bowler_id: string | null;
  status: InningsStatus;
  is_follow_on: boolean;
  started_at: string | null;
  completed_at: string | null;
  batting_team?: Team;
  bowling_team?: Team;
}

export interface BallEvent {
  id: string;
  match_id: string;
  innings_id: string;
  sequence_number: number;
  over_number: number;
  ball_in_over: number;
  is_legal_delivery: boolean;
  striker_id: string;
  non_striker_id: string;
  bowler_id: string;
  runs_off_bat: number;
  extra_type: ExtraType | null;
  extra_runs: number;
  secondary_extra_type: SecondaryExtraType | null;
  secondary_extra_runs: number;
  total_runs: number;
  is_boundary_four: boolean;
  is_boundary_six: boolean;
  is_wicket: boolean;
  dismissal_type: DismissalType | null;
  dismissed_player_id: string | null;
  fielder_id: string | null;
  lbw_review: LbwReview | null;
  commentary: string;
  client_submission_id: string | null;
  is_undone: boolean;
  created_at?: string;
}

export interface BattingScorecardRow {
  id: string;
  match_id: string;
  innings_id: string;
  player_id: string;
  batting_position: number;
  runs: number;
  balls_faced: number;
  fours: number;
  sixes: number;
  strike_rate: number;
  is_out: boolean;
  is_retired_hurt: boolean;
  dismissal_type: DismissalType | null;
  dismissal_text: string;
  bowler_id: string | null;
  fielder_id: string | null;
  player?: Player;
}

export interface BowlingScorecardRow {
  id: string;
  match_id: string;
  innings_id: string;
  player_id: string;
  bowling_order: number;
  legal_balls: number;
  overs_display: string;
  maidens: number;
  runs_conceded: number;
  wickets: number;
  wides: number;
  no_balls: number;
  dots: number;
  economy: number;
  player?: Player;
}

export interface FallOfWicketRow {
  id: string;
  match_id: string;
  innings_id: string;
  wicket_number: number;
  score_at_fall: number;
  over_display: string;
  player_id: string;
  ball_event_id: string | null;
  dismissal_text: string;
  player?: Player;
}

export interface PartnershipRow {
  id: string;
  match_id: string;
  innings_id: string;
  wicket_number: number;
  batter1_id: string;
  batter2_id: string;
  batter1_runs: number;
  batter2_runs: number;
  extras_runs: number;
  total_runs: number;
  balls: number;
  is_unbroken: boolean;
}

export interface Tournament {
  id: string;
  name: string;
  season: string;
  organizer: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  status: "upcoming" | "active" | "completed";
}

export interface Fixture {
  id: string;
  tournament_id: string | null;
  match_id: string | null;
  fixture_number: number;
  stage: "Group Stage" | "Quarter Final" | "Semi Final" | "Third Place" | "Final";
  team_a_id: string | null;
  team_b_id: string | null;
  scheduled_at: string;
  venue: string;
  status: "scheduled" | "live" | "completed" | "cancelled";
  notes: string | null;
  team_a?: Team | null;
  team_b?: Team | null;
  match?: Match | null;
}

export interface PointsTableRow {
  id: string;
  tournament_id: string | null;
  team_id: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  no_result: number;
  points: number;
  runs_scored: number;
  balls_faced: number;
  runs_conceded: number;
  balls_bowled: number;
  net_run_rate: number;
  team?: Team;
}

export interface AwardWinnerEntry {
  playerId: string;
  playerName: string;
  teamId: string | null;
  teamName: string;
  photoUrl: string | null;
  totalPoints: number;
  battingPoints: number;
  bowlingPoints: number;
  fieldingPoints: number;
  runs: number;
  boundaries: number;
  sixes: number;
  wickets: number;
  legalBalls: number;
  oversDisplay: string;
  maidens: number;
  catches: number;
  stumpings: number;
  runOuts: number;
}

export interface AwardCategoryResult {
  winners: AwardWinnerEntry[];
  isJoint: boolean;
}

export interface MatchAwardsSummary {
  matchId: string;
  matchFormat: "two_innings" | "four_innings";
  inningsCount: number;
  playerOfTheMatch: AwardCategoryResult;
  bestBatsman: AwardCategoryResult;
  bestBowler: AwardCategoryResult;
  allPlayers: AwardWinnerEntry[];
}

export interface FullMatchBundle {
  match: Match;
  innings: MatchInnings[];
  playingXI: PlayingXIEntry[];
  battingScorecards: BattingScorecardRow[];
  bowlingScorecards: BowlingScorecardRow[];
  fallOfWickets: FallOfWicketRow[];
  partnerships: PartnershipRow[];
  ballEvents: BallEvent[];
  playersById: Record<string, Player>;
  teamsById: Record<string, Team>;
}

export type TeluguCommentaryStyle =
  | "comedy"
  | "professional"
  | "mass"
  | "balanced";

export type TeluguIntensityLevel = "low" | "medium" | "high";

export type TeluguLanguageMode = "telugu_only" | "telugu_english";

export type TeluguCommentaryCategory =
  | "six"
  | "four"
  | "single"
  | "double"
  | "triple"
  | "dot_ball"
  | "wicket"
  | "maiden_over"
  | "wide"
  | "no_ball"
  | "bye_leg_bye"
  | "run_out"
  | "last_over"
  | "last_ball_finish"
  | "match_win"
  | "match_loss"
  | "general";

export interface TeluguCommentarySettings {
  id: string;
  scope: "global";
  is_enabled: boolean;
  match_filter_mode: "all" | "selected";
  selected_match_ids: string[];
  disabled_match_ids: string[];
  style: TeluguCommentaryStyle;
  comedy_intensity: TeluguIntensityLevel;
  serious_frequency: TeluguIntensityLevel;
  player_humour: boolean;
  situation_humour: boolean;
  family_safe: boolean;
  language_mode: TeluguLanguageMode;
  total_generated: number;
  ai_requests_count: number;
  failed_requests_count: number;
  last_success_at: string | null;
  last_error_message: string | null;
  last_provider: string | null;
  updated_at: string;
}

export interface TeluguCommentaryEntry {
  id: string;
  match_id: string;
  innings_id: string | null;
  innings_number: number;
  over_number: number;
  ball_number: number;
  ball_event_id: string | null;
  event_key: string;
  striker_id: string | null;
  bowler_id: string | null;
  striker_name: string | null;
  bowler_name: string | null;
  category: TeluguCommentaryCategory | string;
  commentary_text: string;
  style_used: TeluguCommentaryStyle;
  language_mode: TeluguLanguageMode;
  provider: string;
  generation_status: "success" | "fallback" | "failed";
  error_message: string | null;
  created_at: string;
}

export interface UserCommentaryPreferences {
  visitor_id: string;
  commentary_enabled: boolean;
  voice_enabled: boolean;
  is_muted: boolean;
  updated_at?: string;
}
