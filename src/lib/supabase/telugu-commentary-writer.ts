import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_TELUGU_SETTINGS,
  generateTeluguCommentary,
  getConfiguredAiProviderInfo,
  isMatchCommentaryEnabled,
  type TeluguCommentaryContext,
} from "@/lib/ai/telugu-commentary";
import { getInningsOversLimit, recomputeInningsState } from "@/lib/cricket/engine";
import { computeMatchSituation } from "@/lib/cricket/match-situation";
import { broadcastMatchUpdate } from "@/lib/supabase/match-writer";
import type {
  BallEvent,
  Match,
  MatchInnings,
  Player,
  Team,
  TeluguCommentaryEntry,
  TeluguCommentarySettings,
} from "@/types/cricket";

export async function getOrCreateTeluguSettings(
  supabase: SupabaseClient
): Promise<TeluguCommentarySettings> {
  const { data } = await supabase
    .from("telugu_commentary_settings")
    .select("*")
    .eq("scope", "global")
    .maybeSingle();

  if (data) return data as TeluguCommentarySettings;

  const { data: inserted } = await supabase
    .from("telugu_commentary_settings")
    .upsert({ scope: "global" }, { onConflict: "scope" })
    .select("*")
    .single();

  if (inserted) return inserted as TeluguCommentarySettings;

  return {
    id: "global-fallback",
    ...DEFAULT_TELUGU_SETTINGS,
    updated_at: new Date().toISOString(),
  };
}

function formatBallLabel(b: BallEvent): string {
  if (b.is_wicket) return `W(${b.over_number}.${b.ball_in_over})`;
  if (b.extra_type) return `${b.total_runs}${b.extra_type[0].toUpperCase()}`;
  return String(b.total_runs);
}

