import type {
  BallEvent,
  BattingScorecardRow,
  BowlingScorecardRow,
  DismissalType,
  ExtraType,
  FallOfWicketRow,
  LbwReview,
  Match,
  MatchInnings,
  PartnershipRow,
  Player,
  SecondaryExtraType,
} from "@/types/cricket";
import { formatDismissalText, generateBallCommentary } from "./commentary";
import { evaluateLbwLaw } from "./lbw";

export interface BallSubmissionInput {
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runsOffBat?: number;
  extraType?: ExtraType | null;
  extraRuns?: number;
  secondaryExtraType?: SecondaryExtraType | null;
  secondaryExtraRuns?: number;
  isBoundaryFour?: boolean;
  isBoundarySix?: boolean;
  isWicket?: boolean;
  dismissalType?: DismissalType | null;
  dismissedPlayerId?: string | null;
  fielderId?: string | null;
  lbwReview?: LbwReview | null;
  customCommentary?: string;
  clientSubmissionId?: string;
  /** Override whether retired/timed_out counts as a legal delivery */
  countsAsBall?: boolean;
  /** Optional explicit crossing override on a run-out */
  runOutCrossed?: boolean;
}

export interface OverSummary {
  overNumber: number; // 1-indexed for display
  bowlerId: string;
  bowlerName: string;
  runsInOver: number;
  wicketsInOver: number;
  isMaiden: boolean;
  legalBallsInOver: number;
  balls: {
    id: string;
    label: string;
    totalRuns: number;
    isWicket: boolean;
    isBoundaryFour: boolean;
    isBoundarySix: boolean;
    isExtra: boolean;
  }[];
}

export interface ComputedInningsState {
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  oversDisplay: string;
  oversLimit: number;
  extrasTotal: number;
  extrasWides: number;
  extrasNoBalls: number;
  extrasByes: number;
  extrasLegByes: number;
  extrasPenalty: number;
  currentRunRate: number;
  requiredRunRate: number | null;
  remainingRuns: number | null;
  remainingBalls: number;
  nextStrikerId: string | null;
  nextNonStrikerId: string | null;
  currentBowlerId: string | null;
  previousBowlerId: string | null;
  overJustCompleted: boolean;
  needsNewBatter: boolean;
  needsNewBowler: boolean;
  isInningsComplete: boolean;
  inningsEndReason: "all_out" | "overs_completed" | "target_achieved" | null;
  battingScorecards: Omit<BattingScorecardRow, "id">[];
  bowlingScorecards: Omit<BowlingScorecardRow, "id">[];
  fallOfWickets: Omit<FallOfWicketRow, "id">[];
  partnerships: Omit<PartnershipRow, "id">[];
  overSummaries: OverSummary[];
}

const BOWLER_CREDITED_DISMISSALS = new Set<DismissalType>([
  "bowled",
  "caught",
  "lbw",
  "stumped",
  "hit_wicket",
]);

const NON_WICKET_RETIREMENTS = new Set<DismissalType>(["retired_hurt"]);

const NON_BALL_DISMISSALS = new Set<DismissalType>([
  "retired_hurt",
  "retired_out",
  "timed_out",
]);

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round3(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const overs = Math.floor(safeBalls / 6);
  const rem = safeBalls % 6;
  return `${overs}.${rem}`;
}

export function ballsToOversFloat(legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return legalBalls / 6;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return round2((runs / legalBalls) * 6);
}

export function calculateRequiredRunRate(
  remainingRuns: number,
  remainingBalls: number
): number | null {
  if (remainingRuns <= 0) return 0;
  if (remainingBalls <= 0) return null;
  return round2((remainingRuns / remainingBalls) * 6);
}

export function calculateStrikeRate(runs: number, ballsFaced: number): number {
  if (ballsFaced <= 0) return 0;
  return round2((runs / ballsFaced) * 100);
}

export function getInningsOversLimit(
  match: Match,
  innings: Pick<MatchInnings, "innings_number" | "overs_limit">
): number {
  const fromInnings = innings.overs_limit;
  if (typeof fromInnings === "number" && fromInnings >= 1) {
    return fromInnings;
  }
  const fromMap = match.innings_overs?.[String(innings.innings_number)];
  if (typeof fromMap === "number" && fromMap >= 1) {
    return fromMap;
  }
  return match.overs_per_innings;
}

