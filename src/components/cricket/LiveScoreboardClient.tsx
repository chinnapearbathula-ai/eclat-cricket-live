"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  Award,
  Calendar,
  FileSpreadsheet,
  MapPin,
  Radio,
  RefreshCw,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useRealtimeMatch } from "./RealtimeMatchProvider";
import { recomputeInningsState } from "@/lib/cricket/engine";
import { computeMatchSituation } from "@/lib/cricket/match-situation";
import { computeMatchAwards } from "@/lib/cricket/awards";
import { MatchAwardsSection } from "./MatchAwardsSection";
import { TeluguCommentaryPanel } from "./TeluguCommentaryPanel";
import { formatMatchDate } from "@/lib/utils";

function formatSyncTime(iso: string): string {
  if (!iso) return "Syncing...";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function LiveScoreboardClient() {
  const {
    bundle,
    connectionState,
    lastSyncedAt,
    soundEnabled,
    toggleSound,
    refreshNow,
  } = useRealtimeMatch();
  const { match, innings, ballEvents, playersById, teamsById, playingXI } = bundle;

  const activeInnings =
    innings.find((i) => i.innings_number === match.current_innings_number) ??
    innings[innings.length - 1] ??
    null;

  const awards = computeMatchAwards({
    match,
    innings,
    playingXI,
    ballEvents,
    playersById,
    teamsById,
  });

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

  const battingTeam = activeInnings
    ? teamsById[activeInnings.batting_team_id]
    : match.team_a;
  const bowlingTeam = activeInnings
    ? teamsById[activeInnings.bowling_team_id]
    : match.team_b;

  const strikerCard = computed?.nextStrikerId
    ? computed.battingScorecards.find(
        (b) => b.player_id === computed.nextStrikerId
      )
    : null;
  const nonStrikerCard = computed?.nextNonStrikerId
    ? computed.battingScorecards.find(
        (b) => b.player_id === computed.nextNonStrikerId
      )
    : null;

  const currentBowlerId =
    computed?.currentBowlerId ?? activeInnings?.current_bowler_id ?? null;
  const bowlerCard = currentBowlerId
    ? computed?.bowlingScorecards.find((b) => b.player_id === currentBowlerId)
    : null;

  const currentOverSummary =
    computed && computed.overSummaries.length > 0
      ? computed.overSummaries[computed.overSummaries.length - 1]
      : null;

  const recentSixBalls = activeBalls.slice(-6);
  const recentCommentary = [...activeBalls].reverse().slice(0, 20);
  const latestBallId =
    activeBalls.length > 0 ? activeBalls[activeBalls.length - 1].id : null;

  const teamAXI = playingXI.filter(
    (x) => x.team_id === match.team_a_id && !x.is_substitute
  );
  const teamBXI = playingXI.filter(
    (x) => x.team_id === match.team_b_id && !x.is_substitute
  );

  const situation = computeMatchSituation({
    match,
    innings,
    teamsById,
    activeInningsOverride:
      activeInnings && computed
        ? {
            inningsId: activeInnings.id,
            totalRuns: computed.totalRuns,
            wickets: computed.wickets,
            legalBalls: computed.legalBalls,
            oversDisplay: computed.oversDisplay,
            oversLimit: computed.oversLimit,
            isInningsComplete: computed.isInningsComplete,
          }
        : null,
  });

  const connectionLabel =
    connectionState === "live"
      ? "LIVE – Connected"
      : connectionState === "reconnecting"
        ? "Reconnecting"
        : "Offline";

  return (
    <div className="space-y-6">
      {/* Broadcast Top Hero Score Bug */}
      <section className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/35 bg-gradient-to-br from-[#0F1930] via-[#091122] to-[#050811] p-6 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#D4AF37]/10 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-[#1C2B4A] pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
              {match.match_name} •{" "}
              {computed
                ? `Innings ${activeInnings?.innings_number} (${computed.oversLimit} Ov)`
                : `${match.overs_per_innings} Overs`}
            </p>
            <h1 className="mt-1 text-xl font-extrabold text-white sm:text-2xl">
              {match.team_a?.name ?? "Team A"}{" "}
              <span className="text-[#D4AF37]">vs</span>{" "}
              {match.team_b?.name ?? "Team B"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold tracking-wider ${
                connectionState === "live"
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-300"
              }`}
            >
              <Radio
                className={`h-3 w-3 ${
                  connectionState === "live" ? "animate-pulse" : ""
                }`}
              />
              {match.status === "live"
                ? connectionLabel
                : `${match.status.replace("_", " ").toUpperCase()} • ${connectionLabel}`}
            </span>

            <button
              type="button"
              onClick={() => void toggleSound()}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                soundEnabled
                  ? "border-[#D4AF37] bg-[#D4AF37]/20 text-[#F6DC82]"
                  : "border-[#1C2B4A] bg-[#0B1221] text-slate-300 hover:border-[#D4AF37]/40"
              }`}
              title="Toggle stadium broadcast sound effects"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  SOUND ON
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  MUTE
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void refreshNow()}
              className="inline-flex items-center gap-1 rounded-full border border-[#1C2B4A] bg-[#0B1221] px-3 py-1 text-[11px] font-medium text-slate-300 hover:border-[#D4AF37]/50 hover:text-white"
            >
              <RefreshCw className="h-3 w-3" />
              Sync
            </button>

            <Link
              href={`/matches/${match.id}/scorecard`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] px-4 py-1.5 text-xs font-bold text-[#050811] hover:bg-[#F6DC82]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Full Scorecard
            </Link>
          </div>
        </div>

        {/* Main Score Readout */}
        {activeInnings && computed ? (
          <div className="relative mt-6 grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <span>Innings {activeInnings.innings_number}</span>
                <span>•</span>
                <span className="text-[#F6DC82]">
                  {battingTeam?.name ?? "Batting"}
                </span>
                <span>vs {bowlingTeam?.short_name ?? "Bowling"}</span>
              </div>

              <div className="mt-2 flex items-baseline gap-4">
                <motion.span
                  key={`${computed.totalRuns}-${computed.wickets}`}
                  initial={{ scale: 1.08, color: "#F6DC82" }}
                  animate={{ scale: 1, color: "#FFFFFF" }}
                  transition={{ duration: 0.45 }}
                  className="font-mono text-5xl font-black tracking-tight tabular-nums sm:text-6xl"
                >
                  {computed.totalRuns}/{computed.wickets}
                </motion.span>
                <span className="font-mono text-xl font-semibold text-[#D4AF37] tabular-nums sm:text-2xl">
                  ({computed.oversDisplay} / {computed.oversLimit} ov)
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-3 text-xs">
                <div className="rounded-xl border border-[#1C2B4A] bg-[#080E1C]/80 px-3 py-1.5">
                  <span className="text-slate-400">CRR: </span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {computed.currentRunRate.toFixed(2)}
                  </span>
                </div>
                {activeInnings.target_runs !== null && (
                  <>
                    <div className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-1.5">
                      <span className="text-[#F6DC82]">Target: </span>
                      <span className="font-mono font-bold text-white tabular-nums">
                        {activeInnings.target_runs}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#1C2B4A] bg-[#080E1C]/80 px-3 py-1.5">
                      <span className="text-slate-400">RRR: </span>
                      <span className="font-mono font-bold text-white tabular-nums">
                        {computed.requiredRunRate !== null
                          ? computed.requiredRunRate.toFixed(2)
                          : "—"}
                      </span>
                    </div>
                  </>
                )}
                <div className="rounded-xl border border-[#1C2B4A] bg-[#080E1C]/80 px-3 py-1.5">
                  <span className="text-slate-400">Extras: </span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {computed.extrasTotal}
                  </span>
                </div>
              </div>

              {match.result_summary ? (
                <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-sm font-bold text-emerald-300">
                  <Award className="h-4 w-4" />
                  {match.result_summary}
                </div>
              ) : (
                <div className="mt-4 space-y-1">
                  <p className="text-sm font-bold text-[#F6DC82]">
                    {situation.headline}
                  </p>
                  {situation.subtext && (
                    <p className="text-xs text-slate-300">{situation.subtext}</p>
                  )}
                </div>
              )}
            </div>

            {/* All Scheduled Innings Summaries */}
            <div className="space-y-2.5 lg:col-span-5">
              {situation.inningsSchedule.map((sched) => {
                const isActive =
                  activeInnings &&
                  sched.inningsNumber === activeInnings.innings_number;
                return (
                  <div
                    key={sched.inningsNumber}
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                      isActive
                        ? "border-[#D4AF37]/50 bg-[#131E36]/80"
                        : "border-[#1C2B4A] bg-[#080E1C]/80"
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-white">
                        {sched.teamName}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Innings {sched.inningsNumber} • {sched.oversLimit} Ov Limit •{" "}
                        {sched.statusLabel}
                      </p>
                    </div>
                    <div className="font-mono text-sm font-bold text-[#F6DC82] tabular-nums">
                      {sched.scoreDisplay ?? sched.statusLabel}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-[#1C2B4A] bg-[#080E1C]/80 p-6 text-center">
            <p className="text-sm font-semibold text-white">
              Play has not started yet
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {match.toss_winner
                ? `${match.toss_winner.name} won the toss and elected to ${match.toss_decision} first.`
                : "Waiting for toss and opening lineups."}
            </p>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#1C2B4A]/70 pt-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#D4AF37]" />
              {formatMatchDate(match.match_date)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
              {match.venue}
            </span>
            {match.player_of_match && (
              <span className="inline-flex items-center gap-1.5 text-[#F6DC82]">
                <Award className="h-3.5 w-3.5" />
                Player of the Match: {match.player_of_match.full_name}
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            Last updated: {formatSyncTime(lastSyncedAt)}
          </span>
        </div>
      </section>

      {awards && <MatchAwardsSection awards={awards} />}

      {/* Live Batters, Bowler, Current Over & Recent Six Balls */}
      {activeInnings && computed && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5 lg:col-span-7">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
              <Activity className="h-4 w-4" />
              At The Crease
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1C2B4A] text-[11px] uppercase text-slate-400">
                    <th className="py-2 pr-3">Batter</th>
                    <th className="px-2 py-2 text-right">R</th>
                    <th className="px-2 py-2 text-right">B</th>
                    <th className="px-2 py-2 text-right">4s</th>
                    <th className="px-2 py-2 text-right">6s</th>
                    <th className="pl-2 py-2 text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C2B4A]/50">
                  {[
                    { card: strikerCard, isStriker: true, id: computed.nextStrikerId },
                    {
                      card: nonStrikerCard,
                      isStriker: false,
                      id: computed.nextNonStrikerId,
                    },
                  ].map((item, idx) => {
                    if (!item.id) return null;
                    const player = playersById[item.id];
                    return (
                      <tr key={item.id ?? idx} className="text-slate-100">
                        <td className="py-2.5 pr-3 font-semibold">
                          <Link
                            href={`/players/${item.id}`}
                            className="hover:text-[#F6DC82]"
                          >
                            {player?.full_name ?? "Batter"}
                          </Link>
                          {item.isStriker && (
                            <span className="ml-1.5 text-[#D4AF37]">*</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono font-bold tabular-nums">
                          {item.card?.runs ?? 0}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                          {item.card?.balls_faced ?? 0}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                          {item.card?.fours ?? 0}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                          {item.card?.sixes ?? 0}
                        </td>
                        <td className="pl-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                          {(item.card?.strike_rate ?? 0).toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Active Bowler */}
            <div className="mt-5 border-t border-[#1C2B4A] pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-wider text-slate-400">
                  Current Bowler
                </span>
                {currentBowlerId ? (
                  <Link
                    href={`/players/${currentBowlerId}`}
                    className="font-semibold text-white hover:text-[#F6DC82]"
                  >
                    {playersById[currentBowlerId]?.full_name ?? "Bowler"}
                  </Link>
                ) : (
                  <span className="font-semibold text-slate-400">
                    Awaiting selection
                  </span>
                )}
              </div>
              {bowlerCard && (
                <div className="mt-2 grid grid-cols-5 gap-2 rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-3 text-center text-xs">
                  <div>
                    <div className="text-[10px] text-slate-400">O</div>
                    <div className="font-mono font-bold text-white tabular-nums">
                      {bowlerCard.overs_display}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">M</div>
                    <div className="font-mono font-bold text-white tabular-nums">
                      {bowlerCard.maidens}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">R</div>
                    <div className="font-mono font-bold text-white tabular-nums">
                      {bowlerCard.runs_conceded}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">W</div>
                    <div className="font-mono font-bold text-[#D4AF37] tabular-nums">
                      {bowlerCard.wickets}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">ECON</div>
                    <div className="font-mono font-bold text-white tabular-nums">
                      {bowlerCard.economy.toFixed(2)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* This Over, Recent 6 Balls + Partnership */}
          <div className="space-y-4 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5 lg:col-span-5">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                {currentOverSummary
                  ? `Over ${currentOverSummary.overNumber} (${currentOverSummary.runsInOver} runs)`
                  : "Current Over"}
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {currentOverSummary ? (
                  currentOverSummary.balls.map((b) => {
                    const isLatest = b.id === latestBallId;
                    return (
                      <span
                        key={b.id}
                        className={`inline-flex h-9 min-w-[2.25rem] items-center justify-center rounded-xl border px-2 font-mono text-xs font-bold tabular-nums transition ${
                          b.isWicket
                            ? "border-rose-500 bg-rose-500/25 text-rose-200"
                            : b.isBoundarySix
                              ? "border-[#D4AF37] bg-[#D4AF37] text-[#050811]"
                              : b.isBoundaryFour
                                ? "border-emerald-400 bg-emerald-500/25 text-emerald-200"
                                : "border-[#1C2B4A] bg-[#131E36] text-slate-100"
                        } ${isLatest ? "ring-2 ring-[#F6DC82]/70 ring-offset-2 ring-offset-[#0B1221]" : ""}`}
                      >
                        {b.label}
                      </span>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-400">
                    No deliveries bowled yet in this innings.
                  </p>
                )}
              </div>
            </div>

            {recentSixBalls.length > 0 && (
              <div className="border-t border-[#1C2B4A] pt-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Recent 6 Balls
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {recentSixBalls.map((ball) => {
                    const badgeText =
                      ball.is_wicket && ball.dismissal_type !== "retired_hurt"
                        ? "W"
                        : ball.extra_type === "wide"
                          ? `${ball.extra_runs}wd`
                          : ball.extra_type === "no_ball"
                            ? `${ball.runs_off_bat > 0 ? `${ball.runs_off_bat}+` : ""}nb`
                            : ball.extra_type === "bye"
                              ? `${ball.extra_runs}b`
                              : ball.extra_type === "leg_bye"
                                ? `${ball.extra_runs}lb`
                                : String(ball.runs_off_bat);
                    return (
                      <span
                        key={ball.id}
                        className={`rounded-lg border px-2 py-1 font-mono text-[11px] font-bold ${
                          ball.is_wicket
                            ? "border-rose-500/50 bg-rose-500/20 text-rose-200"
                            : ball.is_boundary_six
                              ? "border-[#D4AF37] bg-[#D4AF37]/25 text-[#F6DC82]"
                              : ball.is_boundary_four
                                ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                                : "border-[#1C2B4A] bg-[#080E1C] text-slate-200"
                        } ${ball.id === latestBallId ? "ring-1 ring-[#F6DC82]" : ""}`}
                      >
                        {badgeText}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {computed.partnerships.length > 0 && (
              <div className="border-t border-[#1C2B4A] pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Current Partnership
                </h3>
                {(() => {
                  const p =
                    computed.partnerships[computed.partnerships.length - 1];
                  return (
                    <div className="mt-2 rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">
                          {playersById[p.batter1_id]?.full_name ?? "Batter 1"} &{" "}
                          {playersById[p.batter2_id]?.full_name ?? "Batter 2"}
                        </span>
                        <span className="font-mono font-bold text-[#F6DC82] tabular-nums">
                          {p.total_runs} ({p.balls}b)
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* AI Telugu Commentary Section */}
      <TeluguCommentaryPanel
        matchId={match.id}
        matchName={match.match_name}
        matchStatus={match.status}
        oversDisplay={computed?.oversDisplay ?? "0.0"}
        oversLimit={computed?.oversLimit ?? match.overs_per_innings}
      />

      {/* Ball-by-Ball Commentary */}
      <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
        <div className="mb-4 flex items-center justify-between border-b border-[#1C2B4A] pb-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Live Ball-by-Ball Commentary
          </h2>
          <span className="text-xs text-slate-400">
            Latest {recentCommentary.length} deliveries
          </span>
        </div>

        {recentCommentary.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Commentary will stream here as each ball is delivered.
          </p>
        ) : (
          <div className="space-y-2.5">
            {recentCommentary.map((ball) => (
              <div
                key={ball.id}
                className={`flex items-start gap-3 rounded-xl border p-3 ${
                  ball.id === latestBallId
                    ? "border-[#D4AF37]/60 bg-[#131E36]/70"
                    : "border-[#1C2B4A]/70 bg-[#080E1C]"
                }`}
              >
                <span className="mt-0.5 shrink-0 rounded-md bg-[#131E36] px-2 py-0.5 font-mono text-[11px] font-bold text-[#D4AF37] tabular-nums">
                  {ball.over_number}.{ball.ball_in_over}
                </span>
                <span
                  className={`mt-0.5 flex h-6 min-w-[2.25rem] shrink-0 items-center justify-center rounded-md px-1.5 font-mono text-[11px] font-bold ${
                    ball.is_wicket
                      ? "bg-rose-500/20 text-rose-300"
                      : ball.is_boundary_six
                        ? "bg-[#D4AF37] text-[#050811]"
                        : ball.is_boundary_four
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-[#131E36] text-slate-200"
                  }`}
                >
                  {ball.is_wicket
                    ? "W"
                    : ball.extra_type
                      ? `${ball.total_runs}${ball.extra_type[0].toUpperCase()}`
                      : ball.total_runs}
                </span>
                <p className="text-xs leading-relaxed text-slate-200">
                  {ball.commentary}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Playing XI Squads */}
      {(teamAXI.length > 0 || teamBXI.length > 0) && (
        <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-white">
            <Users className="h-4 w-4 text-[#D4AF37]" />
            Playing Squads ({match.players_per_team} per side)
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {[
              { team: match.team_a, list: teamAXI },
              { team: match.team_b, list: teamBXI },
            ].map((side, i) => (
              <div
                key={side.team?.id ?? i}
                className="rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-4"
              >
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#F6DC82]">
                  {side.team?.name ?? "Team"}
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {side.list.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between"
                    >
                      <Link
                        href={`/players/${entry.player_id}`}
                        className="hover:text-[#F6DC82]"
                      >
                        {entry.batting_order}.{" "}
                        {entry.player?.full_name ?? "Player"}
                        {entry.is_captain && (
                          <span className="ml-1.5 text-[#D4AF37]">(C)</span>
                        )}
                        {entry.is_wicketkeeper && (
                          <span className="ml-1 text-sky-400">(WK)</span>
                        )}
                      </Link>
                      <span className="text-[11px] text-slate-500">
                        {entry.player?.playing_role}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
