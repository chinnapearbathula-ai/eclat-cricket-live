import Link from "next/link";
import { Calendar, Radio, Trophy } from "lucide-react";

export function EmptyEventState() {
  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#0E172A] via-[#09101E] to-[#050811] p-8 sm:p-12 shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#D4AF37]/10 blur-3xl" />
        <div className="relative mx-auto max-w-3xl text-center">
          <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#F6DC82]">
            <Trophy className="h-3.5 w-3.5 text-[#D4AF37]" />
            Annual Day Sports Event
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            ECLAT <span className="text-[#D4AF37]">Cricket</span>
          </h1>
          <p className="mt-4 text-lg font-semibold text-slate-200 sm:text-xl">
            No Match Started Yet
          </p>
          <p className="mt-2 text-sm text-slate-400 sm:text-base">
            Stay Tuned for Live Cricket Action
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#1C2B4A] bg-[#0B1221] px-4 py-2.5 text-xs font-medium text-slate-300">
              <Radio className="h-3.5 w-3.5 text-[#D4AF37]" />
              Real-time score updates activate automatically when a match begins
            </div>
            <Link
              href="/fixtures"
              className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-4 py-2.5 text-xs font-semibold text-[#F6DC82] transition hover:bg-[#D4AF37]/25"
            >
              <Calendar className="h-3.5 w-3.5" />
              View Tournament Fixtures
            </Link>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-6 sm:p-8">
        <div className="flex items-center justify-between border-b border-[#1C2B4A] pb-4">
          <div>
            <h2 className="text-lg font-bold text-white">Upcoming Match</h2>
            <p className="text-xs text-slate-400">
              Scheduled matches created by the ECLAT tournament desk will appear here automatically.
            </p>
          </div>
          <Link
            href="/upcoming"
            className="text-xs font-semibold text-[#D4AF37] hover:text-[#F6DC82]"
          >
            All Upcoming →
          </Link>
        </div>
        <div className="py-10 text-center">
          <p className="text-sm font-medium text-slate-300">
            No upcoming matches scheduled yet.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Official fixtures, team lineups, and live ball-by-ball coverage will be published here once announced.
          </p>
        </div>
      </section>
    </div>
  );
}
