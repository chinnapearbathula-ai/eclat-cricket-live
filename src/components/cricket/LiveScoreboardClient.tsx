"use client";

import Link from "next/link";
import {
  Activity,
  Award,
  Calendar,
  FileSpreadsheet,
  MapPin,
  Radio,
  RefreshCw,
  Users,
} from "lucide-react";
import { useRealtimeMatch } from "./RealtimeMatchProvider";
import { recomputeInningsState } from "@/lib/cricket/engine";
import { formatMatchDate } from "@/lib/utils";

export function LiveScoreboardClient() {
  const { bundle, connectionState, refreshNow } = useRealtimeMatch();
  const { match, innings, ballEvents, playersById, teamsById, playingXI } = bundle;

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

  const recentBalls = [...activeBalls].reverse().slice(0, 18);

  const teamAXI = playingXI.filter(
    (x) => x.team_id === match.team_a_id && !x.is_substitute
  );
  const teamBXI = playingXI.filter(
    (x) => x.team_id === match.team_b_id && !x.is_substitute
  );

  return (
    <div className="space-y-6">
      {/* Broadcast Top Hero Score Bug */}
      <section className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/35 bg-gradient-to-br from-[#0F1930] via-[#091122] to-[#050811] p-6 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#D4AF37]/10 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-[#1C2B4A] pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
              {match.match_name} • {match.overs_per_innings} Overs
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
              <Radio className="h-3 w-3" />
              {match.status === "live"
                ? connectionState === "live"
                  ? "LIVE • REALTIME"
                  : "LIVE • SYNCING"
                : match.status.replace("_", " ").toUpperCase()}
            </span>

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
                <span className="font-mono text-5xl font-black tracking-tight text-white tabular-nums sm:text-6xl">
                  {computed.totalRuns}/{computed.wickets}
                </span>
                <span className="font-mono text-xl font-semibold text-[#D4AF37] tabular-nums sm:text-2xl">
                  ({computed.oversDisplay} / {match.overs_per_innings} ov)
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
              ) : activeInnings.target_runs !== null &&
                computed.remainingRuns !== null ? (
                <p className="mt-4 text-sm font-semibold text-[#F6DC82]">
                  {battingTeam?.name} need {computed.remainingRuns} run
                  {computed.remainingRuns === 1 ? "" : "s"} from{" "}
                  {computed.remainingBalls} ball
                  {computed.remainingBalls === 1 ? "" : "s"}
                </p>
              ) : null}
            </div>

            {/* Previous Innings Summaries */}
            <div className="space-y-2.5 lg:col-span-5">
              {innings.map((inn) => (
                <div
                  key={inn.id}
                  className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                    inn.id === activeInnings.id
                      ? "border-[#D4AF37]/50 bg-[#131E36]/80"
                      : "border-[#1C2B4A] bg-[#080E1C]/80"
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-white">
                      {teamsById[inn.batting_team_id]?.name ??
                        inn.batting_team?.name ??
                        "Team"}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Innings {inn.innings_number} • {inn.status.toUpperCase()}
                    </p>
                  </div>
                  <div className="font-mono text-base font-bold text-[#F6DC82] tabular-nums">
                    {inn.id === activeInnings.id
                      ? `${computed.totalRuns}/${computed.wickets} (${computed.oversDisplay})`
                      : `${inn.total_runs}/${inn.wickets} (${inn.overs_display})`}
                  </div>
                </div>
              ))}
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

        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#1C2B4A]/70 pt-3 text-xs text-slate-400">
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
      </section>

      {/* Live Batters, Bowler & Current Over */}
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
                          {player?.full_name ?? "Batter"}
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
                <span className="font-semibold text-white">
                  {currentBowlerId
                    ? playersById[currentBowlerId]?.full_name ?? "Bowler"
                    : "Awaiting selection"}
                </span>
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

          {/* This Over + Partnership */}
          <div className="space-y-4 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5 lg:col-span-5">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                {currentOverSummary
                  ? `Over ${currentOverSummary.overNumber} (${currentOverSummary.runsInOver} runs)`
                  : "Current Over"}
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {currentOverSummary ? (
                  currentOverSummary.balls.map((b) => (
                    <span
                      key={b.id}
                      className={`inline-flex h-9 min-w-[2.25rem] items-center justify-center rounded-xl border px-2 font-mono text-xs font-bold tabular-nums ${
                        b.isWicket
                          ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                          : b.isBoundarySix
                            ? "border-[#D4AF37] bg-[#D4AF37] text-[#050811]"
                            : b.isBoundaryFour
                              ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                              : "border-[#1C2B4A] bg-[#131E36] text-slate-100"
                      }`}
                    >
                      {b.label}
                    </span>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">
                    No deliveries bowled yet in this innings.
                  </p>
                )}
              </div>
            </div>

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

      {/* Ball-by-Ball Commentary */}
      <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
        <div className="mb-4 flex items-center justify-between border-b border-[#1C2B4A] pb-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Live Ball-by-Ball Commentary
          </h2>
          <span className="text-xs text-slate-400">
            Latest {recentBalls.length} deliveries
          </span>
        </div>

        {recentBalls.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Commentary will stream here as each ball is delivered.
          </p>
        ) : (
          <div className="space-y-2.5">
            {recentBalls.map((ball) => (
              <div
                key={ball.id}
                className="flex items-start gap-3 rounded-xl border border-[#1C2B4A]/70 bg-[#080E1C] p-3"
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
                      <span>
                        {entry.batting_order}.{" "}
                        {entry.player?.full_name ?? "Player"}
                        {entry.is_captain && (
                          <span className="ml-1.5 text-[#D4AF37]">(C)</span>
                        )}
                        {entry.is_wicketkeeper && (
                          <span className="ml-1 text-sky-400">(WK)</span>
                        )}
                      </span>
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
