import { createSupabaseServerClient } from "./server";
import type {
  BallEvent,
  BattingScorecardRow,
  BowlingScorecardRow,
  FallOfWicketRow,
  Fixture,
  FullMatchBundle,
  Match,
  MatchInnings,
  PartnershipRow,
  Player,
  PlayingXIEntry,
  PointsTableRow,
  Team,
  Tournament,
} from "@/types/cricket";

export interface PlayerAggregateStat {
  player: Player;
  team: Team | null;
  matches: number;
  inningsBatted: number;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  highestScore: number;
  strikeRate: number;
  average: number;
  wickets: number;
  ballsBowled: number;
  runsConceded: number;
  maidens: number;
  economy: number;
  bestBowling: string;
  catches: number;
  runOuts: number;
  stumpings: number;
  potmAwards: number;
}

export interface PlayerMatchHistoryItem {
  matchId: string;
  matchName: string;
  matchDate: string;
  opponentName: string;
  resultSummary: string | null;
  battingRuns: number | null;
  battingBalls: number | null;
  dismissalText: string | null;
  bowlingOvers: string | null;
  bowlingWickets: number | null;
  bowlingRuns: number | null;
  isPotm: boolean;
}

export interface PlayerProfileBundle {
  stats: PlayerAggregateStat;
  history: PlayerMatchHistoryItem[];
}

export async function getPublishedMatches(): Promise<{
  matches: Match[];
  inningsByMatch: Record<string, MatchInnings[]>;
  tournament: Tournament | null;
}> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { matches: [], inningsByMatch: {}, tournament: null };
  }

  const [{ data: tournamentRows }, { data: matchRows }, { data: inningsRows }] =
    await Promise.all([
      supabase
        .from("tournament")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1),
      supabase
        .from("matches")
        .select(
          `
          *,
          team_a:teams!matches_team_a_id_fkey(*),
          team_b:teams!matches_team_b_id_fkey(*),
          toss_winner:teams!matches_toss_winner_id_fkey(*),
          winner_team:teams!matches_winner_team_id_fkey(*),
          player_of_match:players!matches_player_of_match_id_fkey(*)
        `
        )
        .eq("is_published", true)
        .order("match_date", { ascending: true }),
      supabase
        .from("match_innings")
        .select(
          `
          *,
          batting_team:teams!match_innings_batting_team_id_fkey(*),
          bowling_team:teams!match_innings_bowling_team_id_fkey(*)
        `
        )
        .order("innings_number", { ascending: true }),
    ]);

  const inningsByMatch: Record<string, MatchInnings[]> = {};
  for (const row of (inningsRows ?? []) as MatchInnings[]) {
    if (!inningsByMatch[row.match_id]) {
      inningsByMatch[row.match_id] = [];
    }
    inningsByMatch[row.match_id].push(row);
  }

  return {
    matches: (matchRows ?? []) as Match[],
    inningsByMatch,
    tournament: ((tournamentRows ?? [])[0] as Tournament) ?? null,
  };
}

export async function getFullMatchBundle(
  matchId: string
): Promise<FullMatchBundle | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: matchRow, error: matchErr } = await supabase
    .from("matches")
    .select(
      `
      *,
      team_a:teams!matches_team_a_id_fkey(*),
      team_b:teams!matches_team_b_id_fkey(*),
      toss_winner:teams!matches_toss_winner_id_fkey(*),
      winner_team:teams!matches_winner_team_id_fkey(*),
      player_of_match:players!matches_player_of_match_id_fkey(*)
    `
    )
    .eq("id", matchId)
    .maybeSingle();

  if (matchErr || !matchRow) return null;
  const match = matchRow as Match;

  const [
    { data: inningsRows },
    { data: playingXIRows },
    { data: battingRows },
    { data: bowlingRows },
    { data: fowRows },
    { data: partnershipRows },
    { data: ballRows },
    { data: playerRows },
  ] = await Promise.all([
    supabase
      .from("match_innings")
      .select(
        `
        *,
        batting_team:teams!match_innings_batting_team_id_fkey(*),
        bowling_team:teams!match_innings_bowling_team_id_fkey(*)
      `
      )
      .eq("match_id", matchId)
      .order("innings_number", { ascending: true }),
    supabase
      .from("playing_xi")
      .select("*, player:players!playing_xi_player_id_fkey(*)")
      .eq("match_id", matchId)
      .order("batting_order", { ascending: true }),
    supabase
      .from("batting_scorecards")
      .select("*")
      .eq("match_id", matchId)
      .order("batting_position", { ascending: true }),
    supabase
      .from("bowling_scorecards")
      .select("*")
      .eq("match_id", matchId)
      .order("bowling_order", { ascending: true }),
    supabase
      .from("fall_of_wickets")
      .select("*")
      .eq("match_id", matchId)
      .order("wicket_number", { ascending: true }),
    supabase
      .from("partnerships")
      .select("*")
      .eq("match_id", matchId)
      .order("wicket_number", { ascending: true }),
    supabase
      .from("ball_events")
      .select("*")
      .eq("match_id", matchId)
      .eq("is_undone", false)
      .order("sequence_number", { ascending: true }),
    supabase
      .from("players")
      .select("*")
      .in("team_id", [match.team_a_id, match.team_b_id]),
  ]);

  const playersById: Record<string, Player> = {};
  for (const p of (playerRows ?? []) as Player[]) {
    playersById[p.id] = p;
  }
  for (const xi of (playingXIRows ?? []) as PlayingXIEntry[]) {
    if (xi.player) playersById[xi.player.id] = xi.player;
  }

  const teamsById: Record<string, Team> = {};
  if (match.team_a) teamsById[match.team_a.id] = match.team_a;
  if (match.team_b) teamsById[match.team_b.id] = match.team_b;

  return {
    match,
    innings: (inningsRows ?? []) as MatchInnings[],
    playingXI: (playingXIRows ?? []) as PlayingXIEntry[],
    battingScorecards: (battingRows ?? []) as BattingScorecardRow[],
    bowlingScorecards: (bowlingRows ?? []) as BowlingScorecardRow[],
    fallOfWickets: (fowRows ?? []) as FallOfWicketRow[],
    partnerships: (partnershipRows ?? []) as PartnershipRow[],
    ballEvents: (ballRows ?? []) as BallEvent[],
    playersById,
    teamsById,
  };
}

