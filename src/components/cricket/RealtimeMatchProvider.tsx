"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { FullMatchBundle } from "@/types/cricket";

interface RealtimeMatchContextValue {
  bundle: FullMatchBundle;
  connectionState: "live" | "reconnecting" | "offline";
  lastSyncedAt: string;
  refreshNow: () => Promise<void>;
}

const RealtimeMatchContext = createContext<RealtimeMatchContextValue | null>(null);

export function RealtimeMatchProvider({
  initialBundle,
  children,
}: {
  initialBundle: FullMatchBundle;
  children: React.ReactNode;
}) {
  const [bundle, setBundle] = useState<FullMatchBundle>(initialBundle);
  const [connectionState, setConnectionState] = useState<
    "live" | "reconnecting" | "offline"
  >("reconnecting");
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(
    new Date().toISOString()
  );
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const matchId = initialBundle.match.id;

  const refreshNow = useCallback(async () => {
    try {
      const res = await fetch(`/api/public/matches/${matchId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as { bundle?: FullMatchBundle };
      if (json.bundle) {
        setBundle(json.bundle);
        setLastSyncedAt(new Date().toISOString());
      }
    } catch {
      // Keep current state on transient network glitch
    }
  }, [matchId]);

  const scheduleRefresh = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void refreshNow();
    }, 180);
  }, [refreshNow]);

  useEffect(() => {
    setBundle(initialBundle);
  }, [initialBundle]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setConnectionState("offline");
      return;
    }

    const tables = [
      "matches",
      "match_innings",
      "ball_events",
      "batting_scorecards",
      "bowling_scorecards",
      "fall_of_wickets",
      "partnerships",
    ];

    let channel = supabase.channel(`match-live-${matchId}`);
    for (const table of tables) {
      const filterCol = table === "matches" ? `id=eq.${matchId}` : `match_id=eq.${matchId}`;
      channel = channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          filter: filterCol,
        },
        () => {
          scheduleRefresh();
        }
      );
    }

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setConnectionState("live");
        void refreshNow();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        setConnectionState("reconnecting");
      } else if (status === "CLOSED") {
        setConnectionState("offline");
      }
    });

    const onOnline = () => {
      setConnectionState("reconnecting");
      void refreshNow();
    };
    window.addEventListener("online", onOnline);

    return () => {
      window.removeEventListener("online", onOnline);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [matchId, refreshNow, scheduleRefresh]);

  return (
    <RealtimeMatchContext.Provider
      value={{ bundle, connectionState, lastSyncedAt, refreshNow }}
    >
      {children}
    </RealtimeMatchContext.Provider>
  );
}

export function useRealtimeMatch() {
  const ctx = useContext(RealtimeMatchContext);
  if (!ctx) {
    throw new Error("useRealtimeMatch must be used inside RealtimeMatchProvider");
  }
  return ctx;
}
