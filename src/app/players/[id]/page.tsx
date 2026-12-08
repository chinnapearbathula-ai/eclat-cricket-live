import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Award, Shield, Trophy, User } from "lucide-react";
import { getPlayerProfile } from "@/lib/supabase/queries";
import { formatOvers } from "@/lib/cricket/engine";
import { formatShortDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PlayerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await getPlayerProfile(id);
  if (!profile) notFound();

  const { stats, history } = profile;
  const { player, team } = stats;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <Link
          href="/players"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37] hover:text-[#F6DC82]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Player Statistics
        </Link>
      </div>

      {/* Player Header Card */}
      <section className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/35 bg-gradient-to-br from-[#0F1930] via-[#091122] to-[#050811] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/15">
              <User className="h-8 w-8 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F6DC82]">
                  {player.playing_role}
                </span>
                <span className="font-mono text-xs text-slate-400">
                  Emp ID: {player.employee_id}
                </span>
                {player.jersey_number !== null && (
                  <span className="font-mono text-xs text-[#D4AF37]">
                    #{player.jersey_number}
                  </span>
                )}
              </div>
              <h1 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
                {player.full_name}
              </h1>
              <p className="mt-1 text-xs text-slate-300">
                {team?.name ?? "Unassigned Squad"} • {player.batting_style} •{" "}
                {player.bowling_style}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="rounded-2xl border border-[#1C2B4A] bg-[#080E1C] px-4 py-3 text-center">
              <div className="text-[10px] uppercase text-slate-400">Matches</div>
              <div className="font-mono text-xl font-black text-white">
                {stats.matches}
              </div>
            </div>
            <div className="rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-4 py-3 text-center">
              <div className="text-[10px] uppercase text-[#F6DC82]">
                POTM Awards
              </div>
              <div className="font-mono text-xl font-black text-[#F6DC82]">
                {stats.potmAwards}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Batting, Bowling, Fielding Career Grids */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
          <h2 className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
            <Trophy className="h-4 w-4" />
            Batting Career
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            {[
              ["Innings", stats.inningsBatted],
              ["Runs", stats.runs],
              ["Balls Faced", stats.ballsFaced],
              ["Highest Score", stats.highestScore],
              ["Average", stats.average.toFixed(2)],
              ["Strike Rate", stats.strikeRate.toFixed(2)],
              ["Fours (4s)", stats.fours],
              ["Sixes (6s)", stats.sixes],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-3"
              >
                <dt className="text-[10px] uppercase text-slate-400">{label}</dt>
                <dd className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                  {val}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
          <h2 className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
            <Shield className="h-4 w-4" />
            Bowling Career
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            {[
              ["Overs", formatOvers(stats.ballsBowled)],
              ["Wickets", stats.wickets],
              ["Runs Conceded", stats.runsConceded],
              ["Maidens", stats.maidens],
              ["Best Bowling", stats.bestBowling],
              ["Economy", stats.economy.toFixed(2)],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-3"
              >
                <dt className="text-[10px] uppercase text-slate-400">{label}</dt>
                <dd className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                  {val}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
          <h2 className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
            <Award className="h-4 w-4" />
            Fielding &amp; Honors
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            {[
              ["Catches", stats.catches],
              ["Run Outs", stats.runOuts],
              ["Stumpings", stats.stumpings],
              ["Player of Match", stats.potmAwards],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-3"
              >
                <dt className="text-[10px] uppercase text-slate-400">{label}</dt>
                <dd className="mt-0.5 font-mono text-base font-bold text-[#F6DC82] tabular-nums">
                  {val}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* Match-by-Match History */}
      <section className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
        <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
          Match Appearances
        </h2>
        {history.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No match appearances recorded yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {history.map((item) => (
              <Link
                key={item.matchId}
                href={`/matches/${item.matchId}/scorecard`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-4 transition hover:border-[#D4AF37]/50"
              >
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-bold text-[#D4AF37]">
                    <span>{item.matchName}</span>
                    <span>•</span>
                    <span className="text-slate-400">
                      {formatShortDate(item.matchDate)}
                    </span>
                    {item.isPotm && (
                      <span className="rounded bg-[#D4AF37]/20 px-1.5 py-0.5 text-[10px] text-[#F6DC82]">
                        POTM
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm font-semibold text-white">
                    vs {item.opponentName}
                  </p>
                  {item.resultSummary && (
                    <p className="text-xs text-slate-400">{item.resultSummary}</p>
                  )}
                </div>

                <div className="flex items-center gap-4 font-mono text-xs">
                  {item.battingRuns !== null && (
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400">BATTING</div>
                      <div className="font-bold text-white">
                        {item.battingRuns} ({item.battingBalls})
                      </div>
                    </div>
                  )}
                  {item.bowlingOvers !== null && (
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400">BOWLING</div>
                      <div className="font-bold text-[#F6DC82]">
                        {item.bowlingWickets}/{item.bowlingRuns} ({item.bowlingOvers})
                      </div>
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
