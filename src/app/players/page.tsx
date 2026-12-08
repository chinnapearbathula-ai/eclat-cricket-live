import Link from "next/link";
import { Users } from "lucide-react";
import { getPlayerStatistics } from "@/lib/supabase/queries";
import { ExportPlayerStatsButton } from "@/components/cricket/ReportExportButtons";

export const dynamic = "force-dynamic";

export default async function PlayerStatisticsPage() {
  const stats = await getPlayerStatistics();

  const topBatters = [...stats]
    .filter((s) => s.runs > 0 || s.inningsBatted > 0)
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 5);
  const topBowlers = [...stats]
    .filter((s) => s.wickets > 0 || s.ballsBowled > 0)
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
    .slice(0, 5);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1C2B4A] pb-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
            ECLAT Player Leaderboard
          </span>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-white">
            <Users className="h-6 w-6 text-[#D4AF37]" />
            Player Statistics
          </h1>
        </div>

        {stats.length > 0 && <ExportPlayerStatsButton stats={stats} />}
      </div>

      {stats.length === 0 ? (
        <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-10 text-center">
          <p className="text-sm font-semibold text-slate-200">
            No players registered yet.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Player batting, bowling, and fielding statistics update automatically after every match.
          </p>
        </div>
      ) : (
        <>
          {(topBatters.length > 0 || topBowlers.length > 0) && (
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
                <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                  Leading Run Scorers
                </h2>
                <div className="space-y-2">
                  {topBatters.map((s, idx) => (
                    <div
                      key={s.player.id}
                      className="flex items-center justify-between rounded-xl border border-[#1C2B4A] bg-[#080E1C] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="mr-2 font-mono font-bold text-[#D4AF37]">
                          {idx + 1}.
                        </span>
                        <Link
                          href={`/players/${s.player.id}`}
                          className="font-semibold text-white hover:text-[#F6DC82]"
                        >
                          {s.player.full_name}
                        </Link>
                        <span className="ml-2 text-slate-400">
                          ({s.team?.short_name ?? "ECLAT"})
                        </span>
                      </div>
                      <span className="font-mono font-bold text-[#F6DC82] tabular-nums">
                        {s.runs} runs (SR {s.strikeRate.toFixed(1)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
                <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                  Leading Wicket Takers
                </h2>
                <div className="space-y-2">
                  {topBowlers.map((s, idx) => (
                    <div
                      key={s.player.id}
                      className="flex items-center justify-between rounded-xl border border-[#1C2B4A] bg-[#080E1C] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="mr-2 font-mono font-bold text-[#D4AF37]">
                          {idx + 1}.
                        </span>
                        <Link
                          href={`/players/${s.player.id}`}
                          className="font-semibold text-white hover:text-[#F6DC82]"
                        >
                          {s.player.full_name}
                        </Link>
                        <span className="ml-2 text-slate-400">
                          ({s.team?.short_name ?? "ECLAT"})
                        </span>
                      </div>
                      <span className="font-mono font-bold text-[#F6DC82] tabular-nums">
                        {s.wickets} wkts (Econ {s.economy.toFixed(2)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-[#1C2B4A] bg-[#0B1221]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1C2B4A] bg-[#0E172A] text-[11px] uppercase text-slate-400">
                    <th className="px-5 py-3.5">Player</th>
                    <th className="px-3 py-3.5">Emp ID</th>
                    <th className="px-3 py-3.5">Team</th>
                    <th className="px-3 py-3.5 text-right">Mat</th>
                    <th className="px-3 py-3.5 text-right">Runs</th>
                    <th className="px-3 py-3.5 text-right">Avg</th>
                    <th className="px-3 py-3.5 text-right">SR</th>
                    <th className="px-3 py-3.5 text-right">Wkts</th>
                    <th className="px-3 py-3.5 text-right">Best</th>
                    <th className="px-3 py-3.5 text-right">Econ</th>
                    <th className="px-3 py-3.5 text-right">Ct/RO/St</th>
                    <th className="px-5 py-3.5 text-right">POTM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C2B4A]/50">
                  {stats.map((s) => (
                    <tr key={s.player.id} className="hover:bg-[#131E36]/40">
                      <td className="px-5 py-3 font-semibold text-white">
                        <Link
                          href={`/players/${s.player.id}`}
                          className="text-white underline-offset-4 hover:text-[#F6DC82] hover:underline"
                        >
                          {s.player.full_name}
                        </Link>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-400">
                        {s.player.employee_id}
                      </td>
                      <td className="px-3 py-3 text-slate-300">
                        {s.team?.name ?? "Unassigned"}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {s.matches}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-white tabular-nums">
                        {s.runs}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {s.average.toFixed(1)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {s.strikeRate.toFixed(1)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-[#D4AF37] tabular-nums">
                        {s.wickets}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {s.bestBowling}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {s.economy.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {s.catches}/{s.runOuts}/{s.stumpings}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-bold text-[#F6DC82] tabular-nums">
                        {s.potmAwards}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
