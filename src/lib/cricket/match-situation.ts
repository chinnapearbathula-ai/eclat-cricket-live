import type { Match, MatchInnings, Team } from "@/types/cricket";
import { getInningsOversLimit } from "./engine";

export interface ScheduledInningsSummary {
  inningsNumber: number;
  teamId: string;
  teamName: string;
  teamShortName: string;
  oversLimit: number;
  statusLabel: "Yet to bat" | "In progress" | "Innings completed" | "Declared";
  scoreDisplay: string | null;
  isCurrent: boolean;
  runs: number;
  wickets: number;
  oversDisplay: string;
}

export interface MatchSituation {
  headline: string;
  subtext: string | null;
  leadText: string | null;
  trailText: string | null;
  targetRuns: number | null;
  runsRequired: number | null;
  remainingBalls: number | null;
  teamATotalRuns: number;
  teamBTotalRuns: number;
  inningsSchedule: ScheduledInningsSummary[];
}

function teamNameFor(
  teamId: string,
  match: Match,
  teamsById: Record<string, Team>
): { name: string; shortName: string } {
  const fromMap = teamsById[teamId];
  if (fromMap) return { name: fromMap.name, shortName: fromMap.short_name };
  if (teamId === match.team_a_id && match.team_a) {
    return { name: match.team_a.name, shortName: match.team_a.short_name };
  }
  if (teamId === match.team_b_id && match.team_b) {
    return { name: match.team_b.name, shortName: match.team_b.short_name };
  }
  return { name: "Team", shortName: "TM" };
}

function getExpectedTeamOrder(
  match: Match,
  innings: MatchInnings[]
): { firstId: string; secondId: string } {
  const inn1 = innings.find((i) => i.innings_number === 1);
  if (inn1) {
    return { firstId: inn1.batting_team_id, secondId: inn1.bowling_team_id };
  }
  if (match.batting_first_team_id && match.bowling_first_team_id) {
    return {
      firstId: match.batting_first_team_id,
      secondId: match.bowling_first_team_id,
    };
  }
  return { firstId: match.team_a_id, secondId: match.team_b_id };
}

function formatInningsStatusLabel(
  inn: MatchInnings | undefined
): ScheduledInningsSummary["statusLabel"] {
  if (!inn || inn.status === "not_started") return "Yet to bat";
  if (inn.status === "declared") return "Declared";
  if (inn.status === "completed") return "Innings completed";
  return "In progress";
}

/**
 * Computes authoritative match lead, trail, target, runs required,
 * aggregate totals, and per-innings schedule for both 1-innings/team (2 total)
 * and 2-innings/team (4 total) formats with independent per-innings over limits.
 */
