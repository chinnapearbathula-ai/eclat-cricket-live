import type {
  AwardCategoryResult,
  AwardWinnerEntry,
  BallEvent,
  Match,
  MatchAwardsSummary,
  MatchInnings,
  Player,
  PlayingXIEntry,
  Team,
} from "@/types/cricket";
import { formatOvers, recomputeInningsState } from "./engine";

/**
 * T10 Points Constants (strictly per specification; no T20/ODI overrides).
 */
export const T10_POINTS = {
  RUN: 1,
  PLAYING_XI: 2,
  BOUNDARY_FOUR: 1,
  SIX_BONUS: 2,
  THIRTY_RUN_BONUS: 8,
  HALF_CENTURY_BONUS: 16,
  WICKET_EXCLUDING_RUN_OUT: 20,
  TWO_WICKETS_HAUL: 8,
  THREE_WICKETS_HAUL: 16,
  MAIDEN_OVER: 10,
  CATCH: 6,
  STUMPING: 8,
  DIRECT_RUN_OUT: 8,
} as const;

export function calculateInningsBattingPoints(params: {
  runs: number;
  fours: number;
  sixes: number;
}): number {
  const { runs, fours, sixes } = params;
  let pts =
    runs * T10_POINTS.RUN +
    fours * T10_POINTS.BOUNDARY_FOUR +
    sixes * T10_POINTS.SIX_BONUS;

  // Century bonus is NA in T10; highest milestone bonus reached is 50+ (+16) or 30+ (+8)
  if (runs >= 50) {
    pts += T10_POINTS.HALF_CENTURY_BONUS;
  } else if (runs >= 30) {
    pts += T10_POINTS.THIRTY_RUN_BONUS;
  }
  return pts;
}

export function calculateInningsBowlingPoints(params: {
  wickets: number;
  maidens: number;
}): number {
  const { wickets, maidens } = params;
  let pts =
    wickets * T10_POINTS.WICKET_EXCLUDING_RUN_OUT +
    maidens * T10_POINTS.MAIDEN_OVER;

  // 4-wicket and 5-wicket hauls are NA in T10; 3+ wickets gets +16, 2 wickets gets +8
  if (wickets >= 3) {
    pts += T10_POINTS.THREE_WICKETS_HAUL;
  } else if (wickets === 2) {
    pts += T10_POINTS.TWO_WICKETS_HAUL;
  }
  return pts;
}

export function calculateFieldingPoints(params: {
  catches: number;
  stumpings: number;
  runOuts: number;
}): number {
  return (
    params.catches * T10_POINTS.CATCH +
    params.stumpings * T10_POINTS.STUMPING +
    params.runOuts * T10_POINTS.DIRECT_RUN_OUT
  );
}

function selectTopWithTieBreak(
  candidates: AwardWinnerEntry[],
  primary: (p: AwardWinnerEntry) => number,
  secondary: (p: AwardWinnerEntry) => number
): AwardCategoryResult {
  if (candidates.length === 0) {
    return { winners: [], isJoint: false };
  }

  let bestPrimary = -Infinity;
  for (const c of candidates) {
    const v = primary(c);
    if (v > bestPrimary) bestPrimary = v;
  }
  const primaryPool = candidates.filter((c) => primary(c) === bestPrimary);

  let bestSecondary = -Infinity;
  for (const c of primaryPool) {
    const v = secondary(c);
    if (v > bestSecondary) bestSecondary = v;
  }
  const winners = primaryPool.filter((c) => secondary(c) === bestSecondary);

  return {
    winners: [...winners].sort((a, b) =>
      a.playerName.localeCompare(b.playerName)
    ),
    isJoint: winners.length > 1,
  };
}

/**
 * Calculates automatic T10 Player of the Match, Best Batsman, and Best Bowler
 * awards across all innings of a completed match (supports both 2-innings
 * and 4-innings formats). Returns null unless match is officially completed.
 */
