import type { SupabaseClient } from "@supabase/supabase-js";
import {
  evaluateMatchResult,
  getInningsOversLimit,
  getTeamPlayersCount,
  recomputeInningsState,
} from "@/lib/cricket/engine";
import { computeMatchAwards } from "@/lib/cricket/awards";
import type {
  BallEvent,
  Match,
  MatchInnings,
  Player,
  PlayingXIEntry,
  Team,
} from "@/types/cricket";

/**
 * Replays all active ball events for an innings and synchronizes:
 * - match_innings totals, overs, extras, active striker/non-striker/bowler
 * - batting_scorecards
 * - bowling_scorecards
 * - fall_of_wickets
 * - partnerships
 */
export async function syncInningsProjections(params: {
  supabase: SupabaseClient;
  matchId: string;
  inningsId: string;
  overrideLineup?: {
    strikerId?: string | null;
    nonStrikerId?: string | null;
    currentBowlerId?: string | null;
  };
}) {
  const { supabase, matchId, inningsId, overrideLineup } = params;

  const [
    { data: matchRow, error: matchErr },
    { data: inningsRow, error: innErr },
    { data: ballRows, error: ballErr },
    { data: playerRows },
  ] = await Promise.all([
    supabase.from("matches").select("*").eq("id", matchId).single(),
    supabase.from("match_innings").select("*").eq("id", inningsId).single(),
    supabase
      .from("ball_events")
      .select("*")
      .eq("innings_id", inningsId)
      .eq("is_undone", false)
      .order("sequence_number", { ascending: true }),
    supabase.from("players").select("*"),
  ]);

  if (matchErr || !matchRow) {
    throw new Error(matchErr?.message ?? "Match not found.");
  }
  if (innErr || !inningsRow) {
    throw new Error(innErr?.message ?? "Innings not found.");
  }
  if (ballErr) {
    throw new Error(ballErr.message);
  }

  const match = matchRow as Match;
  const innings = inningsRow as MatchInnings;
  if (overrideLineup) {
    if (overrideLineup.strikerId !== undefined) {
      innings.striker_id = overrideLineup.strikerId;
    }
    if (overrideLineup.nonStrikerId !== undefined) {
      innings.non_striker_id = overrideLineup.nonStrikerId;
    }
    if (overrideLineup.currentBowlerId !== undefined) {
      innings.current_bowler_id = overrideLineup.currentBowlerId;
    }
  }

  const playersById: Record<string, Player> = {};
  for (const p of (playerRows ?? []) as Player[]) {
    playersById[p.id] = p;
  }

  const computed = recomputeInningsState({
    match,
    innings,
    ballEvents: (ballRows ?? []) as BallEvent[],
    playersById,
  });

  const nextStatus = computed.isInningsComplete
    ? "completed"
    : innings.status === "not_started"
      ? "live"
      : innings.status;

  const { error: updateInnErr } = await supabase
    .from("match_innings")
    .update({
      total_runs: computed.totalRuns,
      wickets: computed.wickets,
      legal_balls: computed.legalBalls,
      overs_display: computed.oversDisplay,
      extras_total: computed.extrasTotal,
      extras_wides: computed.extrasWides,
      extras_no_balls: computed.extrasNoBalls,
      extras_byes: computed.extrasByes,
      extras_leg_byes: computed.extrasLegByes,
      extras_penalty: computed.extrasPenalty,
      striker_id:
        overrideLineup?.strikerId !== undefined
          ? overrideLineup.strikerId
          : computed.nextStrikerId,
      non_striker_id:
        overrideLineup?.nonStrikerId !== undefined
          ? overrideLineup.nonStrikerId
          : computed.nextNonStrikerId,
      current_bowler_id:
        overrideLineup?.currentBowlerId !== undefined
          ? overrideLineup.currentBowlerId
          : computed.currentBowlerId,
      previous_bowler_id: computed.previousBowlerId,
      status: nextStatus,
      completed_at:
        nextStatus === "completed" && !innings.completed_at
          ? new Date().toISOString()
          : innings.completed_at,
    })
    .eq("id", inningsId);

  if (updateInnErr) {
    throw new Error(updateInnErr.message);
  }

  // Replace scorecard projection rows atomically per innings
  await Promise.all([
    supabase.from("batting_scorecards").delete().eq("innings_id", inningsId),
    supabase.from("bowling_scorecards").delete().eq("innings_id", inningsId),
    supabase.from("fall_of_wickets").delete().eq("innings_id", inningsId),
    supabase.from("partnerships").delete().eq("innings_id", inningsId),
  ]);

  if (computed.battingScorecards.length > 0) {
    const { error } = await supabase
      .from("batting_scorecards")
      .insert(computed.battingScorecards);
    if (error) throw new Error(error.message);
  }
  if (computed.bowlingScorecards.length > 0) {
    const { error } = await supabase
      .from("bowling_scorecards")
      .insert(computed.bowlingScorecards);
    if (error) throw new Error(error.message);
  }
  if (computed.fallOfWickets.length > 0) {
    const { error } = await supabase
      .from("fall_of_wickets")
      .insert(computed.fallOfWickets);
    if (error) throw new Error(error.message);
  }
  if (computed.partnerships.length > 0) {
    const { error } = await supabase
      .from("partnerships")
      .insert(computed.partnerships);
    if (error) throw new Error(error.message);
  }

  return computed;
}

