import { Trophy } from "lucide-react";
import { getPointsTable } from "@/lib/supabase/queries";
import { ExportPointsTableButton } from "@/components/cricket/ReportExportButtons";

export const dynamic = "force-dynamic";

export default async function PointsTablePage() {
  const rows = await getPointsTable();

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1C2B4A] pb-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
            Standings &amp; Net Run Rate
          </span>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-white">
            <Trophy className="h-6 w-6 text-[#D4AF37]" />
            Points Table
          </h1>
        </div>
        {rows.length > 0 && <ExportPointsTableButton rows={rows} />}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-10 text-center">
          <p className="text-sm font-semibold text-slate-200">
            Standings will populate once the first tournament match concludes.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#1C2B4A] bg-[#0B1221]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#1C2B4A] bg-[#0E172A] text-[11px] uppercase text-slate-400">
                  <th className="px-5 py-3.5">#</th>
                  <th className="px-3 py-3.5">Team</th>
                  <th className="px-3 py-3.5 text-right">P</th>
                  <th className="px-3 py-3.5 text-right">W</th>
                  <th className="px-3 py-3.5 text-right">L</th>
                  <th className="px-3 py-3.5 text-right">T</th>
                  <th className="px-3 py-3.5 text-right">NR</th>
                  <th className="px-3 py-3.5 text-right">NRR</th>
                  <th className="px-5 py-3.5 text-right">PTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C2B4A]/50">
                {rows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-[#131E36]/40">
                    <td className="px-5 py-3.5 font-mono font-bold text-[#D4AF37]">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3.5 font-semibold text-white">
                      {row.team?.name ?? "Team"}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                      {row.played}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-emerald-300 tabular-nums">
                      {row.won}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-rose-300 tabular-nums">
                      {row.lost}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                      {row.tied}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                      {row.no_result}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-slate-200 tabular-nums">
                      {Number(row.net_run_rate) >= 0 ? "+" : ""}
                      {Number(row.net_run_rate).toFixed(3)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-sm font-black text-[#F6DC82] tabular-nums">
                      {row.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