export function computeMatchSituation(params: {
  match: Match;
  innings: MatchInnings[];
  teamsById?: Record<string, Team>;
  activeInningsOverride?: {
    inningsId: string;
    totalRuns: number;
    wickets: number;
    legalBalls: number;
    oversDisplay: string;
    oversLimit: number;
    isInningsComplete?: boolean;
  } | null;
}): MatchSituation {
  const { match, innings, teamsById = {}, activeInningsOverride } = params;

  const mergedInnings = innings
    .map((inn) => {
      if (activeInningsOverride && inn.id === activeInningsOverride.inningsId) {
        return {
          ...inn,
          total_runs: activeInningsOverride.totalRuns,
          wickets: activeInningsOverride.wickets,
          legal_balls: activeInningsOverride.legalBalls,
          overs_display: activeInningsOverride.oversDisplay,
          overs_limit: activeInningsOverride.oversLimit,
          status: activeInningsOverride.isInningsComplete ? "completed" : inn.status,
        } as MatchInnings;
      }
      return inn;
    })
    .sort((a, b) => a.innings_number - b.innings_number);

  const totalScheduledInnings = match.innings_per_team * 2;
  const { firstId, secondId } = getExpectedTeamOrder(match, mergedInnings);

  const inningsSchedule: ScheduledInningsSummary[] = [];
  for (let num = 1; num <= totalScheduledInnings; num++) {
    const existing = mergedInnings.find((i) => i.innings_number === num);
    const expectedTeamId =
      existing?.batting_team_id ?? (num % 2 === 1 ? firstId : secondId);
    const teamMeta = teamNameFor(expectedTeamId, match, teamsById);
    const oversLimit = existing
      ? getInningsOversLimit(match, existing)
      : getInningsOversLimit(match, { innings_number: num, overs_limit: null });
    const statusLabel = formatInningsStatusLabel(existing);

    inningsSchedule.push({
      inningsNumber: num,
      teamId: expectedTeamId,
      teamName: teamMeta.name,
      teamShortName: teamMeta.shortName,
      oversLimit,
      statusLabel,
      scoreDisplay:
        existing && existing.status !== "not_started"
          ? `${existing.total_runs}/${existing.wickets} (${existing.overs_display}/${oversLimit} ov)`
          : null,
      isCurrent:
        match.status !== "completed" &&
        match.status !== "abandoned" &&
        num === match.current_innings_number &&
        Boolean(existing),
      runs: existing?.total_runs ?? 0,
      wickets: existing?.wickets ?? 0,
      oversDisplay: existing?.overs_display ?? "0.0",
    });
  }

  const teamATotalRuns = mergedInnings
    .filter((i) => i.batting_team_id === match.team_a_id)
    .reduce((sum, i) => sum + i.total_runs, 0);
  const teamBTotalRuns = mergedInnings
    .filter((i) => i.batting_team_id === match.team_b_id)
    .reduce((sum, i) => sum + i.total_runs, 0);

  const teamAMeta = teamNameFor(match.team_a_id, match, teamsById);
  const teamBMeta = teamNameFor(match.team_b_id, match, teamsById);

  // Completed or Abandoned match
  if (match.status === "completed" || match.status === "abandoned") {
    return {
      headline: match.result_summary || "Match Completed",
      subtext:
        match.innings_per_team === 2
          ? `Aggregate: ${teamAMeta.shortName} ${teamATotalRuns} • ${teamBMeta.shortName} ${teamBTotalRuns}`
          : null,
      leadText: null,
      trailText: null,
      targetRuns:
        mergedInnings[mergedInnings.length - 1]?.target_runs ?? null,
      runsRequired: null,
      remainingBalls: null,
      teamATotalRuns,
      teamBTotalRuns,
      inningsSchedule,
    };
  }

  if (mergedInnings.length === 0) {
    return {
      headline: match.toss_winner
        ? `${match.toss_winner.name} won the toss and elected to ${match.toss_decision} first`
        : "Match scheduled — awaiting play",
      subtext: `${totalScheduledInnings} innings scheduled`,
      leadText: null,
      trailText: null,
      targetRuns: null,
      runsRequired: null,
      remainingBalls: null,
      teamATotalRuns,
      teamBTotalRuns,
      inningsSchedule,
    };
  }

  // 1-innings-per-team (2 total innings)
  if (match.innings_per_team === 1) {
    const inn1 = mergedInnings.find((i) => i.innings_number === 1);
    const inn2 = mergedInnings.find((i) => i.innings_number === 2);

    if (inn1 && (!inn2 || inn2.status === "not_started")) {
      const firstMeta = teamNameFor(inn1.batting_team_id, match, teamsById);
      const secondMeta = teamNameFor(inn1.bowling_team_id, match, teamsById);
      const inn1Done = inn1.status === "completed" || inn1.status === "declared";
      const target = inn1.total_runs + 1;

      if (inn1Done) {
        return {
          headline: `${firstMeta.name} leads by ${inn1.total_runs} run${inn1.total_runs === 1 ? "" : "s"}`,
          subtext: `${secondMeta.name} needs ${target} run${target === 1 ? "" : "s"} to win (${secondMeta.shortName} yet to bat)`,
          leadText: `${firstMeta.name} leads by ${inn1.total_runs} runs`,
          trailText: `${secondMeta.name} trails by ${inn1.total_runs} runs`,
          targetRuns: target,
          runsRequired: target,
          remainingBalls: getInningsOversLimit(match, { innings_number: 2, overs_limit: inn2?.overs_limit ?? null }) * 6,
          teamATotalRuns,
          teamBTotalRuns,
          inningsSchedule,
        };
      }

      return {
        headline: `${firstMeta.name} batting — Innings 1`,
        subtext: `${secondMeta.name} yet to bat`,
        leadText:
          inn1.total_runs > 0
            ? `${firstMeta.name} leads by ${inn1.total_runs} runs`
            : null,
        trailText: null,
        targetRuns: null,
        runsRequired: null,
        remainingBalls: Math.max(
          0,
          getInningsOversLimit(match, inn1) * 6 - inn1.legal_balls
        ),
        teamATotalRuns,
        teamBTotalRuns,
        inningsSchedule,
      };
    }

    if (inn1 && inn2) {
      const firstMeta = teamNameFor(inn1.batting_team_id, match, teamsById);
      const secondMeta = teamNameFor(inn2.batting_team_id, match, teamsById);
      const target = inn2.target_runs ?? inn1.total_runs + 1;
      const inn2Limit = getInningsOversLimit(match, inn2);
      const remainingBalls = Math.max(0, inn2Limit * 6 - inn2.legal_balls);
      const diff = inn2.total_runs - inn1.total_runs;

      if (diff > 0) {
        return {
          headline: `${secondMeta.name} leads by ${diff} run${diff === 1 ? "" : "s"}`,
          subtext: `${firstMeta.name} trails by ${diff} run${diff === 1 ? "" : "s"}`,
          leadText: `${secondMeta.name} leads by ${diff} runs`,
          trailText: `${firstMeta.name} trails by ${diff} runs`,
          targetRuns: target,
          runsRequired: 0,
          remainingBalls,
          teamATotalRuns,
          teamBTotalRuns,
          inningsSchedule,
        };
      }

      if (diff === 0) {
        return {
          headline: "Scores level",
          subtext: `${secondMeta.name} needs 1 run to win from ${remainingBalls} ball${remainingBalls === 1 ? "" : "s"}`,
          leadText: "Scores level",
          trailText: null,
          targetRuns: target,
          runsRequired: 1,
          remainingBalls,
          teamATotalRuns,
          teamBTotalRuns,
          inningsSchedule,
        };
      }

      const trail = Math.abs(diff);
      const needed = target - inn2.total_runs;
      return {
        headline: `${secondMeta.name} needs ${needed} run${needed === 1 ? "" : "s"} to win`,
        subtext: `${firstMeta.name} leads by ${trail} run${trail === 1 ? "" : "s"} • Target: ${target} (${remainingBalls} ball${remainingBalls === 1 ? "" : "s"} left)`,
        leadText: `${firstMeta.name} leads by ${trail} runs`,
        trailText: `${secondMeta.name} trails by ${trail} runs`,
        targetRuns: target,
        runsRequired: needed,
        remainingBalls,
        teamATotalRuns,
        teamBTotalRuns,
        inningsSchedule,
      };
    }
  }

  // 2-innings-per-team (4 total innings)
  const latestInn = mergedInnings[mergedInnings.length - 1];
  const latestNum = latestInn.innings_number;

  // Innings 1
  if (latestNum === 1) {
    const firstMeta = teamNameFor(latestInn.batting_team_id, match, teamsById);
    const secondMeta = teamNameFor(latestInn.bowling_team_id, match, teamsById);
    return {
      headline: `${firstMeta.name} leads by ${latestInn.total_runs} run${latestInn.total_runs === 1 ? "" : "s"}`,
      subtext: `${secondMeta.name} yet to bat (1st Innings)`,
      leadText: `${firstMeta.name} leads by ${latestInn.total_runs} runs`,
      trailText: `${secondMeta.name} trails by ${latestInn.total_runs} runs`,
      targetRuns: null,
      runsRequired: null,
      remainingBalls: Math.max(
        0,
        getInningsOversLimit(match, latestInn) * 6 - latestInn.legal_balls
      ),
      teamATotalRuns,
      teamBTotalRuns,
      inningsSchedule,
    };
  }

  // Aggregate difference between Team A and Team B
  const diffAB = teamATotalRuns - teamBTotalRuns;
  const leadingMeta = diffAB > 0 ? teamAMeta : teamBMeta;
  const trailingMeta = diffAB > 0 ? teamBMeta : teamAMeta;
  const absLead = Math.abs(diffAB);

  // Innings 2
  if (latestNum === 2) {
    return {
      headline:
        absLead === 0
          ? "Scores level after 2nd innings"
          : `${leadingMeta.name} leads by ${absLead} run${absLead === 1 ? "" : "s"}`,
      subtext:
        absLead === 0
          ? `${teamAMeta.shortName} ${teamATotalRuns} vs ${teamBMeta.shortName} ${teamBTotalRuns}`
          : `${trailingMeta.name} trails by ${absLead} run${absLead === 1 ? "" : "s"}`,
      leadText:
        absLead === 0
          ? "Scores level"
          : `${leadingMeta.name} leads by ${absLead} runs`,
      trailText:
        absLead === 0 ? null : `${trailingMeta.name} trails by ${absLead} runs`,
      targetRuns: null,
      runsRequired: null,
      remainingBalls: Math.max(
        0,
        getInningsOversLimit(match, latestInn) * 6 - latestInn.legal_balls
      ),
      teamATotalRuns,
      teamBTotalRuns,
      inningsSchedule,
    };
  }

  // Innings 3 (e.g., Team A 101/3, Team B 150/3, Team A 80/2 -> Team A 181, Team B 150 -> Team A leads by 31, Team B needs 32!)
  if (latestNum === 3) {
    const fourthBattingId =
      latestInn.batting_team_id === match.team_a_id
        ? match.team_b_id
        : match.team_a_id;
    const fourthTeamMeta = teamNameFor(fourthBattingId, match, teamsById);
    const thirdTeamMeta = teamNameFor(latestInn.batting_team_id, match, teamsById);

    const thirdTotal =
      latestInn.batting_team_id === match.team_a_id
        ? teamATotalRuns
        : teamBTotalRuns;
    const fourthTeamPriorTotal =
      fourthBattingId === match.team_a_id ? teamATotalRuns : teamBTotalRuns;

    const leadForThird = thirdTotal - fourthTeamPriorTotal;

    if (leadForThird >= 0) {
      const target4th = leadForThird + 1;
      return {
        headline:
          leadForThird === 0
            ? "Scores level"
            : `${thirdTeamMeta.name} leads by ${leadForThird} run${leadForThird === 1 ? "" : "s"}`,
        subtext: `${fourthTeamMeta.name} trails by ${leadForThird} run${leadForThird === 1 ? "" : "s"} • ${fourthTeamMeta.name} needs ${target4th} run${target4th === 1 ? "" : "s"} to win in 4th innings`,
        leadText:
          leadForThird === 0
            ? "Scores level"
            : `${thirdTeamMeta.name} leads by ${leadForThird} runs`,
        trailText:
          leadForThird === 0
            ? null
            : `${fourthTeamMeta.name} trails by ${leadForThird} runs`,
        targetRuns: target4th,
        runsRequired: target4th,
        remainingBalls: Math.max(
          0,
          getInningsOversLimit(match, latestInn) * 6 - latestInn.legal_balls
        ),
        teamATotalRuns,
        teamBTotalRuns,
        inningsSchedule,
      };
    }

    // Team batting 3rd still trails Team 4
    const stillTrailsBy = Math.abs(leadForThird);
    return {
      headline: `${fourthTeamMeta.name} leads by ${stillTrailsBy} run${stillTrailsBy === 1 ? "" : "s"}`,
      subtext: `${thirdTeamMeta.name} trails by ${stillTrailsBy} run${stillTrailsBy === 1 ? "" : "s"}`,
      leadText: `${fourthTeamMeta.name} leads by ${stillTrailsBy} runs`,
      trailText: `${thirdTeamMeta.name} trails by ${stillTrailsBy} runs`,
      targetRuns: null,
      runsRequired: null,
      remainingBalls: Math.max(
        0,
        getInningsOversLimit(match, latestInn) * 6 - latestInn.legal_balls
      ),
      teamATotalRuns,
      teamBTotalRuns,
      inningsSchedule,
    };
  }

  // Innings 4 (Chase)
  const chasingId = latestInn.batting_team_id;
  const defendingId = latestInn.bowling_team_id;
  const chasingMeta = teamNameFor(chasingId, match, teamsById);
  const defendingMeta = teamNameFor(defendingId, match, teamsById);

  const priorChasingRuns = mergedInnings
    .filter((i) => i.innings_number < 4 && i.batting_team_id === chasingId)
    .reduce((sum, i) => sum + i.total_runs, 0);
  const defendingTotal =
    defendingId === match.team_a_id ? teamATotalRuns : teamBTotalRuns;
  const chasingTotal =
    chasingId === match.team_a_id ? teamATotalRuns : teamBTotalRuns;

  const target4 =
    latestInn.target_runs ?? Math.max(1, defendingTotal - priorChasingRuns + 1);
  const remainingBalls4 = Math.max(
    0,
    getInningsOversLimit(match, latestInn) * 6 - latestInn.legal_balls
  );

  if (chasingTotal > defendingTotal) {
    const lead = chasingTotal - defendingTotal;
    return {
      headline: `${chasingMeta.name} leads by ${lead} run${lead === 1 ? "" : "s"}`,
      subtext: `${defendingMeta.name} trails by ${lead} run${lead === 1 ? "" : "s"}`,
      leadText: `${chasingMeta.name} leads by ${lead} runs`,
      trailText: `${defendingMeta.name} trails by ${lead} runs`,
      targetRuns: target4,
      runsRequired: 0,
      remainingBalls: remainingBalls4,
      teamATotalRuns,
      teamBTotalRuns,
      inningsSchedule,
    };
  }

  if (chasingTotal === defendingTotal) {
    return {
      headline: "Scores level",
      subtext: `${chasingMeta.name} needs 1 run to win from ${remainingBalls4} ball${remainingBalls4 === 1 ? "" : "s"}`,
      leadText: "Scores level",
      trailText: null,
      targetRuns: target4,
      runsRequired: 1,
      remainingBalls: remainingBalls4,
      teamATotalRuns,
      teamBTotalRuns,
      inningsSchedule,
    };
  }

  const runsNeeded = defendingTotal + 1 - chasingTotal;
  const trail = defendingTotal - chasingTotal;
  return {
    headline: `${chasingMeta.name} needs ${runsNeeded} run${runsNeeded === 1 ? "" : "s"} to win`,
    subtext: `${defendingMeta.name} leads by ${trail} run${trail === 1 ? "" : "s"} • Target: ${target4} (${remainingBalls4} ball${remainingBalls4 === 1 ? "" : "s"} left)`,
    leadText: `${defendingMeta.name} leads by ${trail} runs`,
    trailText: `${chasingMeta.name} trails by ${trail} runs`,
    targetRuns: target4,
    runsRequired: runsNeeded,
    remainingBalls: remainingBalls4,
    teamATotalRuns,
    teamBTotalRuns,
    inningsSchedule,
  };
}
