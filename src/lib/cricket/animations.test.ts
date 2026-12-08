import { describe, expect, it } from "vitest";
import { classifyBallAnimation } from "./animations";
import type { BallEvent, Player } from "@/types/cricket";

const players: Record<string, Player> = {
  bat1: {
    id: "bat1",
    team_id: "t1",
    full_name: "Arjun Verma",
    employee_id: "EC001",
    batting_style: "Right-hand bat",
    bowling_style: "Right-arm medium",
    playing_role: "Batter",
    jersey_number: 7,
    is_active: true,
  },
  bowl1: {
    id: "bowl1",
    team_id: "t2",
    full_name: "Rohan Sharma",
    employee_id: "EC101",
    batting_style: "Right-hand bat",
    bowling_style: "Right-arm fast",
    playing_role: "Bowler",
    jersey_number: 11,
    is_active: true,
  },
};

function baseBall(overrides: Partial<BallEvent>): BallEvent {
  return {
    id: "b-1",
    match_id: "m-1",
    innings_id: "i-1",
    sequence_number: 1,
    over_number: 0,
    ball_in_over: 1,
    is_legal_delivery: true,
    striker_id: "bat1",
    non_striker_id: "bat2",
    bowler_id: "bowl1",
    runs_off_bat: 0,
    extra_type: null,
    extra_runs: 0,
    secondary_extra_type: null,
    secondary_extra_runs: 0,
    total_runs: 0,
    is_boundary_four: false,
    is_boundary_six: false,
    is_wicket: false,
    dismissal_type: null,
    dismissed_player_id: null,
    fielder_id: null,
    lbw_review: null,
    commentary: "",
    client_submission_id: null,
    is_undone: false,
    ...overrides,
  };
}

describe("Broadcast Cricket Animation Classifier", () => {
  it("classifies FOUR, SIX, and WICKET with full broadcast metadata", () => {
    const four = classifyBallAnimation(
      baseBall({ runs_off_bat: 4, total_runs: 4, is_boundary_four: true }),
      players
    );
    expect(four.kind).toBe("four");
    expect(four.label).toBe("FOUR!");

    const six = classifyBallAnimation(
      baseBall({ runs_off_bat: 6, total_runs: 6, is_boundary_six: true }),
      players
    );
    expect(six.kind).toBe("six");
    expect(six.label).toBe("SIX!");

    const wicket = classifyBallAnimation(
      baseBall({
        is_wicket: true,
        dismissal_type: "caught",
        dismissed_player_id: "bat1",
      }),
      players
    );
    expect(wicket.kind).toBe("wicket");
    expect(wicket.label).toBe("WICKET!");
    expect(wicket.sublabel).toBe("OUT!");
    expect(wicket.dismissedName).toBe("Arjun Verma");
    expect(wicket.dismissalTypeLabel).toBe("Caught");
    expect(wicket.bowlerName).toBe("Rohan Sharma");
  });

  it("classifies 1, 2, 3, dot, wide, no_ball, bye, leg_bye, penalty", () => {
    expect(classifyBallAnimation(baseBall({ runs_off_bat: 1, total_runs: 1 }), players).kind).toBe("run1");
    expect(classifyBallAnimation(baseBall({ runs_off_bat: 2, total_runs: 2 }), players).kind).toBe("run2");
    expect(classifyBallAnimation(baseBall({ runs_off_bat: 3, total_runs: 3 }), players).kind).toBe("run3");
    expect(classifyBallAnimation(baseBall({ runs_off_bat: 0, total_runs: 0 }), players).kind).toBe("dot");
    expect(classifyBallAnimation(baseBall({ extra_type: "wide", extra_runs: 1, total_runs: 1 }), players).kind).toBe("wide");
    expect(classifyBallAnimation(baseBall({ extra_type: "no_ball", extra_runs: 1, total_runs: 1 }), players).kind).toBe("no_ball");
    expect(classifyBallAnimation(baseBall({ extra_type: "bye", extra_runs: 2, total_runs: 2 }), players).kind).toBe("bye");
    expect(classifyBallAnimation(baseBall({ extra_type: "leg_bye", extra_runs: 1, total_runs: 1 }), players).kind).toBe("leg_bye");
    expect(classifyBallAnimation(baseBall({ extra_type: "penalty", extra_runs: 5, total_runs: 5 }), players).kind).toBe("penalty");
  });
});
