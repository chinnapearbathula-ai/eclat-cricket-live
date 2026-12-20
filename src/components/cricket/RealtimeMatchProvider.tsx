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
import {
  classifyBallAnimation,
  type BallAnimationEvent,
} from "@/lib/cricket/animations";
import {
  playCricketSound,
  unlockCricketAudio,
} from "@/lib/audio/cricket-sfx";
import type {
  BallEvent,
  FullMatchBundle,
  TeluguCommentaryEntry,
} from "@/types/cricket";
import { BroadcastAnimationOverlay } from "./BroadcastAnimationOverlay";

interface RealtimeMatchContextValue {
  bundle: FullMatchBundle;
  connectionState: "live" | "reconnecting" | "offline";
  lastSyncedAt: string;
  soundEnabled: boolean;
  toggleSound: () => Promise<void>;
  activeAnimation: BallAnimationEvent | null;
  latestTeluguEntry: TeluguCommentaryEntry | null;
  lastBallBroadcastAt: number;
  refreshNow: () => Promise<void>;
}

const RealtimeMatchContext = createContext<RealtimeMatchContextValue | null>(
  null
);

export function RealtimeMatchProvider({
  initialBundle,
  enableAnimations = true,
  children,
}: {
  initialBundle: FullMatchBundle;
  enableAnimations?: boolean;
  children: React.ReactNode;
}) {
  const [bundle, setBundle] = useState<FullMatchBundle>(initialBundle);
  const [connectionState, setConnectionState] = useState<
    "live" | "reconnecting" | "offline"
  >("reconnecting");
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [activeAnimation, setActiveAnimation] =
    useState<BallAnimationEvent | null>(null);
  const [latestTeluguEntry, setLatestTeluguEntry] =
    useState<TeluguCommentaryEntry | null>(null);
  const [lastBallBroadcastAt, setLastBallBroadcastAt] = useState<number>(0);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenBallIdsRef = useRef<Set<string>>(
    new Set(initialBundle.ballEvents.map((b) => b.id))
  );
  const mountTimestampRef = useRef<number>(Date.now());
  const soundEnabledRef = useRef(false);
  const playersByIdRef = useRef(initialBundle.playersById);
  const matchStatusRef = useRef(initialBundle.match.status);

  const matchId = initialBundle.match.id;

  useEffect(() => {
    setLastSyncedAt(new Date().toISOString());
  }, []);

  useEffect(() => {
    playersByIdRef.current = bundle.playersById;
    matchStatusRef.current = bundle.match.status;
  }, [bundle.playersById, bundle.match.status]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const toggleSound = useCallback(async () => {
    if (!soundEnabledRef.current) {
      await unlockCricketAudio();
      setSoundEnabled(true);
    } else {
      setSoundEnabled(false);
    }
  }, []);

  const triggerAnimationForBall = useCallback(
    (ball: BallEvent) => {
      if (!enableAnimations || ball.is_undone) return;
      if (seenBallIdsRef.current.has(ball.id)) return;
      seenBallIdsRef.current.add(ball.id);

      const anim = classifyBallAnimation(ball, playersByIdRef.current);
      setActiveAnimation(anim);
      playCricketSound(anim.kind, soundEnabledRef.current);

      if (animTimerRef.current) clearTimeout(animTimerRef.current);
      animTimerRef.current = setTimeout(() => {
        setActiveAnimation((curr) => (curr?.id === anim.id ? null : curr));
      }, anim.durationMs);
    },
    [enableAnimations]
  );

  const refreshNow = useCallback(async () => {
    try {
      const res = await fetch(`/api/public/matches/${matchId}?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as { bundle?: FullMatchBundle };
      if (json.bundle) {
        playersByIdRef.current = json.bundle.playersById;
        // Detect any brand-new ball added after mount that wasn't animated yet
        const newBalls = json.bundle.ballEvents.filter((b) => {
          if (seenBallIdsRef.current.has(b.id) || b.is_undone) return false;
          if (!b.created_at) return false;
          return new Date(b.created_at).getTime() >= mountTimestampRef.current - 5000;
        });
        if (newBalls.length > 0) {
          // Animate only the latest newly committed ball and mark earlier ones seen
          for (let i = 0; i < newBalls.length - 1; i++) {
            seenBallIdsRef.current.add(newBalls[i].id);
          }
          triggerAnimationForBall(newBalls[newBalls.length - 1]);
        }
        setBundle(json.bundle);
        setLastSyncedAt(new Date().toISOString());
      }
    } catch {
      // Keep current state on transient network glitch
    }
  }, [matchId, triggerAnimationForBall]);

  const scheduleRefresh = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void refreshNow();
    }, 150);
  }, [refreshNow]);

  useEffect(() => {
    setBundle(initialBundle);
    for (const b of initialBundle.ballEvents) {
      seenBallIdsRef.current.add(b.id);
    }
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

    let channel = supabase.channel(`match-live-${matchId}`, {
      config: { broadcast: { self: false } },
    });

    // Primary ultra-low-latency broadcast listener (delivers in ~100ms regardless of WALRLS)
    channel = channel.on(
      "broadcast",
      { event: "match_update" },
      (msg) => {
        const payload = msg.payload as
          | {
              type?: string;
              ball?: BallEvent;
              entry?: TeluguCommentaryEntry;
            }
          | undefined;
        if (payload?.type === "telugu_commentary" && payload.entry) {
          setLatestTeluguEntry(payload.entry);
          return;
        }
        if (payload?.type === "telugu_settings_changed") {
          setLastBallBroadcastAt(Date.now());
          return;
        }
        if (payload?.type === "ball_insert") {
          setLastBallBroadcastAt(Date.now());
          if (payload.ball?.id) {
            triggerAnimationForBall(payload.ball);
          }
        } else if (
          payload?.type === "ball_undo" ||
          payload?.type === "ball_edit"
        ) {
          setLastBallBroadcastAt(Date.now());
        }
        void refreshNow();
      }
    );

    // Dedicated instant INSERT listener on ball_events for immediate animations
    channel = channel.on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "ball_events",
        filter: `match_id=eq.${matchId}`,
      },
      (payload) => {
        const inserted = payload.new as BallEvent | undefined;
        if (inserted?.id) {
          triggerAnimationForBall(inserted);
        }
        scheduleRefresh();
      }
    );

    for (const table of tables) {
      const filterCol =
        table === "matches" ? `id=eq.${matchId}` : `match_id=eq.${matchId}`;
      channel = channel.on(
        "postgres_changes",
        {
          event: table === "ball_events" ? "UPDATE" : "*",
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
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshNow();
      }
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);

    // Resilient fast sync fallback when match is active & tab is visible
    const pollId = setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        ["live", "innings_break", "paused", "toss"].includes(
          matchStatusRef.current
        )
      ) {
        void refreshNow();
      }
    }, 2500);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(pollId);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
      supabase.removeChannel(channel);
    };
  }, [matchId, refreshNow, scheduleRefresh, triggerAnimationForBall]);

  return (
    <RealtimeMatchContext.Provider
      value={{
        bundle,
        connectionState,
        lastSyncedAt,
        soundEnabled,
        toggleSound,
        activeAnimation,
        latestTeluguEntry,
        lastBallBroadcastAt,
        refreshNow,
      }}
    >
      {children}
      {enableAnimations && <BroadcastAnimationOverlay event={activeAnimation} />}
    </RealtimeMatchContext.Provider>
  );
}

export function useRealtimeMatch() {
  const ctx = useContext(RealtimeMatchContext);
  if (!ctx) {
    throw new Error(
      "useRealtimeMatch must be used inside RealtimeMatchProvider"
    );
  }
  return ctx;
}
