import Link from "next/link";
import { Calendar, Radio, Trophy } from "lucide-react";

export function EmptyEventState() {
  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/35 bg-gradient-to-br from-[#0E172A] via-[#09101E] to-[#050811] p-8 sm:p-14 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
        {/* Stadium Floodlights & Pitch Vector Backdrop */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 500"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
        >
          <defs>
            <radialGradient id="stadiumGlow" cx="50%" cy="62%" r="55%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#D4AF37" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#050811" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="floodL" cx="15%" cy="10%" r="45%">
              <stop offset="0%" stopColor="#F6DC82" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#050811" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="floodR" cx="85%" cy="10%" r="45%">
              <stop offset="0%" stopColor="#F6DC82" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#050811" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="1200" height="500" fill="url(#stadiumGlow)" />
          <rect width="1200" height="500" fill="url(#floodL)" />
          <rect width="1200" height="500" fill="url(#floodR)" />
          {/* Stadium Outfield & 30-Yard Ring */}
          <ellipse
            cx="600"
            cy="370"
            rx="460"
            ry="150"
            fill="none"
            stroke="#D4AF37"
            strokeOpacity="0.35"
            strokeWidth="2"
          />
          <ellipse
            cx="600"
            cy="370"
            rx="240"
            ry="78"
            fill="none"
            stroke="#34d399"
            strokeOpacity="0.28"
            strokeDasharray="6 6"
            strokeWidth="1.5"
          />
          {/* Pitch Strip */}
          <rect
            x="578"
            y="320"
            width="44"
            height="100"
            rx="4"
            fill="#D4AF37"
            fillOpacity="0.14"
            stroke="#D4AF37"
            strokeOpacity="0.4"
          />
        </svg>

        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#D4AF37]/15 blur-3xl" />

        <div className="relative mx-auto max-w-3xl text-center">
          <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.22em] text-[#F6DC82]">
            <Trophy className="h-3.5 w-3.5 text-[#D4AF37]" />
            Annual Day Sports Event
          </div>
          <h1 className="text-4xl font-black tracking-tight text-white sm:text-6xl">
            ECLAT <span className="text-[#D4AF37]">CRICKET</span>
          </h1>
          <p className="mt-5 text-lg font-extrabold tracking-widest text-slate-100 sm:text-2xl">
            NO MATCH STARTED YET
          </p>
          <p className="mt-2 text-sm font-medium text-slate-300 sm:text-base">
            Stay Tuned for Live Cricket Action.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#1C2B4A] bg-[#0B1221]/90 px-4 py-2.5 text-xs font-medium text-slate-200 backdrop-blur">
              <Radio className="h-3.5 w-3.5 text-[#D4AF37]" />
              Real-time score updates &amp; broadcast animations activate automatically
            </div>
            <Link
              href="/fixtures"
              className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/15 px-4 py-2.5 text-xs font-bold text-[#F6DC82] transition hover:bg-[#D4AF37]/25"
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
