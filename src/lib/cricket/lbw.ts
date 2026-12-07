import type { LbwImpact, LbwPitching, LbwReview, LbwWickets } from "@/types/cricket";

export interface LbwEvaluationInput {
  isNoBall: boolean;
  pitched: LbwPitching;
  hitBatFirst: boolean;
  impact: LbwImpact;
  playingShot: boolean;
  wicketsProjection: LbwWickets;
  umpireDecision: "out" | "not_out";
}

/**
 * Evaluates MCC Law 36 (Leg Before Wicket) conditions.
 * Note: LBW must always be confirmed as an umpire's decision and never
 * automatically awarded solely on pad contact.
 */
export function evaluateLbwLaw(input: LbwEvaluationInput): LbwReview {
  const reasons: string[] = [];

  if (input.isNoBall) {
    reasons.push("No Ball delivery: batter cannot be out LBW (MCC Law 36.1).");
  }
  if (input.hitBatFirst) {
    reasons.push("Ball hit the bat (or glove holding the bat) before pad (MCC Law 36.1.3).");
  }
  if (input.pitched === "outside_leg") {
    reasons.push("Ball pitched outside the line of leg stump (MCC Law 36.1.2).");
  }
  if (input.impact === "outside_leg") {
    reasons.push("Impact occurred outside the line of leg stump.");
  }
  if (input.impact === "outside_off" && input.playingShot) {
    reasons.push(
      "Impact was outside the line of off stump while offering a genuine shot (MCC Law 36.1.4)."
    );
  }
  if (input.wicketsProjection === "missing") {
    reasons.push("Ball projection misses the stumps (MCC Law 36.1.5).");
  }

  const lawEvaluationPassed = reasons.length === 0;
  const evaluationReason = lawEvaluationPassed
    ? input.impact === "outside_off" && !input.playingShot
      ? "All MCC Law 36 conditions met (impact outside off with no shot offered)."
      : "All MCC Law 36 conditions satisfied; eligible for umpire's OUT decision."
    : reasons.join(" ");

  return {
    ...input,
    lawEvaluationPassed,
    evaluationReason,
  };
}