export function getTeamPlayersCount(match: Match, teamId: string): number {
  if (teamId === match.team_a_id && typeof match.team_a_players_count === "number") {
    return match.team_a_players_count;
  }
  if (teamId === match.team_b_id && typeof match.team_b_players_count === "number") {
    return match.team_b_players_count;
  }
  return match.players_per_team;
}

export function calculateEconomy(runsConceded: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return round2((runsConceded / legalBalls) * 6);
}

/**
 * Validates and constructs a normalized BallEvent payload prior to persistence.
 */
export function buildValidatedBallEvent(params: {
  match: Match;
  innings: MatchInnings;
  existingBalls: BallEvent[];
  input: BallSubmissionInput;
  playersById: Record<string, Player>;
}): Omit<BallEvent, "id" | "created_at"> {
  const { match, innings, existingBalls, input, playersById } = params;
  const activeBalls = existingBalls.filter((b) => !b.is_undone);

  if (innings.status === "completed" || innings.status === "declared") {
    throw new Error("Cannot score a ball on a completed innings.");
  }

  const inningsOversLimit = getInningsOversLimit(match, innings);
  const maxLegalBalls = inningsOversLimit * 6;
  const currentLegalBalls = activeBalls.filter((b) => b.is_legal_delivery).length;
  if (currentLegalBalls >= maxLegalBalls && input.extraType !== "penalty") {
    throw new Error(
      `Maximum ${inningsOversLimit} overs for Innings ${innings.innings_number} have already been bowled.`
    );
  }

  if (!input.strikerId || !input.nonStrikerId || !input.bowlerId) {
    throw new Error("Striker, non-striker, and bowler must all be selected.");
  }
  if (input.strikerId === input.nonStrikerId) {
    throw new Error("Striker and non-striker cannot be the same player.");
  }

  // Prevent same bowler bowling consecutive overs
  if (currentLegalBalls > 0 && currentLegalBalls % 6 === 0 && innings.previous_bowler_id) {
    // Check last legal ball's bowler
    const lastLegal = [...activeBalls].reverse().find((b) => b.is_legal_delivery);
    if (lastLegal && lastLegal.bowler_id === input.bowlerId) {
      throw new Error("The same bowler cannot bowl two consecutive overs (MCC Law 17.8).");
    }
  }

  const extraType = input.extraType ?? null;
  let runsOffBat = input.runsOffBat ?? 0;
  let extraRuns = input.extraRuns ?? 0;
  const secondaryExtraType = input.secondaryExtraType ?? null;
  const secondaryExtraRuns = input.secondaryExtraRuns ?? 0;

  if (runsOffBat < 0 || extraRuns < 0 || secondaryExtraRuns < 0) {
    throw new Error("Runs cannot be negative.");
  }

  // MCC Law validations on extra combinations
  if (extraType === "wide") {
    if (runsOffBat > 0) {
      throw new Error("Runs off the bat cannot be scored on a Wide delivery (MCC Law 22).");
    }
    if (extraRuns < 1) extraRuns = 1;
  } else if (extraType === "no_ball") {
    if (extraRuns < 1) extraRuns = 1;
    if (runsOffBat > 0 && secondaryExtraRuns > 0) {
      throw new Error("On a No Ball, score either runs off the bat or secondary byes/leg-byes, not both.");
    }
  } else if (extraType === "bye" || extraType === "leg_bye") {
    if (runsOffBat > 0) {
      throw new Error("Runs off the bat cannot be combined with Byes or Leg Byes.");
    }
    if (extraRuns < 1) {
      throw new Error("Bye/Leg Bye must have at least 1 run.");
    }
  } else if (extraType === "penalty") {
    runsOffBat = 0;
    if (extraRuns < 1) extraRuns = 5;
  }

  const isWicket = Boolean(input.isWicket);
  const dismissalType = isWicket ? input.dismissalType ?? null : null;
  if (isWicket && !dismissalType) {
    throw new Error("Dismissal type is required when recording a wicket.");
  }

  // Validate LBW Rules (MCC Law 36)
  let verifiedLbwReview: LbwReview | null = input.lbwReview ?? null;
  if (isWicket && dismissalType === "lbw") {
    if (!input.lbwReview) {
      throw new Error(
        "LBW requires an explicit Umpire LBW decision review (pitching, bat contact, impact, wickets)."
      );
    }
    verifiedLbwReview = evaluateLbwLaw({
      ...input.lbwReview,
      isNoBall: extraType === "no_ball",
    });
    if (verifiedLbwReview.umpireDecision !== "out") {
      throw new Error("LBW dismissal cannot be recorded as OUT when umpire decision is NOT OUT.");
    }
    if (!verifiedLbwReview.lawEvaluationPassed) {
      throw new Error(`Invalid LBW under MCC Law 36: ${verifiedLbwReview.evaluationReason}`);
    }
  }

  // Validate Wide + Bowled/Caught/LBW (impossible under MCC Laws)
  if (
    isWicket &&
    extraType === "wide" &&
    dismissalType &&
    !["stumped", "run_out", "hit_wicket", "obstructing_field"].includes(dismissalType)
  ) {
    throw new Error(`A batter cannot be out '${dismissalType}' off a Wide delivery.`);
  }

  // Validate No-Ball dismissal restrictions (MCC Law 21.10)
  if (
    isWicket &&
    extraType === "no_ball" &&
    dismissalType &&
    !["run_out", "hit_twice", "obstructing_field", "handled_ball"].includes(dismissalType)
  ) {
    throw new Error(`A batter cannot be out '${dismissalType}' off a No Ball (MCC Law 21.10).`);
  }

  const isLegalDelivery =
    extraType !== "wide" &&
    extraType !== "no_ball" &&
    extraType !== "penalty" &&
    !(isWicket && dismissalType && NON_BALL_DISMISSALS.has(dismissalType) && input.countsAsBall === false);

  const overNumber = Math.floor(currentLegalBalls / 6);
  const ballInOver = isLegalDelivery ? (currentLegalBalls % 6) + 1 : currentLegalBalls % 6;

  const totalRuns = runsOffBat + extraRuns + secondaryExtraRuns;
  const isBoundaryFour = Boolean(input.isBoundaryFour ?? runsOffBat === 4);
  const isBoundarySix = Boolean(input.isBoundarySix ?? runsOffBat === 6);

  const dismissedPlayerId = isWicket
    ? input.dismissedPlayerId || input.strikerId
    : null;

  const sequenceNumber =
    existingBalls.length > 0
      ? Math.max(...existingBalls.map((b) => b.sequence_number)) + 1
      : 1;

  const strikerName = playersById[input.strikerId]?.full_name ?? "Batter";
  const bowlerName = playersById[input.bowlerId]?.full_name ?? "Bowler";
  const dismissedName = dismissedPlayerId
    ? playersById[dismissedPlayerId]?.full_name ?? strikerName
    : undefined;
  const fielderName = input.fielderId
    ? playersById[input.fielderId]?.full_name
    : undefined;

  const overDisplay = formatOvers(currentLegalBalls + (isLegalDelivery ? 1 : 0));

  const commentary =
    input.customCommentary?.trim() ||
    generateBallCommentary({
      overDisplay,
      bowlerName,
      strikerName,
      dismissedName,
      fielderName,
      runsOffBat,
      extraType,
      extraRuns,
      secondaryExtraType,
      secondaryExtraRuns,
      isWicket,
      dismissalType,
    });

  return {
    match_id: match.id,
    innings_id: innings.id,
    sequence_number: sequenceNumber,
    over_number: overNumber,
    ball_in_over: ballInOver,
    is_legal_delivery: isLegalDelivery,
    striker_id: input.strikerId,
    non_striker_id: input.nonStrikerId,
    bowler_id: input.bowlerId,
    runs_off_bat: runsOffBat,
    extra_type: extraType,
    extra_runs: extraRuns,
    secondary_extra_type: secondaryExtraType,
    secondary_extra_runs: secondaryExtraRuns,
    total_runs: totalRuns,
    is_boundary_four: isBoundaryFour,
    is_boundary_six: isBoundarySix,
    is_wicket: isWicket,
    dismissal_type: dismissalType,
    dismissed_player_id: dismissedPlayerId,
    fielder_id: input.fielderId ?? null,
    lbw_review: verifiedLbwReview,
    commentary,
    client_submission_id: input.clientSubmissionId ?? null,
    is_undone: false,
  };
}

