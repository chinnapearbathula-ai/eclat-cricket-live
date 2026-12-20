import { describe, expect, it } from "vitest";
import {
  calculateFieldingPoints,
  calculateInningsBattingPoints,
  calculateInningsBowlingPoints,
  computeMatchAwards,
} from "./awards";
import type {
  BallEvent,
  Match,
  MatchInnings,
  Player,
  PlayingXIEntry,
  Team,
} from "@/types/cricket";

const teamsById: Record<string, Team> = {
  tA: {
    id: "tA",
    name: "ECLAT Strikers",
    short_name: "STR",
    department: null,
    primary_color: "#D4AF37",
    logo_url: null,
  },
  tB: {
    id: "tB",
    name: "ECLAT Royals",
    short_name: "ROY",
    department: null,
    primary_color: "#38BDF8",
    logo_url: null,
  },
};

const playersById: Record<string, Player> = {
  a1: {
    id: "a1",
    team_id: "tA",
    full_name: "Arjun Verma",
    employee_id: "EC01",
    batting_style: "RHB",
    bowling_style: "RAM",
    playing_role: "Batter",
    jersey_number: 7,
    photo_url: "https://example.com/arjun.jpg",
    is_active: true,
  },
  a2: {
    id: "a2",
    team_id: "tA",
    full_name: "Kiran Rao",
    employee_id: "EC02",
    batting_style: "LHB",
    bowling_style: "SLO",
    playing_role: "All-rounder",
    jersey_number: 18,
    photo_url: null,
    is_active: true,
  },
  a3: {
    id: "a3",
    team_id: "tA",
    full_name: "Vikram Nair",
    employee_id: "EC03",
    batting_style: "RHB",
    bowling_style: "RAF",
    playing_role: "Bowler",
    jersey_number: 99,
    photo_url: null,
    is_active: true,
  },
  b1: {
    id: "b1",
    team_id: "tB",
    full_name: "Rohan Sharma",
    employee_id: "EC11",
    batting_style: "RHB",
    bowling_style: "RAF",
    playing_role: "All-rounder",
    jersey_number: 10,
    photo_url: null,
    is_active: true,
  },
  b2: {
    id: "b2",
    team_id: "tB",
    full_name: "Siddharth Iyer",
    employee_id: "EC12",
    batting_style: "RHB",
    bowling_style: "RAL",
    playing_role: "Wicketkeeper",
    jersey_number: 1,
    photo_url: null,
    is_active: true,
  },
  b3: {
    id: "b3",
    team_id: "tB",
    full_name: "Manoj Kumar",
    employee_id: "EC13",
    batting_style: "RHB",
    bowling_style: "RAM",
    playing_role: "Bowler",
    jersey_number: 22,
    photo_url: null,
    is_active: true,
  },
};

const playingXI: PlayingXIEntry[] = Object.values(playersById).map((p, idx) => ({
  id: `xi-${p.id}`,
  match_id: "m1",
  team_id: p.team_id!,
  player_id: p.id,
  batting_order: idx + 1,
  is_captain: false,
  is_wicketkeeper: p.id === "b2",
  is_substitute: false,
  replaced_player_id: null,
}));

function makeMatch(overrides: Partial<Match> = {}): Match {
  return {
    id: "m1",
    tournament_id: null,
    match_name: "ECLAT T10 Final",
    team_a_id: "tA",
    team_b_id: "tB",
    match_date: "2026-12-20T10:00:00Z",
    venue: "ECLAT Ground",
    players_per_team: 11,
    innings_per_team: 1,
    overs_per_innings: 10,
    toss_winner_id: "tA",
    toss_decision: "bat",
    batting_first_team_id: "tA",
    bowling_first_team_id: "tB",
    status: "completed",
    current_innings_number: 2,
    winner_team_id: "tA",
    result_summary: "ECLAT Strikers won by 10 runs",
    win_margin_type: "runs",
    win_margin_value: 10,
    player_of_match_id: null,
    is_published: true,
    started_at: null,
    completed_at: null,
    team_a: teamsById.tA,
    team_b: teamsById.tB,
    ...overrides,
  };
}