/**
 * Recomputes tournament points_table from all completed matches in a tournament.
 */
export async function recomputePointsTable(
  supabase: SupabaseClient,
  tournamentId: string | null
) {
  if (!tournamentId) return;

  const [{ data: matches }, { data: innings }, { data: teams }] =
    await Promise.all([
      supabase
        .from("matches")
        .select("*")
        .eq("tournament_id", tournamentId)
        .eq("status", "completed"),
      supabase.from("match_innings").select("*"),
      supabase.from("teams").select("id"),
    ]);

  const stats = new Map<
    string,
    {
      tournament_id: string;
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
    }
  >();

  for (const t of (teams ?? []) as { id: string }[]) {
    stats.set(t.id, {
      tournament_id: tournamentId,
      team_id: t.id,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      no_result: 0,
      points: 0,
      runs_scored: 0,
      balls_faced: 0,
      runs_conceded: 0,
      balls_bowled: 0,
      net_run_rate: 0,
    });
  }

  const inningsByMatch = new Map<string, MatchInnings[]>();
  for (const inn of (innings ?? []) as MatchInnings[]) {
    const list = inningsByMatch.get(inn.match_id) ?? [];
    list.push(inn);
    inningsByMatch.set(inn.match_id, list);
  }

  for (const m of (matches ?? []) as Match[]) {
    const teamA = stats.get(m.team_a_id);
    const teamB = stats.get(m.team_b_id);
    if (!teamA || !teamB) continue;

    teamA.played += 1;
    teamB.played += 1;

    if (m.win_margin_type === "tie" || m.win_margin_type === "draw") {
      teamA.tied += 1;
      teamB.tied += 1;
      teamA.points += 1;
      teamB.points += 1;
    } else if (m.win_margin_type === "no_result" || m.win_margin_type === "abandoned") {
      teamA.no_result += 1;
      teamB.no_result += 1;
      teamA.points += 1;
      teamB.points += 1;
    } else if (m.winner_team_id === m.team_a_id) {
      teamA.won += 1;
      teamA.points += 2;
      teamB.lost += 1;
    } else if (m.winner_team_id === m.team_b_id) {
      teamB.won += 1;
      teamB.points += 2;
      teamA.lost += 1;
    }

    const mInnings = inningsByMatch.get(m.id) ?? [];
    for (const inn of mInnings) {
      const bat = stats.get(inn.batting_team_id);
      const bowl = stats.get(inn.bowling_team_id);
      const maxBalls = getInningsOversLimit(m, inn) * 6;
      const batPlayers = getTeamPlayersCount(m, inn.batting_team_id);
      const isAllOut = inn.wickets >= Math.max(1, batPlayers - 1);
      // ICC NRR rule: if a team is bowled out, use full quota of overs
      const effectiveBalls = isAllOut ? maxBalls : inn.legal_balls;

      if (bat) {
        bat.runs_scored += inn.total_runs;
        bat.balls_faced += effectiveBalls;
      }
      if (bowl) {
        bowl.runs_conceded += inn.total_runs;
        bowl.balls_bowled += effectiveBalls;
      }
    }
  }

  const upsertRows = Array.from(stats.values())
    .filter((s) => s.played > 0)
    .map((s) => {
      const forRate =
        s.balls_faced > 0 ? (s.runs_scored / s.balls_faced) * 6 : 0;
      const againstRate =
        s.balls_bowled > 0 ? (s.runs_conceded / s.balls_bowled) * 6 : 0;
      return {
        ...s,
        net_run_rate:
          Math.round((forRate - againstRate + Number.EPSILON) * 1000) / 1000,
      };
    });

  if (upsertRows.length > 0) {
    await supabase
      .from("points_table")
      .upsert(upsertRows, { onConflict: "tournament_id,team_id" });
  }
}

