import { after, NextResponse } from "next/server";
import { z } from "zod";
import { buildValidatedBallEvent } from "@/lib/cricket/engine";
import { requireAdminApi } from "@/lib/supabase/admin-auth";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import {
  broadcastMatchUpdate,
  finalizeMatchResult,
  logAdminAudit,
  syncInningsProjections,
} from "@/lib/supabase/match-writer";
import { generateAndPersistTeluguCommentary } from "@/lib/supabase/telugu-commentary-writer";
import type { BallEvent, Match, MatchInnings, Player } from "@/types/cricket";

const submitBallSchema = z.object({
  inningsId: z.string().uuid(),
  strikerId: z.string().uuid(),
  nonStrikerId: z.string().uuid(),
  bowlerId: z.string().uuid(),
  runsOffBat: z.number().int().min(0).max(10).default(0),
  extraType: z
    .enum(["wide", "no_ball", "bye", "leg_bye", "penalty"])
    .nullable()
    .optional(),
  extraRuns: z.number().int().min(0).max(20).default(0),
  secondaryExtraType: z.enum(["bye", "leg_bye"]).nullable().optional(),
  secondaryExtraRuns: z.number().int().min(0).max(10).default(0),
  isWicket: z.boolean().default(false),
  dismissalType: z
    .enum([
      "bowled",
      "caught",
      "lbw",
      "run_out",
      "stumped",
      "hit_wicket",
      "retired_out",
      "retired_hurt",
      "obstructing_field",
      "timed_out",
      "hit_twice",
      "handled_ball",
    ])
    .nullable()
    .optional(),
  dismissedPlayerId: z.string().uuid().nullable().optional(),
  fielderId: z.string().uuid().nullable().optional(),
  lbwReview: z
    .object({
      isNoBall: z.boolean(),
      pitched: z.enum(["in_line", "outside_off", "outside_leg"]),
      hitBatFirst: z.boolean(),
      impact: z.enum(["in_line", "outside_off", "outside_leg"]),
      playingShot: z.boolean(),
      wicketsProjection: z.enum(["hitting", "umpires_call", "missing"]),
      umpireDecision: z.enum(["out", "not_out"]),
      lawEvaluationPassed: z.boolean(),
      evaluationReason: z.string(),
    })
    .nullable()
    .optional(),
  customCommentary: z.string().max(300).optional(),
  clientSubmissionId: z.string().max(100).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id: matchId } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = submitBallSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid ball submission", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const input = parsed.data;

  // Duplicate-submission protection
  if (input.clientSubmissionId) {
    const { data: existingDup } = await supabase
      .from("ball_events")
      .select("id")
      .eq("innings_id", input.inningsId)
      .eq("client_submission_id", input.clientSubmissionId)
      .maybeSingle();

    if (existingDup) {
      return NextResponse.json({ duplicate: true, ballId: existingDup.id });
    }
  }

  const [
    { data: matchRow },
    { data: inningsRow },
    { data: existingBalls },
    { data: playerRows },
  ] = await Promise.all([
    supabase.from("matches").select("*").eq("id", matchId).single(),
    supabase
      .from("match_innings")
      .select("*")
      .eq("id", input.inningsId)
      .eq("match_id", matchId)
      .single(),
    supabase
      .from("ball_events")
      .select("*")
      .eq("innings_id", input.inningsId)
      .order("sequence_number", { ascending: true }),
    supabase.from("players").select("*"),
  ]);

  if (!matchRow || !inningsRow) {
    return NextResponse.json({ error: "Match or innings not found" }, { status: 404 });
  }

  const playersById: Record<string, Player> = {};
  for (const p of (playerRows ?? []) as Player[]) {
    playersById[p.id] = p;
  }

  try {
    const validated = buildValidatedBallEvent({
      match: matchRow as Match,
      innings: inningsRow as MatchInnings,
      existingBalls: (existingBalls ?? []) as BallEvent[],
      input,
      playersById,
    });

    const { data: insertedBall, error: insertErr } = await supabase
      .from("ball_events")
      .insert({
        ...validated,
        created_by: auth.admin.userId,
      })
      .select("*")
      .single();

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 400 });
    }

    const computed = await syncInningsProjections({
      supabase,
      matchId,
      inningsId: input.inningsId,
    });

    // Transition match to innings_break or completed if innings finished
    if (computed.isInningsComplete) {
      const totalAllowedInnings = (matchRow as Match).innings_per_team * 2;
      if ((inningsRow as MatchInnings).innings_number >= totalAllowedInnings) {
        await finalizeMatchResult({ supabase, matchId });
      } else {
        await supabase
          .from("matches")
          .update({ status: "innings_break" })
          .eq("id", matchId);
      }
    }

    await logAdminAudit({
      supabase,
      actorId: auth.admin.userId,
      action: "record_ball",
      entityType: "ball_event",
      entityId: insertedBall.id,
      details: {
        matchId,
        inningsId: input.inningsId,
        runs: validated.total_runs,
        wicket: validated.is_wicket,
      },
    });

    await broadcastMatchUpdate(matchId, {
      type: "ball_insert",
      ball: insertedBall,
    });

    after(async () => {
      try {
        await generateAndPersistTeluguCommentary({
          supabase,
          matchId,
          inningsId: input.inningsId,
          ball: insertedBall as BallEvent,
          outcomeType: "ball",
        });
      } catch {
        // Never disrupt live scoring on commentary error
      }
    });

    return NextResponse.json({ ball: insertedBall, computed }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to score ball" },
      { status: 400 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id: matchId } = await context.params;
  const body = await req.json().catch(() => null);
  const schema = z.object({
    ballId: z.string().uuid(),
    inningsId: z.string().uuid(),
    runsOffBat: z.number().int().min(0).max(10).optional(),
    extraRuns: z.number().int().min(0).max(20).optional(),
    isWicket: z.boolean().optional(),
    dismissalType: z
      .enum([
        "bowled",
        "caught",
        "lbw",
        "run_out",
        "stumped",
        "hit_wicket",
        "retired_out",
        "retired_hurt",
        "obstructing_field",
        "timed_out",
        "hit_twice",
        "handled_ball",
      ])
      .nullable()
      .optional(),
    dismissedPlayerId: z.string().uuid().nullable().optional(),
    fielderId: z.string().uuid().nullable().optional(),
    commentary: z.string().max(300).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid ball correction payload" }, { status: 400 });
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const { data: ball } = await supabase
    .from("ball_events")
    .select("*")
    .eq("id", parsed.data.ballId)
    .eq("match_id", matchId)
    .single();

  if (!ball) {
    return NextResponse.json({ error: "Ball event not found" }, { status: 404 });
  }

  const nextBat = parsed.data.runsOffBat ?? ball.runs_off_bat;
  const nextExtra = parsed.data.extraRuns ?? ball.extra_runs;
  const nextTotal = nextBat + nextExtra + (ball.secondary_extra_runs ?? 0);
  const nextIsWicket = parsed.data.isWicket ?? ball.is_wicket;
  const nextDismissalType = nextIsWicket
    ? (parsed.data.dismissalType ?? ball.dismissal_type)
    : null;
  const nextDismissedId = nextIsWicket
    ? (parsed.data.dismissedPlayerId !== undefined
        ? parsed.data.dismissedPlayerId
        : ball.dismissed_player_id)
    : null;
  const nextFielderId = nextIsWicket
    ? (parsed.data.fielderId !== undefined
        ? parsed.data.fielderId
        : ball.fielder_id)
    : null;

  await supabase
    .from("ball_events")
    .update({
      runs_off_bat: nextBat,
      extra_runs: nextExtra,
      total_runs: nextTotal,
      is_boundary_four: nextBat === 4,
      is_boundary_six: nextBat === 6,
      is_wicket: nextIsWicket,
      dismissal_type: nextDismissalType,
      dismissed_player_id: nextDismissedId,
      fielder_id: nextFielderId,
      ...(parsed.data.commentary ? { commentary: parsed.data.commentary } : {}),
    })
    .eq("id", ball.id);

  const computed = await syncInningsProjections({
    supabase,
    matchId,
    inningsId: parsed.data.inningsId,
  });

  // Automatically recalculate final result and all 3 T10 awards if match is completed
  const { data: matchStatusRow } = await supabase
    .from("matches")
    .select("status")
    .eq("id", matchId)
    .single();
  if (matchStatusRow?.status === "completed") {
    await finalizeMatchResult({ supabase, matchId });
  }

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "correct_ball",
    entityType: "ball_event",
    entityId: ball.id,
    details: parsed.data,
  });

  await broadcastMatchUpdate(matchId, { type: "ball_edit" });

  return NextResponse.json({ computed });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id: matchId } = await context.params;
  const { searchParams } = new URL(req.url);
  const inningsId = searchParams.get("inningsId");

  if (!inningsId) {
    return NextResponse.json({ error: "inningsId is required" }, { status: 400 });
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const { data: lastBall } = await supabase
    .from("ball_events")
    .select("*")
    .eq("innings_id", inningsId)
    .eq("match_id", matchId)
    .eq("is_undone", false)
    .order("sequence_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!lastBall) {
    return NextResponse.json({ error: "No active balls to undo" }, { status: 400 });
  }

  await supabase
    .from("ball_events")
    .update({ is_undone: true })
    .eq("id", lastBall.id);

  await supabase
    .from("telugu_commentary_history")
    .delete()
    .eq("ball_event_id", lastBall.id);

  // Reopen innings & match if undoing the final ball reopened it (and clear final awards)
  await supabase
    .from("match_innings")
    .update({ status: "live", completed_at: null })
    .eq("id", inningsId);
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
    .eq("id", matchId)
    .in("status", ["innings_break", "completed"]);

  const computed = await syncInningsProjections({
    supabase,
    matchId,
    inningsId,
  });

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "undo_ball",
    entityType: "ball_event",
    entityId: lastBall.id,
    details: { inningsId, sequence: lastBall.sequence_number },
  });

  await broadcastMatchUpdate(matchId, { type: "ball_undo" });

  return NextResponse.json({ undoneBallId: lastBall.id, computed });
}