function makeInnings(num: number, batId: string, bowlId: string): MatchInnings {
  return {
    id: `inn-${num}`,
    match_id: "m1",
    innings_number: num,
    batting_team_id: batId,
    bowling_team_id: bowlId,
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
    overs_limit: 10,
    target_runs: null,
    striker_id: null,
    non_striker_id: null,
    current_bowler_id: null,
    previous_bowler_id: null,
    status: "completed",
    is_follow_on: false,
    started_at: null,
    completed_at: null,
  };
}

let seqCounter = 1;
function makeBall(
  inningsId: string,
  over: number,
  ballInOver: number,
  strikerId: string,
  nonStrikerId: string,
  bowlerId: string,
  runs: number,
  opts: Partial<BallEvent> = {}
): BallEvent {
  return {
    id: `ball-${seqCounter}`,
    match_id: "m1",
    innings_id: inningsId,
    sequence_number: seqCounter++,
    over_number: over,
    ball_in_over: ballInOver,
    is_legal_delivery: true,
    striker_id: strikerId,
    non_striker_id: nonStrikerId,
    bowler_id: bowlerId,
    runs_off_bat: runs,
    extra_type: null,
    extra_runs: 0,
    secondary_extra_type: null,
    secondary_extra_runs: 0,
    total_runs: runs,
    is_boundary_four: runs === 4,
    is_boundary_six: runs === 6,
    is_wicket: false,
    dismissal_type: null,
    dismissed_player_id: null,
    fielder_id: null,
    lbw_review: null,
    commentary: "",
    client_submission_id: null,
    is_undone: false,
    ...opts,
  };
}

