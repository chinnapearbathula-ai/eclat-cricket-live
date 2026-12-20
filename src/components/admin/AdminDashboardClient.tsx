"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bot,
  CalendarPlus,
  ClipboardList,
  LogOut,
  Pencil,
  Play,
  Plus,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Match, Player, Team } from "@/types/cricket";
import { AdminTeluguCommentarySection } from "./AdminTeluguCommentarySection";
import { formatMatchDate } from "@/lib/utils";

interface AdminDashboardClientProps {
  adminEmail: string;
  initialTeams: Team[];
  initialPlayers: Player[];
  initialMatches: Match[];
}

const PRESET_OVERS = [5, 10, 12, 13, 15, 20, 25, 30, 50];
const PRESET_PLAYERS = [5, 7, 9, 10, 11];

export function AdminDashboardClient({
  adminEmail,
  initialTeams,
  initialPlayers,
  initialMatches,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<
    "matches" | "teams" | "players" | "telugu_commentary"
  >("matches");
  const [teams, setTeams] = useState<Team[]>(initialTeams);
  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const [matches, setMatches] = useState<Match[]>(initialMatches);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Team Form
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamName, setTeamName] = useState("");
  const [teamShort, setTeamShort] = useState("");
  const [teamDept, setTeamDept] = useState("");
  const [teamColor, setTeamColor] = useState("#D4AF37");

  // Player Form
  const [playerName, setPlayerName] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [playerTeamId, setPlayerTeamId] = useState("");
  const [battingStyle, setBattingStyle] = useState("Right-hand bat");
  const [bowlingStyle, setBowlingStyle] = useState("Right-arm medium");
  const [playingRole, setPlayingRole] = useState<Player["playing_role"]>("All-rounder");
  const [jerseyNumber, setJerseyNumber] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);

  // Match Form
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [matchName, setMatchName] = useState("");
  const [teamAId, setTeamAId] = useState("");
  const [teamBId, setTeamBId] = useState("");
  const [matchDate, setMatchDate] = useState("");
  const [venue, setVenue] = useState("ECLAT Main Cricket Ground");
  const [playersPerTeam, setPlayersPerTeam] = useState(11);
  const [teamAPlayersCount, setTeamAPlayersCount] = useState<string>("");
  const [teamBPlayersCount, setTeamBPlayersCount] = useState<string>("");
  const [inningsPerTeam, setInningsPerTeam] = useState<1 | 2>(1);
  const [oversPerInnings, setOversPerInnings] = useState(20);
  const [customOvers, setCustomOvers] = useState("");
  const [inningsOvers, setInningsOvers] = useState<Record<string, number>>({
    "1": 20,
    "2": 20,
    "3": 20,
    "4": 20,
  });
  const [tossWinnerId, setTossWinnerId] = useState("");
  const [tossDecision, setTossDecision] = useState<"bat" | "bowl" | "">("");
  const [stage, setStage] = useState<
    "Group Stage" | "Quarter Final" | "Semi Final" | "Third Place" | "Final"
  >("Group Stage");

  async function reloadData() {
    const [tRes, pRes, mRes] = await Promise.all([
      fetch("/api/admin/teams"),
      fetch("/api/admin/players"),
      fetch("/api/admin/matches"),
    ]);
    if (tRes.ok) setTeams(((await tRes.json()) as { teams: Team[] }).teams);
    if (pRes.ok) setPlayers(((await pRes.json()) as { players: Player[] }).players);
    if (mRes.ok) setMatches(((await mRes.json()) as { matches: Match[] }).matches);
    router.refresh();
  }

  async function handleSignOut() {
    const supabase = getSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    router.push("/admin/login");
    router.refresh();
  }

  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const isEdit = Boolean(editingTeamId);
      const res = await fetch("/api/admin/teams", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: editingTeamId } : {}),
          name: teamName,
          short_name: teamShort,
          department: teamDept || null,
          primary_color: teamColor,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save team");
      setEditingTeamId(null);
      setTeamName("");
      setTeamShort("");
      setTeamDept("");
      setTeamColor("#D4AF37");
      setFeedback(
        isEdit
          ? `Team "${json.team.name}" updated.`
          : `Team "${json.team.name}" created.`
      );
      await reloadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving team");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteTeam(team: Team) {
    const teamPlayersCount = players.filter((p) => p.team_id === team.id).length;
    const teamMatchesCount = matches.filter(
      (m) => m.team_a_id === team.id || m.team_b_id === team.id
    ).length;
    const msg =
      teamPlayersCount > 0 || teamMatchesCount > 0
        ? `Completely delete "${team.name}", along with ${teamPlayersCount} player(s) and ${teamMatchesCount} match(es) (including all scores and scorecards)? This cannot be undone.`
        : `Delete team "${team.name}"?`;
    if (!confirm(msg)) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/teams?id=${team.id}&cascade=true`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Cannot delete team");
      if (editingTeamId === team.id) {
        setEditingTeamId(null);
        setTeamName("");
        setTeamShort("");
        setTeamDept("");
        setTeamColor("#D4AF37");
      }
      setFeedback(
        `Deleted "${team.name}" (${json.deletedPlayersCount ?? 0} player(s), ${json.deletedMatchesCount ?? 0} match(es) removed).`
      );
      await reloadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cannot delete team");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePlayer(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const isEdit = Boolean(editingPlayerId);
      const res = await fetch("/api/admin/players", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: editingPlayerId } : {}),
          full_name: playerName,
          employee_id: employeeId,
          team_id: playerTeamId || null,
          batting_style: battingStyle,
          bowling_style: bowlingStyle,
          playing_role: playingRole,
          jersey_number: jerseyNumber ? Number(jerseyNumber) : null,
          photo_url: photoUrl.trim() ? photoUrl.trim() : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save player");
      setEditingPlayerId(null);
      setPlayerName("");
      setEmployeeId("");
      setJerseyNumber("");
      setPhotoUrl("");
      setFeedback(
        isEdit
          ? `Updated player ${json.player.full_name}.`
          : `Registered player ${json.player.full_name} (${json.player.employee_id}).`
      );
      await reloadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving player");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePlayer(id: string) {
    if (!confirm("Remove this player?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/players?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json()).error);
      await reloadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove player");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMatch(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const totalInnings = inningsPerTeam * 2;
      const scopedInningsOvers: Record<string, number> = {};
      for (let i = 1; i <= totalInnings; i++) {
        scopedInningsOvers[String(i)] = Math.max(
          1,
          Math.min(100, Number(inningsOvers[String(i)] || oversPerInnings || 20))
        );
      }
      const finalOvers = scopedInningsOvers["1"];
      const teamACount = teamAPlayersCount ? Number(teamAPlayersCount) : Number(playersPerTeam);
      const teamBCount = teamBPlayersCount ? Number(teamBPlayersCount) : Number(playersPerTeam);
      const isEdit = Boolean(editingMatchId);
      const res = await fetch("/api/admin/matches", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEdit
            ? {
                id: editingMatchId,
                match_name: matchName,
                match_date: matchDate,
                venue,
                players_per_team: Number(playersPerTeam),
                team_a_players_count: teamACount,
                team_b_players_count: teamBCount,
                innings_per_team: inningsPerTeam,
                overs_per_innings: finalOvers,
                innings_overs: scopedInningsOvers,
              }
            : {
                match_name: matchName,
                team_a_id: teamAId,
                team_b_id: teamBId,
                match_date: matchDate,
                venue,
                players_per_team: Number(playersPerTeam),
                team_a_players_count: teamACount,
                team_b_players_count: teamBCount,
                innings_per_team: inningsPerTeam,
                overs_per_innings: finalOvers,
                innings_overs: scopedInningsOvers,
                toss_winner_id: tossWinnerId || null,
                toss_decision: tossWinnerId && tossDecision ? tossDecision : null,
                stage,
              }
        ),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save match");
      setEditingMatchId(null);
      setMatchName("");
      setTeamAPlayersCount("");
      setTeamBPlayersCount("");
      setCustomOvers("");
      setTossWinnerId("");
      setTossDecision("");
      setFeedback(
        isEdit
          ? `Match "${json.match.match_name}" updated.`
          : `Match "${json.match.match_name}" published to public site!`
      );
      await reloadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving match");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteMatch(id: string) {
    if (!confirm("Delete this match and all its ball events?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/matches?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json()).error);
      await reloadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete match");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-r from-[#0E172A] to-[#080E1C] p-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
            <Shield className="h-3.5 w-3.5" />
            ECLAT Official Match Control Center
          </span>
          <h1 className="mt-1 text-2xl font-extrabold text-white">
            Admin Dashboard
          </h1>
          <p className="text-xs text-slate-400">Signed in as {adminEmail}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1C2B4A] bg-[#0B1221] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-rose-500/40 hover:text-rose-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "matches", label: `Matches (${matches.length})`, icon: CalendarPlus },
          { id: "teams", label: `Teams (${teams.length})`, icon: Users },
          { id: "players", label: `Players (${players.length})`, icon: UserPlus },
          {
            id: "telugu_commentary",
            label: "AI Telugu Commentary",
            icon: Bot,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                active
                  ? "border-[#D4AF37] bg-[#D4AF37] text-[#050811]"
                  : "border-[#1C2B4A] bg-[#0B1221] text-slate-300 hover:border-[#D4AF37]/40"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      {/* MATCHES TAB */}
      {tab === "matches" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateMatch}
            className="space-y-4 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5 lg:col-span-5"
          >
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#D4AF37]">
              {editingMatchId ? "Edit Match" : "Create New Match"}
            </h2>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Match Name
              </label>
              <input
                required
                value={matchName}
                onChange={(e) => setMatchName(e.target.value)}
                placeholder="e.g. ECLAT Annual Day Final"
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Team A
                </label>
                <select
                  required
                  value={teamAId}
                  onChange={(e) => setTeamAId(e.target.value)}
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                >
                  <option value="">Select Team A</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Team B
                </label>
                <select
                  required
                  value={teamBId}
                  onChange={(e) => setTeamBId(e.target.value)}
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                >
                  <option value="">Select Team B</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Match Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={matchDate}
                  onChange={(e) => setMatchDate(e.target.value)}
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Venue
                </label>
                <input
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Players per Team
                </label>
                <div className="mb-1.5 flex flex-wrap gap-1">
                  {PRESET_PLAYERS.map((pc) => (
                    <button
                      key={pc}
                      type="button"
                      onClick={() => setPlayersPerTeam(pc)}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${
                        playersPerTeam === pc
                          ? "border-[#D4AF37] bg-[#D4AF37] text-[#050811]"
                          : "border-[#1C2B4A] bg-[#050811] text-slate-300"
                      }`}
                    >
                      {pc}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={2}
                  max={15}
                  required
                  value={playersPerTeam}
                  onChange={(e) => setPlayersPerTeam(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                />
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={2}
                    max={15}
                    placeholder="Team A (opt)"
                    value={teamAPlayersCount}
                    onChange={(e) => setTeamAPlayersCount(e.target.value)}
                    className="w-full rounded-lg border border-[#1C2B4A] bg-[#050811] px-2 py-1 text-[11px] text-white"
                  />
                  <input
                    type="number"
                    min={2}
                    max={15}
                    placeholder="Team B (opt)"
                    value={teamBPlayersCount}
                    onChange={(e) => setTeamBPlayersCount(e.target.value)}
                    className="w-full rounded-lg border border-[#1C2B4A] bg-[#050811] px-2 py-1 text-[11px] text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Innings &amp; Stage
                </label>
                <select
                  value={inningsPerTeam}
                  onChange={(e) =>
                    setInningsPerTeam(Number(e.target.value) as 1 | 2)
                  }
                  className="mb-1.5 w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                >
                  <option value={1}>1 Innings per Team</option>
                  <option value={2}>2 Innings per Team</option>
                </select>
                <select
                  value={stage}
                  onChange={(e) =>
                    setStage(
                      e.target.value as
                        | "Group Stage"
                        | "Quarter Final"
                        | "Semi Final"
                        | "Third Place"
                        | "Final"
                    )
                  }
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                >
                  <option value="Group Stage">Group Stage</option>
                  <option value="Quarter Final">Quarter Final</option>
                  <option value="Semi Final">Semi Final</option>
                  <option value="Third Place">Third Place</option>
                  <option value="Final">Final</option>
                </select>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-[#1C2B4A] bg-[#080E1C] p-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                  Innings Configuration — Overs per Innings
                </label>
                <p className="mb-2 text-[11px] text-slate-400">
                  Quick-fill all innings or set independent over limits for each innings below.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_OVERS.map((ov) => (
                    <button
                      key={ov}
                      type="button"
                      onClick={() => {
                        setOversPerInnings(ov);
                        setCustomOvers("");
                        setInningsOvers({
                          "1": ov,
                          "2": ov,
                          "3": ov,
                          "4": ov,
                        });
                      }}
                      className={`rounded-lg border px-2 py-1 font-mono text-[11px] font-bold ${
                        !customOvers && oversPerInnings === ov
                          ? "border-[#D4AF37] bg-[#D4AF37] text-[#050811]"
                          : "border-[#1C2B4A] bg-[#050811] text-slate-300"
                      }`}
                    >
                      {ov}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={100}
                    placeholder="All"
                    value={customOvers}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomOvers(val);
                      const num = Number(val);
                      if (num >= 1 && num <= 100) {
                        setOversPerInnings(num);
                        setInningsOvers({
                          "1": num,
                          "2": num,
                          "3": num,
                          "4": num,
                        });
                      }
                    }}
                    className="w-16 rounded-lg border border-[#1C2B4A] bg-[#050811] px-2 py-1 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-[#1C2B4A] pt-2.5">
                {(inningsPerTeam === 2 ? [1, 2, 3, 4] : [1, 2]).map((innNum) => {
                  const tAName =
                    teams.find((t) => t.id === teamAId)?.short_name ?? "Team A";
                  const tBName =
                    teams.find((t) => t.id === teamBId)?.short_name ?? "Team B";
                  const firstIsA =
                    !tossWinnerId || !tossDecision
                      ? true
                      : (tossWinnerId === teamAId && tossDecision === "bat") ||
                        (tossWinnerId === teamBId && tossDecision === "bowl");
                  const teamLabel =
                    innNum % 2 === 1
                      ? firstIsA
                        ? tAName
                        : tBName
                      : firstIsA
                        ? tBName
                        : tAName;
                  return (
                    <div key={innNum}>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                        Innings {innNum} ({teamLabel}) Overs
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        required
                        value={inningsOvers[String(innNum)] ?? oversPerInnings}
                        onChange={(e) => {
                          const num = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                          setInningsOvers((prev) => ({
                            ...prev,
                            [String(innNum)]: num,
                          }));
                        }}
                        className="w-full rounded-lg border border-[#1C2B4A] bg-[#050811] px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Toss Winner (Optional)
                </label>
                <select
                  value={tossWinnerId}
                  onChange={(e) => setTossWinnerId(e.target.value)}
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                >
                  <option value="">Conduct toss later</option>
                  {teams
                    .filter((t) => t.id === teamAId || t.id === teamBId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Toss Decision
                </label>
                <select
                  value={tossDecision}
                  onChange={(e) =>
                    setTossDecision(e.target.value as "bat" | "bowl" | "")
                  }
                  disabled={!tossWinnerId}
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white disabled:opacity-50"
                >
                  <option value="">Select</option>
                  <option value="bat">Bat First</option>
                  <option value="bowl">Bowl First</option>
                </select>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy || (!editingMatchId && teams.length < 2)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#050811] hover:bg-[#F6DC82] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {editingMatchId ? "Save Match Changes" : "Create & Publish Match"}
              </button>
              {editingMatchId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMatchId(null);
                    setMatchName("");
                  }}
                  className="rounded-xl border border-[#1C2B4A] px-3 py-2.5 text-xs font-semibold text-slate-300"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {matches.length === 0 ? (
              <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-10 text-center text-xs text-slate-400">
                No matches created yet. Create teams first, then schedule your first match.
              </div>
            ) : (
              matches.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5 sm:flex-row sm:items-center"
                >
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37]">
                      {m.match_name} • {m.status.toUpperCase()} •{" "}
                      {m.innings_overs && Object.keys(m.innings_overs).length > 0
                        ? Object.entries(m.innings_overs)
                            .sort(([a], [b]) => Number(a) - Number(b))
                            .map(([k, v]) => `Inn${k}:${v}ov`)
                            .join(" / ")
                        : `${m.overs_per_innings} Ov`}{" "}
                      • {m.players_per_team}/side
                    </span>
                    <h3 className="mt-1 text-base font-bold text-white">
                      {m.team_a?.name ?? "Team A"} vs {m.team_b?.name ?? "Team B"}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {formatMatchDate(m.match_date)} • {m.venue}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/admin/matches/${m.id}/score`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#050811] hover:bg-[#F6DC82]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Score &amp; Control
                    </Link>
                    <Link
                      href={`/admin/matches/${m.id}/scorecard`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#1C2B4A] bg-[#080E1C] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37]/40 hover:text-[#F6DC82]"
                    >
                      <ClipboardList className="h-3.5 w-3.5 text-[#D4AF37]" />
                      Scorecard
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMatchId(m.id);
                        setMatchName(m.match_name);
                        setTeamAId(m.team_a_id);
                        setTeamBId(m.team_b_id);
                        setMatchDate(m.match_date.slice(0, 16));
                        setVenue(m.venue);
                        setPlayersPerTeam(m.players_per_team);
                        setTeamAPlayersCount(
                          m.team_a_players_count ? String(m.team_a_players_count) : ""
                        );
                        setTeamBPlayersCount(
                          m.team_b_players_count ? String(m.team_b_players_count) : ""
                        );
                        setInningsPerTeam(m.innings_per_team);
                        setOversPerInnings(m.overs_per_innings);
                        setInningsOvers({
                          "1": m.innings_overs?.["1"] ?? m.overs_per_innings,
                          "2": m.innings_overs?.["2"] ?? m.overs_per_innings,
                          "3": m.innings_overs?.["3"] ?? m.overs_per_innings,
                          "4": m.innings_overs?.["4"] ?? m.overs_per_innings,
                        });
                        setCustomOvers(
                          PRESET_OVERS.includes(m.overs_per_innings)
                            ? ""
                            : String(m.overs_per_innings)
                        );
                      }}
                      className="rounded-xl border border-[#1C2B4A] p-2 text-slate-400 hover:border-[#D4AF37]/40 hover:text-[#F6DC82]"
                      title="Edit match"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMatch(m.id)}
                      className="rounded-xl border border-[#1C2B4A] p-2 text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                      title="Delete match"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TEAMS TAB */}
      {tab === "teams" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateTeam}
            className="space-y-4 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5 lg:col-span-4"
          >
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#D4AF37]">
              {editingTeamId ? "Edit Team" : "Create Team"}
            </h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Team Name
              </label>
              <input
                required
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="ECLAT Titans"
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Short Code
                </label>
                <input
                  required
                  maxLength={10}
                  value={teamShort}
                  onChange={(e) => setTeamShort(e.target.value.toUpperCase())}
                  placeholder="TIT"
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Accent Color
                </label>
                <input
                  type="color"
                  value={teamColor}
                  onChange={(e) => setTeamColor(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#1C2B4A] bg-[#050811] p-1"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Department / Division
              </label>
              <input
                value={teamDept}
                onChange={(e) => setTeamDept(e.target.value)}
                placeholder="Structural Engineering"
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#050811]"
              >
                <Plus className="h-4 w-4" />
                {editingTeamId ? "Save Team" : "Create Team"}
              </button>
              {editingTeamId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTeamId(null);
                    setTeamName("");
                    setTeamShort("");
                    setTeamDept("");
                    setTeamColor("#D4AF37");
                  }}
                  className="rounded-xl border border-[#1C2B4A] px-3 py-2.5 text-xs text-slate-300"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-8">
            {teams.length === 0 ? (
              <div className="rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-8 text-center text-xs text-slate-400 sm:col-span-2">
                No teams yet. Create your new teams on the left to get started.
              </div>
            ) : (
              teams.map((t) => {
                const tPlayers = players.filter((p) => p.team_id === t.id).length;
                const tMatches = matches.filter(
                  (m) => m.team_a_id === t.id || m.team_b_id === t.id
                ).length;
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-4"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-xs font-bold text-white"
                        style={{ backgroundColor: `${t.primary_color}30` }}
                      >
                        {t.short_name}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-white">{t.name}</p>
                        <p className="text-xs text-slate-400">
                          {t.department || "ECLAT Squad"} • {tPlayers} player(s) • {tMatches} match(es)
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTeamId(t.id);
                          setTeamName(t.name);
                          setTeamShort(t.short_name);
                          setTeamDept(t.department ?? "");
                          setTeamColor(t.primary_color || "#D4AF37");
                        }}
                        title="Edit team"
                        className="rounded-lg p-2 text-slate-400 hover:bg-[#D4AF37]/15 hover:text-[#F6DC82]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTeam(t)}
                        title="Completely delete team and all its players & matches"
                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PLAYERS TAB */}
      {tab === "players" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreatePlayer}
            className="space-y-3 rounded-2xl border border-[#1C2B4A] bg-[#0B1221] p-5 lg:col-span-4"
          >
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#D4AF37]">
              {editingPlayerId ? "Edit Player" : "Register Player"}
            </h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Player Full Name
              </label>
              <input
                required
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Arjun Verma"
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Employee ID
                </label>
                <input
                  required
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="ECL-1042"
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Jersey #
                </label>
                <input
                  type="number"
                  value={jerseyNumber}
                  onChange={(e) => setJerseyNumber(e.target.value)}
                  placeholder="18"
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Assign Team
              </label>
              <select
                value={playerTeamId}
                onChange={(e) => setPlayerTeamId(e.target.value)}
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
              >
                <option value="">Unassigned</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Playing Role
              </label>
              <select
                value={playingRole}
                onChange={(e) =>
                  setPlayingRole(e.target.value as Player["playing_role"])
                }
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
              >
                <option value="Batter">Batter</option>
                <option value="Bowler">Bowler</option>
                <option value="All-rounder">All-rounder</option>
                <option value="Wicketkeeper">Wicketkeeper</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Batting Style
                </label>
                <select
                  value={battingStyle}
                  onChange={(e) => setBattingStyle(e.target.value)}
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                >
                  <option>Right-hand bat</option>
                  <option>Left-hand bat</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Bowling Style
                </label>
                <select
                  value={bowlingStyle}
                  onChange={(e) => setBowlingStyle(e.target.value)}
                  className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
                >
                  <option>Right-arm medium</option>
                  <option>Right-arm fast</option>
                  <option>Right-arm offbreak</option>
                  <option>Right-arm legbreak</option>
                  <option>Left-arm fast</option>
                  <option>Slow left-arm orthodox</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Photo URL (optional)
              </label>
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://example.com/player-photo.jpg"
                className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#050811]"
              >
                <UserPlus className="h-4 w-4" />
                {editingPlayerId ? "Save Player" : "Register Player"}
              </button>
              {editingPlayerId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPlayerId(null);
                    setPlayerName("");
                    setEmployeeId("");
                    setJerseyNumber("");
                    setPhotoUrl("");
                  }}
                  className="rounded-xl border border-[#1C2B4A] px-3 py-2.5 text-xs text-slate-300"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="overflow-hidden rounded-2xl border border-[#1C2B4A] bg-[#0B1221] lg:col-span-8">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1C2B4A] bg-[#0E172A] text-[11px] uppercase text-slate-400">
                    <th className="px-4 py-3">Player</th>
                    <th className="px-3 py-3">Emp ID</th>
                    <th className="px-3 py-3">Team</th>
                    <th className="px-3 py-3">Role</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C2B4A]/50">
                  {players.map((p) => {
                    const team = teams.find((t) => t.id === p.team_id);
                    return (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5 font-semibold text-white">
                          {p.full_name}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-400">
                          {p.employee_id}
                        </td>
                        <td className="px-3 py-2.5 text-slate-300">
                          {team?.name ?? "Unassigned"}
                        </td>
                        <td className="px-3 py-2.5 text-slate-400">
                          {p.playing_role}
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPlayerId(p.id);
                              setPlayerName(p.full_name);
                              setEmployeeId(p.employee_id);
                              setPlayerTeamId(p.team_id ?? "");
                              setBattingStyle(p.batting_style);
                              setBowlingStyle(p.bowling_style);
                              setPlayingRole(p.playing_role);
                              setJerseyNumber(
                                p.jersey_number ? String(p.jersey_number) : ""
                              );
                              setPhotoUrl(p.photo_url ?? "");
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#D4AF37]/15 hover:text-[#F6DC82]"
                            title="Edit player"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePlayer(p.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                            title="Remove player"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* AI TELUGU COMMENTARY MANAGEMENT TAB */}
      {tab === "telugu_commentary" && (
        <AdminTeluguCommentarySection matches={matches} players={players} />
      )}
    </div>
  );
}
