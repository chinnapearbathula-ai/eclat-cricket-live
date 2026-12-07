import { describe, expect, it } from "vitest";
import {
  buildValidatedBallEvent,
  calculateEconomy,
  calculateRequiredRunRate,
  calculateRunRate,
  calculateStrikeRate,
  evaluateMatchResult,
  formatOvers,
  recomputeInningsState,
} from "./engine";
import { evaluateLbwLaw } from "./lbw";
import type { BallEvent, Match, MatchInnings, Player } from "@/types/cricket";

const players: Record<string, Player> = {
  p1: {
    id: "p1",
    team_id: "t1",
    full_name: "Arjun Verma",
    employee_id: "EC001",
    batting_style: "Right-hand bat",
    bowling_style: "Right-arm medium",
    playing_role: "Batter",
    jersey_number: 7,
    is_active: true,
  },
  p2: {
    id: "p2",
    team_id: "t1",
    full_name: "Kiran Rao",
    employee_id: "EC002",
    batting_style: "Left-hand bat",
    bowling_style: "Slow left-arm orthodox",
    playing_role: "Batter",
    jersey_number: 18,
    is_active: true,
  },
  p3: {
    id: "p3",
    team_id: "t1",
    full_name: "Vikram Nair",
    employee_id: "EC003",
    batting_style: "Right-hand bat",
    bowling_style: "Right-arm offbreak",
    playing_role: "All-rounder",
    jersey_number: 24,
    is_active: true,
  },
  b1: {
    id: "b1",
    team_id: "t2",
    full_name: "Rohan Sharma",
    employee_id: "EC101",
    batting_style: "Right-hand bat",
    bowling_style: "Right-arm fast",
    playing_role: "Bowler",
    jersey_number: 11,
    is_active: true,
  },
  b2: {
    id: "b2",
    team_id: "t2",
    full_name: "Siddharth Iyer",
    employee_id: "EC102",
    batting_style: "Right-hand bat",
    bowling_style: "Right-arm legbreak",
    playing_role: "Bowler",
    jersey_number: 99,
    is_active: true,
  },
};

const baseMatch: Match = {
  id: "m1",
  tournament_id: null,
  match_name: "ECLAT Qualifier 1",
  team_a_id: "t1",
  team_b_id: "t2",
  match_date: "2026-12-07T10:00:00Z",
  venue: "ECLAT Corporate Ground",
  players_per_team: 8,
  innings_per_team: 1,
  overs_per_innings: 5,
  toss_winner_id: "t1",
  toss_decision: "bat",
  batting_first_team_id: "t1",
  bowling_first_team_id: "t2",
  status: "live",
  current_innings_number: 1,
  winner_team_id: null,
  result_summary: null,
  win_margin_type: null,
  win_margin_value: null,
  player_of_match_id: null,
  is_published: true,
  started_at: "2026-12-07T10:00:00Z",
  completed_at: null,
};

const baseInnings: MatchInnings = {
  id: "inn1",
  match_id: "m1",
  innings_number: 1,
  batting_team_id: "t1",
  bowling_team_id: "t2",
  total_runs: 0,
  wickets: 0,
  legal_balls: 0,
  overs_display: "0.0",
  extras_total: 0,
  extras_wides: 0,
  extras_no_balls: 0,
  extras_byes: 0,
  extras_leg_byes: 0,
  extras_penalty: 0,
  target_runs: null,
  striker_id: "p1",
  non_striker_id: "p2",
  current_bowler_id: "b1",
  previous_bowler_id: null,
  status: "live",
  is_follow_on: false,
  started_at: "2026-12-07T10:00:00Z",
  completed_at: null,
};