describe("T10 Automatic Player Awards System", () => {
  it("computes exact T10 batting, bowling, and fielding point rules", () => {
    // 32 runs: 32 + 2*1 (4s) + 1*2 (6s) + 8 (30-run bonus) = 44
    expect(calculateInningsBattingPoints({ runs: 32, fours: 2, sixes: 1 })).toBe(44);
    // 54 runs: 54 + 4*1 + 2*2 + 16 (half-century bonus, replaces 30-run bonus) = 78
    expect(calculateInningsBattingPoints({ runs: 54, fours: 4, sixes: 2 })).toBe(78);
    // 102 runs: century bonus is NA -> half-century (+16) applies
    expect(calculateInningsBattingPoints({ runs: 102, fours: 10, sixes: 4 })).toBe(136);

    // 2 wickets + 1 maiden: 2*20 + 8 (2W haul) + 10 (maiden) = 58
    expect(calculateInningsBowlingPoints({ wickets: 2, maidens: 1 })).toBe(58);
    // 4 wickets (4W/5W NA -> 3W haul +16 applies): 4*20 + 16 = 96
    expect(calculateInningsBowlingPoints({ wickets: 4, maidens: 0 })).toBe(96);

    // Catch +6, Stumping +8, Direct Run-out +8
    expect(calculateFieldingPoints({ catches: 2, stumpings: 1, runOuts: 1 })).toBe(28);
  });

  it("returns null when match is not completed", () => {
    const res = computeMatchAwards({
      match: makeMatch({ status: "live" }),
      innings: [makeInnings(1, "tA", "tB")],
      playingXI,
      ballEvents: [],
      playersById,
      teamsById,
    });
    expect(res).toBeNull();
  });

  it("Case A (2 innings): computes POTM, Best Batsman, Best Bowler and excludes run-outs from bowling", () => {
    seqCounter = 1;
    const inn1 = makeInnings(1, "tA", "tB");
    const inn2 = makeInnings(2, "tB", "tA");

    const balls: BallEvent[] = [
      // Inn 1: a1 scores 6+6+6+6+6+4 = 34 runs (1x4, 5x6) against b3
      makeBall("inn-1", 0, 1, "a1", "a2", "b3", 6),
      makeBall("inn-1", 0, 2, "a1", "a2", "b3", 6),
      makeBall("inn-1", 0, 3, "a1", "a2", "b3", 6),
      makeBall("inn-1", 0, 4, "a1", "a2", "b3", 6),
      makeBall("inn-1", 0, 5, "a1", "a2", "b3", 6),
      makeBall("inn-1", 0, 6, "a1", "a2", "b3", 4),
      // b1 bowls a maiden over AND takes 2 wickets (caught by b2, bowled) + 1 run-out by b2
      makeBall("inn-1", 1, 1, "a2", "a1", "b1", 0),
      makeBall("inn-1", 1, 2, "a2", "a1", "b1", 0),
      makeBall("inn-1", 1, 3, "a2", "a1", "b1", 0, {
        is_wicket: true,
        dismissal_type: "caught",
        dismissed_player_id: "a2",
        fielder_id: "b2",
      }),
      makeBall("inn-1", 1, 4, "a3", "a1", "b1", 0, {
        is_wicket: true,
        dismissal_type: "bowled",
        dismissed_player_id: "a3",
      }),
      makeBall("inn-1", 1, 5, "a1", "a3", "b1", 0, {
        is_wicket: true,
        dismissal_type: "run_out",
        dismissed_player_id: "a1",
        fielder_id: "b2",
      }),
      makeBall("inn-1", 1, 6, "a3", "a2", "b1", 0),
      // Inn 2: b1 scores 10 runs (1x4) vs a3
      makeBall("inn-2", 0, 1, "b1", "b2", "a3", 4),
      makeBall("inn-2", 0, 2, "b1", "b2", "a3", 6),
    ];

    const awards = computeMatchAwards({
      match: makeMatch({ innings_per_team: 1 }),
      innings: [inn1, inn2],
      playingXI,
      ballEvents: balls,
      playersById,
      teamsById,
    })!;

    expect(awards.matchFormat).toBe("two_innings");
    // a1 batting: 2 (XI) + 34 + 1 (4) + 10 (5x6s) + 8 (30-run bonus) = 55
    expect(awards.bestBatsman.winners[0].playerId).toBe("a1");
    expect(awards.bestBatsman.winners[0].battingPoints).toBe(55);
    expect(awards.bestBatsman.winners[0].runs).toBe(34);
    expect(awards.bestBatsman.winners[0].boundaries).toBe(1);
    expect(awards.bestBatsman.winners[0].sixes).toBe(5);

    // b1 bowling: 2 wickets (run_out excluded!) * 20 + 8 (2W haul) + 10 (1 maiden) = 58
    expect(awards.bestBowler.winners[0].playerId).toBe("b1");
    expect(awards.bestBowler.winners[0].bowlingPoints).toBe(58);
    expect(awards.bestBowler.winners[0].wickets).toBe(2);
    expect(awards.bestBowler.winners[0].maidens).toBe(1);

    // b1 total: batting (2 XI + 10 + 1 + 2 = 15) + bowling (58) + fielding (0) = 73 -> POTM!
    expect(awards.playerOfTheMatch.winners[0].playerId).toBe("b1");
    expect(awards.playerOfTheMatch.winners[0].totalPoints).toBe(73);
    // b2 fielding: 1 catch (+6) + 1 direct run-out (+8) = 14 (NOT added to Best Batsman)
    const b2Entry = awards.allPlayers.find((p) => p.playerId === "b2")!;
    expect(b2Entry.fieldingPoints).toBe(14);
    expect(b2Entry.battingPoints).toBe(2);
  });

  it("Case B (4 innings): aggregates across all 4 innings without duplicating Playing XI or resetting points", () => {
    seqCounter = 1;
    const inn1 = makeInnings(1, "tA", "tB");
    const inn2 = makeInnings(2, "tB", "tA");
    const inn3 = makeInnings(3, "tA", "tB");
    const inn4 = makeInnings(4, "tB", "tA");

    const balls: BallEvent[] = [
      // Inn 1: a1 scores 20 (1x4, 1x6)
      makeBall("inn-1", 0, 1, "a1", "a2", "b1", 4),
      makeBall("inn-1", 0, 2, "a1", "a2", "b1", 6),
      makeBall("inn-1", 0, 3, "a1", "a2", "b1", 10, { is_boundary_four: false, is_boundary_six: false }),
      // Inn 2: b1 scores 12; a3 takes 1 wicket
      makeBall("inn-2", 0, 1, "b1", "b2", "a3", 6),
      makeBall("inn-2", 0, 2, "b1", "b2", "a3", 6),
      makeBall("inn-2", 0, 3, "b1", "b2", "a3", 0, {
        is_wicket: true,
        dismissal_type: "bowled",
        dismissed_player_id: "b1",
      }),
      // Inn 3: a1 scores 15 more (1x6) -> total 35 runs across Inn 1 + Inn 3!
      makeBall("inn-3", 0, 1, "a1", "a2", "b1", 6),
      makeBall("inn-3", 0, 2, "a1", "a2", "b1", 9, { is_boundary_four: false, is_boundary_six: false }),
      // Inn 4: a3 takes 2 more wickets -> total 3 wickets across Inn 2 + Inn 4!
      makeBall("inn-4", 0, 1, "b1", "b2", "a3", 0, {
        is_wicket: true,
        dismissal_type: "lbw",
        dismissed_player_id: "b1",
      }),
      makeBall("inn-4", 0, 2, "b2", "b3", "a3", 0, {
        is_wicket: true,
        dismissal_type: "stumped",
        dismissed_player_id: "b2",
        fielder_id: "a2",
      }),
    ];

    const awards = computeMatchAwards({
      match: makeMatch({ innings_per_team: 2, current_innings_number: 4 }),
      innings: [inn1, inn2, inn3, inn4],
      playingXI,
      ballEvents: balls,
      playersById,
      teamsById,
    })!;

    expect(awards.matchFormat).toBe("four_innings");
    expect(awards.inningsCount).toBe(4);

    // a1: Playing XI (+2 once) + Inn1 (20 + 1 + 2 = 23) + Inn3 (15 + 2 = 17) = 42 batting points
    const a1 = awards.allPlayers.find((p) => p.playerId === "a1")!;
    expect(a1.runs).toBe(35);
    expect(a1.boundaries).toBe(1);
    expect(a1.sixes).toBe(2);
    expect(a1.battingPoints).toBe(42);

    // a3: Inn2 (1W = 20) + Inn4 (2W = 40 + 8 = 48) = 68 bowling points across both innings
    const a3 = awards.allPlayers.find((p) => p.playerId === "a3")!;
    expect(a3.wickets).toBe(3);
    expect(a3.bowlingPoints).toBe(68);
    expect(awards.bestBowler.winners[0].playerId).toBe("a3");
  });

  it("applies exact tie-breaking rules and returns joint winners when still tied", () => {
    seqCounter = 1;
    const inn1 = makeInnings(1, "tA", "tB");
    const inn2 = makeInnings(2, "tB", "tA");

    // Two batters score identical batting points (14 each: 2 XI + 10 runs + 2 six),
    // but a1 scored 10 runs (1x6 + 4x1) vs a2 scored 10 runs (1x6 + 4x1) -> truly tied -> joint winners!
    // Wait: test secondary tie-break first: same batting points, different runs!
    // a1: 12 runs (0x4, 0x6) = 2 + 12 = 14 batting pts
    // a2: 10 runs (0x4, 1x6) = 2 + 10 + 2 = 14 batting pts -> a1 wins Best Batsman via higher runs (12 > 10)!
    const ballsTieBreak: BallEvent[] = [
      makeBall("inn-1", 0, 1, "a1", "a2", "b1", 12, { is_boundary_four: false, is_boundary_six: false }),
      makeBall("inn-1", 0, 2, "a2", "a1", "b1", 6),
      makeBall("inn-1", 0, 3, "a2", "a1", "b1", 4, { is_boundary_four: false, is_boundary_six: false }),
    ];

    const resSecondary = computeMatchAwards({
      match: makeMatch(),
      innings: [inn1, inn2],
      playingXI,
      ballEvents: ballsTieBreak,
      playersById,
      teamsById,
    })!;
    expect(resSecondary.bestBatsman.isJoint).toBe(false);
    expect(resSecondary.bestBatsman.winners[0].playerId).toBe("a1");

    // Now test true joint winners (exact same points AND exact same runs)
    seqCounter = 1;
    const ballsJoint: BallEvent[] = [
      makeBall("inn-1", 0, 1, "a1", "a2", "b1", 6),
      makeBall("inn-1", 0, 2, "a2", "a1", "b1", 6),
    ];
    const resJoint = computeMatchAwards({
      match: makeMatch(),
      innings: [inn1, inn2],
      playingXI,
      ballEvents: ballsJoint,
      playersById,
      teamsById,
    })!;
    expect(resJoint.bestBatsman.isJoint).toBe(true);
    expect(resJoint.bestBatsman.winners.map((w) => w.playerId)).toEqual(["a1", "a2"]);
  });
});