export function computeMatchAwards(params: {
  match: Match;
  innings: MatchInnings[];
  playingXI: PlayingXIEntry[];
  ballEvents: BallEvent[];
  playersById: Record<string, Player>;
  teamsById: Record<string, Team>;
  requireCompleted?: boolean;
}): MatchAwardsSummary | null {
  const {
    match,
    innings,
    playingXI,
    ballEvents,
    playersById,
    teamsById,
    requireCompleted = true,
  } = params;

  if (requireCompleted && match.status !== "completed") {
    return null;
  }

  const activeBalls = ballEvents.filter((b) => !b.is_undone);
  const sortedInnings = [...innings].sort(
    (a, b) => a.innings_number - b.innings_number
  );

  const playerMap = new Map<
    string,
    {
      playerId: string;
      inPlayingXI: boolean;
      battingPoints: number;
      bowlingPoints: number;
      fieldingPoints: number;
      runs: number;
      boundaries: number;
      sixes: number;
      wickets: number;
      legalBalls: number;
      maidens: number;
      catches: number;
      stumpings: number;
      runOuts: number;
      hasBatted: boolean;
      hasBowled: boolean;
    }
  >();

  const ensureEntry = (playerId: string) => {
    let entry = playerMap.get(playerId);
    if (!entry) {
      entry = {
        playerId,
        inPlayingXI: false,
        battingPoints: 0,
        bowlingPoints: 0,
        fieldingPoints: 0,
        runs: 0,
        boundaries: 0,
        sixes: 0,
        wickets: 0,
        legalBalls: 0,
        maidens: 0,
        catches: 0,
        stumpings: 0,
        runOuts: 0,
        hasBatted: false,
        hasBowled: false,
      };
      playerMap.set(playerId, entry);
    }
    return entry;
  };

  // Mark Playing XI (non-substitutes) once per match
  for (const xi of playingXI) {
    if (!xi.is_substitute) {
      ensureEntry(xi.player_id).inPlayingXI = true;
    }
  }

  // Aggregate across every innings in the match (never reset between innings)
  for (const inn of sortedInnings) {
    const innBalls = activeBalls.filter((b) => b.innings_id === inn.id);
    const computed = recomputeInningsState({
      match,
      innings: inn,
      ballEvents: innBalls,
      playersById,
    });

    for (const bat of computed.battingScorecards) {
      const entry = ensureEntry(bat.player_id);
      entry.inPlayingXI = true;
      if (bat.balls_faced > 0 || bat.is_out || bat.runs > 0) {
        entry.hasBatted = true;
      }
      entry.runs += bat.runs;
      entry.boundaries += bat.fours;
      entry.sixes += bat.sixes;
      entry.battingPoints += calculateInningsBattingPoints({
        runs: bat.runs,
        fours: bat.fours,
        sixes: bat.sixes,
      });
    }

    for (const bowl of computed.bowlingScorecards) {
      const entry = ensureEntry(bowl.player_id);
      entry.inPlayingXI = true;
      if (bowl.legal_balls > 0 || bowl.wickets > 0 || bowl.wides > 0 || bowl.no_balls > 0) {
        entry.hasBowled = true;
      }
      entry.wickets += bowl.wickets;
      entry.legalBalls += bowl.legal_balls;
      entry.maidens += bowl.maidens;
      entry.bowlingPoints += calculateInningsBowlingPoints({
        wickets: bowl.wickets,
        maidens: bowl.maidens,
      });
    }
  }

  // Aggregate fielding events once per ball event across the match
  const seenFieldingBallIds = new Set<string>();
  for (const ball of activeBalls) {
    if (seenFieldingBallIds.has(ball.id)) continue;
    seenFieldingBallIds.add(ball.id);

    if (!ball.is_wicket || !ball.fielder_id || !ball.dismissal_type) continue;
    const entry = ensureEntry(ball.fielder_id);
    if (ball.dismissal_type === "caught") {
      entry.catches += 1;
    } else if (ball.dismissal_type === "stumped") {
      entry.stumpings += 1;
    } else if (ball.dismissal_type === "run_out") {
      entry.runOuts += 1;
    }
  }

  const allPlayers: AwardWinnerEntry[] = [];
  for (const entry of playerMap.values()) {
    // Playing XI +2 applied once per match in battingPoints
    const playingXiBonus = entry.inPlayingXI ? T10_POINTS.PLAYING_XI : 0;
    const battingPoints = entry.battingPoints + playingXiBonus;
    const bowlingPoints = entry.bowlingPoints;
    const fieldingPoints = calculateFieldingPoints({
      catches: entry.catches,
      stumpings: entry.stumpings,
      runOuts: entry.runOuts,
    });
    const totalPoints = battingPoints + bowlingPoints + fieldingPoints;

    const player = playersById[entry.playerId];
    const team =
      player?.team_id && teamsById[player.team_id]
        ? teamsById[player.team_id]
        : player?.team_id === match.team_a_id
          ? match.team_a
          : player?.team_id === match.team_b_id
            ? match.team_b
            : null;

    allPlayers.push({
      playerId: entry.playerId,
      playerName: player?.full_name ?? "Player",
      teamId: player?.team_id ?? null,
      teamName: team?.name ?? "ECLAT Squad",
      photoUrl: player?.photo_url ?? null,
      totalPoints,
      battingPoints,
      bowlingPoints,
      fieldingPoints,
      runs: entry.runs,
      boundaries: entry.boundaries,
      sixes: entry.sixes,
      wickets: entry.wickets,
      legalBalls: entry.legalBalls,
      oversDisplay: formatOvers(entry.legalBalls),
      maidens: entry.maidens,
      catches: entry.catches,
      stumpings: entry.stumpings,
      runOuts: entry.runOuts,
    });
  }

  // POTM: Total Points -> Combined Batting + Bowling -> Joint Winners
  const playerOfTheMatch = selectTopWithTieBreak(
    allPlayers,
    (p) => p.totalPoints,
    (p) => p.battingPoints + p.bowlingPoints
  );

  // Best Batsman: Batting Points only -> Higher runs -> Joint Winners
  const battingCandidates = allPlayers.filter(
    (p) => playerMap.get(p.playerId)?.hasBatted || p.runs > 0
  );
  const bestBatsman = selectTopWithTieBreak(
    battingCandidates.length > 0 ? battingCandidates : allPlayers,
    (p) => p.battingPoints,
    (p) => p.runs
  );

  // Best Bowler: Bowling Points only -> Higher wickets -> Joint Winners
  const bowlingCandidates = allPlayers.filter(
    (p) => playerMap.get(p.playerId)?.hasBowled || p.legalBalls > 0 || p.wickets > 0
  );
  const bestBowler = selectTopWithTieBreak(
    bowlingCandidates,
    (p) => p.bowlingPoints,
    (p) => p.wickets
  );

  return {
    matchId: match.id,
    matchFormat: match.innings_per_team === 2 ? "four_innings" : "two_innings",
    inningsCount: sortedInnings.length,
    playerOfTheMatch,
    bestBatsman,
    bestBowler,
    allPlayers: [...allPlayers].sort((a, b) => b.totalPoints - a.totalPoints),
  };
}
