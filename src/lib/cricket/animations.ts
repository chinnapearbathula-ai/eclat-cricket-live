import type { BallEvent, DismissalType, Player } from "@/types/cricket";

export type BallAnimationKind =
  | "four"
  | "six"
  | "wicket"
  | "run1"
  | "run2"
  | "run3"
  | "dot"
  | "wide"
  | "no_ball"
  | "bye"
  | "leg_bye"
  | "penalty";

export interface BallAnimationEvent {
  id: string;
  kind: BallAnimationKind;
  label: string;
  sublabel: string;
  runs: number;
  dismissedName?: string;
  dismissalTypeLabel?: string;
  bowlerName?: string;
  durationMs: number;
}

const DISMISSAL_DISPLAY: Record<DismissalType, string> = {
  bowled: "Bowled",
  caught: "Caught",
  lbw: "LBW",
  run_out: "Run Out",
  stumped: "Stumped",
  hit_wicket: "Hit Wicket",
  retired_out: "Retired Out",
  retired_hurt: "Retired Hurt",
  obstructing_field: "Obstructing the Field",
  timed_out: "Timed Out",
  hit_twice: "Hit the Ball Twice",
  handled_ball: "Handled the Ball",
};

/**
 * Classifies a persisted BallEvent into a broadcast animation payload.
 */
export function classifyBallAnimation(
  ball: BallEvent,
  playersById: Record<string, Player>
): BallAnimationEvent {
  const bowlerName = playersById[ball.bowler_id]?.full_name;

  if (ball.is_wicket && ball.dismissal_type !== "retired_hurt") {
    const victimId = ball.dismissed_player_id || ball.striker_id;
    const dismissedName = playersById[victimId]?.full_name ?? "Batter";
    const dismissalTypeLabel = ball.dismissal_type
      ? DISMISSAL_DISPLAY[ball.dismissal_type] ?? "Out"
      : "Out";

    return {
      id: ball.id,
      kind: "wicket",
      label: "WICKET!",
      sublabel: "OUT!",
      runs: ball.total_runs,
      dismissedName,
      dismissalTypeLabel,
      bowlerName,
      durationMs: 3200,
    };
  }

  if (ball.is_boundary_six || ball.runs_off_bat === 6) {
    return {
      id: ball.id,
      kind: "six",
      label: "SIX!",
      sublabel:
        ball.extra_type === "no_ball"
          ? "NO BALL • MASSIVE MAXIMUM!"
          : "MAXIMUM INTO THE STANDS!",
      runs: ball.total_runs,
      bowlerName,
      durationMs: 3600,
    };
  }

  if (ball.is_boundary_four || ball.runs_off_bat === 4) {
    return {
      id: ball.id,
      kind: "four",
      label: "FOUR!",
      sublabel:
        ball.extra_type === "no_ball"
          ? "NO BALL • CRACKING BOUNDARY!"
          : "RACING TO THE BOUNDARY!",
      runs: ball.total_runs,
      bowlerName,
      durationMs: 2700,
    };
  }

  if (ball.extra_type === "wide") {
    return {
      id: ball.id,
      kind: "wide",
      label: "WD",
      sublabel: `${ball.extra_runs} WIDE${ball.extra_runs > 1 ? "S" : ""}`,
      runs: ball.total_runs,
      bowlerName,
      durationMs: 1350,
    };
  }

  if (ball.extra_type === "no_ball") {
    return {
      id: ball.id,
      kind: "no_ball",
      label: "NB",
      sublabel:
        ball.runs_off_bat > 0
          ? `NO BALL + ${ball.runs_off_bat} RUN${ball.runs_off_bat > 1 ? "S" : ""}`
          : "NO BALL • FREE HIT NEXT",
      runs: ball.total_runs,
      bowlerName,
      durationMs: 1500,
    };
  }

  if (ball.extra_type === "bye") {
    return {
      id: ball.id,
      kind: "bye",
      label: "B",
      sublabel: `${ball.extra_runs} BYE${ball.extra_runs > 1 ? "S" : ""}`,
      runs: ball.total_runs,
      bowlerName,
      durationMs: 1250,
    };
  }

  if (ball.extra_type === "leg_bye") {
    return {
      id: ball.id,
      kind: "leg_bye",
      label: "LB",
      sublabel: `${ball.extra_runs} LEG BYE${ball.extra_runs > 1 ? "S" : ""}`,
      runs: ball.total_runs,
      bowlerName,
      durationMs: 1250,
    };
  }

  if (ball.extra_type === "penalty") {
    return {
      id: ball.id,
      kind: "penalty",
      label: `+${ball.extra_runs}`,
      sublabel: "PENALTY RUNS",
      runs: ball.total_runs,
      bowlerName,
      durationMs: 1400,
    };
  }

  if (ball.runs_off_bat === 3) {
    return {
      id: ball.id,
      kind: "run3",
      label: "3",
      sublabel: "THREE RUNS",
      runs: 3,
      bowlerName,
      durationMs: 1300,
    };
  }

  if (ball.runs_off_bat === 2) {
    return {
      id: ball.id,
      kind: "run2",
      label: "2",
      sublabel: "DOUBLE RUNS",
      runs: 2,
      bowlerName,
      durationMs: 1250,
    };
  }

  if (ball.runs_off_bat === 1) {
    return {
      id: ball.id,
      kind: "run1",
      label: "1",
      sublabel: "SINGLE TAKEN",
      runs: 1,
      bowlerName,
      durationMs: 1150,
    };
  }

  return {
    id: ball.id,
    kind: "dot",
    label: "0",
    sublabel: "DOT BALL",
    runs: 0,
    bowlerName,
    durationMs: 1000,
  };
}
