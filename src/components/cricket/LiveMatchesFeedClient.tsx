"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Match, MatchInnings } from "@/types/cricket";
import { MatchCard } from "./MatchCard";
import { MatchAwardsSection } from "./MatchAwardsSection";
import { EmptyEventState } from "./EmptyEventState";
import { Radio } from "lucide-react";

interface LiveMatchesFeedClientProps {
  initialMatches: Match[];
  initialInningsByMatch: Record<string, MatchInnings[]>;
  mode: "home" | "live" | "upcoming" | "completed" | "results";
}

export function LiveMatchesFeedClient({
  initialMatches,
  initialInningsByMatch,
  mode,
}: LiveMatchesFeedClientProps) {
  const [matches, setMatches] = useState<Match[]>(initialMatches);
  const [inningsByMatch, setInningsByMatch] = useState<
    Record<string, MatchInnings[]>
  >(initialInningsByMatch);
  const [realtimeStatus, setRealtimeStatus] = useState<
    "connected" | "connecting" | "offline"
  >("connecting");
  const hasLiveMatchesRef = useRef(
    initialMatches.some((m) =>
      ["live", "innings_break", "paused", "toss"].includes(m.status)
    )
  );

  useEffect(() => {
    setMatches(initialMatches);
    setInningsByMatch(initialInningsByMatch);
  }, [initialMatches, initialInningsByMatch]);

  useEffect(() => {
    hasLiveMatchesRef.current = matches.some((m) =>
      ["live", "innings_break", "paused", "toss"].includes(m.status)
    );
  }, [matches]);

  const fetchFeedNow = useCallback(async () => {
    try {
      const res = await fetch(`/api/public/matches?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        matches?: Match[];
        inningsByMatch?: Record<string, MatchInnings[]>;
      };
      if (json.matches) setMatches(json.matches);
      if (json.inningsByMatch) setInningsByMatch(json.inningsByMatch);
    } catch {
      // Ignore transient network glitches
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setRealtimeStatus("offline");
      return;
    }

    const channel = supabase
      .channel("public-matches-feed")
      .on("broadcast", { event: "feed_update" }, () => {
        void fetchFeedNow();
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matches" },
        () => {
          void fetchFeedNow();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "match_innings" },
        () => {
          void fetchFeedNow();
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("connected");
          void fetchFeedNow();
        } else if (status === "CLOSED" || status === "CHANNEL_ERROR") {
          setRealtimeStatus("offline");
        } else {
          setRealtimeStatus("connecting");
        }
      });

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void fetchFeedNow();
      }
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);

    const pollId = setInterval(() => {
      if (document.visibilityState === "visible" && hasLiveMatchesRef.current) {
        void fetchFeedNow();
      }
    }, 3000);

    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(pollId);
      supabase.removeChannel(channel);
    };
  }, [fetchFeedNow]);

  const liveMatches = matches.filter((m) =>
    ["live", "innings_break", "paused", "toss"].includes(m.status)
  );
  const upcomingMatches = matches.filter((m) => m.status === "upcoming");
  const completedMatches = matches.filter(
    (m) => m.status === "completed" || m.status === "abandoned"
  );

  if (mode === "home" && matches.length === 0) {
    return <EmptyEventState />;
  }

  const renderSection = (
    title: string,
    subtitle: string,
    list: Match[],
    emptyText: string
  ) => (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#1C2B4A] pb-3">
        <div>
          <h2 className="text-xl font-bold text-white">{title}</h2>
          <p className="text-xs text-slate-400">{subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1C2B4A] bg-[#0B1221] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
          <Radio
            className={`h-3 w-3 ${
              realtimeStatus === "connected"
                ? "text-emerald-400"
                : "text-amber-400"
            }`}
          />
          {realtimeStatus === "connected" ? "Live Sync Active" : "Auto Sync"}
        </span>
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-8 text-center">
          <p className="text-sm font-medium text-slate-300">{emptyText}</p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {list.map((m) => (
            <MatchCard
              key={m.id}
              match={m}
              innings={inningsByMatch[m.id] ?? []}
            />
          ))}
        </div>
      )}
    </section>
  );

  if (mode === "live") {
    return renderSection(
      "Live Matches",
      "Real-time ball-by-ball coverage from the ECLAT Cricket Arena",
      liveMatches,
      "No match is currently live. Check Upcoming Matches for scheduled fixtures."
    );
  }

  if (mode === "upcoming") {
    return renderSection(
      "Upcoming Matches",
      "Scheduled ECLAT Annual Day Cricket fixtures",
      upcomingMatches,
      "No upcoming matches scheduled yet."
    );
  }

  if (mode === "results") {
    return (
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#1C2B4A] pb-3">
          <div>
            <h2 className="text-xl font-bold text-white">
              Official Match Results
            </h2>
            <p className="text-xs text-slate-400">
              Final results, scorecards, and automatic T10 Player Awards
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1C2B4A] bg-[#0B1221] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            <Radio
              className={`h-3 w-3 ${
                realtimeStatus === "connected"
                  ? "text-emerald-400"
                  : "text-amber-400"
              }`}
            />
            {realtimeStatus === "connected" ? "Live Sync Active" : "Auto Sync"}
          </span>
        </div>

        {completedMatches.length === 0 ? (
          <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-8 text-center">
            <p className="text-sm font-medium text-slate-300">
              No matches have been completed yet.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {completedMatches.map((m) => (
              <div key={m.id} className="space-y-4">
                <MatchCard
                  match={m}
                  innings={inningsByMatch[m.id] ?? []}
                />
                {m.awards_summary && (
                  <MatchAwardsSection awards={m.awards_summary} compact />
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  if (mode === "completed") {
    return renderSection(
      "Completed Matches",
      "Final results, scorecards, and Player of the Match honors",
      completedMatches,
      "No matches have been completed yet."
    );
  }

  // Home mode when matches exist
  return (
    <div className="space-y-10">
      {liveMatches.length > 0 ? (
        renderSection(
          "Live Match Center",
          "Scores update automatically in real time — no refresh required",
          liveMatches,
          ""
        )
      ) : (
        <section className="rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-r from-[#0E172A] to-[#080E1C] p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
                ECLAT Cricket • Annual Day Sports Event
              </span>
              <h2 className="mt-1 text-2xl font-bold text-white">
                {upcomingMatches.length > 0
                  ? "No Match Live Right Now — Upcoming Action Ready"
                  : "All Scheduled Matches Completed"}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Stay tuned — live scores activate automatically as soon as the umpires call play.
              </p>
            </div>
          </div>
        </section>
      )}

      {upcomingMatches.length > 0 &&
        renderSection(
          "Upcoming Matches",
          "Next fixtures on the ECLAT Annual Day schedule",
          upcomingMatches,
          ""
        )}

      {completedMatches.length > 0 &&
        renderSection(
          "Recent Results",
          "Completed matches with full scorecards and exports",
          completedMatches,
          ""
        )}
    </div>
  );
}
