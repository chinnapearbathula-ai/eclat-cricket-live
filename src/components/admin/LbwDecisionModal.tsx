"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Gavel, X } from "lucide-react";
import { evaluateLbwLaw } from "@/lib/cricket/lbw";
import type {
  LbwImpact,
  LbwPitching,
  LbwReview,
  LbwWickets,
} from "@/types/cricket";

interface LbwDecisionModalProps {
  isNoBall: boolean;
  strikerName: string;
  onClose: () => void;
  onConfirmOut: (review: LbwReview) => void;
}

export function LbwDecisionModal({
  isNoBall,
  strikerName,
  onClose,
  onConfirmOut,
}: LbwDecisionModalProps) {
  const [pitched, setPitched] = useState<LbwPitching>("in_line");
  const [hitBatFirst, setHitBatFirst] = useState(false);
  const [impact, setImpact] = useState<LbwImpact>("in_line");
  const [playingShot, setPlayingShot] = useState(true);
  const [wicketsProjection, setWicketsProjection] =
    useState<LbwWickets>("hitting");
  const [umpireDecision, setUmpireDecision] = useState<"out" | "not_out">(
    "not_out"
  );

  const evaluation = useMemo(
    () =>
      evaluateLbwLaw({
        isNoBall,
        pitched,
        hitBatFirst,
        impact,
        playingShot,
        wicketsProjection,
        umpireDecision,
      }),
    [
      isNoBall,
      pitched,
      hitBatFirst,
      impact,
      playingShot,
      wicketsProjection,
      umpireDecision,
    ]
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-[#D4AF37]/40 bg-[#0B1221] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1C2B4A] pb-3">
          <div className="flex items-center gap-2">
            <Gavel className="h-5 w-5 text-[#D4AF37]" />
            <h2 className="text-base font-bold text-white">
              MCC Law 36 — LBW Umpire Review ({strikerName})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-[#131E36] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          <div className="rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-3">
            <span className="font-semibold text-slate-300">
              1. Delivery Legality:{" "}
            </span>
            <span className={isNoBall ? "font-bold text-rose-400" : "text-emerald-300"}>
              {isNoBall ? "NO BALL (LBW Prohibited)" : "Fair / Legal Delivery"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                2. Where Ball Pitched
              </label>
              <select
                value={pitched}
                onChange={(e) => setPitched(e.target.value as LbwPitching)}
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-white"
              >
                <option value="in_line">In line of stumps</option>
                <option value="outside_off">Outside off stump</option>
                <option value="outside_leg">Outside leg stump</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                3. Hit Bat First?
              </label>
              <select
                value={hitBatFirst ? "yes" : "no"}
                onChange={(e) => setHitBatFirst(e.target.value === "yes")}
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-white"
              >
                <option value="no">No — Pad First</option>
                <option value="yes">Yes — Inside Edge / Bat First</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                4. Impact Position
              </label>
              <select
                value={impact}
                onChange={(e) => setImpact(e.target.value as LbwImpact)}
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-white"
              >
                <option value="in_line">In line of stumps</option>
                <option value="outside_off">Outside off stump</option>
                <option value="outside_leg">Outside leg stump</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                5. Genuine Shot Offered?
              </label>
              <select
                value={playingShot ? "yes" : "no"}
                onChange={(e) => setPlayingShot(e.target.value === "yes")}
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-white"
              >
                <option value="yes">Yes — Playing a shot</option>
                <option value="no">No — No shot offered</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-300">
              6. Wickets Projection
            </label>
            <select
              value={wicketsProjection}
              onChange={(e) =>
                setWicketsProjection(e.target.value as LbwWickets)
              }
              className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-white"
            >
              <option value="hitting">Hitting stumps</option>
              <option value="umpires_call">Umpire&apos;s Call (Clipping)</option>
              <option value="missing">Missing stumps</option>
            </select>
          </div>

          <div
            className={`flex items-start gap-2 rounded-xl border p-3 ${
              evaluation.lawEvaluationPassed
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                : "border-rose-500/40 bg-rose-500/10 text-rose-200"
            }`}
          >
            {evaluation.lawEvaluationPassed ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{evaluation.evaluationReason}</span>
          </div>

          <div className="rounded-xl border border-[#D4AF37]/30 bg-[#080E1C] p-3">
            <label className="mb-2 block font-bold text-[#F6DC82]">
              7. Umpire&apos;s Official Decision (Required)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setUmpireDecision("not_out")}
                className={`rounded-xl border py-2 font-bold ${
                  umpireDecision === "not_out"
                    ? "border-sky-400 bg-sky-500/20 text-sky-200"
                    : "border-[#1C2B4A] bg-[#050811] text-slate-400"
                }`}
              >
                NOT OUT
              </button>
              <button
                type="button"
                disabled={!evaluation.lawEvaluationPassed}
                onClick={() => setUmpireDecision("out")}
                className={`rounded-xl border py-2 font-bold disabled:opacity-40 ${
                  umpireDecision === "out"
                    ? "border-rose-500 bg-rose-500/25 text-rose-200"
                    : "border-[#1C2B4A] bg-[#050811] text-slate-300"
                }`}
              >
                OUT (LBW)
              </button>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#1C2B4A] px-4 py-2 text-xs font-semibold text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!evaluation.lawEvaluationPassed || umpireDecision !== "out"}
            onClick={() => onConfirmOut(evaluation)}
            className="rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#050811] disabled:opacity-40"
          >
            Confirm LBW Out
          </button>
        </div>
      </div>
    </div>
  );
}
