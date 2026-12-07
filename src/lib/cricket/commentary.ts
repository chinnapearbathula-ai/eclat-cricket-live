import type { DismissalType, ExtraType, SecondaryExtraType } from "@/types/cricket";

const DISMISSAL_LABELS: Record<DismissalType, string> = {
  bowled: "bowled",
  caught: "caught",
  lbw: "LBW",
  run_out: "run out",
  stumped: "stumped",
  hit_wicket: "hit wicket",
  retired_out: "retired out",
  retired_hurt: "retired hurt",
  obstructing_field: "obstructing the field",
  timed_out: "timed out",
  hit_twice: "hit the ball twice",
  handled_ball: "handled the ball",
};

export function formatDismissalText(params: {
  dismissalType: DismissalType;
  bowlerName?: string;
  fielderName?: string;
  bowlerId?: string;
  fielderId?: string;
}): string {
  const { dismissalType, bowlerName = "Bowler", fielderName = "Fielder", bowlerId, fielderId } = params;

  switch (dismissalType) {
    case "bowled":
      return `b ${bowlerName}`;
    case "caught":
      if (fielderId && bowlerId && fielderId === bowlerId) {
        return `c & b ${bowlerName}`;
      }
      return `c ${fielderName} b ${bowlerName}`;
    case "lbw":
      return `lbw b ${bowlerName}`;
    case "stumped":
      return `st ${fielderName} b ${bowlerName}`;
    case "hit_wicket":
      return `hit wicket b ${bowlerName}`;
    case "run_out":
      return fielderName ? `run out (${fielderName})` : "run out";
    case "retired_out":
      return "retired out";
    case "retired_hurt":
      return "retired hurt";
    case "obstructing_field":
      return "obstructing the field";
    case "timed_out":
      return "timed out";
    case "hit_twice":
      return "hit the ball twice";
    case "handled_ball":
      return "handled the ball";
    default:
      return DISMISSAL_LABELS[dismissalType] ?? "out";
  }
}

export function generateBallCommentary(params: {
  overDisplay: string;
  bowlerName: string;
  strikerName: string;
  dismissedName?: string;
  fielderName?: string;
  runsOffBat: number;
  extraType: ExtraType | null;
  extraRuns: number;
  secondaryExtraType: SecondaryExtraType | null;
  secondaryExtraRuns: number;
  isWicket: boolean;
  dismissalType: DismissalType | null;
}): string {
  const {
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
  } = params;

  if (isWicket && dismissalType) {
    const victim = dismissedName || strikerName;
    if (dismissalType === "retired_hurt") {
      return `${victim} retires hurt and leaves the field.`;
    }
    const dismissalStr = formatDismissalText({
      dismissalType,
      bowlerName,
      fielderName,
    });
    return `WICKET! ${bowlerName} to ${strikerName}, ${victim} is OUT (${dismissalStr})!`;
  }

  if (extraType === "wide") {
    const additional = Math.max(0, extraRuns - 1);
    return additional > 0
      ? `${bowlerName} to ${strikerName}, WIDE ball plus ${additional} extra run${additional > 1 ? "s" : ""} (${extraRuns} wides).`
      : `${bowlerName} to ${strikerName}, WIDE down the channel, 1 run added.`;
  }

  if (extraType === "no_ball") {
    if (runsOffBat === 4) {
      return `${bowlerName} to ${strikerName}, NO BALL and smashed for FOUR!`;
    }
    if (runsOffBat === 6) {
      return `${bowlerName} to ${strikerName}, NO BALL and launched for SIX!`;
    }
    if (runsOffBat > 0) {
      return `${bowlerName} to ${strikerName}, NO BALL! ${runsOffBat} run${runsOffBat > 1 ? "s" : ""} off the bat.`;
    }
    if (secondaryExtraType && secondaryExtraRuns > 0) {
      const label = secondaryExtraType === "bye" ? "byes" : "leg byes";
      return `${bowlerName} to ${strikerName}, NO BALL plus ${secondaryExtraRuns} ${label}.`;
    }
    return `${bowlerName} to ${strikerName}, NO BALL, 1 penalty run.`;
  }

  if (extraType === "bye") {
    return `${bowlerName} to ${strikerName}, ${extraRuns} bye${extraRuns > 1 ? "s" : ""}.`;
  }

  if (extraType === "leg_bye") {
    return `${bowlerName} to ${strikerName}, ${extraRuns} leg bye${extraRuns > 1 ? "s" : ""}.`;
  }

  if (extraType === "penalty") {
    return `Penalty runs awarded to the batting side: ${extraRuns} run${extraRuns > 1 ? "s" : ""}.`;
  }

  if (runsOffBat === 6) {
    return `${bowlerName} to ${strikerName}, SIX! Clean strike sailed over the boundary.`;
  }
  if (runsOffBat === 4) {
    return `${bowlerName} to ${strikerName}, FOUR! Crisp boundary through the gap.`;
  }
  if (runsOffBat === 0) {
    return `${bowlerName} to ${strikerName}, no run, solid defense.`;
  }
  return `${bowlerName} to ${strikerName}, ${runsOffBat} run${runsOffBat > 1 ? "s" : ""}.`;
}
