"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Award, Flame, Shield, Sparkles, Target, Trophy, Users } from "lucide-react";
import type {
  AwardCategoryResult,
  AwardWinnerEntry,
  MatchAwardsSummary,
} from "@/types/cricket";

interface MatchAwardsSectionProps {
  awards: MatchAwardsSummary | null | undefined;
  compact?: boolean;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "EC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function PlayerAvatar({
  player,
  accentClass,
  sizeClass,
}: {
  player: AwardWinnerEntry;
  accentClass: string;
  sizeClass: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (player.photoUrl && !imgFailed) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-2xl border ${accentClass} bg-[#081022] ${sizeClass}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={player.photoUrl}
          alt={player.playerName}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-label={player.playerName}
      className={`relative flex shrink-0 items-center justify-center rounded-2xl border ${accentClass} bg-gradient-to-br from-[#16223C] to-[#080F1E] font-extrabold tracking-wider text-[#F6DC82] shadow-inner ${sizeClass}`}
    >
      {getInitials(player.playerName)}
    </div>
  );
}

interface StatCell {
  label: string;
  value: string | number;
  highlight?: boolean;
}

function AwardCard({
  title,
  subtitle,
  result,
  variant,
  compact,
  delayIndex,
  getStats,
}: {
  title: string;
  subtitle: string;
  result: AwardCategoryResult;
  variant: "gold" | "silver" | "emerald";
  compact?: boolean;
  delayIndex: number;
  getStats: (winner: AwardWinnerEntry) => StatCell[];
}) {
  const prefersReducedMotion = useReducedMotion();

  const styles =
    variant === "gold"
      ? {
          border: "border-[#D4AF37]/50",
          bg: "bg-gradient-to-b from-[#171B2C] via-[#0E1628] to-[#070C17]",
          glow: "shadow-[0_0_40px_-14px_rgba(212,175,55,0.45)]",
          badge: "border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F6DC82]",
          avatarBorder: "border-[#D4AF37]/60",
          iconBg: "bg-[#D4AF37]/20 text-[#F6DC82]",
          statHighlight: "text-[#F6DC82]",
          Icon: Trophy,
        }
      : variant === "silver"
        ? {
            border: "border-slate-300/35",
            bg: "bg-gradient-to-b from-[#131C30] via-[#0C1425] to-[#070C17]",
            glow: "shadow-[0_0_32px_-16px_rgba(203,213,225,0.35)]",
            badge: "border-slate-300/35 bg-slate-300/10 text-slate-200",
            avatarBorder: "border-slate-300/50",
            iconBg: "bg-slate-300/15 text-slate-200",
            statHighlight: "text-slate-100",
            Icon: Flame,
          }
        : {
            border: "border-emerald-400/35",
            bg: "bg-gradient-to-b from-[#0E1E2B] via-[#0A1525] to-[#070C17]",
            glow: "shadow-[0_0_32px_-16px_rgba(52,211,153,0.35)]",
            badge: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
            avatarBorder: "border-emerald-400/50",
            iconBg: "bg-emerald-500/15 text-emerald-300",
            statHighlight: "text-emerald-300",
            Icon: Target,
          };

  const Icon = styles.Icon;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.35,
        delay: prefersReducedMotion ? 0 : delayIndex * 0.08,
        ease: "easeOut",
      }}
      className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border ${styles.border} ${styles.bg} ${styles.glow} ${
        compact ? "p-4" : "p-5"
      }`}
    >
      <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-white/[0.03] blur-2xl" />

      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${styles.iconBg}`}>
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-slate-300">
              {title}
            </p>
            <p className="text-[11px] text-slate-400">{subtitle}</p>
          </div>
        </div>

        {result.isJoint && (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${styles.badge}`}
          >
            <Users className="h-3 w-3" />
            Joint ({result.winners.length})
          </span>
        )}
      </div>

      {result.winners.length === 0 ? (
        <div className="mt-4 rounded-xl border border-white/10 bg-black/25 p-4 text-center text-xs text-slate-400">
          No eligible player stats recorded yet.
        </div>
      ) : (
        <div className={`mt-4 space-y-3`}>
          {result.winners.map((winner) => {
            const stats = getStats(winner);
            return (
              <div
                key={winner.playerId}
                className="rounded-xl border border-white/10 bg-black/25 p-3.5"
              >
                <div className="flex items-center gap-3">
                  <PlayerAvatar
                    player={winner}
                    accentClass={styles.avatarBorder}
                    sizeClass={compact ? "h-12 w-12 text-sm" : "h-14 w-14 text-base"}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-extrabold text-white">
                      {winner.playerName}
                    </p>
                    <p className="truncate text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {winner.teamName}
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {stats.map((cell) => (
                    <div
                      key={cell.label}
                      className="rounded-lg border border-white/5 bg-[#080F1E]/90 px-2.5 py-2 text-center"
                    >
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {cell.label}
                      </p>
                      <p
                        className={`mt-0.5 text-sm font-extrabold tabular-nums ${
                          cell.highlight ? styles.statHighlight : "text-white"
                        }`}
                      >
                        {cell.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}

export function MatchAwardsSection({ awards, compact = false }: MatchAwardsSectionProps) {
  if (!awards) return null;

  const hasAnyWinner =
    awards.playerOfTheMatch.winners.length > 0 ||
    awards.bestBatsman.winners.length > 0 ||
    awards.bestBowler.winners.length > 0;

  if (!hasAnyWinner) return null;

  return (
    <section
      aria-label="Automatic T10 Match Awards"
      className={`rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-b from-[#0E172A]/95 to-[#060B16]/95 ${
        compact ? "p-4" : "p-5 sm:p-6"
      }`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F6DC82]">
            <Award className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold uppercase tracking-[0.14em] text-[#F6DC82] sm:text-base">
              Match Awards — T10 Official Points
            </h2>
            <p className="text-xs text-slate-400">
              Aggregated across all {awards.inningsCount} innings (
              {awards.matchFormat === "four_innings" ? "2 innings per team" : "1 innings per team"})
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F6DC82]">
          <Sparkles className="h-3 w-3" />
          Auto-Calculated
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <AwardCard
          title="Player of the Match"
          subtitle="Batting + Bowling + Fielding"
          result={awards.playerOfTheMatch}
          variant="gold"
          compact={compact}
          delayIndex={0}
          getStats={(w) => [
            { label: "Total Pts", value: w.totalPoints, highlight: true },
            { label: "Bat Pts", value: w.battingPoints },
            { label: "Bowl Pts", value: w.bowlingPoints },
            { label: "Field Pts", value: w.fieldingPoints },
          ]}
        />

        <AwardCard
          title="Best Batsman"
          subtitle="Accumulated Batting Points"
          result={awards.bestBatsman}
          variant="silver"
          compact={compact}
          delayIndex={1}
          getStats={(w) => [
            { label: "Bat Pts", value: w.battingPoints, highlight: true },
            { label: "Runs", value: w.runs },
            { label: "4s", value: w.boundaries },
            { label: "6s", value: w.sixes },
          ]}
        />

        <AwardCard
          title="Best Bowler"
          subtitle="Accumulated Bowling Points"
          result={awards.bestBowler}
          variant="emerald"
          compact={compact}
          delayIndex={2}
          getStats={(w) => [
            { label: "Bowl Pts", value: w.bowlingPoints, highlight: true },
            { label: "Wickets", value: w.wickets },
            { label: "Overs", value: w.oversDisplay },
            { label: "Maidens", value: w.maidens },
          ]}
        />
      </div>

      {!compact && (
        <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-400">
          <Shield className="h-3.5 w-3.5 text-[#D4AF37]" />
          <span>
            T10 Rules: Bat (+1/run, +2 XI, +1 four, +2 six, +8 30s, +16 50s) • Bowl (+20 wkt excl. run-out, +8 2W, +16 3W, +10 maiden) • Field (+6 catch, +8 stumping/run-out).
          </span>
        </div>
      )}
    </section>
  );
}
