"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bot,
  Check,
  ClipboardList,
  Flag,
  Pause,
  Play,
  Power,
  RotateCcw,
  Users,
} from "lucide-react";
import type {
  DismissalType,
  ExtraType,
  FullMatchBundle,
  LbwReview,
  Player,
  TeluguCommentaryEntry,
  TeluguCommentarySettings,
} from "@/types/cricket";
import { isMatchCommentaryEnabled } from "@/lib/ai/telugu-commentary";
import {
  getTeamPlayersCount,
  recomputeInningsState,
} from "@/lib/cricket/engine";
import { computeMatchSituation } from "@/lib/cricket/match-situation";
import { computeMatchAwards } from "@/lib/cricket/awards";
import { MatchAwardsSection } from "@/components/cricket/MatchAwardsSection";
import { LbwDecisionModal } from "./LbwDecisionModal";

interface LiveScorerClientProps {
  initialBundle: FullMatchBundle;
  allTeamAPlayers: Player[];
  allTeamBPlayers: Player[];
}

const DISMISSAL_OPTIONS: { value: DismissalType; label: string }[] = [
  { value: "bowled", label: "Bowled" },
  { value: "caught", label: "Caught" },
  { value: "lbw", label: "LBW (Umpire Review)" },
  { value: "run_out", label: "Run Out" },
  { value: "stumped", label: "Stumped" },
  { value: "hit_wicket", label: "Hit Wicket" },
  { value: "retired_out", label: "Retired Out" },
  { value: "retired_hurt", label: "Retired Hurt" },
  { value: "obstructing_field", label: "Obstructing Field" },
  { value: "timed_out", label: "Timed Out" },
  { value: "hit_twice", label: "Hit Ball Twice" },
  { value: "handled_ball", label: "Handled Ball" },
];