function makeBall(
  seq: number,
  overrides: Partial<BallEvent> & {
    striker_id: string;
    non_striker_id: string;
    bowler_id: string;
  }
): BallEvent {
  const built = buildValidatedBallEvent({
    match: baseMatch,
    innings: baseInnings,
    existingBalls: overrides.sequence_number ? [] : [],
    input: {
      strikerId: overrides.striker_id,
      nonStrikerId: overrides.non_striker_id,
      bowlerId: overrides.bowler_id,
      runsOffBat: overrides.runs_off_bat ?? 0,
      extraType: overrides.extra_type ?? null,
      extraRuns: overrides.extra_runs ?? 0,
      secondaryExtraType: overrides.secondary_extra_type ?? null,
      secondaryExtraRuns: overrides.secondary_extra_runs ?? 0,
      isWicket: overrides.is_wicket ?? false,
      dismissalType: overrides.dismissal_type ?? null,
      dismissedPlayerId: overrides.dismissed_player_id ?? null,
      fielderId: overrides.fielder_id ?? null,
      lbwReview: overrides.lbw_review ?? null,
    },
    playersById: players,
  });

  return {
    id: `ball-${seq}`,
    ...built,
    sequence_number: seq,
    over_number: overrides.over_number ?? Math.floor((seq - 1) / 6),
    ball_in_over: overrides.ball_in_over ?? ((seq - 1) % 6) + 1,
  };
}

