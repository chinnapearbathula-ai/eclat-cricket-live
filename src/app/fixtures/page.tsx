import Link from "next/link";
import { Calendar, MapPin } from "lucide-react";
import { getTournamentFixtures } from "@/lib/supabase/queries";
import { formatMatchDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function FixturesPage() {
  const fixtures = await getTournamentFixtures();

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-[#1C2B4A] pb-4">
        <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
          ECLAT Annual Day Sports Event
        </span>
        <h1 className="mt-1 text-2xl font-extrabold text-white">
          Tournament Fixtures
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Official schedule of group stage and knockout fixtures.
        </p>
      </div>

      {fixtures.length === 0 ? (
        <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-10 text-center">
          <p className="text-sm font-semibold text-slate-200">
            No tournament fixtures published yet.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Fixtures appear automatically when matches are created by Admin.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {fixtures.map((fx) => (
            <div
              key={fx.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                  <span>Match #{fx.fixture_number}</span>
                  <span>•</span>
                  <span>{fx.stage}</span>
                  <span className="rounded-full border border-[#1C2B4A] bg-[#131E36] px-2 py-0.5 text-[10px] text-slate-200">
                    {fx.status.toUpperCase()}
                  </span>
                </div>
                <h2 className="text-base font-bold text-white">
                  {fx.team_a?.name ?? "TBD"} vs {fx.team_b?.name ?? "TBD"}
                </h2>
                <div className="flex flex-wrap gap-4 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-[#D4AF37]" />
                    {formatMatchDate(fx.scheduled_at)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
                    {fx.venue}
                  </span>
                </div>
              </div>

              {fx.match_id && (
                <Link
                  href={`/matches/${fx.match_id}`}
                  className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#050811] hover:bg-[#F6DC82]"
                >
                  Open Match Center
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
