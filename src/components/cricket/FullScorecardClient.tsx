"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Award, Download, FileSpreadsheet, FileText } from "lucide-react";
import { useRealtimeMatch } from "./RealtimeMatchProvider";
import { recomputeInningsState } from "@/lib/cricket/engine";
import {
  exportScorecardExcel,
  exportScorecardPdf,
} from "@/lib/export/scorecard-export";
import { formatMatchDate } from "@/lib/utils";

export function FullScorecardClient() {
  const { bundle } = useRealtimeMatch();
  const { match, innings, ballEvents, playersById, teamsById } = bundle;
  const [selectedInningsId, setSelectedInningsId] = useState<string>(
    innings[0]?.id ?? ""
  );

  const activeInn =
    innings.find((i) => i.id === selectedInningsId) ?? innings[0] ?? null;

  const innBalls = activeInn
    ? ballEvents.filter((b) => b.innings_id === activeInn.id)
    : [];

  const computed = activeInn
    ? recomputeInningsState({
        match,
        innings: activeInn,
        ballEvents: innBalls,
        playersById,
      })
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
        <div>
          <Link
            href={`/matches/${match.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37] hover:text-[#F6DC82]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Live Match Center
          </Link>
          <h1 className="mt-1.5 text-xl font-extrabold text-white sm:text-2xl">
            {match.team_a?.name} vs {match.team_b?.name} — Full Scorecard
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {match.match_name} • {match.venue} • {formatMatchDate(match.match_date)}
          </p>
          {match.result_summary && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
              <Award className="h-3.5 w-3.5" />
              {match.result_summary}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportScorecardPdf(bundle)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-4 py-2 text-xs font-bold text-[#F6DC82] transition hover:bg-[#D4AF37]/25"
          >
            <FileText className="h-4 w-4" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => exportScorecardExcel(bundle)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#050811] transition hover:bg-[#F6DC82]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Innings Tabs */}
      {innings.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {innings.map((inn) => {
            const teamName =
              teamsById[inn.batting_team_id]?.short_name ?? `Inn ${inn.innings_number}`;
            const isSelected = inn.id === activeInn?.id;
            return (
              <button
                key={inn.id}
                type="button"
                onClick={() => setSelectedInningsId(inn.id)}
                className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${
                  isSelected
                    ? "border-[#D4AF37] bg-[#D4AF37] text-[#050811]"
                    : "border-[#1C2B4A] bg-[#0B1221] text-slate-200 hover:border-[#D4AF37]/40"
                }`}
              >
                Inn {inn.innings_number}: {teamName} ({inn.total_runs}/{inn.wickets} •{" "}
                {inn.overs_display} ov)
              </button>
            );
          })}
        </div>
      )}

      {!activeInn || !computed ? (
        <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-10 text-center text-sm text-slate-400">
          Scorecard details will appear once the first innings begins.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Batting Table */}
          <section className="overflow-hidden rounded-2xl border border-[#1C2B4A] bg-[#0B1221]">
            <div className="flex items-center justify-between border-b border-[#1C2B4A] bg-[#0E172A] px-5 py-3">
              <h2 className="text-sm font-bold text-white">
                {teamsById[activeInn.batting_team_id]?.name ?? "Batting"} — Batting
              </h2>
              <span className="font-mono text-sm font-bold text-[#F6DC82] tabular-nums">
                {computed.totalRuns}/{computed.wickets} ({computed.oversDisplay} Ov)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1C2B4A] text-[11px] uppercase text-slate-400">
                    <th className="px-5 py-3">Batter</th>
                    <th className="px-3 py-3">Dismissal</th>
                    <th className="px-3 py-3 text-right">R</th>
                    <th className="px-3 py-3 text-right">B</th>
                    <th className="px-3 py-3 text-right">4s</th>
                    <th className="px-3 py-3 text-right">6s</th>
                    <th className="px-5 py-3 text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C2B4A]/50">
                  {computed.battingScorecards.map((row) => (
                    <tr key={row.player_id} className="hover:bg-[#131E36]/40">
                      <td className="px-5 py-3 font-semibold text-white">
                        {playersById[row.player_id]?.full_name ?? "Batter"}
                      </td>
                      <td className="px-3 py-3 text-slate-400">
                        {row.dismissal_text}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-white tabular-nums">
                        {row.runs}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {row.balls_faced}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {row.fours}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {row.sixes}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {row.strike_rate.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1C2B4A] bg-[#080E1C] px-5 py-3 text-xs text-slate-300">
              <span>
                Extras:{" "}
                <strong className="text-white">{computed.extrasTotal}</strong> (wd{" "}
                {computed.extrasWides}, nb {computed.extrasNoBalls}, b{" "}
                {computed.extrasByes}, lb {computed.extrasLegByes}, pen{" "}
                {computed.extrasPenalty})
              </span>
              <span>
                Run Rate:{" "}
                <strong className="font-mono text-[#F6DC82]">
                  {computed.currentRunRate.toFixed(2)}
                </strong>
              </span>
            </div>
          </section>

          {/* Bowling Table */}
          <section className="overflow-hidden rounded-2xl border border-[#1C2B4A] bg-[#0B1221]">
            <div className="border-b border-[#1C2B4A] bg-[#0E172A] px-5 py-3">
              <h2 className="text-sm font-bold text-white">
                {teamsById[activeInn.bowling_team_id]?.name ?? "Bowling"} — Bowling
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1C2B4A] text-[11px] uppercase text-slate-400">
                    <th className="px-5 py-3">Bowler</th>
                    <th className="px-3 py-3 text-right">O</th>
                    <th className="px-3 py-3 text-right">M</th>
                    <th className="px-3 py-3 text-right">R</th>
                    <th className="px-3 py-3 text-right">W</th>
                    <th className="px-3 py-3 text-right">WD</th>
                    <th className="px-3 py-3 text-right">NB</th>
                    <th className="px-5 py-3 text-right">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C2B4A]/50">
                  {computed.bowlingScorecards.map((bw) => (
                    <tr key={bw.player_id} className="hover:bg-[#131E36]/40">
                      <td className="px-5 py-3 font-semibold text-white">
                        {playersById[bw.player_id]?.full_name ?? "Bowler"}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {bw.overs_display}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {bw.maidens}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {bw.runs_conceded}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-[#D4AF37] tabular-nums">
                        {bw.wickets}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-400 tabular-nums">
                        {bw.wides}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-400 tabular-nums">
                        {bw.no_balls}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {bw.economy.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Fall of Wickets & Partnerships */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                Fall of Wickets
              </h2>
              {computed.fallOfWickets.length === 0 ? (
                <p className="text-xs text-slate-400">No wickets fallen.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {computed.fallOfWickets.map((fow) => (
                    <div
                      key={fow.wicket_number}
                      className="rounded-xl border border-[#1C2B4A] bg-[#080E1C] px-3 py-2 text-xs"
                    >
                      <span className="font-mono font-bold text-[#F6DC82]">
                        {fow.wicket_number}-{fow.score_at_fall}
                      </span>{" "}
                      <span className="text-white">
                        ({playersById[fow.player_id]?.full_name ?? "Batter"},{" "}
                        {fow.over_display} ov)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                Partnerships
              </h2>
              {computed.partnerships.length === 0 ? (
                <p className="text-xs text-slate-400">No partnership records yet.</p>
              ) : (
                <div className="space-y-2">
                  {computed.partnerships.map((p) => (
                    <div
                      key={p.wicket_number}
                      className="flex items-center justify-between rounded-xl border border-[#1C2B4A] bg-[#080E1C] px-3 py-2 text-xs"
                    >
                      <span className="text-slate-200">
                        <strong className="text-[#D4AF37]">
                          {p.wicket_number}w:
                        </strong>{" "}
                        {playersById[p.batter1_id]?.full_name ?? "Batter 1"} (
                        {p.batter1_runs}) &{" "}
                        {playersById[p.batter2_id]?.full_name ?? "Batter 2"} (
                        {p.batter2_runs})
                      </span>
                      <span className="font-mono font-bold text-white tabular-nums">
                        {p.total_runs} ({p.balls})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Over-by-Over Summary */}
          <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                Over-by-Over Summary
              </h2>
              <Download className="h-3.5 w-3.5 text-slate-500" />
            </div>
            {computed.overSummaries.length === 0 ? (
              <p className="text-xs text-slate-400">No overs recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {computed.overSummaries.map((ov) => (
                  <div
                    key={ov.overNumber}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1C2B4A]/70 bg-[#080E1C] px-4 py-2.5"
                  >
                    <div className="text-xs">
                      <span className="font-mono font-bold text-[#F6DC82]">
                        Over {ov.overNumber}
                      </span>{" "}
                      <span className="text-slate-400">({ov.bowlerName})</span>
                      {ov.isMaiden && (
                        <span className="ml-2 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                          MAIDEN
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ov.balls.map((b) => (
                        <span
                          key={b.id}
                          className="rounded-md border border-[#1C2B4A] bg-[#131E36] px-2 py-0.5 font-mono text-[11px] font-semibold text-white"
                        >
                          {b.label}
                        </span>
                      ))}
                      <span className="ml-2 font-mono text-xs font-bold text-[#D4AF37]">
                        = {ov.runsInOver}r
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
