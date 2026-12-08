import { describe, expect, it } from "vitest";
import {
  buildValidatedBallEvent,
  evaluateMatchResult,
  recomputeInningsState,
} from "./engine";
import { computeMatchSituation } from "./match-situation";
import type { BallEvent, Match, MatchInnings, Player, Team } from "@/types/cricket";

const teamsById: Record<string, Team> = {
  tA: { id: "tA", name: "Team A", short_name: "TA", department: null, primary_color: "#D4AF37", logo_url: null },
  tB: { id: "tB", name: "Team B", short_name: "TB", department: null, primary_color: "#38BDF8", logo_url: null },
};

const playersById: Record<string, Player> = {
  a1: { id: "a1", team_id: "tA", full_name: "A1", employee_id: "A1", batting_style: "RHB", bowling_style: "RAM", playing_role: "Batter", jersey_number: 1, is_active: true },
  a2: { id: "a2", team_id: "tA", full_name: "A2", employee_id: "A2", batting_style: "RHB", bowling_style: "RAM", playing_role: "Batter", jersey_number: 2, is_active: true },
  b1: { id: "b1", team_id: "tB", full_name: "B1", employee_id: "B1", batting_style: "RHB", bowling_style: "RAM", playing_role: "Bowler", jersey_number: 3, is_active: true },
  b2: { id: "b2", team_id: "tB", full_name: "B2", employee_id: "B2", batting_style: "RHB", bowling_style: "RAM", playing_role: "Bowler", jersey_number: 4, is_active: true },
};

function makeMatch(overrides: Partial<Match> = {}): Match {
  return {
    id: "m-test",
    tournament_id: null,
    match_name: "ECLAT Test Match",
    team_a_id: "tA",
    team_b_id: "tB",
    match_date: "2026-12-08T10:00:00Z",
    venue: "ECLAT Ground",
    players_per_team: 11,
    team_a_players_count: 11,
    team_b_players_count: 11,
    innings_per_team: 1,
    overs_per_innings: 13,
    innings_overs: { "1": 13, "2": 12 },
    toss_winner_id: "tA",
    toss_decision: "bat",
    batting_first_team_id: "tA",
    bowling_first_team_id: "tB",
    status: "live",
    current_innings_number: 2,
    winner_team_id: null,
    result_summary: null,
    win_margin_type: null,
    win_margin_value: null,
    player_of_match_id: null,
    is_published: true,
    started_at: "2026-12-08T10:00:00Z",
    completed_at: null,
    team_a: teamsById.tA,
    team_b: teamsById.tB,
    ...overrides,
  };
}

function makeInnings(
  num: number,
  batId: string,
  bowlId: string,
  runs: number,
  wickets: number,
  oversLimit: number,
  status: MatchInnings["status"] = "completed",
  legalBalls = oversLimit * 6
): MatchInnings {
  return {
    id: `inn-${num}`,
    match_id: "m-test",
    innings_number: num,
    batting_team_id: batId,
    bowling_team_id: bowlId,
    total_runs: runs,
    wickets,
    legal_balls: legalBalls,
    overs_display: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
    extras_total: 0,
    extras_wides: 0,
    extras_no_balls: 0,
    extras_byes: 0,
    extras_leg_byes: 0,
    extras_penalty: 0,
    overs_limit: oversLimit,
    target_runs: null,
    striker_id: null,
    non_striker_id: null,
    current_bowler_id: null,
    previous_bowler_id: null,
    status,
    is_follow_on: false,
    started_at: null,
    completed_at: null,
  };
}

