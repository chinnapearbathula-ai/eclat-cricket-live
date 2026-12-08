"use client";

import { FileSpreadsheet } from "lucide-react";
import type { PointsTableRow } from "@/types/cricket";
import type { PlayerAggregateStat } from "@/lib/supabase/queries";
import {
  exportPlayerStatsExcel,
  exportPointsTableExcel,
} from "@/lib/export/scorecard-export";

export function ExportPlayerStatsButton({
  stats,
}: {
  stats: PlayerAggregateStat[];
}) {
  return (
    <button
      type="button"
      onClick={() => exportPlayerStatsExcel(stats)}
      className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#050811] transition hover:bg-[#F6DC82]"
    >
      <FileSpreadsheet className="h-4 w-4" />
      Export Excel
    </button>
  );
}

export function ExportPointsTableButton({ rows }: { rows: PointsTableRow[] }) {
  return (
    <button
      type="button"
      onClick={() => exportPointsTableExcel(rows)}
      className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#050811] transition hover:bg-[#F6DC82]"
    >
      <FileSpreadsheet className="h-4 w-4" />
      Export Excel
    </button>
  );
}