async function buildCommentaryContext(params: {
  supabase: SupabaseClient;
  matchId: string;
  inningsId?: string | null;
  ball?: BallEvent | null;
  outcomeType?: "ball" | "match_win" | "match_loss";
}): Promise<TeluguCommentaryContext | null> {
  const { supabase, matchId, inningsId, ball, outcomeType = "ball" } = params;

  const [
    { data: matchRow },
    { data: inningsRows },
    { data: ballRows },
    { data: fixtureRow },
  ] = await Promise.all([
    supabase.from("matches").select("*").eq("id", matchId).maybeSingle(),
    supabase
      .from("match_innings")
      .select("*")
      .eq("match_id", matchId)
      .order("innings_number", { ascending: true }),
    supabase
      .from("ball_events")
      .select("*")
      .eq("match_id", matchId)
      .eq("is_undone", false)
      .order("sequence_number", { ascending: true }),
    supabase
      .from("fixtures")
      .select("stage")
      .eq("match_id", matchId)
      .maybeSingle(),
  ]);

  if (!matchRow) return null;
  const match = matchRow as Match;
  const inningsList = (inningsRows ?? []) as MatchInnings[];
  const allBalls = (ballRows ?? []) as BallEvent[];

  const targetInnings =
    (inningsId
      ? inningsList.find((i) => i.id === inningsId)
      : undefined) ??
    (ball
      ? inningsList.find((i) => i.id === ball.innings_id)
      : undefined) ??
    inningsList.find((i) => i.innings_number === match.current_innings_number) ??
    inningsList[inningsList.length - 1];

  if (!targetInnings) return null;

  const [{ data: teamRows }, { data: playerRows }] = await Promise.all([
    supabase
      .from("teams")
      .select("*")
      .in("id", [match.team_a_id, match.team_b_id]),
    supabase
      .from("players")
      .select("*")
      .in("team_id", [match.team_a_id, match.team_b_id]),
  ]);

  const teamsById: Record<string, Team> = {};
  for (const t of (teamRows ?? []) as Team[]) teamsById[t.id] = t;

  const playersById: Record<string, Player> = {};
  for (const p of (playerRows ?? []) as Player[]) playersById[p.id] = p;

  const innBalls = allBalls.filter((b) => b.innings_id === targetInnings.id);
  const upToBalls = ball
    ? innBalls.filter((b) => b.sequence_number <= ball.sequence_number)
    : innBalls;

  const computed = recomputeInningsState({
    match,
    innings: targetInnings,
    ballEvents: upToBalls,
    playersById,
  });

  const situation = computeMatchSituation({
    match,
    innings: inningsList,
    teamsById,
    activeInningsOverride: {
      inningsId: targetInnings.id,
      totalRuns: computed.totalRuns,
      wickets: computed.wickets,
      legalBalls: computed.legalBalls,
      oversDisplay: computed.oversDisplay,
      oversLimit: computed.oversLimit,
      isInningsComplete: computed.isInningsComplete,
    },
  });

  const strikerId = ball?.striker_id ?? targetInnings.striker_id ?? "";
  const nonStrikerId =
    ball?.non_striker_id ?? targetInnings.non_striker_id ?? "";
  const bowlerId = ball?.bowler_id ?? targetInnings.current_bowler_id ?? "";

  const strikerPlayer = playersById[strikerId];
  const nonStrikerPlayer = playersById[nonStrikerId];
  const bowlerPlayer = playersById[bowlerId];

  const strikerCard = computed.battingScorecards.find(
    (c) => c.player_id === strikerId
  );
  const nonStrikerCard = computed.battingScorecards.find(
    (c) => c.player_id === nonStrikerId
  );
  const bowlerCard = computed.bowlingScorecards.find(
    (c) => c.player_id === bowlerId
  );

  const activePartnership =
    computed.partnerships[computed.partnerships.length - 1];

  const prevOverNum = ball ? ball.over_number : -1;
  const prevOverSummaryObj =
    prevOverNum >= 1
      ? computed.overSummaries.find((o) => o.overNumber === prevOverNum)
      : undefined;
  const currentOverSummaryObj = ball
    ? computed.overSummaries.find((o) => o.overNumber === ball.over_number + 1)
    : undefined;

  const justCompletedMaidenOver = Boolean(
    ball &&
      currentOverSummaryObj &&
      currentOverSummaryObj.legalBallsInOver === 6 &&
      currentOverSummaryObj.isMaiden
  );

  const oversLimit = getInningsOversLimit(match, targetInnings);
  const isFinalOver = Boolean(
    ball && ball.over_number >= Math.max(0, oversLimit - 1)
  );
  const isLastBallFinish = Boolean(
    ball &&
      computed.isInningsComplete &&
      targetInnings.innings_number >= match.innings_per_team * 2 &&
      computed.remainingBalls === 0
  );

  const priorBalls = upToBalls.slice(-4, -1).map(formatBallLabel);

  return {
    match,
    innings: targetInnings,
    ball: ball ?? null,
    outcomeType,
    strikerName: strikerPlayer?.full_name ?? "Batter",
    strikerStats: {
      runs: strikerCard?.runs ?? 0,
      balls: strikerCard?.balls_faced ?? 0,
      fours: strikerCard?.fours ?? 0,
      sixes: strikerCard?.sixes ?? 0,
      strikeRate: strikerCard?.strike_rate ?? 0,
      battingStyle: strikerPlayer?.batting_style,
    },
    nonStrikerName: nonStrikerPlayer?.full_name ?? "Partner",
    nonStrikerStats: {
      runs: nonStrikerCard?.runs ?? 0,
      balls: nonStrikerCard?.balls_faced ?? 0,
    },
    bowlerName: bowlerPlayer?.full_name ?? "Bowler",
    bowlerStats: {
      oversDisplay: bowlerCard?.overs_display ?? "0.0",
      maidens: bowlerCard?.maidens ?? 0,
      runsConceded: bowlerCard?.runs_conceded ?? 0,
      wickets: bowlerCard?.wickets ?? 0,
      economy: bowlerCard?.economy ?? 0,
      bowlingStyle: bowlerPlayer?.bowling_style,
    },
    battingTeamName:
      teamsById[targetInnings.batting_team_id]?.name ?? "Batting Team",
    bowlingTeamName:
      teamsById[targetInnings.bowling_team_id]?.name ?? "Bowling Team",
    teamRuns: computed.totalRuns,
    teamWickets: computed.wickets,
    oversDisplay: computed.oversDisplay,
    oversLimit,
    currentRunRate: computed.currentRunRate,
    requiredRunRate: computed.requiredRunRate,
    target: situation.targetRuns,
    remainingRuns: situation.runsRequired,
    remainingBalls: computed.remainingBalls,
    partnershipRuns: activePartnership?.total_runs ?? 0,
    partnershipBalls: activePartnership?.balls ?? 0,
    previousBallsSummary: priorBalls,
    previousOverSummary: prevOverSummaryObj
      ? `Over ${prevOverSummaryObj.overNumber}: ${prevOverSummaryObj.runsInOver} runs, ${prevOverSummaryObj.wicketsInOver} wkts`
      : null,
    justCompletedMaidenOver,
    isFinalOver,
    isLastBallFinish,
    matchSituationHeadline: situation.headline,
    tournamentImportance:
      (fixtureRow as { stage?: string } | null)?.stage ||
      "ECLAT Annual Day Cricket Tournament",
  };
}