export async function getTournamentFixtures(): Promise<Fixture[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("fixtures")
    .select(
      `
      *,
      team_a:teams!fixtures_team_a_id_fkey(*),
      team_b:teams!fixtures_team_b_id_fkey(*),
      match:matches!fixtures_match_id_fkey(*)
    `
    )
    .order("fixture_number", { ascending: true });

  return (data ?? []) as Fixture[];
}

export async function getPointsTable(): Promise<PointsTableRow[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("points_table")
    .select("*, team:teams!points_table_team_id_fkey(*)")
    .order("points", { ascending: false })
    .order("net_run_rate", { ascending: false });

  return (data ?? []) as PointsTableRow[];
}

export async function getPlayerStatistics(): Promise<PlayerAggregateStat[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const [
    { data: players },
    { data: teams },
    { data: batRows },
    { data: bowlRows },
    { data: fieldingEvents },
    { data: potmMatches },
  ] = await Promise.all([
    supabase.from("players").select("*").order("full_name", { ascending: true }),
    supabase.from("teams").select("*"),
    supabase.from("batting_scorecards").select("*"),
    supabase.from("bowling_scorecards").select("*"),
    supabase
      .from("ball_events")
      .select("match_id, fielder_id, dismissal_type")
      .eq("is_wicket", true)
      .eq("is_undone", false)
      .not("fielder_id", "is", null),
    supabase
      .from("matches")
      .select("id, player_of_match_id")
      .not("player_of_match_id", "is", null),
  ]);

  const teamMap = new Map<string, Team>();
  for (const t of (teams ?? []) as Team[]) {
    teamMap.set(t.id, t);
  }

  const statMap = new Map<
    string,
    {
      player: Player;
      matchIds: Set<string>;
      inningsBatted: number;
      outs: number;
      runs: number;
      ballsFaced: number;
      fours: number;
      sixes: number;
      highestScore: number;
      wickets: number;
      ballsBowled: number;
      runsConceded: number;
      maidens: number;
      bestWickets: number;
      bestRuns: number;
      catches: number;
      runOuts: number;
      stumpings: number;
      potmAwards: number;
    }
  >();

  for (const p of (players ?? []) as Player[]) {
    statMap.set(p.id, {
      player: p,
      matchIds: new Set(),
      inningsBatted: 0,
      outs: 0,
      runs: 0,
      ballsFaced: 0,
      fours: 0,
      sixes: 0,
      highestScore: 0,
      wickets: 0,
      ballsBowled: 0,
      runsConceded: 0,
      maidens: 0,
      bestWickets: -1,
      bestRuns: 9999,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
      potmAwards: 0,
    });
  }

  for (const row of (batRows ?? []) as BattingScorecardRow[]) {
    const entry = statMap.get(row.player_id);
    if (!entry) continue;
    entry.matchIds.add(row.match_id);
    if (row.balls_faced > 0 || row.is_out) {
      entry.inningsBatted += 1;
    }
    if (row.is_out) entry.outs += 1;
    entry.runs += row.runs;
    entry.ballsFaced += row.balls_faced;
    entry.fours += row.fours;
    entry.sixes += row.sixes;
    if (row.runs > entry.highestScore) entry.highestScore = row.runs;
  }

  for (const row of (bowlRows ?? []) as BowlingScorecardRow[]) {
    const entry = statMap.get(row.player_id);
    if (!entry) continue;
    entry.matchIds.add(row.match_id);
    entry.wickets += row.wickets;
    entry.ballsBowled += row.legal_balls;
    entry.runsConceded += row.runs_conceded;
    entry.maidens += row.maidens;
    if (
      row.wickets > entry.bestWickets ||
      (row.wickets === entry.bestWickets && row.runs_conceded < entry.bestRuns)
    ) {
      entry.bestWickets = row.wickets;
      entry.bestRuns = row.runs_conceded;
    }
  }

  for (const ev of (fieldingEvents ?? []) as {
    match_id: string;
    fielder_id: string | null;
    dismissal_type: string | null;
  }[]) {
    if (!ev.fielder_id) continue;
    const entry = statMap.get(ev.fielder_id);
    if (!entry) continue;
    entry.matchIds.add(ev.match_id);
    if (ev.dismissal_type === "caught") entry.catches += 1;
    else if (ev.dismissal_type === "run_out") entry.runOuts += 1;
    else if (ev.dismissal_type === "stumped") entry.stumpings += 1;
  }

  for (const m of (potmMatches ?? []) as {
    id: string;
    player_of_match_id: string | null;
  }[]) {
    if (!m.player_of_match_id) continue;
    const entry = statMap.get(m.player_of_match_id);
    if (entry) entry.potmAwards += 1;
  }

  return Array.from(statMap.values()).map((s) => ({
    player: s.player,
    team: s.player.team_id ? teamMap.get(s.player.team_id) ?? null : null,
    matches: s.matchIds.size,
    inningsBatted: s.inningsBatted,
    runs: s.runs,
    ballsFaced: s.ballsFaced,
    fours: s.fours,
    sixes: s.sixes,
    highestScore: s.highestScore,
    strikeRate:
      s.ballsFaced > 0
        ? Math.round(((s.runs / s.ballsFaced) * 100 + Number.EPSILON) * 100) /
          100
        : 0,
    average:
      s.outs > 0
        ? Math.round((s.runs / s.outs + Number.EPSILON) * 100) / 100
        : s.runs,
    wickets: s.wickets,
    ballsBowled: s.ballsBowled,
    runsConceded: s.runsConceded,
    maidens: s.maidens,
    economy:
      s.ballsBowled > 0
        ? Math.round(
            ((s.runsConceded / s.ballsBowled) * 6 + Number.EPSILON) * 100
          ) / 100
        : 0,
    bestBowling:
      s.bestWickets >= 0 ? `${s.bestWickets}/${s.bestRuns}` : "-",
    catches: s.catches,
    runOuts: s.runOuts,
    stumpings: s.stumpings,
    potmAwards: s.potmAwards,
  }));
}