function formatBallBadge(ball: BallEvent): string {
  if (ball.is_wicket && ball.dismissal_type !== "retired_hurt") {
    return ball.total_runs > 0 ? `W+${ball.total_runs}` : "W";
  }
  if (ball.extra_type === "wide") {
    return ball.extra_runs > 1 ? `${ball.extra_runs}wd` : "wd";
  }
  if (ball.extra_type === "no_ball") {
    const extra = ball.runs_off_bat + ball.secondary_extra_runs;
    return extra > 0 ? `${extra}+nb` : "nb";
  }
  if (ball.extra_type === "bye") {
    return `${ball.extra_runs}b`;
  }
  if (ball.extra_type === "leg_bye") {
    return `${ball.extra_runs}lb`;
  }
  if (ball.extra_type === "penalty") {
    return `${ball.extra_runs}p`;
  }
  return String(ball.runs_off_bat);
}

/**
 * Deterministically replays all active ball events for an innings to produce
 * scorecards, FOW, partnerships, over-by-over summaries, and strike state.
 */
export function recomputeInningsState(params: {
  match: Match;
  innings: MatchInnings;
  ballEvents: BallEvent[];
  playersById: Record<string, Player>;
}): ComputedInningsState {
  const { match, innings, ballEvents, playersById } = params;
  const activeBalls = ballEvents
    .filter((b) => !b.is_undone)
    .sort((a, b) => a.sequence_number - b.sequence_number);

  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extrasWides = 0;
  let extrasNoBalls = 0;
  let extrasByes = 0;
  let extrasLegByes = 0;
  let extrasPenalty = 0;

  const battingMap = new Map<string, Omit<BattingScorecardRow, "id">>();
  const bowlingMap = new Map<string, Omit<BowlingScorecardRow, "id">>();
  const fallOfWickets: Omit<FallOfWicketRow, "id">[] = [];
  const partnerships: Omit<PartnershipRow, "id">[] = [];
  const overMap = new Map<number, OverSummary>();

  let battingOrderCounter = 1;
  let bowlingOrderCounter = 1;

  const ensureBatter = (playerId: string) => {
    let row = battingMap.get(playerId);
    if (!row) {
      row = {
        match_id: match.id,
        innings_id: innings.id,
        player_id: playerId,
        batting_position: battingOrderCounter++,
        runs: 0,
        balls_faced: 0,
        fours: 0,
        sixes: 0,
        strike_rate: 0,
        is_out: false,
        is_retired_hurt: false,
        dismissal_type: null,
        dismissal_text: "not out",
        bowler_id: null,
        fielder_id: null,
      };
      battingMap.set(playerId, row);
    }
    return row;
  };

  const ensureBowler = (playerId: string) => {
    let row = bowlingMap.get(playerId);
    if (!row) {
      row = {
        match_id: match.id,
        innings_id: innings.id,
        player_id: playerId,
        bowling_order: bowlingOrderCounter++,
        legal_balls: 0,
        overs_display: "0.0",
        maidens: 0,
        runs_conceded: 0,
        wickets: 0,
        wides: 0,
        no_balls: 0,
        dots: 0,
        economy: 0,
      };
      bowlingMap.set(playerId, row);
    }
    return row;
  };

  // Track bowler runs conceded per over for maiden detection
  const bowlerOverRuns = new Map<string, number>();
  const bowlerOverLegalBalls = new Map<string, number>();

  let currentPartnership: Omit<PartnershipRow, "id"> | null = null;
  let partnershipWicketNum = 1;

  let lastStrikerId: string | null = innings.striker_id;
  let lastNonStrikerId: string | null = innings.non_striker_id;
  let lastBowlerId: string | null = innings.current_bowler_id;
  let previousBowlerId: string | null = innings.previous_bowler_id;
  let needsNewBatter = false;

  if (innings.striker_id) ensureBatter(innings.striker_id);
  if (innings.non_striker_id) ensureBatter(innings.non_striker_id);

  for (const ball of activeBalls) {
    needsNewBatter = false;
    const striker = ensureBatter(ball.striker_id);
    const nonStriker = ensureBatter(ball.non_striker_id);
    const bowler = ensureBowler(ball.bowler_id);

    // Clear retired hurt flag if batter resumed batting
    striker.is_retired_hurt = false;
    nonStriker.is_retired_hurt = false;

    if (
      !currentPartnership ||
      (currentPartnership.batter1_id !== ball.striker_id &&
        currentPartnership.batter2_id !== ball.striker_id) ||
      (currentPartnership.batter1_id !== ball.non_striker_id &&
        currentPartnership.batter2_id !== ball.non_striker_id)
    ) {
      if (!currentPartnership) {
        currentPartnership = {
          match_id: match.id,
          innings_id: innings.id,
          wicket_number: partnershipWicketNum,
          batter1_id: ball.striker_id,
          batter2_id: ball.non_striker_id,
          batter1_runs: 0,
          batter2_runs: 0,
          extras_runs: 0,
          total_runs: 0,
          balls: 0,
          is_unbroken: true,
        };
      }
    }

    // Score totals
    totalRuns += ball.total_runs;
    if (ball.is_legal_delivery) {
      legalBalls += 1;
    }

    // Extras breakdown
    if (ball.extra_type === "wide") extrasWides += ball.extra_runs;
    else if (ball.extra_type === "no_ball") extrasNoBalls += ball.extra_runs;
    else if (ball.extra_type === "bye") extrasByes += ball.extra_runs;
    else if (ball.extra_type === "leg_bye") extrasLegByes += ball.extra_runs;
    else if (ball.extra_type === "penalty") extrasPenalty += ball.extra_runs;

    if (ball.secondary_extra_type === "bye") extrasByes += ball.secondary_extra_runs;
    else if (ball.secondary_extra_type === "leg_bye") extrasLegByes += ball.secondary_extra_runs;

    // Batter stats
    const countsAsBallFaced =
      ball.extra_type !== "wide" &&
      ball.extra_type !== "penalty" &&
      !(ball.is_wicket && ball.dismissal_type && NON_BALL_DISMISSALS.has(ball.dismissal_type) && !ball.is_legal_delivery);

    if (countsAsBallFaced) {
      striker.balls_faced += 1;
    }
    striker.runs += ball.runs_off_bat;
    if (ball.is_boundary_four) striker.fours += 1;
    if (ball.is_boundary_six) striker.sixes += 1;
    striker.strike_rate = calculateStrikeRate(striker.runs, striker.balls_faced);

    // Bowler stats
    let bowlerRunsOnBall = ball.runs_off_bat;
    if (ball.extra_type === "wide") {
      bowlerRunsOnBall += ball.extra_runs;
      bowler.wides += ball.extra_runs;
    } else if (ball.extra_type === "no_ball") {
      bowlerRunsOnBall += ball.extra_runs;
      bowler.no_balls += 1;
    }

    bowler.runs_conceded += bowlerRunsOnBall;
    if (ball.is_legal_delivery) {
      bowler.legal_balls += 1;
      if (bowlerRunsOnBall === 0 && !ball.is_wicket) {
        bowler.dots += 1;
      } else if (bowlerRunsOnBall === 0 && ball.is_wicket) {
        bowler.dots += 1;
      }
    }
    bowler.overs_display = formatOvers(bowler.legal_balls);
    bowler.economy = calculateEconomy(bowler.runs_conceded, bowler.legal_balls);

    // Over-level tracking & maiden calculation
    const overKey = `${ball.over_number}:${ball.bowler_id}`;
    bowlerOverRuns.set(overKey, (bowlerOverRuns.get(overKey) ?? 0) + bowlerRunsOnBall);
    if (ball.is_legal_delivery) {
      const prevLegal = bowlerOverLegalBalls.get(overKey) ?? 0;
      const newLegal = prevLegal + 1;
      bowlerOverLegalBalls.set(overKey, newLegal);
      if (newLegal === 6 && (bowlerOverRuns.get(overKey) ?? 0) === 0) {
        bowler.maidens += 1;
      }
    }

    // Over-by-over summary
    let overSummary = overMap.get(ball.over_number);
    if (!overSummary) {
      overSummary = {
        overNumber: ball.over_number + 1,
        bowlerId: ball.bowler_id,
        bowlerName: playersById[ball.bowler_id]?.full_name ?? "Bowler",
        runsInOver: 0,
        wicketsInOver: 0,
        isMaiden: false,
        legalBallsInOver: 0,
        balls: [],
      };
      overMap.set(ball.over_number, overSummary);
    }
    overSummary.runsInOver += ball.total_runs;
    if (ball.is_legal_delivery) overSummary.legalBallsInOver += 1;
    if (ball.is_wicket && ball.dismissal_type !== "retired_hurt") {
      overSummary.wicketsInOver += 1;
    }
    overSummary.isMaiden =
      overSummary.legalBallsInOver === 6 &&
      (bowlerOverRuns.get(overKey) ?? 0) === 0;
    overSummary.balls.push({
      id: ball.id,
      label: formatBallBadge(ball),
      totalRuns: ball.total_runs,
      isWicket: ball.is_wicket && ball.dismissal_type !== "retired_hurt",
      isBoundaryFour: ball.is_boundary_four,
      isBoundarySix: ball.is_boundary_six,
      isExtra: ball.extra_type !== null,
    });

    // Partnership update
    if (currentPartnership) {
      if (countsAsBallFaced) currentPartnership.balls += 1;
      currentPartnership.total_runs += ball.total_runs;
      if (ball.striker_id === currentPartnership.batter1_id) {
        currentPartnership.batter1_runs += ball.runs_off_bat;
      } else if (ball.striker_id === currentPartnership.batter2_id) {
        currentPartnership.batter2_runs += ball.runs_off_bat;
      }
      currentPartnership.extras_runs +=
        ball.total_runs - ball.runs_off_bat;
    }

    // Strike rotation from crossed runs
    let crossedRuns = ball.runs_off_bat;
    if (ball.extra_type === "wide") {
      crossedRuns = Math.max(0, ball.extra_runs - 1);
    } else if (ball.extra_type === "bye" || ball.extra_type === "leg_bye") {
      crossedRuns = ball.extra_runs;
    } else if (ball.extra_type === "no_ball" && ball.secondary_extra_runs > 0) {
      crossedRuns = ball.secondary_extra_runs;
    }

    let nextStriker: string | null = ball.striker_id;
    let nextNonStriker: string | null = ball.non_striker_id;

    if (crossedRuns % 2 === 1) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    }

    // Wicket handling
    if (ball.is_wicket && ball.dismissal_type) {
      const victimId = ball.dismissed_player_id || ball.striker_id;
      const victimRow = ensureBatter(victimId);
      const bowlerName = playersById[ball.bowler_id]?.full_name ?? "Bowler";
      const fielderName = ball.fielder_id
        ? playersById[ball.fielder_id]?.full_name
        : undefined;
      const dismissalText = formatDismissalText({
        dismissalType: ball.dismissal_type,
        bowlerName,
        fielderName,
        bowlerId: ball.bowler_id,
        fielderId: ball.fielder_id ?? undefined,
      });

      victimRow.dismissal_type = ball.dismissal_type;
      victimRow.dismissal_text = dismissalText;
      victimRow.fielder_id = ball.fielder_id;

      if (NON_WICKET_RETIREMENTS.has(ball.dismissal_type)) {
        victimRow.is_retired_hurt = true;
        victimRow.is_out = false;
      } else {
        victimRow.is_out = true;
        wickets += 1;
        if (BOWLER_CREDITED_DISMISSALS.has(ball.dismissal_type)) {
          victimRow.bowler_id = ball.bowler_id;
          bowler.wickets += 1;
        }
        fallOfWickets.push({
          match_id: match.id,
          innings_id: innings.id,
          wicket_number: wickets,
          score_at_fall: totalRuns,
          over_display: formatOvers(legalBalls),
          player_id: victimId,
          ball_event_id: ball.id,
          dismissal_text: dismissalText,
        });
      }

      if (currentPartnership) {
        currentPartnership.is_unbroken = false;
        partnerships.push(currentPartnership);
        currentPartnership = null;
        partnershipWicketNum += 1;
      }

      if (victimId === nextStriker) {
        nextStriker = null;
      } else if (victimId === nextNonStriker) {
        nextNonStriker = null;
      }
      needsNewBatter = true;
    }

    // End-of-over strike swap
    if (ball.is_legal_delivery && legalBalls % 6 === 0) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
      previousBowlerId = ball.bowler_id;
      lastBowlerId = null;
    } else {
      lastBowlerId = ball.bowler_id;
    }

    lastStrikerId = nextStriker;
    lastNonStrikerId = nextNonStriker;
  }

  if (currentPartnership) {
    partnerships.push(currentPartnership);
  }

  // If admin selected a new batter / bowler on match_innings after last ball, preserve that
  if (innings.striker_id && !lastStrikerId && !battingMap.get(innings.striker_id)?.is_out) {
    lastStrikerId = innings.striker_id;
    ensureBatter(innings.striker_id);
  }
  if (innings.non_striker_id && !lastNonStrikerId && !battingMap.get(innings.non_striker_id)?.is_out) {
    lastNonStrikerId = innings.non_striker_id;
    ensureBatter(innings.non_striker_id);
  }
  if (innings.current_bowler_id && lastBowlerId === null) {
    if (innings.current_bowler_id !== previousBowlerId || legalBalls % 6 !== 0) {
      lastBowlerId = innings.current_bowler_id;
    }
  }

  // Ensure both active batters remain visible when innings has started
  if (lastStrikerId && lastNonStrikerId && currentPartnership && partnerships.length === 0) {
    partnerships.push(currentPartnership);
  }

  const teamPlayersCount = getTeamPlayersCount(match, innings.batting_team_id);
  const maxWickets = Math.max(1, teamPlayersCount - 1);
  const oversLimit = getInningsOversLimit(match, innings);
  const maxLegalBalls = oversLimit * 6;
  const targetAchieved =
    innings.target_runs !== null && totalRuns >= innings.target_runs;
  const allOut = wickets >= maxWickets;
  const oversCompleted = legalBalls >= maxLegalBalls;

  let inningsEndReason: ComputedInningsState["inningsEndReason"] = null;
  if (targetAchieved) inningsEndReason = "target_achieved";
  else if (allOut) inningsEndReason = "all_out";
  else if (oversCompleted) inningsEndReason = "overs_completed";

  const isInningsComplete =
    inningsEndReason !== null ||
    innings.status === "completed" ||
    innings.status === "declared";

  const overJustCompleted =
    activeBalls.length > 0 &&
    legalBalls > 0 &&
    legalBalls % 6 === 0 &&
    activeBalls[activeBalls.length - 1].is_legal_delivery &&
    !isInningsComplete;

  const extrasTotal =
    extrasWides + extrasNoBalls + extrasByes + extrasLegByes + extrasPenalty;

  const remainingBalls = Math.max(0, maxLegalBalls - legalBalls);
  const remainingRuns =
    innings.target_runs !== null ? Math.max(0, innings.target_runs - totalRuns) : null;

  return {
    totalRuns,
    wickets,
    legalBalls,
    oversDisplay: formatOvers(legalBalls),
    oversLimit,
    extrasTotal,
    extrasWides,
    extrasNoBalls,
    extrasByes,
    extrasLegByes,
    extrasPenalty,
    currentRunRate: calculateRunRate(totalRuns, legalBalls),
    requiredRunRate:
      remainingRuns !== null
        ? calculateRequiredRunRate(remainingRuns, remainingBalls)
        : null,
    remainingRuns,
    remainingBalls,
    nextStrikerId: lastStrikerId,
    nextNonStrikerId: lastNonStrikerId,
    currentBowlerId: lastBowlerId,
    previousBowlerId,
    overJustCompleted,
    needsNewBatter: needsNewBatter && !isInningsComplete,
    needsNewBowler: overJustCompleted && !lastBowlerId,
    isInningsComplete,
    inningsEndReason,
    battingScorecards: Array.from(battingMap.values()).sort(
      (a, b) => a.batting_position - b.batting_position
    ),
    bowlingScorecards: Array.from(bowlingMap.values()).sort(
      (a, b) => a.bowling_order - b.bowling_order
    ),
    fallOfWickets,
    partnerships,
    overSummaries: Array.from(overMap.values()).sort(
      (a, b) => a.overNumber - b.overNumber
    ),
  };
}