export function LiveScorerClient({
  initialBundle,
  allTeamAPlayers,
  allTeamBPlayers,
}: LiveScorerClientProps) {
  const router = useRouter();
  const [bundle, setBundle] = useState<FullMatchBundle>(initialBundle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { match, innings, playingXI, ballEvents, playersById, teamsById } = bundle;

  const activeInnings =
    innings.find((i) => i.innings_number === match.current_innings_number) ??
    innings[innings.length - 1] ??
    null;

  const activeBalls = activeInnings
    ? ballEvents.filter((b) => b.innings_id === activeInnings.id)
    : [];

  const computed = activeInnings
    ? recomputeInningsState({
        match,
        innings: activeInnings,
        ballEvents: activeBalls,
        playersById,
      })
    : null;

  // Toss & Setup State
  const [tossWinnerId, setTossWinnerId] = useState(
    match.toss_winner_id ?? match.team_a_id
  );
  const [tossDecision, setTossDecision] = useState<"bat" | "bowl">(
    match.toss_decision ?? "bat"
  );

  // Squad Selection State
  const [selectedTeamId, setSelectedTeamId] = useState(match.team_a_id);
  const currentTeamSquad = playingXI.filter((x) => x.team_id === selectedTeamId);
  const [xiIds, setXiIds] = useState<string[]>(
    currentTeamSquad.filter((x) => !x.is_substitute).map((x) => x.player_id)
  );
  const [subIds, setSubIds] = useState<string[]>(
    currentTeamSquad.filter((x) => x.is_substitute).map((x) => x.player_id)
  );
  const [captainId, setCaptainId] = useState<string>(
    currentTeamSquad.find((x) => x.is_captain)?.player_id ?? ""
  );
  const [wkId, setWkId] = useState<string>(
    currentTeamSquad.find((x) => x.is_wicketkeeper)?.player_id ?? ""
  );

  // Scoring State
  const [strikerId, setStrikerId] = useState<string>(
    computed?.nextStrikerId ?? activeInnings?.striker_id ?? ""
  );
  const [nonStrikerId, setNonStrikerId] = useState<string>(
    computed?.nextNonStrikerId ?? activeInnings?.non_striker_id ?? ""
  );
  const [bowlerId, setBowlerId] = useState<string>(
    computed?.currentBowlerId ?? activeInnings?.current_bowler_id ?? ""
  );
  const [extraType, setExtraType] = useState<ExtraType | "">("");
  const [extraRuns, setExtraRuns] = useState<number>(1);
  const [wicketMode, setWicketMode] = useState(false);
  const [dismissalType, setDismissalType] = useState<DismissalType>("bowled");
  const [dismissedPlayerId, setDismissedPlayerId] = useState<string>("");
  const [fielderId, setFielderId] = useState<string>("");
  const [showLbwModal, setShowLbwModal] = useState(false);
  const [pendingLbwBatRuns, setPendingLbwBatRuns] = useState(0);
  const [customCommentary, setCustomCommentary] = useState<string>("");
  const [editingBallId, setEditingBallId] = useState<string | null>(null);
  const [editBatRuns, setEditBatRuns] = useState<number>(0);
  const [editExtraRuns, setEditExtraRuns] = useState<number>(0);
  const [editIsWicket, setEditIsWicket] = useState<boolean>(false);
  const [editDismissalType, setEditDismissalType] =
    useState<DismissalType | "">("");
  const [editFielderId, setEditFielderId] = useState<string>("");
  const [editCommentary, setEditCommentary] = useState<string>("");
  const [teluguSettings, setTeluguSettings] =
    useState<TeluguCommentarySettings | null>(null);
  const [latestTeluguLine, setLatestTeluguLine] =
    useState<TeluguCommentaryEntry | null>(null);
  const [teluguBusy, setTeluguBusy] = useState(false);

  const loadTeluguStatus = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/admin/telugu-commentary?matchId=${match.id}&t=${Date.now()}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const json = (await res.json()) as {
        settings?: TeluguCommentarySettings;
        history?: TeluguCommentaryEntry[];
      };
      if (json.settings) setTeluguSettings(json.settings);
      setLatestTeluguLine((json.history ?? [])[0] ?? null);
    } catch {
      // Non-fatal
    }
  }, [match.id]);

  useEffect(() => {
    void loadTeluguStatus();
  }, [loadTeluguStatus]);

  const teluguCommentaryRunning = isMatchCommentaryEnabled(
    teluguSettings,
    match.id
  );

  async function handleToggleTeluguMatchCommentary() {
    if (!teluguSettings) return;
    setTeluguBusy(true);
    setError(null);
    try {
      const nextEnable = !teluguCommentaryRunning;
      const nextDisabled = new Set(teluguSettings.disabled_match_ids ?? []);
      const nextSelected = new Set(teluguSettings.selected_match_ids ?? []);

      if (teluguSettings.match_filter_mode === "selected") {
        if (nextEnable) nextSelected.add(match.id);
        else nextSelected.delete(match.id);
      } else {
        if (nextEnable) nextDisabled.delete(match.id);
        else nextDisabled.add(match.id);
      }

      const res = await fetch("/api/admin/telugu-commentary", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(nextEnable && !teluguSettings.is_enabled
            ? { is_enabled: true }
            : {}),
          disabled_match_ids: Array.from(nextDisabled),
          selected_match_ids: Array.from(nextSelected),
          notifyMatchId: match.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to toggle commentary");
      setTeluguSettings(json.settings);
      setNotice(
        nextEnable
          ? "AI Telugu Commentary is now RUNNING for this match."
          : "AI Telugu Commentary is now STOPPED (not running) for this match."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to toggle commentary"
      );
    } finally {
      setTeluguBusy(false);
    }
  }

  async function refreshBundle() {
    const res = await fetch(`/api/public/matches/${match.id}?t=${Date.now()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as { bundle: FullMatchBundle };
      setBundle(json.bundle);
      const nextInn =
        json.bundle.innings.find(
          (i) => i.innings_number === json.bundle.match.current_innings_number
        ) ?? json.bundle.innings[json.bundle.innings.length - 1];
      if (nextInn) {
        const nextComp = recomputeInningsState({
          match: json.bundle.match,
          innings: nextInn,
          ballEvents: json.bundle.ballEvents.filter(
            (b) => b.innings_id === nextInn.id
          ),
          playersById: json.bundle.playersById,
        });
        setStrikerId(nextComp.nextStrikerId ?? nextInn.striker_id ?? "");
        setNonStrikerId(
          nextComp.nextNonStrikerId ?? nextInn.non_striker_id ?? ""
        );
        setBowlerId(nextComp.currentBowlerId ?? nextInn.current_bowler_id ?? "");
      }
    }
    router.refresh();
  }

  async function sendControl(payload: Record<string, unknown>, msg: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/matches/${match.id}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Control action failed");
      setNotice(msg);
      await refreshBundle();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  function loadTeamSquad(tid: string) {
    setSelectedTeamId(tid);
    const rows = playingXI.filter((x) => x.team_id === tid);
    setXiIds(rows.filter((x) => !x.is_substitute).map((x) => x.player_id));
    setSubIds(rows.filter((x) => x.is_substitute).map((x) => x.player_id));
    setCaptainId(rows.find((x) => x.is_captain)?.player_id ?? "");
    setWkId(rows.find((x) => x.is_wicketkeeper)?.player_id ?? "");
  }

  async function saveSquad() {
    const entries = [
      ...xiIds.map((pid, idx) => ({
        player_id: pid,
        batting_order: idx + 1,
        is_captain: pid === captainId,
        is_wicketkeeper: pid === wkId,
        is_substitute: false,
      })),
      ...subIds.map((pid, idx) => ({
        player_id: pid,
        batting_order: xiIds.length + idx + 1,
        is_captain: false,
        is_wicketkeeper: false,
        is_substitute: true,
      })),
    ];
    await sendControl(
      { action: "set_playing_xi", team_id: selectedTeamId, entries },
      "Playing squad saved."
    );
  }

  async function submitBall(
    runsOffBat: number,
    confirmedLbw?: LbwReview
  ) {
    if (!activeInnings) return;
    if (wicketMode && dismissalType === "lbw" && !confirmedLbw) {
      setPendingLbwBatRuns(runsOffBat);
      setShowLbwModal(true);
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const submissionId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;

      const res = await fetch(`/api/admin/matches/${match.id}/ball`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inningsId: activeInnings.id,
          strikerId,
          nonStrikerId,
          bowlerId,
          runsOffBat,
          extraType: extraType || null,
          extraRuns: extraType ? extraRuns : 0,
          isWicket: wicketMode,
          dismissalType: wicketMode ? dismissalType : null,
          dismissedPlayerId: wicketMode ? dismissedPlayerId || strikerId : null,
          fielderId: wicketMode && fielderId ? fielderId : null,
          lbwReview: confirmedLbw ?? null,
          customCommentary: customCommentary.trim() || undefined,
          clientSubmissionId: submissionId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to record ball");

      setExtraType("");
      setExtraRuns(1);
      setWicketMode(false);
      setFielderId("");
      setDismissedPlayerId("");
      setCustomCommentary("");
      setShowLbwModal(false);
      setNotice("Ball scored and broadcasted live.");
      await refreshBundle();
      setTimeout(() => {
        void loadTeluguStatus();
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scoring error");
    } finally {
      setBusy(false);
    }
  }

  async function handleUndoBall() {
    if (!activeInnings) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/matches/${match.id}/ball?inningsId=${activeInnings.id}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Undo failed");
      setNotice("Last ball undone and scorecards recalculated.");
      await refreshBundle();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Undo failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBallCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!activeInnings || !editingBallId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/matches/${match.id}/ball`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ballId: editingBallId,
          inningsId: activeInnings.id,
          runsOffBat: editBatRuns,
          extraRuns: editExtraRuns,
          isWicket: editIsWicket,
          dismissalType: editIsWicket ? editDismissalType || null : null,
          fielderId: editIsWicket && editFielderId ? editFielderId : null,
          commentary: editCommentary,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Correction failed");
      setEditingBallId(null);
      setNotice("Ball corrected and scorecards recalculated.");
      await refreshBundle();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Correction failed");
    } finally {
      setBusy(false);
    }
  }

  const battingPlayers = activeInnings
    ? (activeInnings.batting_team_id === match.team_a_id
        ? allTeamAPlayers
        : allTeamBPlayers)
    : allTeamAPlayers;
  const bowlingPlayers = activeInnings
    ? (activeInnings.bowling_team_id === match.team_a_id
        ? allTeamAPlayers
        : allTeamBPlayers)
    : allTeamBPlayers;

  const squadPool =
    selectedTeamId === match.team_a_id ? allTeamAPlayers : allTeamBPlayers;

  const nextInningsBattingId = activeInnings
    ? activeInnings.bowling_team_id
    : match.team_b_id;
  const nextInningsBowlingId = activeInnings
    ? activeInnings.batting_team_id
    : match.team_a_id;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D4AF37]/30 bg-[#0B1221] p-5">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#D4AF37]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Admin Dashboard
          </Link>
          <h1 className="mt-1 text-xl font-extrabold text-white">
            {match.match_name}: {match.team_a?.name} vs {match.team_b?.name}
          </h1>
          <p className="text-xs text-slate-400">
            Status: <strong className="text-[#F6DC82]">{match.status.toUpperCase()}</strong>{" "}
            • {computed ? `${computed.oversLimit} Overs (Inn ${activeInnings?.innings_number})` : `${match.overs_per_innings} Overs`} •{" "}
            {getTeamPlayersCount(match, selectedTeamId)} Players
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/admin/matches/${match.id}/scorecard`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1C2B4A] bg-[#080E1C] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37]/40 hover:text-[#F6DC82]"
          >
            <ClipboardList className="h-3.5 w-3.5 text-[#D4AF37]" />
            Admin Scorecard
          </Link>
          <Link
            href={`/matches/${match.id}`}
            target="_blank"
            className="rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-3 py-2 text-xs font-bold text-[#F6DC82]"
          >
            View Public Live Page ↗
          </Link>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      {/* Match Lifecycle & Toss */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
            Toss &amp; Match Lifecycle Controls
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={tossWinnerId}
              onChange={(e) => setTossWinnerId(e.target.value)}
              className="rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
            >
              <option value={match.team_a_id}>{match.team_a?.name}</option>
              <option value={match.team_b_id}>{match.team_b?.name}</option>
            </select>
            <select
              value={tossDecision}
              onChange={(e) => setTossDecision(e.target.value as "bat" | "bowl")}
              className="rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
            >
              <option value="bat">Elected to Bat</option>
              <option value="bowl">Elected to Bowl</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void sendControl(
                  {
                    action: "set_toss",
                    toss_winner_id: tossWinnerId,
                    toss_decision: tossDecision,
                  },
                  "Toss recorded."
                )
              }
              className="rounded-xl border border-[#1C2B4A] bg-[#131E36] px-3 py-2 text-xs font-bold text-white"
            >
              Save Toss
            </button>

            {(match.status === "upcoming" || match.status === "toss") && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void sendControl(
                    {
                      action: "start_match",
                      striker_id: strikerId || null,
                      non_striker_id: nonStrikerId || null,
                      bowler_id: bowlerId || null,
                    },
                    "Match is now LIVE!"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-[#050811]"
              >
                <Play className="h-3.5 w-3.5" />
                Start Match
              </button>
            )}

            {match.status === "live" && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void sendControl({ action: "pause_match" }, "Match paused.")
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-[#050811]"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </button>
            )}

            {match.status === "paused" && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void sendControl({ action: "resume_match" }, "Match resumed.")
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-[#050811]"
              >
                <Play className="h-3.5 w-3.5" />
                Resume
              </button>
            )}

            {(match.status === "live" || match.status === "innings_break") &&
              match.current_innings_number < match.innings_per_team * 2 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void sendControl(
                      {
                        action: "start_next_innings",
                        batting_team_id: nextInningsBattingId,
                        bowling_team_id: nextInningsBowlingId,
                      },
                      `Started Innings ${match.current_innings_number + 1}`
                    )
                  }
                  className="rounded-xl bg-[#D4AF37] px-3 py-2 text-xs font-bold text-[#050811]"
                >
                  Start Innings {match.current_innings_number + 1}
                </button>
              )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1C2B4A] pt-3">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-[#D4AF37]" />
              <div>
                <p className="text-xs font-bold text-white">
                  AI Telugu Commentary
                </p>
                <p className="text-[11px] text-slate-400">
                  {teluguCommentaryRunning
                    ? "Running live on ball events"
                    : "Not running (paused for this match)"}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={teluguBusy || !teluguSettings}
              onClick={() => void handleToggleTeluguMatchCommentary()}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                teluguCommentaryRunning
                  ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                  : "border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {teluguCommentaryRunning
                ? "Running (Click to Stop)"
                : "Not Running (Click to Run)"}
            </button>
          </div>

          {latestTeluguLine && (
            <div className="rounded-xl border border-[#1C2B4A] bg-[#080E1C] px-3 py-2 text-[11px] text-slate-300">
              <span className="font-bold text-[#F6DC82]">
                Latest ({latestTeluguLine.over_number}.{latestTeluguLine.ball_number}):{" "}
              </span>
              {latestTeluguLine.commentary_text}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1C2B4A] pt-3">
            <p className="text-[11px] text-slate-400">
              Finishing automatically calculates T10{" "}
              <span className="font-semibold text-[#F6DC82]">
                Player of the Match, Best Batsman &amp; Best Bowler
              </span>{" "}
              across all innings.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {match.status === "completed" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void sendControl(
                      { action: "reopen_match" },
                      "Match reopened for editing."
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reopen Match
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void sendControl(
                      {
                        action: "finish_match",
                      },
                      "Match completed, T10 Player Awards calculated, and final scorecard published!"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37] bg-[#D4AF37]/20 px-4 py-2 text-xs font-bold text-[#F6DC82]"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Finish Match
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Playing XI & Substitutes */}
        <section className="space-y-3 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
              <Users className="h-4 w-4" />
              Playing {match.players_per_team} &amp; Substitutes
            </h2>
            <select
              value={selectedTeamId}
              onChange={(e) => loadTeamSquad(e.target.value)}
              className="rounded-lg border border-[#1C2B4A] bg-[#050811] px-2.5 py-1 text-xs text-white"
            >
              <option value={match.team_a_id}>{match.team_a?.name}</option>
              <option value={match.team_b_id}>{match.team_b?.name}</option>
            </select>
          </div>

          <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-[#1C2B4A] bg-[#050811] p-2.5 text-xs">
            {squadPool.length === 0 ? (
              <p className="text-slate-400">
                No players assigned to this team yet. Register players in Admin Dashboard.
              </p>
            ) : (
              squadPool.map((p) => {
                const inXI = xiIds.includes(p.id);
                const inSub = subIds.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-[#131E36]/40"
                  >
                    <span className="text-slate-200">
                      {p.full_name}{" "}
                      <span className="text-slate-500">({p.employee_id})</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSubIds((s) => s.filter((id) => id !== p.id));
                          setXiIds((prev) =>
                            prev.includes(p.id)
                              ? prev.filter((id) => id !== p.id)
                              : [...prev, p.id]
                          );
                        }}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          inXI
                            ? "bg-[#D4AF37] text-[#050811]"
                            : "bg-[#131E36] text-slate-300"
                        }`}
                      >
                        XI
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setXiIds((x) => x.filter((id) => id !== p.id));
                          setSubIds((prev) =>
                            prev.includes(p.id)
                              ? prev.filter((id) => id !== p.id)
                              : [...prev, p.id]
                          );
                        }}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          inSub
                            ? "bg-sky-500 text-[#050811]"
                            : "bg-[#131E36] text-slate-300"
                        }`}
                      >
                        SUB
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <select
              value={captainId}
              onChange={(e) => setCaptainId(e.target.value)}
              className="rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
            >
              <option value="">Captain (C)</option>
              {xiIds.map((id) => (
                <option key={id} value={id}>
                  {playersById[id]?.full_name ?? "Player"}
                </option>
              ))}
            </select>
            <select
              value={wkId}
              onChange={(e) => setWkId(e.target.value)}
              className="rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
            >
              <option value="">Wicketkeeper (WK)</option>
              {xiIds.map((id) => (
                <option key={id} value={id}>
                  {playersById[id]?.full_name ?? "Player"}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void saveSquad()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#050811]"
          >
            <Check className="h-3.5 w-3.5" />
            Save Squad ({xiIds.length}/{getTeamPlayersCount(match, selectedTeamId)} XI + {subIds.length} Sub)
          </button>
        </section>
      </div>

      {/* Live Ball-by-Ball Scoring Console */}
      {activeInnings && computed && (
        <section className="space-y-5 rounded-3xl border border-[#D4AF37]/35 bg-[#0B1221] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1C2B4A] pb-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                Innings {activeInnings.innings_number} •{" "}
                {teamsById[activeInnings.batting_team_id]?.name}
              </span>
              <div className="mt-1 font-mono text-3xl font-black text-white tabular-nums">
                {computed.totalRuns}/{computed.wickets}{" "}
                <span className="text-lg text-[#D4AF37]">
                  ({computed.oversDisplay} / {computed.oversLimit} ov)
                </span>
              </div>
              {(() => {
                const sit = computeMatchSituation({
                  match,
                  innings,
                  teamsById,
                  activeInningsOverride: {
                    inningsId: activeInnings.id,
                    totalRuns: computed.totalRuns,
                    wickets: computed.wickets,
                    legalBalls: computed.legalBalls,
                    oversDisplay: computed.oversDisplay,
                    oversLimit: computed.oversLimit,
                    isInningsComplete: computed.isInningsComplete,
                  },
                });
                return (
                  <p className="mt-1 text-xs font-semibold text-[#F6DC82]">
                    {sit.headline}
                    {sit.subtext ? ` • ${sit.subtext}` : ""}
                  </p>
                );
              })()}
            </div>

            <button
              type="button"
              disabled={busy || activeBalls.length === 0}
              onClick={() => void handleUndoBall()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-200 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo Last Ball
            </button>
          </div>

          {/* Prompts for Incoming Batter / Next Bowler */}
          {(computed.needsNewBatter || computed.needsNewBowler) && (
            <div className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-4 text-xs text-amber-200">
              {computed.needsNewBatter && (
                <p className="font-bold">
                  Wicket fallen! Select the incoming batter in the Striker/Non-Striker dropdown below and click &quot;Update Lineup&quot; (or score directly once selected).
                </p>
              )}
              {computed.needsNewBowler && (
                <p className="font-bold">
                  Over completed! Select the next bowler (cannot be the same bowler who just finished the over) and click &quot;Update Lineup&quot;.
                </p>
              )}
            </div>
          )}

          {/* Active Striker, Non-Striker & Bowler */}
          <div className="grid gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-400">
                Striker *
              </label>
              <select
                value={strikerId}
                onChange={(e) => setStrikerId(e.target.value)}
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
              >
                <option value="">Select Striker</option>
                {battingPlayers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-400">
                Non-Striker
              </label>
              <select
                value={nonStrikerId}
                onChange={(e) => setNonStrikerId(e.target.value)}
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
              >
                <option value="">Select Non-Striker</option>
                {battingPlayers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-400">
                Bowler {computed.overJustCompleted ? "(New Over!)" : ""}
              </label>
              <select
                value={bowlerId}
                onChange={(e) => setBowlerId(e.target.value)}
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
              >
                <option value="">Select Bowler</option>
                {bowlingPlayers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void sendControl(
                    {
                      action: "set_lineup",
                      innings_id: activeInnings.id,
                      striker_id: strikerId || null,
                      non_striker_id: nonStrikerId || null,
                      current_bowler_id: bowlerId || null,
                    },
                    "Active batters & bowler updated."
                  )
                }
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#131E36] px-3 py-2 text-xs font-bold text-white hover:border-[#D4AF37]/50"
              >
                Update Lineup
              </button>
            </div>
          </div>

          {/* Extras & Wicket Toggle */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#1C2B4A] bg-[#080E1C] p-4">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Extras (Optional)
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "", label: "None" },
                  { id: "wide", label: "Wide" },
                  { id: "no_ball", label: "No Ball" },
                  { id: "bye", label: "Bye" },
                  { id: "leg_bye", label: "Leg Bye" },
                  { id: "penalty", label: "Penalty" },
                ].map((ex) => (
                  <button
                    key={ex.id || "none"}
                    type="button"
                    onClick={() => {
                      setExtraType(ex.id as ExtraType | "");
                      if (ex.id === "penalty") setExtraRuns(5);
                      else if (ex.id) setExtraRuns(1);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                      extraType === ex.id
                        ? "border-[#D4AF37] bg-[#D4AF37] text-[#050811]"
                        : "border-[#1C2B4A] bg-[#0B1221] text-slate-300"
                    }`}
                  >
                    {ex.label}
                  </button>
                ))}
              </div>
              {extraType && (
                <div className="mt-3 flex items-center gap-2 text-xs">
                  <span className="text-slate-300">Extra runs:</span>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={extraRuns}
                    onChange={(e) => setExtraRuns(Number(e.target.value))}
                    className="w-20 rounded-lg border border-[#1C2B4A] bg-[#050811] px-2.5 py-1 text-white"
                  />
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#1C2B4A] bg-[#080E1C] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Wicket / Dismissal
                </span>
                <button
                  type="button"
                  onClick={() => setWicketMode((v) => !v)}
                  className={`rounded-lg px-3 py-1 text-xs font-bold ${
                    wicketMode
                      ? "bg-rose-500 text-white"
                      : "border border-[#1C2B4A] bg-[#0B1221] text-slate-300"
                  }`}
                >
                  {wicketMode ? "Wicket ON" : "Record Wicket"}
                </button>
              </div>
              {wicketMode && (
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <select
                    value={dismissalType}
                    onChange={(e) =>
                      setDismissalType(e.target.value as DismissalType)
                    }
                    className="rounded-lg border border-[#1C2B4A] bg-[#050811] px-2 py-1.5 text-white"
                  >
                    {DISMISSAL_OPTIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={dismissedPlayerId || strikerId}
                    onChange={(e) => setDismissedPlayerId(e.target.value)}
                    className="rounded-lg border border-[#1C2B4A] bg-[#050811] px-2 py-1.5 text-white"
                  >
                    {strikerId && (
                      <option value={strikerId}>
                        Striker: {playersById[strikerId]?.full_name}
                      </option>
                    )}
                    {nonStrikerId && (
                      <option value={nonStrikerId}>
                        Non-Striker: {playersById[nonStrikerId]?.full_name}
                      </option>
                    )}
                  </select>
                  <select
                    value={fielderId}
                    onChange={(e) => setFielderId(e.target.value)}
                    className="rounded-lg border border-[#1C2B4A] bg-[#050811] px-2 py-1.5 text-white"
                  >
                    <option value="">Fielder (optional)</option>
                    {bowlingPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Optional Custom Commentary */}
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-400">
              Custom Commentary (Optional)
            </label>
            <input
              value={customCommentary}
              onChange={(e) => setCustomCommentary(e.target.value)}
              placeholder="Leave blank for automatic MCC ball-by-ball commentary..."
              className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
            />
          </div>

          {/* Primary Run Scoring Keypad */}
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Score Runs (Click to Commit Delivery)
            </div>
            <div className="grid grid-cols-4 gap-3 sm:grid-cols-7">
              {[0, 1, 2, 3, 4, 5, 6].map((runs) => {
                const batRunsDisallowed =
                  runs > 0 &&
                  extraType !== "" &&
                  extraType !== "no_ball";
                return (
                  <button
                    key={runs}
                    type="button"
                    disabled={
                      busy ||
                      !strikerId ||
                      !nonStrikerId ||
                      !bowlerId ||
                      batRunsDisallowed
                    }
                    onClick={() => void submitBall(runs)}
                    className={`flex h-14 flex-col items-center justify-center rounded-2xl border font-mono text-lg font-black transition disabled:opacity-35 ${
                      runs === 6
                        ? "border-[#D4AF37] bg-[#D4AF37] text-[#050811] hover:bg-[#F6DC82]"
                        : runs === 4
                          ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                          : "border-[#1C2B4A] bg-[#131E36] text-white hover:border-[#D4AF37]"
                    }`}
                  >
                    <span>{runs}</span>
                    <span className="font-sans text-[10px] font-normal opacity-75">
                      {runs === 0
                        ? extraType
                          ? "COMMIT"
                          : "DOT"
                        : runs === 4
                          ? "FOUR"
                          : runs === 6
                            ? "SIX"
                            : "RUNS"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recent Deliveries & Correction Panel */}
          {activeBalls.length > 0 && (
            <div className="border-t border-[#1C2B4A] pt-4">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Recent Balls (Click to Correct Scoring Mistake)
              </h3>
              <div className="space-y-2">
                {[...activeBalls]
                  .reverse()
                  .slice(0, 8)
                  .map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1C2B4A] bg-[#080E1C] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#D4AF37]">
                          {b.over_number}.{b.ball_in_over}
                        </span>
                        <span className="text-slate-300">{b.commentary}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBallId(b.id);
                          setEditBatRuns(b.runs_off_bat);
                          setEditExtraRuns(b.extra_runs);
                          setEditIsWicket(b.is_wicket);
                          setEditDismissalType(b.dismissal_type ?? "caught");
                          setEditFielderId(b.fielder_id ?? "");
                          setEditCommentary(b.commentary);
                        }}
                        className="rounded-lg border border-[#1C2B4A] bg-[#131E36] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#D4AF37]/50"
                      >
                        Correct
                      </button>
                    </div>
                  ))}
              </div>

              {editingBallId && (
                <form
                  onSubmit={handleSaveBallCorrection}
                  className="mt-3 grid gap-3 rounded-xl border border-[#D4AF37]/40 bg-[#050811] p-4 sm:grid-cols-4"
                >
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Bat Runs
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={editBatRuns}
                      onChange={(e) => setEditBatRuns(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#1C2B4A] bg-[#0B1221] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Extra Runs
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={editExtraRuns}
                      onChange={(e) => setEditExtraRuns(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#1C2B4A] bg-[#0B1221] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Commentary
                    </label>
                    <input
                      value={editCommentary}
                      onChange={(e) => setEditCommentary(e.target.value)}
                      className="w-full rounded-lg border border-[#1C2B4A] bg-[#0B1221] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="edit-wicket-toggle"
                      type="checkbox"
                      checked={editIsWicket}
                      onChange={(e) => setEditIsWicket(e.target.checked)}
                      className="h-4 w-4 accent-[#D4AF37]"
                    />
                    <label
                      htmlFor="edit-wicket-toggle"
                      className="text-xs font-semibold text-rose-300"
                    >
                      Wicket
                    </label>
                  </div>
                  {editIsWicket && (
                    <>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Dismissal Type
                        </label>
                        <select
                          value={editDismissalType}
                          onChange={(e) =>
                            setEditDismissalType(
                              e.target.value as DismissalType
                            )
                          }
                          className="w-full rounded-lg border border-[#1C2B4A] bg-[#0B1221] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="bowled">Bowled</option>
                          <option value="caught">Caught</option>
                          <option value="lbw">LBW</option>
                          <option value="run_out">Run Out</option>
                          <option value="stumped">Stumped</option>
                          <option value="hit_wicket">Hit Wicket</option>
                          <option value="retired_out">Retired Out</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Fielder / Keeper
                        </label>
                        <select
                          value={editFielderId}
                          onChange={(e) => setEditFielderId(e.target.value)}
                          className="w-full rounded-lg border border-[#1C2B4A] bg-[#0B1221] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="">None / Direct</option>
                          {bowlingPlayers.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.full_name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                  <div className="flex gap-2 sm:col-span-4">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#050811]"
                    >
                      Save Correction
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingBallId(null)}
                      className="rounded-lg border border-[#1C2B4A] px-3 py-1.5 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </section>
      )}

      {match.status === "completed" && (
        <MatchAwardsSection
          awards={computeMatchAwards({
            match,
            innings: bundle.innings,
            playingXI: bundle.playingXI,
            ballEvents: bundle.ballEvents,
            playersById,
            teamsById: bundle.teamsById,
          })}
        />
      )}

      {showLbwModal && (
        <LbwDecisionModal
          isNoBall={extraType === "no_ball"}
          strikerName={playersById[strikerId]?.full_name ?? "Batter"}
          onClose={() => setShowLbwModal(false)}
          onConfirmOut={(review) => void submitBall(pendingLbwBatRuns, review)}
        />
      )}
    </div>
  );
}
