"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Bot,
  CheckCircle2,
  Languages,
  Loader2,
  Power,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import type {
  Match,
  Player,
  TeluguCommentaryEntry,
  TeluguCommentarySettings,
  TeluguCommentaryStyle,
  TeluguIntensityLevel,
  TeluguLanguageMode,
} from "@/types/cricket";

interface AdminTeluguCommentarySectionProps {
  matches: Match[];
  players: Player[];
}

interface AiProviderInfo {
  configured: boolean;
  provider: string;
  model: string;
}

function formatTs(iso: string | null): string {
  if (!iso) return "Never";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "short",
      timeStyle: "medium",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminTeluguCommentarySection({
  matches,
  players,
}: AdminTeluguCommentarySectionProps) {
  const [settings, setSettings] = useState<TeluguCommentarySettings | null>(null);
  const [aiInfo, setAiInfo] = useState<AiProviderInfo | null>(null);
  const [history, setHistory] = useState<TeluguCommentaryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [filterMatchId, setFilterMatchId] = useState<string>("");
  const [filterOver, setFilterOver] = useState<string>("");
  const [filterPlayerId, setFilterPlayerId] = useState<string>("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (filterMatchId) qs.set("matchId", filterMatchId);
      if (filterOver !== "") qs.set("over", filterOver);
      if (filterPlayerId) qs.set("playerId", filterPlayerId);

      const res = await fetch(`/api/admin/telugu-commentary?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load settings");
      setSettings(json.settings);
      setAiInfo(json.aiProviderInfo);
      setHistory(json.history ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load commentary data");
    } finally {
      setLoading(false);
    }
  }, [filterMatchId, filterOver, filterPlayerId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function patchSettings(patch: Partial<TeluguCommentarySettings>) {
    if (!settings) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/telugu-commentary", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save settings");
      setSettings(json.settings);
      setFeedback("AI Telugu Commentary settings updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update settings");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleMatchOverride(matchId: string, enable: boolean) {
    if (!settings) return;
    const nextDisabled = new Set(settings.disabled_match_ids ?? []);
    const nextSelected = new Set(settings.selected_match_ids ?? []);

    if (settings.match_filter_mode === "selected") {
      if (enable) nextSelected.add(matchId);
      else nextSelected.delete(matchId);
      await patchSettings({
        selected_match_ids: Array.from(nextSelected),
      });
    } else {
      if (enable) nextDisabled.delete(matchId);
      else nextDisabled.add(matchId);
      await patchSettings({
        disabled_match_ids: Array.from(nextDisabled),
      });
    }
  }

  async function handleRegenerate(historyId: string) {
    setBusyId(historyId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/telugu-commentary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate", historyId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Regeneration failed");
      setFeedback("Commentary regenerated cleanly.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to regenerate");
    } finally {
      setBusyId(null);
    }
  }

  async function handleGenerateLatest(matchId: string) {
    if (!matchId) return;
    setBusyId("generate-latest");
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/telugu-commentary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate_latest", matchId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Generation failed");
      setFeedback("Generated fresh AI Telugu commentary for latest event.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteHistory(id: string) {
    if (!confirm("Delete this generated Telugu commentary entry?")) return;
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/telugu-commentary?id=${id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      setHistory((prev) => prev.filter((item) => item.id !== id));
      setFeedback("Commentary entry deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !settings) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-12 text-xs text-slate-300">
        <Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" />
        Loading AI Telugu Commentary Management...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-r from-[#0E172A] to-[#080E1C] p-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
            <Bot className="h-3.5 w-3.5" />
            Live AI Broadcast Studio
          </span>
          <h2 className="mt-1 text-lg font-extrabold text-white">
            AI Telugu Commentary Management
          </h2>
          <p className="text-xs text-slate-400">
            Configure global/per-match AI Telugu commentary, humour style, language mix, and inspect generated history.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#1C2B4A] bg-[#0B1221] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37]/40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      {/* F. Commentary Monitoring */}
      {settings && (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Status &amp; Provider
            </p>
            <div className="mt-2 flex items-center gap-2">
              {settings.is_enabled ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-amber-400" />
              )}
              <span className="text-sm font-bold text-white">
                {settings.is_enabled ? "Active" : "Disabled"}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {aiInfo?.configured
                ? `AI: ${aiInfo.provider} (${aiInfo.model})`
                : "Smart Contextual Fallback (No API key set)"}
            </p>
          </div>

          <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Generated
            </p>
            <p className="mt-2 text-2xl font-extrabold text-[#F6DC82] tabular-nums">
              {settings.total_generated}
            </p>
            <p className="text-[11px] text-slate-400">Commentary entries</p>
          </div>

          <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              AI API Usage
            </p>
            <p className="mt-2 text-2xl font-extrabold text-sky-300 tabular-nums">
              {settings.ai_requests_count}
            </p>
            <p className="text-[11px] text-slate-400">Server LLM calls</p>
          </div>

          <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Failed Requests
            </p>
            <p
              className={`mt-2 text-2xl font-extrabold tabular-nums ${
                settings.failed_requests_count > 0
                  ? "text-rose-300"
                  : "text-emerald-300"
              }`}
            >
              {settings.failed_requests_count}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {settings.last_error_message || "No failures logged"}
            </p>
          </div>

          <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Last Success
            </p>
            <p className="mt-2 text-xs font-bold text-white">
              {formatTs(settings.last_success_at)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Provider: {settings.last_provider || "None yet"}
            </p>
          </div>
        </section>
      )}

      {settings && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* A. Master Commentary Control + Match Toggles */}
          <section className="space-y-4 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5 lg:col-span-6">
            <div className="flex items-center justify-between border-b border-[#1C2B4A] pb-3">
              <div className="flex items-center gap-2">
                <Power className="h-4 w-4 text-[#D4AF37]" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#D4AF37]">
                  A. Master Commentary Control
                </h3>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void patchSettings({ is_enabled: !settings.is_enabled })
                }
                className={`rounded-xl px-4 py-1.5 text-xs font-extrabold transition ${
                  settings.is_enabled
                    ? "bg-emerald-500 text-[#050811]"
                    : "border border-rose-500/40 bg-rose-500/15 text-rose-200"
                }`}
              >
                {settings.is_enabled ? "Global ON" : "Global OFF"}
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-300">
                Match Scope Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "all", label: "All Matches (Default)" },
                  { id: "selected", label: "Selected Matches Only" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void patchSettings({
                        match_filter_mode: opt.id as "all" | "selected",
                      })
                    }
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      settings.match_filter_mode === opt.id
                        ? "border-[#D4AF37] bg-[#D4AF37]/20 text-[#F6DC82]"
                        : "border-[#1C2B4A] bg-[#080E1C] text-slate-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-300">
                Per-Match Enable / Disable
              </p>
              {matches.length === 0 ? (
                <p className="rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-3 text-xs text-slate-400">
                  No matches created yet.
                </p>
              ) : (
                <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                  {matches.map((m) => {
                    const enabled =
                      settings.match_filter_mode === "selected"
                        ? (settings.selected_match_ids ?? []).includes(m.id)
                        : !(settings.disabled_match_ids ?? []).includes(m.id);
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#1C2B4A] bg-[#080E1C] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">
                            {m.match_name}
                          </p>
                          <p className="text-[11px] uppercase text-slate-400">
                            {m.status}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void handleToggleMatchOverride(m.id, !enabled)
                          }
                          className={`shrink-0 rounded-lg px-3 py-1 text-[11px] font-bold ${
                            enabled
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {enabled ? "Enabled" : "Disabled"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* B, C, D: Style, Comedy & Language Settings */}
          <section className="space-y-4 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5 lg:col-span-6">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#D4AF37]">
                <Sparkles className="h-4 w-4" />
                B. Commentary Style
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "balanced", label: "Balanced Automatic (Default)" },
                    { id: "comedy", label: "Comedy" },
                    { id: "professional", label: "Professional" },
                    { id: "mass", label: "Mass / Energetic" },
                  ] as { id: TeluguCommentaryStyle; label: string }[]
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={saving}
                    onClick={() => void patchSettings({ style: s.id })}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                      settings.style === s.id
                        ? "border-[#D4AF37] bg-[#D4AF37] text-[#050811]"
                        : "border-[#1C2B4A] bg-[#080E1C] text-slate-300 hover:border-[#D4AF37]/40"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#1C2B4A] pt-3">
              <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#D4AF37]">
                <Activity className="h-4 w-4" />
                C. Comedy Settings
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Comedy Intensity
                  </label>
                  <select
                    value={settings.comedy_intensity}
                    disabled={saving}
                    onChange={(e) =>
                      void patchSettings({
                        comedy_intensity: e.target.value as TeluguIntensityLevel,
                      })
                    }
                    className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Serious Analysis Frequency
                  </label>
                  <select
                    value={settings.serious_frequency}
                    disabled={saving}
                    onChange={(e) =>
                      void patchSettings({
                        serious_frequency: e.target.value as TeluguIntensityLevel,
                      })
                    }
                    className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {[
                  { key: "player_humour", label: "Player Humour" },
                  { key: "situation_humour", label: "Situation Humour" },
                  { key: "family_safe", label: "Family-Safe Filter" },
                ].map((toggle) => {
                  const active = Boolean(
                    settings[toggle.key as keyof TeluguCommentarySettings]
                  );
                  return (
                    <button
                      key={toggle.key}
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void patchSettings({ [toggle.key]: !active })
                      }
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        active
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                          : "border-[#1C2B4A] bg-[#080E1C] text-slate-400"
                      }`}
                    >
                      {toggle.label}: {active ? "ON" : "OFF"}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#1C2B4A] pt-3">
              <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#D4AF37]">
                <Languages className="h-4 w-4" />
                D. Language Settings
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "telugu_only", label: "Telugu Only" },
                    {
                      id: "telugu_english",
                      label: "Telugu + English Cricket Terms",
                    },
                  ] as { id: TeluguLanguageMode; label: string }[]
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    disabled={saving}
                    onClick={() => void patchSettings({ language_mode: l.id })}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      settings.language_mode === l.id
                        ? "border-[#D4AF37] bg-[#D4AF37] text-[#050811]"
                        : "border-[#1C2B4A] bg-[#080E1C] text-slate-300"
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* E. Commentary History */}
      <section className="space-y-4 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#D4AF37]">
              E. Commentary History &amp; Moderation
            </h3>
            <p className="text-xs text-slate-400">
              Filter by match, over, or player — regenerate or remove individual entries.
            </p>
          </div>
          {filterMatchId && (
            <button
              type="button"
              disabled={busyId === "generate-latest"}
              onClick={() => void handleGenerateLatest(filterMatchId)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#050811]"
            >
              {busyId === "generate-latest" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              Generate Latest Commentary
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={filterMatchId}
            onChange={(e) => setFilterMatchId(e.target.value)}
            className="rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
          >
            <option value="">All Matches</option>
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                {m.match_name}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={0}
            max={100}
            value={filterOver}
            onChange={(e) => setFilterOver(e.target.value)}
            placeholder="Filter by Over # (0, 1, 2...)"
            className="rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
          />

          <select
            value={filterPlayerId}
            onChange={(e) => setFilterPlayerId(e.target.value)}
            className="rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
          >
            <option value="">All Players</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name} ({p.employee_id})
              </option>
            ))}
          </select>
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-6 text-center text-xs text-slate-400">
            No generated AI Telugu commentary matches the current filter yet.
          </div>
        ) : (
          <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
            {history.map((item) => {
              const matchObj = matches.find((m) => m.id === item.match_id);
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-3.5 sm:flex-row sm:items-start"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="rounded-md bg-[#131E36] px-2 py-0.5 font-mono font-bold text-[#F6DC82]">
                        Inn {item.innings_number} • {item.over_number}.{item.ball_number}
                      </span>
                      <span className="rounded-md border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2 py-0.5 font-bold uppercase text-[#F6DC82]">
                        {item.category}
                      </span>
                      <span className="text-slate-400">
                        {matchObj?.match_name ?? "Match"}
                      </span>
                      {(item.striker_name || item.bowler_name) && (
                        <span className="text-slate-400">
                          • {item.bowler_name} to {item.striker_name}
                        </span>
                      )}
                      <span className="text-slate-500">
                        • {item.provider} ({item.generation_status}) •{" "}
                        {formatTs(item.created_at)}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-white">
                      {item.commentary_text}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleRegenerate(item.id)}
                      title="Regenerate commentary"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#1C2B4A] bg-[#131E36] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-[#D4AF37]/50"
                    >
                      {busyId === item.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      Regenerate
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleDeleteHistory(item.id)}
                      title="Delete commentary"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