describe("Cricket Scoring Engine", () => {
  it("formats overs and rates accurately", () => {
    expect(formatOvers(0)).toBe("0.0");
    expect(formatOvers(5)).toBe("0.5");
    expect(formatOvers(6)).toBe("1.0");
    expect(formatOvers(14)).toBe("2.2");
    expect(calculateRunRate(45, 30)).toBe(9);
    expect(calculateStrikeRate(36, 24)).toBe(150);
    expect(calculateEconomy(18, 12)).toBe(9);
    expect(calculateRequiredRunRate(30, 18)).toBe(10);
  });

  it("handles strike rotation, over completion, and maiden overs", () => {
    const balls: BallEvent[] = [];
    let currentStriker = "p1";
    let currentNonStriker = "p2";

    // Over 1 by b1: all dots -> Maiden over!
    for (let i = 0; i < 6; i++) {
      const built = buildValidatedBallEvent({
        match: baseMatch,
        innings: baseInnings,
        existingBalls: balls,
        input: {
          strikerId: currentStriker,
          nonStrikerId: currentNonStriker,
          bowlerId: "b1",
          runsOffBat: 0,
        },
        playersById: players,
      });
      balls.push({ id: `e-${i + 1}`, ...built });
      const state = recomputeInningsState({
        match: baseMatch,
        innings: baseInnings,
        ballEvents: balls,
        playersById: players,
      });
      currentStriker = state.nextStrikerId!;
      currentNonStriker = state.nextNonStrikerId!;
    }

    let state = recomputeInningsState({
      match: baseMatch,
      innings: baseInnings,
      ballEvents: balls,
      playersById: players,
    });

    expect(state.oversDisplay).toBe("1.0");
    expect(state.overJustCompleted).toBe(true);
    // End of over swaps strike: p2 is now striker
    expect(state.nextStrikerId).toBe("p2");
    expect(state.nextNonStrikerId).toBe("p1");
    expect(state.bowlingScorecards[0].maidens).toBe(1);

    // Consecutive over by same bowler must throw
    expect(() =>
      buildValidatedBallEvent({
        match: baseMatch,
        innings: { ...baseInnings, previous_bowler_id: "b1" },
        existingBalls: balls,
        input: {
          strikerId: "p2",
          nonStrikerId: "p1",
          bowlerId: "b1",
          runsOffBat: 1,
        },
        playersById: players,
      })
    ).toThrow(/consecutive overs/i);

    // Over 2 by b2: 1 run (swaps strike), 4 runs, 1 bye (not charged to bowler, swaps strike)
    const b2Ball1 = buildValidatedBallEvent({
      match: baseMatch,
      innings: baseInnings,
      existingBalls: balls,
      input: { strikerId: "p2", nonStrikerId: "p1", bowlerId: "b2", runsOffBat: 1 },
      playersById: players,
    });
    balls.push({ id: "e-7", ...b2Ball1 });

    state = recomputeInningsState({
      match: baseMatch,
      innings: baseInnings,
      ballEvents: balls,
      playersById: players,
    });
    expect(state.nextStrikerId).toBe("p1");

    const b2Ball2 = buildValidatedBallEvent({
      match: baseMatch,
      innings: baseInnings,
      existingBalls: balls,
      input: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b2",
        extraType: "bye",
        extraRuns: 1,
      },
      playersById: players,
    });
    balls.push({ id: "e-8", ...b2Ball2 });

    state = recomputeInningsState({
      match: baseMatch,
      innings: baseInnings,
      ballEvents: balls,
      playersById: players,
    });
    expect(state.totalRuns).toBe(2);
    expect(state.extrasByes).toBe(1);
    const b2Stats = state.bowlingScorecards.find((b) => b.player_id === "b2")!;
    // Byes are NOT charged to bowler
    expect(b2Stats.runs_conceded).toBe(1);
    expect(state.nextStrikerId).toBe("p2");
  });

  it("handles Wide and No Ball MCC rules accurately (balls faced, runs, extras)", () => {
    const balls: BallEvent[] = [];

    // Wide + 1 extra run (2 wides total -> batters crossed 1 -> strike swaps!)
    const wideBall = buildValidatedBallEvent({
      match: baseMatch,
      innings: baseInnings,
      existingBalls: balls,
      input: {
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        extraType: "wide",
        extraRuns: 2,
      },
      playersById: players,
    });
    balls.push({ id: "w1", ...wideBall });

    let state = recomputeInningsState({
      match: baseMatch,
      innings: baseInnings,
      ballEvents: balls,
      playersById: players,
    });
    expect(state.legalBalls).toBe(0);
    expect(state.totalRuns).toBe(2);
    expect(state.extrasWides).toBe(2);
    expect(state.nextStrikerId).toBe("p2");
    // Wide does NOT count as ball faced
    expect(state.battingScorecards.find((b) => b.player_id === "p1")?.balls_faced).toBe(0);

    // No ball + 4 runs off the bat (p2 facing)
    const noBallFour = buildValidatedBallEvent({
      match: baseMatch,
      innings: baseInnings,
      existingBalls: balls,
      input: {
        strikerId: "p2",
        nonStrikerId: "p1",
        bowlerId: "b1",
        runsOffBat: 4,
        extraType: "no_ball",
        extraRuns: 1,
      },
      playersById: players,
    });
    balls.push({ id: "nb1", ...noBallFour });

    state = recomputeInningsState({
      match: baseMatch,
      innings: baseInnings,
      ballEvents: balls,
      playersById: players,
    });
    expect(state.legalBalls).toBe(0);
    expect(state.totalRuns).toBe(7); // 2 + (1 + 4)
    expect(state.extrasNoBalls).toBe(1);
    const p2Card = state.battingScorecards.find((b) => b.player_id === "p2")!;
    // No Ball DOES count as ball faced under MCC Laws
    expect(p2Card.balls_faced).toBe(1);
    expect(p2Card.runs).toBe(4);
    expect(p2Card.fours).toBe(1);
  });

  it("enforces complete MCC Law 36 LBW rules and requires umpire decision", () => {
    // Valid LBW
    const valid = evaluateLbwLaw({
      isNoBall: false,
      pitched: "in_line",
      hitBatFirst: false,
      impact: "in_line",
      playingShot: true,
      wicketsProjection: "hitting",
      umpireDecision: "out",
    });
    expect(valid.lawEvaluationPassed).toBe(true);

    // Impact outside off with NO shot offered -> valid LBW!
    const noShotOutsideOff = evaluateLbwLaw({
      isNoBall: false,
      pitched: "outside_off",
      hitBatFirst: false,
      impact: "outside_off",
      playingShot: false,
      wicketsProjection: "umpires_call",
      umpireDecision: "out",
    });
    expect(noShotOutsideOff.lawEvaluationPassed).toBe(true);

    // Pitched outside leg -> invalid LBW
    const pitchedOutsideLeg = evaluateLbwLaw({
      isNoBall: false,
      pitched: "outside_leg",
      hitBatFirst: false,
      impact: "in_line",
      playingShot: true,
      wicketsProjection: "hitting",
      umpireDecision: "out",
    });
    expect(pitchedOutsideLeg.lawEvaluationPassed).toBe(false);

    // Hit bat first -> invalid LBW
    const hitBat = evaluateLbwLaw({
      isNoBall: false,
      pitched: "in_line",
      hitBatFirst: true,
      impact: "in_line",
      playingShot: true,
      wicketsProjection: "hitting",
      umpireDecision: "out",
    });
    expect(hitBat.lawEvaluationPassed).toBe(false);

    // Submitting LBW without review throws
    expect(() =>
      buildValidatedBallEvent({
        match: baseMatch,
        innings: baseInnings,
        existingBalls: [],
        input: {
          strikerId: "p1",
          nonStrikerId: "p2",
          bowlerId: "b1",
          isWicket: true,
          dismissalType: "lbw",
        },
        playersById: players,
      })
    ).toThrow(/Umpire LBW decision review/i);

    // Submitting LBW off a No Ball throws
    expect(() =>
      buildValidatedBallEvent({
        match: baseMatch,
        innings: baseInnings,
        existingBalls: [],
        input: {
          strikerId: "p1",
          nonStrikerId: "p2",
          bowlerId: "b1",
          extraType: "no_ball",
          extraRuns: 1,
          isWicket: true,
          dismissalType: "lbw",
          lbwReview: valid,
        },
        playersById: players,
      })
    ).toThrow();
  });

  it("handles Run Out (non-striker), Retired Hurt vs Retired Out, and Undo", () => {
    const balls: BallEvent[] = [];

    // Run out on non-striker without crediting bowler
    const runOut = makeBall(1, {
      striker_id: "p1",
      non_striker_id: "p2",
      bowler_id: "b1",
      runs_off_bat: 1,
      is_wicket: true,
      dismissal_type: "run_out",
      dismissed_player_id: "p2",
      fielder_id: "b2",
    });
    balls.push(runOut);

    let state = recomputeInningsState({
      match: baseMatch,
      innings: baseInnings,
      ballEvents: balls,
      playersById: players,
    });
    expect(state.wickets).toBe(1);
    expect(state.bowlingScorecards[0].wickets).toBe(0); // Run out NOT credited to bowler
    expect(state.fallOfWickets).toHaveLength(1);
    expect(state.fallOfWickets[0].player_id).toBe("p2");

    // Retired hurt does NOT add a wicket
    const retiredHurt = makeBall(2, {
      striker_id: "p1",
      non_striker_id: "p3",
      bowler_id: "b1",
      is_wicket: true,
      dismissal_type: "retired_hurt",
      dismissed_player_id: "p1",
    });
    balls.push(retiredHurt);

    state = recomputeInningsState({
      match: baseMatch,
      innings: baseInnings,
      ballEvents: balls,
      playersById: players,
    });
    expect(state.wickets).toBe(1);
    expect(state.battingScorecards.find((b) => b.player_id === "p1")?.is_retired_hurt).toBe(true);

    // Undo retired hurt
    balls[1].is_undone = true;
    state = recomputeInningsState({
      match: baseMatch,
      innings: baseInnings,
      ballEvents: balls,
      playersById: players,
    });
    expect(state.battingScorecards.find((b) => b.player_id === "p1")?.is_retired_hurt).toBe(false);
  });

  it("evaluates match results accurately for runs, wickets, and ties", () => {
    const inn1: MatchInnings = { ...baseInnings, id: "i1", innings_number: 1, batting_team_id: "t1", bowling_team_id: "t2", total_runs: 120, wickets: 4 };
    const inn2WinWickets: MatchInnings = { ...baseInnings, id: "i2", innings_number: 2, batting_team_id: "t2", bowling_team_id: "t1", total_runs: 121, wickets: 3 };
    const res1 = evaluateMatchResult({
      match: baseMatch, // 8 players -> max 7 wickets
      innings: [inn1, inn2WinWickets],
      teamAName: "ECLAT Titans",
      teamBName: "ECLAT Falcons",
    });
    expect(res1.winnerTeamId).toBe("t2");
    expect(res1.winMarginType).toBe("wickets");
    expect(res1.winMarginValue).toBe(4); // 7 - 3 = 4 wickets

    const inn2LossRuns: MatchInnings = { ...inn2WinWickets, total_runs: 112, wickets: 7 };
    const res2 = evaluateMatchResult({
      match: baseMatch,
      innings: [inn1, inn2LossRuns],
      teamAName: "ECLAT Titans",
      teamBName: "ECLAT Falcons",
    });
    expect(res2.winnerTeamId).toBe("t1");
    expect(res2.winMarginType).toBe("runs");
    expect(res2.winMarginValue).toBe(8);

    const inn2Tie: MatchInnings = { ...inn2WinWickets, total_runs: 120, wickets: 7 };
    const res3 = evaluateMatchResult({
      match: baseMatch,
      innings: [inn1, inn2Tie],
      teamAName: "ECLAT Titans",
      teamBName: "ECLAT Falcons",
    });
    expect(res3.winnerTeamId).toBeNull();
    expect(res3.winMarginType).toBe("tie");
  });
});