export async function finalizeMatchResult(params: {
  supabase: SupabaseClient;
  matchId: string;
  playerOfMatchId?: string | null;
}) {
  const { supabase, matchId, playerOfMatchId } = params;
  const { data: matchRow } = await supabase
    .from("matches")
    .select(
      "*, team_a:teams!matches_team_a_id_fkey(*), team_b:teams!matches_team_b_id_fkey(*)"
    )
    .eq("id", matchId)
    .single();

  if (!matchRow) throw new Error("Match not found");

  const [
    { data: inningsRows },
    { data: playingXIRows },
    { data: ballRows },
    { data: playerRows },
  ] = await Promise.all([
    supabase
      .from("match_innings")
      .select("*")
      .eq("match_id", matchId)
      .order("innings_number", { ascending: true }),
    supabase.from("playing_xi").select("*").eq("match_id", matchId),
    supabase
      .from("ball_events")
      .select("*")
      .eq("match_id", matchId)
      .eq("is_undone", false)
      .order("sequence_number", { ascending: true }),
    supabase
      .from("players")
      .select("*")
      .in("team_id", [matchRow.team_a_id, matchRow.team_b_id]),
  ]);

  const matchObj = { ...(matchRow as Match), status: "completed" as const };
  const inningsList = (inningsRows ?? []) as MatchInnings[];

  const evaluation = evaluateMatchResult({
    match: matchObj,
    innings: inningsList,
    teamAName: matchObj.team_a?.name ?? "Team A",
    teamBName: matchObj.team_b?.name ?? "Team B",
  });

  const playersById: Record<string, Player> = {};
  for (const p of (playerRows ?? []) as Player[]) {
    playersById[p.id] = p;
  }
  const teamsById: Record<string, Team> = {};
  if (matchObj.team_a) teamsById[matchObj.team_a.id] = matchObj.team_a;
  if (matchObj.team_b) teamsById[matchObj.team_b.id] = matchObj.team_b;

  const awards = computeMatchAwards({
    match: matchObj,
    innings: inningsList,
    playingXI: (playingXIRows ?? []) as PlayingXIEntry[],
    ballEvents: (ballRows ?? []) as BallEvent[],
    playersById,
    teamsById,
    requireCompleted: true,
  });

  const autoPotmId =
    awards?.playerOfTheMatch.winners[0]?.playerId ?? playerOfMatchId ?? null;
  const autoBestBatsmanId =
    awards?.bestBatsman.winners[0]?.playerId ?? null;
  const autoBestBowlerId =
    awards?.bestBowler.winners[0]?.playerId ?? null;

  await supabase
    .from("matches")
    .update({
      status: "completed",
      winner_team_id: evaluation.winnerTeamId,
      win_margin_type: evaluation.winMarginType,
      win_margin_value: evaluation.winMarginValue,
      result_summary: evaluation.resultSummary,
      player_of_match_id: autoPotmId,
      best_batsman_id: autoBestBatsmanId,
      best_bowler_id: autoBestBowlerId,
      awards_summary: awards,
      completed_at: matchRow.completed_at ?? new Date().toISOString(),
    })
    .eq("id", matchId);

  await supabase
    .from("fixtures")
    .update({ status: "completed" })
    .eq("match_id", matchId);

  await recomputePointsTable(supabase, matchRow.tournament_id);

  return { ...evaluation, awards };
}

export async function broadcastMatchUpdate(
  matchId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return;

  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
      body: JSON.stringify({
        messages: [
          {
            topic: `match-live-${matchId}`,
            event: "match_update",
            payload: { ...payload, matchId, ts: Date.now() },
          },
          {
            topic: "public-matches-feed",
            event: "feed_update",
            payload: { matchId, reason: payload.type ?? "update", ts: Date.now() },
          },
        ],
      }),
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Non-fatal: active polling fallback still reconciles public views
  }
}

export async function logAdminAudit(params: {
  supabase: SupabaseClient;
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}) {
  await params.supabase.from("audit_logs").insert({
    actor_id: params.actorId,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId ?? null,
    details: params.details ?? {},
  });
}