describe("Innings Overs & Lead/Trail Situation Calculations", () => {
  it("Case 1: Team A 101/3, Team B 150/3 -> Team B leads by 49 runs & Team A trails by 49 runs", () => {
    const match = makeMatch({ innings_per_team: 1, current_innings_number: 2 });
    const inn1 = makeInnings(1, "tA", "tB", 101, 3, 13, "completed");
    const inn2 = makeInnings(2, "tB", "tA", 150, 3, 12, "live", 60);

    const sit = computeMatchSituation({
      match,
      innings: [inn1, inn2],
      teamsById,
    });

    expect(sit.leadText).toBe("Team B leads by 49 runs");
    expect(sit.trailText).toBe("Team A trails by 49 runs");
    expect(sit.headline).toBe("Team B leads by 49 runs");
  });

  it("Case 2: Team A 101/3, Team B 150/3, Team A 80/2 -> Team A leads by 31 runs, Team B needs 32 runs to win", () => {
    const match = makeMatch({
      innings_per_team: 2,
      current_innings_number: 3,
      innings_overs: { "1": 13, "2": 12, "3": 10, "4": 8 },
    });
    const inn1 = makeInnings(1, "tA", "tB", 101, 3, 13, "completed");
    const inn2 = makeInnings(2, "tB", "tA", 150, 3, 12, "completed");
    const inn3 = makeInnings(3, "tA", "tB", 80, 2, 10, "completed");

    const sit = computeMatchSituation({
      match,
      innings: [inn1, inn2, inn3],
      teamsById,
    });

    expect(sit.teamATotalRuns).toBe(181);
    expect(sit.teamBTotalRuns).toBe(150);
    expect(sit.leadText).toBe("Team A leads by 31 runs");
    expect(sit.trailText).toBe("Team B trails by 31 runs");
    expect(sit.targetRuns).toBe(32);
    expect(sit.runsRequired).toBe(32);
    expect(sit.inningsSchedule).toHaveLength(4);
    expect(sit.inningsSchedule[3].statusLabel).toBe("Yet to bat");
    expect(sit.inningsSchedule[3].oversLimit).toBe(8);

    // Now simulate 4th innings partial chase (20 runs scored -> needs 12 more)
    const inn4 = makeInnings(4, "tB", "tA", 20, 1, 8, "live", 18);
    const sit4 = computeMatchSituation({
      match: { ...match, current_innings_number: 4 },
      innings: [inn1, inn2, inn3, inn4],
      teamsById,
    });
    expect(sit4.targetRuns).toBe(32);
    expect(sit4.runsRequired).toBe(12);
    expect(sit4.headline).toBe("Team B needs 12 runs to win");
  });

  it("Case 3 & 4: Enforces independent over limits across 1st (13), 2nd (12), 3rd (10), and 4th (8) innings", () => {
    const match = makeMatch({
      innings_per_team: 2,
      overs_per_innings: 20,
      innings_overs: { "1": 13, "2": 12, "3": 10, "4": 8 },
    });

    const limits = [
      { num: 1, limit: 13, bat: "tA", bowl: "tB" },
      { num: 2, limit: 12, bat: "tB", bowl: "tA" },
      { num: 3, limit: 10, bat: "tA", bowl: "tB" },
      { num: 4, limit: 8, bat: "tB", bowl: "tA" },
    ];

    for (const cfg of limits) {
      const inn = makeInnings(cfg.num, cfg.bat, cfg.bowl, 0, 0, cfg.limit, "live", 0);
      const balls: BallEvent[] = [];
      const totalBalls = cfg.limit * 6;
      for (let i = 1; i <= totalBalls; i++) {
        balls.push({
          id: `b-${cfg.num}-${i}`,
          match_id: match.id,
          innings_id: inn.id,
          sequence_number: i,
          over_number: Math.floor((i - 1) / 6),
          ball_in_over: ((i - 1) % 6) + 1,
          is_legal_delivery: true,
          striker_id: cfg.bat === "tA" ? "a1" : "b1",
          non_striker_id: cfg.bat === "tA" ? "a2" : "b2",
          bowler_id: cfg.bat === "tA" ? "b1" : "a1",
          runs_off_bat: 1,
          extra_type: null,
          extra_runs: 0,
          secondary_extra_type: null,
          secondary_extra_runs: 0,
          total_runs: 1,
          is_boundary_four: false,
          is_boundary_six: false,
          is_wicket: false,
          dismissal_type: null,
          dismissed_player_id: null,
          fielder_id: null,
          lbw_review: null,
          commentary: "1 run",
          client_submission_id: null,
          is_undone: false,
        });
      }

      const state = recomputeInningsState({
        match,
        innings: inn,
        ballEvents: balls,
        playersById,
      });

      expect(state.oversLimit).toBe(cfg.limit);
      expect(state.oversDisplay).toBe(`${cfg.limit}.0`);
      expect(state.isInningsComplete).toBe(true);
      expect(state.inningsEndReason).toBe("overs_completed");

      // Next ball beyond this innings' configured limit must throw
      expect(() =>
        buildValidatedBallEvent({
          match,
          innings: inn,
          existingBalls: balls,
          input: {
            strikerId: cfg.bat === "tA" ? "a1" : "b1",
            nonStrikerId: cfg.bat === "tA" ? "a2" : "b2",
            bowlerId: cfg.bat === "tA" ? "b2" : "a2",
            runsOffBat: 1,
          },
          playersById,
        })
      ).toThrow(/Maximum .* overs/i);
    }
  });

  it("Evaluates 4-innings match result accurately with per-team player counts", () => {
    const match = makeMatch({
      innings_per_team: 2,
      team_a_players_count: 8,
      team_b_players_count: 9,
    });
    const inn1 = makeInnings(1, "tA", "tB", 101, 3, 13, "completed");
    const inn2 = makeInnings(2, "tB", "tA", 150, 3, 12, "completed");
    const inn3 = makeInnings(3, "tA", "tB", 80, 2, 10, "completed");
    const inn4 = makeInnings(4, "tB", "tA", 32, 2, 8, "completed", 24);

    const result = evaluateMatchResult({
      match,
      innings: [inn1, inn2, inn3, inn4],
      teamAName: "Team A",
      teamBName: "Team B",
    });

    // Team B has 9 players -> max 8 wickets -> 2 lost -> won by 6 wickets
    expect(result.winnerTeamId).toBe("tB");
    expect(result.winMarginType).toBe("wickets");
    expect(result.winMarginValue).toBe(6);
    expect(result.resultSummary).toBe("Team B won by 6 wickets");
  });
});