export async function generateAndPersistTeluguCommentary(params: {
  supabase: SupabaseClient;
  matchId: string;
  inningsId?: string | null;
  ball?: BallEvent | null;
  outcomeType?: "ball" | "match_win" | "match_loss";
  forceRegenerate?: boolean;
}): Promise<{
  skipped?: boolean;
  entry?: TeluguCommentaryEntry;
  reason?: string;
}> {
  const {
    supabase,
    matchId,
    inningsId,
    ball,
    outcomeType = "ball",
    forceRegenerate = false,
  } = params;

  const settings = await getOrCreateTeluguSettings(supabase);
  if (!forceRegenerate && !isMatchCommentaryEnabled(settings, matchId)) {
    return { skipped: true, reason: "Commentary disabled for this match" };
  }

  const eventKey = ball
    ? `ball:${ball.id}`
    : `${outcomeType}:${inningsId ?? "match"}`;

  if (!forceRegenerate) {
    const { data: existing } = await supabase
      .from("telugu_commentary_history")
      .select("*")
      .eq("match_id", matchId)
      .eq("event_key", eventKey)
      .maybeSingle();

    if (existing) {
      return {
        skipped: true,
        entry: existing as TeluguCommentaryEntry,
        reason: "Already generated for event",
      };
    }
  }

  const ctx = await buildCommentaryContext({
    supabase,
    matchId,
    inningsId,
    ball,
    outcomeType,
  });
  if (!ctx) {
    return { skipped: true, reason: "Missing match context" };
  }

  const { data: historyRows } = await supabase
    .from("telugu_commentary_history")
    .select("*")
    .eq("match_id", matchId)
    .order("created_at", { ascending: false })
    .limit(12);

  const recentHistory = (historyRows ?? []) as TeluguCommentaryEntry[];
  const result = await generateTeluguCommentary(ctx, settings, recentHistory);

  const rowPayload = {
    match_id: matchId,
    innings_id: ctx.innings.id,
    innings_number: ctx.innings.innings_number,
    over_number: ball ? ball.over_number : Number(ctx.oversDisplay.split(".")[0] || 0),
    ball_number: ball ? ball.ball_in_over : Number(ctx.oversDisplay.split(".")[1] || 0),
    ball_event_id: ball?.id ?? null,
    event_key: eventKey,
    striker_id: ball?.striker_id ?? ctx.innings.striker_id ?? null,
    bowler_id: ball?.bowler_id ?? ctx.innings.current_bowler_id ?? null,
    striker_name: ctx.strikerName,
    bowler_name: ctx.bowlerName,
    category: result.category,
    commentary_text: result.commentaryText,
    style_used: settings.style,
    language_mode: settings.language_mode,
    provider: result.provider,
    generation_status: result.generationStatus,
    error_message: result.errorMessage,
  };

  const { data: saved, error: saveErr } = await supabase
    .from("telugu_commentary_history")
    .upsert(rowPayload, { onConflict: "match_id,event_key" })
    .select("*")
    .single();

  const providerConfigured = getConfiguredAiProviderInfo().configured;
  const aiWasAttempted = providerConfigured ? 1 : 0;
  const didFail = result.errorMessage ? 1 : 0;

  await supabase
    .from("telugu_commentary_settings")
    .update({
      total_generated: (settings.total_generated ?? 0) + 1,
      ai_requests_count: (settings.ai_requests_count ?? 0) + aiWasAttempted,
      failed_requests_count: (settings.failed_requests_count ?? 0) + didFail,
      last_success_at: !didFail ? new Date().toISOString() : settings.last_success_at,
      last_error_message: didFail ? result.errorMessage : settings.last_error_message,
      last_provider: result.provider,
      updated_at: new Date().toISOString(),
    })
    .eq("scope", "global");

  if (saveErr || !saved) {
    return {
      skipped: false,
      reason: saveErr?.message ?? "Failed to store commentary",
    };
  }

  const entry = saved as TeluguCommentaryEntry;

  await broadcastMatchUpdate(matchId, {
    type: "telugu_commentary",
    entry,
  });

  return { entry };
}