export async function getPlayerProfile(
  playerId: string
): Promise<PlayerProfileBundle | null> {
  const allStats = await getPlayerStatistics();
  const stats = allStats.find((s) => s.player.id === playerId);
  if (!stats) return null;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { stats, history: [] };

  const [{ data: batRows }, { data: bowlRows }, { data: matchRows }] =
    await Promise.all([
      supabase
        .from("batting_scorecards")
        .select("*")
        .eq("player_id", playerId),
      supabase
        .from("bowling_scorecards")
        .select("*")
        .eq("player_id", playerId),
      supabase
        .from("matches")
        .select(
          `
          id, match_name, match_date, team_a_id, team_b_id, result_summary, player_of_match_id,
          team_a:teams!matches_team_a_id_fkey(id, name),
          team_b:teams!matches_team_b_id_fkey(id, name)
        `
        )
        .eq("is_published", true)
        .order("match_date", { ascending: false }),
    ]);

  const batByMatch = new Map<string, BattingScorecardRow>();
  for (const r of (batRows ?? []) as BattingScorecardRow[]) {
    batByMatch.set(r.match_id, r);
  }
  const bowlByMatch = new Map<string, BowlingScorecardRow>();
  for (const r of (bowlRows ?? []) as BowlingScorecardRow[]) {
    bowlByMatch.set(r.match_id, r);
  }

  const history: PlayerMatchHistoryItem[] = [];
  for (const m of (matchRows ?? []) as unknown as {
    id: string;
    match_name: string;
    match_date: string;
    team_a_id: string;
    team_b_id: string;
    result_summary: string | null;
    player_of_match_id: string | null;
    team_a?: { id: string; name: string } | null;
    team_b?: { id: string; name: string } | null;
  }[]) {
    const bat = batByMatch.get(m.id);
    const bowl = bowlByMatch.get(m.id);
    if (!bat && !bowl && m.player_of_match_id !== playerId) continue;

    const opponentName =
      stats.player.team_id === m.team_a_id
        ? m.team_b?.name ?? "Opponent"
        : m.team_a?.name ?? "Opponent";

    history.push({
      matchId: m.id,
      matchName: m.match_name,
      matchDate: m.match_date,
      opponentName,
      resultSummary: m.result_summary,
      battingRuns: bat ? bat.runs : null,
      battingBalls: bat ? bat.balls_faced : null,
      dismissalText: bat ? bat.dismissal_text : null,
      bowlingOvers: bowl ? bowl.overs_display : null,
      bowlingWickets: bowl ? bowl.wickets : null,
      bowlingRuns: bowl ? bowl.runs_conceded : null,
      isPotm: m.player_of_match_id === playerId,
    });
  }

  return { stats, history };
}