export interface MatchResultEvaluation {
  winnerTeamId: string | null;
  winMarginType: "runs" | "wickets" | "tie" | "draw" | "no_result";
  winMarginValue: number | null;
  resultSummary: string;
}

/**
 * Computes official match result for 1-innings-per-team or 2-innings-per-team formats.
 */
export function evaluateMatchResult(params: {
  match: Match;
  innings: MatchInnings[];
  teamAName: string;
  teamBName: string;
}): MatchResultEvaluation {
  const { match, innings, teamAName, teamBName } = params;
  const teamNames: Record<string, string> = {
    [match.team_a_id]: teamAName,
    [match.team_b_id]: teamBName,
  };

  const sumTeamRuns = (teamId: string) =>
    innings
      .filter((i) => i.batting_team_id === teamId)
      .reduce((acc, i) => acc + i.total_runs, 0);

  if (match.innings_per_team === 1) {
    const inn1 = innings.find((i) => i.innings_number === 1);
    const inn2 = innings.find((i) => i.innings_number === 2);

    if (!inn1 || !inn2) {
      return {
        winnerTeamId: null,
        winMarginType: "no_result",
        winMarginValue: null,
        resultSummary: "Match concluded without a complete two-innings result.",
      };
    }

    const firstTeamName = teamNames[inn1.batting_team_id] ?? "Team A";
    const secondTeamName = teamNames[inn2.batting_team_id] ?? "Team B";

    if (inn2.total_runs > inn1.total_runs) {
      const battingPlayers = getTeamPlayersCount(match, inn2.batting_team_id);
      const wicketsRemaining = Math.max(1, battingPlayers - 1 - inn2.wickets);
      return {
        winnerTeamId: inn2.batting_team_id,
        winMarginType: "wickets",
        winMarginValue: wicketsRemaining,
        resultSummary: `${secondTeamName} won by ${wicketsRemaining} wicket${wicketsRemaining === 1 ? "" : "s"}`,
      };
    }

    if (inn1.total_runs > inn2.total_runs) {
      const runMargin = inn1.total_runs - inn2.total_runs;
      return {
        winnerTeamId: inn1.batting_team_id,
        winMarginType: "runs",
        winMarginValue: runMargin,
        resultSummary: `${firstTeamName} won by ${runMargin} run${runMargin === 1 ? "" : "s"}`,
      };
    }

    return {
      winnerTeamId: null,
      winMarginType: "tie",
      winMarginValue: 0,
      resultSummary: "Match Tied",
    };
  }

  // 2-innings-per-team multi-innings match
  const teamATotal = sumTeamRuns(match.team_a_id);
  const teamBTotal = sumTeamRuns(match.team_b_id);
  const sortedInnings = [...innings].sort((a, b) => a.innings_number - b.innings_number);
  const lastInnings = sortedInnings[sortedInnings.length - 1];

  if (!lastInnings) {
    return {
      winnerTeamId: null,
      winMarginType: "draw",
      winMarginValue: null,
      resultSummary: "Match Drawn",
    };
  }

  const maxWickets = Math.max(
    1,
    getTeamPlayersCount(match, lastInnings.batting_team_id) - 1
  );
  const teamAInningsCount = innings.filter((i) => i.batting_team_id === match.team_a_id).length;
  const teamBInningsCount = innings.filter((i) => i.batting_team_id === match.team_b_id).length;

  // Check if one team won by an innings
  if (teamAInningsCount === 2 && teamBInningsCount === 1 && teamBTotal > teamATotal) {
    const diff = teamBTotal - teamATotal;
    return {
      winnerTeamId: match.team_b_id,
      winMarginType: "runs",
      winMarginValue: diff,
      resultSummary: `${teamBName} won by an innings and ${diff} run${diff === 1 ? "" : "s"}`,
    };
  }
  if (teamBInningsCount === 2 && teamAInningsCount === 1 && teamATotal > teamBTotal) {
    const diff = teamATotal - teamBTotal;
    return {
      winnerTeamId: match.team_a_id,
      winMarginType: "runs",
      winMarginValue: diff,
      resultSummary: `${teamAName} won by an innings and ${diff} run${diff === 1 ? "" : "s"}`,
    };
  }

  // 4th innings chase win
  if (lastInnings.innings_number === 4) {
    const chasingTeamId = lastInnings.batting_team_id;
    const defendingTeamId = lastInnings.bowling_team_id;
    const chasingTotal = sumTeamRuns(chasingTeamId);
    const defendingTotal = sumTeamRuns(defendingTeamId);

    if (chasingTotal > defendingTotal) {
      const wicketsRemaining = Math.max(1, maxWickets - lastInnings.wickets);
      return {
        winnerTeamId: chasingTeamId,
        winMarginType: "wickets",
        winMarginValue: wicketsRemaining,
        resultSummary: `${teamNames[chasingTeamId]} won by ${wicketsRemaining} wicket${wicketsRemaining === 1 ? "" : "s"}`,
      };
    }

    if (defendingTotal > chasingTotal && (lastInnings.wickets >= maxWickets || lastInnings.status === "completed")) {
      const diff = defendingTotal - chasingTotal;
      return {
        winnerTeamId: defendingTeamId,
        winMarginType: "runs",
        winMarginValue: diff,
        resultSummary: `${teamNames[defendingTeamId]} won by ${diff} run${diff === 1 ? "" : "s"}`,
      };
    }

    if (chasingTotal === defendingTotal && lastInnings.wickets >= maxWickets) {
      return {
        winnerTeamId: null,
        winMarginType: "tie",
        winMarginValue: 0,
        resultSummary: "Match Tied",
      };
    }
  }

  return {
    winnerTeamId: null,
    winMarginType: "draw",
    winMarginValue: null,
    resultSummary: "Match Drawn",
  };
}
