import Link from "next/link";
import { Calendar, FileSpreadsheet, MapPin, Radio } from "lucide-react";
import type { Match, MatchInnings } from "@/types/cricket";
import { computeMatchSituation } from "@/lib/cricket/match-situation";
import { formatMatchDate } from "@/lib/utils";

interface MatchCardProps {
  match: Match;
  innings: MatchInnings[];
}

const STATUS_BADGE: Record<
  Match["status"],
  { label: string; className: string }
> = {
  live: {
    label: "LIVE",
    className:
      "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  innings_break: {
    label: "INNINGS BREAK",
    className: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  paused: {
    label: "PAUSED",
    className: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  toss: {
    label: "TOSS",
    className: "border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F6DC82]",
  },
  upcoming: {
    label: "UPCOMING",
    className: "border-slate-600/60 bg-slate-800/70 text-slate-300",
  },
  completed: {
    label: "RESULT",
    className: "border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F6DC82]",
  },
  abandoned: {
    label: "ABANDONED",
    className: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
};

export function MatchCard({ match, innings }: MatchCardProps) {
  const badge = STATUS_BADGE[match.status] ?? STATUS_BADGE.upcoming;
  const isLive = match.status === "live" || match.status === "innings_break";

  const getTeamScore = (teamId: string) => {
    const teamInnings = innings.filter((i) => i.batting_team_id === teamId);
    if (teamInnings.length === 0) return null;
    return teamInnings
      .map((i) => `${i.total_runs}/${i.wickets} (${i.overs_display})`)
      .join(" & ");
  };

  const scoreA = getTeamScore(match.team_a_id);
  const scoreB = getTeamScore(match.team_b_id);
  const situation = computeMatchSituation({ match, innings });

  return (
    <div className="group relative flex flex-col justify-between rounded-2xl border border-[#1C2B4A] bg-gradient-to-b from-[#0E172A] to-[#080E1C] p-5 transition hover:border-[#D4AF37]/45 hover:shadow-[0_14px_40px_rgba(0,0,0,0.45)]">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {match.match_name} • {match.overs_per_innings} Ov
          </span>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wider ${badge.className}`}
          >
            {isLive && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-live-dot" />
            )}
            {badge.label}
          </span>
        </div>

        <div className="mt-4 space-y-3">
          {/* Team A */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 text-xs font-bold text-white"
                style={{
                  backgroundColor: `${match.team_a?.primary_color ?? "#D4AF37"}26`,
                }}
              >
                {match.team_a?.short_name ?? "TA"}
              </span>
              <span className="truncate text-sm font-semibold text-white">
                {match.team_a?.name ?? "Team A"}
              </span>
            </div>
            <span className="shrink-0 font-mono text-sm font-bold text-white tabular-nums">
              {scoreA ?? "—"}
            </span>
          </div>

          {/* Team B */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 text-xs font-bold text-white"
                style={{
                  backgroundColor: `${match.team_b?.primary_color ?? "#38BDF8"}26`,
                }}
              >
                {match.team_b?.short_name ?? "TB"}
              </span>
              <span className="truncate text-sm font-semibold text-white">
                {match.team_b?.name ?? "Team B"}
              </span>
            </div>
            <span className="shrink-0 font-mono text-sm font-bold text-white tabular-nums">
              {scoreB ?? "—"}
            </span>
          </div>
        </div>

        <div className="mt-4 border-t border-[#1C2B4A]/70 pt-3">
          {match.result_summary ? (
            <p className="text-xs font-semibold text-[#F6DC82]">
              {match.result_summary}
            </p>
          ) : innings.length > 0 ? (
            <p className="text-xs font-semibold text-[#F6DC82]">
              {situation.headline}
            </p>
          ) : match.toss_winner ? (
            <p className="text-xs text-slate-300">
              {match.toss_winner.name} won the toss and elected to{" "}
              {match.toss_decision} first
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3 text-[#D4AF37]" />
                {formatMatchDate(match.match_date)}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-[#D4AF37]" />
                {match.venue}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Link
          href={`/matches/${match.id}`}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#D4AF37] px-3 py-2 text-xs font-bold text-[#050811] transition hover:bg-[#F6DC82]"
        >
          {isLive && <Radio className="h-3.5 w-3.5" />}
          {isLive ? "Watch Live" : "Match Center"}
        </Link>
        <Link
          href={`/matches/${match.id}/scorecard`}
          className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#1C2B4A] bg-[#0B1221] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#D4AF37]/50 hover:text-[#F6DC82]"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-[#D4AF37]" />
          Scorecard
        </Link>
      </div>
    </div>
  );
}
