import { after, NextResponse } from "next/server";
import { z } from "zod";
import { getInningsOversLimit } from "@/lib/cricket/engine";
import { requireAdminApi } from "@/lib/supabase/admin-auth";
import type { Match } from "@/types/cricket";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import {
  broadcastMatchUpdate,
  finalizeMatchResult,
  logAdminAudit,
} from "@/lib/supabase/match-writer";
import { generateAndPersistTeluguCommentary } from "@/lib/supabase/telugu-commentary-writer";

const controlSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_toss"),
    toss_winner_id: z.string().uuid(),
    toss_decision: z.enum(["bat", "bowl"]),
  }),
  z.object({
    action: z.literal("set_playing_xi"),
    team_id: z.string().uuid(),
    entries: z.array(
      z.object({
        player_id: z.string().uuid(),
        batting_order: z.number().int().min(1),
        is_captain: z.boolean().default(false),
        is_wicketkeeper: z.boolean().default(false),
        is_substitute: z.boolean().default(false),
        replaced_player_id: z.string().uuid().nullable().optional(),
      })
    ),
  }),
  z.object({
    action: z.literal("start_match"),
    batting_team_id: z.string().uuid().optional(),
    bowling_team_id: z.string().uuid().optional(),
    striker_id: z.string().uuid().nullable().optional(),
    non_striker_id: z.string().uuid().nullable().optional(),
    bowler_id: z.string().uuid().nullable().optional(),
  }),
  z.object({
    action: z.literal("pause_match"),
  }),
  z.object({
    action: z.literal("resume_match"),
  }),
  z.object({
    action: z.literal("start_next_innings"),
    batting_team_id: z.string().uuid(),
    bowling_team_id: z.string().uuid(),
    striker_id: z.string().uuid().nullable().optional(),
    non_striker_id: z.string().uuid().nullable().optional(),
    bowler_id: z.string().uuid().nullable().optional(),
  }),
  z.object({
    action: z.literal("set_lineup"),
    innings_id: z.string().uuid(),
    striker_id: z.string().uuid().nullable().optional(),
    non_striker_id: z.string().uuid().nullable().optional(),
    current_bowler_id: z.string().uuid().nullable().optional(),
  }),
  z.object({
    action: z.literal("finish_match"),
    player_of_match_id: z.string().uuid().nullable().optional(),
  }),
  z.object({
    action: z.literal("reopen_match"),
  }),
  z.object({
    action: z.literal("abandon_match"),
    reason: z.string().trim().max(200).optional(),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id: matchId } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = controlSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid control action", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const { data: match, error: matchErr } = await supabase
    .from("matches")
    .select("*")
    .eq("id", matchId)
    .single();

  if (matchErr || !match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  const payload = parsed.data;

  try {
    if (payload.action === "set_toss") {
      const otherTeam =
        payload.toss_winner_id === match.team_a_id
          ? match.team_b_id
          : match.team_a_id;
      const battingFirstId =
        payload.toss_decision === "bat" ? payload.toss_winner_id : otherTeam;
      const bowlingFirstId =
        payload.toss_decision === "bat" ? otherTeam : payload.toss_winner_id;

      await supabase
        .from("matches")
        .update({
          toss_winner_id: payload.toss_winner_id,
          toss_decision: payload.toss_decision,
          batting_first_team_id: battingFirstId,
          bowling_first_team_id: bowlingFirstId,
          status: match.status === "upcoming" ? "toss" : match.status,
        })
        .eq("id", matchId);
    } else if (payload.action === "set_playing_xi") {
      await supabase
        .from("playing_xi")
        .delete()
        .eq("match_id", matchId)
        .eq("team_id", payload.team_id);

      if (payload.entries.length > 0) {
        const rows = payload.entries.map((e) => ({
          match_id: matchId,
          team_id: payload.team_id,
          player_id: e.player_id,
          batting_order: e.batting_order,
          is_captain: e.is_captain,
          is_wicketkeeper: e.is_wicketkeeper,
          is_substitute: e.is_substitute,
          replaced_player_id: e.replaced_player_id ?? null,
        }));
        const { error } = await supabase.from("playing_xi").insert(rows);
        if (error) throw new Error(error.message);
      }
      if (match.status === "completed") {
        await finalizeMatchResult({ supabase, matchId });
      }
    } else if (payload.action === "start_match") {
      const battingTeamId =
        payload.batting_team_id ?? match.batting_first_team_id ?? match.team_a_id;
      const bowlingTeamId =
        payload.bowling_team_id ??
        (battingTeamId === match.team_a_id ? match.team_b_id : match.team_a_id);

      const { data: existingInn1 } = await supabase
        .from("match_innings")
        .select("*")
        .eq("match_id", matchId)
        .eq("innings_number", 1)
        .maybeSingle();

      if (!existingInn1) {
        const inn1OversLimit = getInningsOversLimit(match as Match, {
          innings_number: 1,
          overs_limit: null,
        });
        const { error: innErr } = await supabase.from("match_innings").insert({
          match_id: matchId,
          innings_number: 1,
          batting_team_id: battingTeamId,
          bowling_team_id: bowlingTeamId,
          overs_limit: inn1OversLimit,
          striker_id: payload.striker_id ?? null,
          non_striker_id: payload.non_striker_id ?? null,
          current_bowler_id: payload.bowler_id ?? null,
          status: "live",
          started_at: new Date().toISOString(),
        });
        if (innErr) throw new Error(innErr.message);
      } else {
        await supabase
          .from("match_innings")
          .update({
            status: "live",
            striker_id: payload.striker_id ?? existingInn1.striker_id,
            non_striker_id: payload.non_striker_id ?? existingInn1.non_striker_id,
            current_bowler_id: payload.bowler_id ?? existingInn1.current_bowler_id,
          })
          .eq("id", existingInn1.id);
      }

      await supabase
        .from("matches")
        .update({
          status: "live",
          batting_first_team_id: battingTeamId,
          bowling_first_team_id: bowlingTeamId,
          current_innings_number: 1,
          started_at: match.started_at ?? new Date().toISOString(),
        })
        .eq("id", matchId);

      await supabase
        .from("fixtures")
        .update({ status: "live" })
        .eq("match_id", matchId);
    } else if (payload.action === "pause_match") {
      await supabase
        .from("matches")
        .update({ status: "paused" })
        .eq("id", matchId);
      await supabase
        .from("match_innings")
        .update({ status: "paused" })
        .eq("match_id", matchId)
        .eq("innings_number", match.current_innings_number);
    } else if (payload.action === "resume_match") {
      await supabase
        .from("matches")
        .update({ status: "live" })
        .eq("id", matchId);
      await supabase
        .from("match_innings")
        .update({ status: "live" })
        .eq("match_id", matchId)
        .eq("innings_number", match.current_innings_number);
    } else if (payload.action === "start_next_innings") {
      const nextNum = match.current_innings_number + 1;
      const maxInnings = match.innings_per_team * 2;
      if (nextNum > maxInnings) {
        throw new Error(`Match format only allows ${maxInnings} innings.`);
      }

      // Close previous innings if still live
      await supabase
        .from("match_innings")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("match_id", matchId)
        .eq("innings_number", match.current_innings_number)
        .neq("status", "completed");

      const { data: allInnings } = await supabase
        .from("match_innings")
        .select("*")
        .eq("match_id", matchId);

      let targetRuns: number | null = null;
      if (nextNum === 2 && match.innings_per_team === 1) {
        const inn1 = (allInnings ?? []).find((i) => i.innings_number === 1);
        if (inn1) targetRuns = inn1.total_runs + 1;
      } else if (nextNum === 4 && match.innings_per_team === 2) {
        const batTotal = (allInnings ?? [])
          .filter((i) => i.batting_team_id === payload.batting_team_id)
          .reduce((acc, i) => acc + i.total_runs, 0);
        const bowlTotal = (allInnings ?? [])
          .filter((i) => i.batting_team_id === payload.bowling_team_id)
          .reduce((acc, i) => acc + i.total_runs, 0);
        targetRuns = Math.max(1, bowlTotal - batTotal + 1);
      }

      const nextOversLimit = getInningsOversLimit(match as Match, {
        innings_number: nextNum,
        overs_limit: null,
      });

      const { error: insertErr } = await supabase.from("match_innings").insert({
        match_id: matchId,
        innings_number: nextNum,
        batting_team_id: payload.batting_team_id,
        bowling_team_id: payload.bowling_team_id,
        overs_limit: nextOversLimit,
        target_runs: targetRuns,
        striker_id: payload.striker_id ?? null,
        non_striker_id: payload.non_striker_id ?? null,
        current_bowler_id: payload.bowler_id ?? null,
        status: "live",
        started_at: new Date().toISOString(),
      });
      if (insertErr) throw new Error(insertErr.message);

      await supabase
        .from("matches")
        .update({
          status: "live",
          current_innings_number: nextNum,
        })
        .eq("id", matchId);
    } else if (payload.action === "set_lineup") {
      const updates: Record<string, string | null> = {};
      if (payload.striker_id !== undefined) updates.striker_id = payload.striker_id;
      if (payload.non_striker_id !== undefined)
        updates.non_striker_id = payload.non_striker_id;
      if (payload.current_bowler_id !== undefined)
        updates.current_bowler_id = payload.current_bowler_id;

      const { error } = await supabase
        .from("match_innings")
        .update(updates)
        .eq("id", payload.innings_id)
        .eq("match_id", matchId);
      if (error) throw new Error(error.message);
    } else if (payload.action === "finish_match") {
      await supabase
        .from("match_innings")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("match_id", matchId)
        .neq("status", "completed");

      await finalizeMatchResult({
        supabase,
        matchId,
        playerOfMatchId: payload.player_of_match_id,
      });
    } else if (payload.action === "reopen_match") {
      await supabase
        .from("match_innings")
        .update({ status: "live", completed_at: null })
        .eq("match_id", matchId)
        .eq("innings_number", match.current_innings_number);

      await supabase
        .from("matches")
        .update({
          status: "live",
          completed_at: null,
          winner_team_id: null,
          win_margin_type: null,
          win_margin_value: null,
          result_summary: null,
          player_of_match_id: null,
          best_batsman_id: null,
          best_bowler_id: null,
          awards_summary: null,
        })
        .eq("id", matchId);

      await supabase
        .from("fixtures")
        .update({ status: "live" })
        .eq("match_id", matchId);
    } else if (payload.action === "abandon_match") {
      await supabase
        .from("matches")
        .update({
          status: "abandoned",
          win_margin_type: "abandoned",
          result_summary: payload.reason || "Match Abandoned",
          completed_at: new Date().toISOString(),
        })
        .eq("id", matchId);
    }

    await logAdminAudit({
      supabase,
      actorId: auth.admin.userId,
      action: `match_${payload.action}`,
      entityType: "match",
      entityId: matchId,
      details: payload as Record<string, unknown>,
    });

    await broadcastMatchUpdate(matchId, {
      type: "match_control",
      action: payload.action,
    });

    if (payload.action === "finish_match") {
      after(async () => {
        try {
          await generateAndPersistTeluguCommentary({
            supabase,
            matchId,
            outcomeType: "match_win",
          });
        } catch {
          // Non-blocking
        }
      });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Match control action failed" },
      { status: 400 }
    );
  }
}
