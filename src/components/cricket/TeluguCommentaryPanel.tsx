"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Power,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useRealtimeMatch } from "./RealtimeMatchProvider";
import {
  hasSpokenInSession,
  isSpeechSynthesisSupported,
  markSpokenInSession,
  pauseTeluguSpeech,
  resumeTeluguSpeech,
  speakTeluguCommentary,
  stopTeluguSpeech,
  unlockTeluguAudio,
} from "@/lib/audio/telugu-tts";
import type { TeluguCommentaryEntry } from "@/types/cricket";

interface TeluguCommentaryPanelProps {
  matchId: string;
  matchName: string;
  matchStatus: string;
  oversDisplay: string;
  oversLimit: number;
}

const PREFS_STORAGE_KEY = "eclat_telugu_prefs_v1";
const VISITOR_STORAGE_KEY = "eclat_visitor_id_v1";

function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return "visitor-ssr";
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `visitor-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VISITOR_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `visitor-${Date.now()}`;
  }
}

function getCategoryStyle(category: string): {
  label: string;
  classes: string;
} {
  switch (category) {
    case "six":
      return {
        label: "SIX!",
        classes: "border-[#D4AF37]/60 bg-[#D4AF37] text-[#050811]",
      };
    case "four":
      return {
        label: "FOUR!",
        classes: "border-emerald-500/40 bg-emerald-500/20 text-emerald-300",
      };
    case "wicket":
    case "run_out":
      return {
        label: category === "run_out" ? "RUN OUT" : "WICKET!",
        classes: "border-rose-500/40 bg-rose-500/20 text-rose-300",
      };
    case "maiden_over":
      return {
        label: "MAIDEN",
        classes: "border-sky-500/40 bg-sky-500/20 text-sky-300",
      };
    case "match_win":
      return {
        label: "VICTORY",
        classes: "border-[#D4AF37]/50 bg-[#D4AF37]/20 text-[#F6DC82]",
      };
    default:
      return {
        label: category.replace(/_/g, " ").toUpperCase(),
        classes: "border-[#1C2B4A] bg-[#131E36] text-slate-300",
      };
  }
}

export function TeluguCommentaryPanel({
  matchId,
  matchName,
  matchStatus,
  oversDisplay,
  oversLimit,
}: TeluguCommentaryPanelProps) {
  const [history, setHistory] = useState<TeluguCommentaryEntry[]>([]);
  const [enabledForMatch, setEnabledForMatch] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Separate user controls
  const [commentaryOn, setCommentaryOn] = useState<boolean>(true);
  const [voiceOn, setVoiceOn] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  const { latestTeluguEntry, lastBallBroadcastAt } = useRealtimeMatch();

  const commentaryOnRef = useRef(commentaryOn);
  const voiceOnRef = useRef(voiceOn);
  const isMutedRef = useRef(isMuted);
  const initialMountDoneRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const mountTimeRef = useRef<number>(Date.now());
  const genTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    commentaryOnRef.current = commentaryOn;
  }, [commentaryOn]);

  useEffect(() => {
    voiceOnRef.current = voiceOn;
  }, [voiceOn]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  // Initialize local preferences + check Speech Synthesis support
  useEffect(() => {
    setSpeechSupported(isSpeechSynthesisSupported());
    try {
      const savedRaw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as {
          commentaryEnabled?: boolean;
          voiceEnabled?: boolean;
          isMuted?: boolean;
        };
        if (typeof parsed.commentaryEnabled === "boolean") {
          setCommentaryOn(parsed.commentaryEnabled);
          commentaryOnRef.current = parsed.commentaryEnabled;
        }
        if (typeof parsed.voiceEnabled === "boolean") {
          setVoiceOn(parsed.voiceEnabled);
          voiceOnRef.current = parsed.voiceEnabled;
        }
        if (typeof parsed.isMuted === "boolean") {
          setIsMuted(parsed.isMuted);
          isMutedRef.current = parsed.isMuted;
        }
      }
    } catch {
      // Ignore storage read failure
    }
    return () => {
      stopTeluguSpeech();
      if (genTimerRef.current) clearTimeout(genTimerRef.current);
    };
  }, []);

  const persistPrefs = useCallback(
    async (next: {
      commentaryEnabled: boolean;
      voiceEnabled: boolean;
      isMuted: boolean;
    }) => {
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      const visitorId = getOrCreateVisitorId();
      try {
        await fetch("/api/public/telugu-commentary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visitorId,
            ...next,
          }),
        });
      } catch {
        // Keep local prefs if offline
      }
    },
    []
  );

  const speakIfEligible = useCallback(
    (entry: TeluguCommentaryEntry) => {
      if (
        !commentaryOnRef.current ||
        !voiceOnRef.current ||
        isMutedRef.current ||
        !isSpeechSynthesisSupported()
      ) {
        return;
      }
      if (hasSpokenInSession(matchId, entry.id)) return;
      // Never auto-replay historical commentary created before page mount
      if (
        entry.created_at &&
        new Date(entry.created_at).getTime() < mountTimeRef.current - 4000
      ) {
        return;
      }

      markSpokenInSession(matchId, [entry.id]);
      setIsPaused(false);
      speakTeluguCommentary({
        text: entry.commentary_text,
        muted: isMutedRef.current,
        onStart: () => {
          setIsSpeaking(true);
          setIsPaused(false);
        },
        onEnd: () => {
          setIsSpeaking(false);
          setIsPaused(false);
        },
        onError: (reason) => {
          setIsSpeaking(false);
          setIsPaused(false);
          if (reason) setErrorMsg(reason);
        },
      });
    },
    [matchId]
  );

  const fetchCommentary = useCallback(
    async (isInitial = false) => {
      try {
        const visitorId = getOrCreateVisitorId();
        const res = await fetch(
          `/api/public/telugu-commentary?matchId=${encodeURIComponent(matchId)}&visitorId=${encodeURIComponent(visitorId)}&t=${Date.now()}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("Unable to fetch commentary");
        const json = (await res.json()) as {
          enabledForMatch?: boolean;
          history?: TeluguCommentaryEntry[];
          userPreferences?: {
            commentary_enabled: boolean;
            voice_enabled: boolean;
            is_muted: boolean;
          } | null;
        };

        if (typeof json.enabledForMatch === "boolean") {
          setEnabledForMatch(json.enabledForMatch);
        }

        if (isInitial && json.userPreferences && !window.localStorage.getItem(PREFS_STORAGE_KEY)) {
          setCommentaryOn(json.userPreferences.commentary_enabled);
          setVoiceOn(json.userPreferences.voice_enabled);
          setIsMuted(json.userPreferences.is_muted);
        }

        const list = json.history ?? [];
        if (isInitial || !initialMountDoneRef.current) {
          for (const item of list) seenIdsRef.current.add(item.id);
          markSpokenInSession(
            matchId,
            list.map((i) => i.id)
          );
          initialMountDoneRef.current = true;
        } else {
          const fresh = list.filter((item) => !seenIdsRef.current.has(item.id));
          if (fresh.length > 0) {
            for (const item of fresh) seenIdsRef.current.add(item.id);
            setGenerating(false);
            speakIfEligible(fresh[0]);
          }
        }
        setHistory(list);
        setErrorMsg(null);
      } catch {
        setErrorMsg("Commentary temporarily unavailable — live score continues normally.");
      } finally {
        setLoading(false);
      }
    },
    [matchId, speakIfEligible]
  );

  // Initial load
  useEffect(() => {
    void fetchCommentary(true);
  }, [fetchCommentary]);

  // Consume Telugu commentary & ball broadcast events forwarded from RealtimeMatchProvider
  useEffect(() => {
    if (!commentaryOnRef.current || !latestTeluguEntry) return;
    setGenerating(false);
    if (genTimerRef.current) clearTimeout(genTimerRef.current);
    setHistory((prev) => {
      const exists = prev.some((p) => p.id === latestTeluguEntry.id);
      if (exists) {
        return prev.map((p) =>
          p.id === latestTeluguEntry.id ? latestTeluguEntry : p
        );
      }
      return [latestTeluguEntry, ...prev].slice(0, 60);
    });
    if (!seenIdsRef.current.has(latestTeluguEntry.id)) {
      seenIdsRef.current.add(latestTeluguEntry.id);
      speakIfEligible(latestTeluguEntry);
    }
  }, [latestTeluguEntry, speakIfEligible]);

  useEffect(() => {
    if (!commentaryOnRef.current || lastBallBroadcastAt === 0) return;
    if (matchStatus === "live" && enabledForMatch) {
      setGenerating(true);
    }
    if (genTimerRef.current) clearTimeout(genTimerRef.current);
    genTimerRef.current = setTimeout(() => {
      setGenerating(false);
      void fetchCommentary(false);
    }, 1800);
  }, [lastBallBroadcastAt, matchStatus, enabledForMatch, fetchCommentary]);

  // Realtime DB subscription + active fallback sync when user Commentary is ON
  useEffect(() => {
    if (!commentaryOn) {
      stopTeluguSpeech();
      setIsSpeaking(false);
      setIsPaused(false);
      setGenerating(false);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      ? supabase
          .channel(`telugu-comm-${matchId}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "telugu_commentary_history",
              filter: `match_id=eq.${matchId}`,
            },
            () => {
              void fetchCommentary(false);
            }
          )
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "telugu_commentary_settings",
            },
            () => {
              void fetchCommentary(false);
            }
          )
          .subscribe()
      : null;

    // Lightweight active sync fallback while match is live
    const pollId = setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        commentaryOnRef.current &&
        ["live", "innings_break", "paused"].includes(matchStatus)
      ) {
        void fetchCommentary(false);
      }
    }, 3500);

    return () => {
      clearInterval(pollId);
      if (genTimerRef.current) clearTimeout(genTimerRef.current);
      if (supabase && channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [commentaryOn, matchId, matchStatus, fetchCommentary]);

  function handleToggleCommentary() {
    const next = !commentaryOn;
    setCommentaryOn(next);
    if (!next) {
      stopTeluguSpeech();
      setIsSpeaking(false);
      setIsPaused(false);
    } else {
      void fetchCommentary(false);
    }
    void persistPrefs({
      commentaryEnabled: next,
      voiceEnabled: voiceOn,
      isMuted,
    });
  }

  async function handleToggleVoice() {
    const next = !voiceOn;
    setVoiceOn(next);
    setErrorMsg(null);
    if (!next) {
      stopTeluguSpeech();
      setIsSpeaking(false);
      setIsPaused(false);
    } else {
      await unlockTeluguAudio();
      if (history[0] && commentaryOn && !isMuted) {
        setIsPaused(false);
        speakTeluguCommentary({
          text: history[0].commentary_text,
          muted: isMuted,
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
          onError: (reason) => {
            setIsSpeaking(false);
            if (reason) setErrorMsg(reason);
          },
        });
      }
    }
    void persistPrefs({
      commentaryEnabled: commentaryOn,
      voiceEnabled: next,
      isMuted,
    });
  }

  function handleToggleMute() {
    const next = !isMuted;
    setIsMuted(next);
    if (next) {
      stopTeluguSpeech();
      setIsSpeaking(false);
      setIsPaused(false);
    }
    void persistPrefs({
      commentaryEnabled: commentaryOn,
      voiceEnabled: voiceOn,
      isMuted: next,
    });
  }

  async function handlePlayPauseVoice() {
    if (!speechSupported || !commentaryOn || isMuted) return;
    if (isSpeaking && !isPaused) {
      pauseTeluguSpeech();
      setIsPaused(true);
    } else if (isPaused) {
      resumeTeluguSpeech();
      setIsPaused(false);
    } else if (history[0]) {
      setErrorMsg(null);
      await unlockTeluguAudio();
      speakTeluguCommentary({
        text: history[0].commentary_text,
        muted: isMuted,
        onStart: () => {
          setIsSpeaking(true);
          setIsPaused(false);
        },
        onEnd: () => {
          setIsSpeaking(false);
          setIsPaused(false);
        },
        onError: (reason) => {
          setIsSpeaking(false);
          setIsPaused(false);
          if (reason) setErrorMsg(reason);
        },
      });
    }
  }

  const latest = history[0] ?? null;
  const older = history.slice(1);

  return (
    <section
      aria-label="AI Telugu Commentary"
      className="rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-b from-[#0E172A] to-[#080E1C] p-5"
    >
      {/* Header + Controls */}
      <div className="flex flex-col justify-between gap-3 border-b border-[#1C2B4A] pb-4 md:flex-row md:items-center">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F6DC82]">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#F6DC82] sm:text-base">
                AI Telugu Commentary
              </h2>
              {commentaryOn && enabledForMatch && matchStatus === "live" && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  Live
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {matchName} • {oversDisplay}/{oversLimit} Overs
            </p>
          </div>
        </div>

        {/* Dedicated Commentary ON/OFF, Voice ON/OFF, Play/Pause & Mute controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleCommentary}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              commentaryOn
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-[#1C2B4A] bg-[#0B1221] text-slate-400"
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            Commentary {commentaryOn ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            disabled={!speechSupported || !commentaryOn}
            onClick={() => void handleToggleVoice()}
            title={
              speechSupported
                ? "Toggle automatic Telugu AI voice"
                : "Telugu audio playback not supported on this browser"
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
              voiceOn && commentaryOn
                ? "border-[#D4AF37]/50 bg-[#D4AF37]/20 text-[#F6DC82]"
                : "border-[#1C2B4A] bg-[#0B1221] text-slate-400"
            }`}
          >
            {voiceOn && commentaryOn ? (
              <Mic className="h-3.5 w-3.5" />
            ) : (
              <MicOff className="h-3.5 w-3.5" />
            )}
            Telugu Voice {voiceOn ? "ON" : "OFF"}
          </button>

          {speechSupported && commentaryOn && (
            <>
              <button
                type="button"
                disabled={!latest || isMuted}
                onClick={() => void handlePlayPauseVoice()}
                className="inline-flex items-center gap-1 rounded-xl border border-[#1C2B4A] bg-[#0B1221] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#D4AF37]/40 disabled:opacity-50"
              >
                {isSpeaking && !isPaused ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    {isPaused ? "Resume" : "Listen Telugu"}
                  </>
                )}
              </button>

              {voiceOn && (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                    isMuted
                      ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                      : "border-[#1C2B4A] bg-[#0B1221] text-slate-300"
                  }`}
                >
                  {isMuted ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5" />
                      Muted
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      Unmuted
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Body */}
      {!commentaryOn ? (
        <div className="mt-4 rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-5 text-center">
          <p className="text-xs font-semibold text-slate-300">
            AI Telugu Commentary is turned OFF for your session.
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Live cricket scores continue updating normally. Turn Commentary ON anytime to resume.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {!enabledForMatch && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
              Admin has paused new AI Telugu commentary generation for this match. Existing history remains visible below.
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
              {errorMsg}
            </div>
          )}

          {generating && (
            <div className="flex items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#131E36]/70 px-4 py-2.5 text-xs font-semibold text-[#F6DC82]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              కొత్త బంతికి AI తెలుగు కామెంటరీ సిద్ధమవుతోంది...
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" />
              Loading Telugu commentary...
            </div>
          ) : !latest ? (
            <div className="rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-6 text-center text-xs text-slate-400">
              కొత్త బంతి పడిన వెంటనే AI తెలుగు కామెంటరీ ఇక్కడ లైవ్‌లో కనిపిస్తుంది.
            </div>
          ) : (
            <>
              {/* Latest Commentary Highlight */}
              <div className="rounded-xl border border-[#D4AF37]/50 bg-[#131E36]/80 p-4 shadow-[0_0_24px_-12px_rgba(212,175,55,0.45)]">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#D4AF37]/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#F6DC82]">
                      <Sparkles className="h-3 w-3" />
                      Latest
                    </span>
                    <span className="rounded-md bg-[#080E1C] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F6DC82]">
                      Inn {latest.innings_number} • {latest.over_number}.
                      {latest.ball_number}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        getCategoryStyle(latest.category).classes
                      }`}
                    >
                      {getCategoryStyle(latest.category).label}
                    </span>
                  </div>
                  {(latest.bowler_name || latest.striker_name) && (
                    <span className="text-[11px] text-slate-400">
                      {latest.bowler_name} → {latest.striker_name}
                    </span>
                  )}
                </div>
                <p className="text-sm font-medium leading-relaxed text-white sm:text-base">
                  {latest.commentary_text}
                </p>
              </div>

              {/* Scrollable Previous Commentary */}
              {older.length > 0 && (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {older.map((item) => {
                    const cat = getCategoryStyle(item.category);
                    return (
                      <div
                        key={item.id}
                        className="flex items-start gap-3 rounded-xl border border-[#1C2B4A]/70 bg-[#080E1C] p-3"
                      >
                        <span className="mt-0.5 shrink-0 rounded-md bg-[#131E36] px-2 py-0.5 font-mono text-[11px] font-bold text-[#D4AF37] tabular-nums">
                          {item.over_number}.{item.ball_number}
                        </span>
                        <span
                          className={`mt-0.5 shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase ${cat.classes}`}
                        >
                          {cat.label}
                        </span>
                        <p className="text-xs leading-relaxed text-slate-200">
                          {item.commentary_text}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
