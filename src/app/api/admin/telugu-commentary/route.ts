import { NextResponse } from "next/server";
import { z } from "zod";
import { getConfiguredAiProviderInfo } from "@/lib/ai/telugu-commentary";
import { requireAdminApi } from "@/lib/supabase/admin-auth";
import { broadcastMatchUpdate, logAdminAudit } from "@/lib/supabase/match-writer";
import {
  generateAndPersistTeluguCommentary,
  getOrCreateTeluguSettings,
} from "@/lib/supabase/telugu-commentary-writer";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import type { BallEvent } from "@/types/cricket";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(req.url);
  const matchId = searchParams.get("matchId");
  const overParam = searchParams.get("over");
  const playerId = searchParams.get("playerId");

  const settings = await getOrCreateTeluguSettings(supabase);

  let query = supabase
    .from("telugu_commentary_history")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (matchId) query = query.eq("match_id", matchId);
  if (overParam !== null && overParam !== "" && !Number.isNaN(Number(overParam))) {
    query = query.eq("over_number", Number(overParam));
  }
  if (playerId) {
    query = query.or(`striker_id.eq.${playerId},bowler_id.eq.${playerId}`);
  }

  const { data: history, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json(
    {
      settings,
      aiProviderInfo: getConfiguredAiProviderInfo(),
      history: history ?? [],
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      },
    }
  );
}

const patchSettingsSchema = z.object({
  is_enabled: z.boolean().optional(),
  match_filter_mode: z.enum(["all", "selected"]).optional(),
  selected_match_ids: z.array(z.string().uuid()).optional(),
  disabled_match_ids: z.array(z.string().uuid()).optional(),
  style: z.enum(["comedy", "professional", "mass", "balanced"]).optional(),
  comedy_intensity: z.enum(["low", "medium", "high"]).optional(),
  serious_frequency: z.enum(["low", "medium", "high"]).optional(),
  player_humour: z.boolean().optional(),
  situation_humour: z.boolean().optional(),
  family_safe: z.boolean().optional(),
  language_mode: z.enum(["telugu_only", "telugu_english"]).optional(),
  notifyMatchId: z.string().uuid().optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid commentary settings payload" },
      { status: 400 }
    );
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 500 }
    );
  }

  await getOrCreateTeluguSettings(supabase);

  const { notifyMatchId, ...updateFields } = parsed.data;

  const { data: updated, error } = await supabase
    .from("telugu_commentary_settings")
    .update({
      ...updateFields,
      updated_at: new Date().toISOString(),
    })
    .eq("scope", "global")
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "update_telugu_commentary_settings",
    entityType: "telugu_commentary_settings",
    entityId: updated.id,
    details: updateFields,
  });

  if (notifyMatchId) {
    await broadcastMatchUpdate(notifyMatchId, {
      type: "telugu_settings_changed",
    });
  }

  return NextResponse.json({ settings: updated });
}

const postActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("regenerate"),
    historyId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("generate_latest"),
    matchId: z.string().uuid(),
  }),
]);

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = postActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid commentary action payload" },
      { status: 400 }
    );
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 500 }
    );
  }

  if (parsed.data.action === "regenerate") {
    const { data: existing } = await supabase
      .from("telugu_commentary_history")
      .select("*")
      .eq("id", parsed.data.historyId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Commentary entry not found" },
        { status: 404 }
      );
    }

    let ball: BallEvent | null = null;
    if (existing.ball_event_id) {
      const { data: ballRow } = await supabase
        .from("ball_events")
        .select("*")
        .eq("id", existing.ball_event_id)
        .maybeSingle();
      ball = (ballRow as BallEvent | null) ?? null;
    }

    const res = await generateAndPersistTeluguCommentary({
      supabase,
      matchId: existing.match_id,
      inningsId: existing.innings_id,
      ball,
      outcomeType:
        existing.category === "match_win"
          ? "match_win"
          : existing.category === "match_loss"
            ? "match_loss"
            : "ball",
      forceRegenerate: true,
    });

    if (!res.entry) {
      return NextResponse.json(
        { error: res.reason || "Failed to regenerate commentary" },
        { status: 400 }
      );
    }

    return NextResponse.json({ entry: res.entry });
  }

  // generate_latest for a match
  const { data: latestBall } = await supabase
    .from("ball_events")
    .select("*")
    .eq("match_id", parsed.data.matchId)
    .eq("is_undone", false)
    .order("sequence_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  const res = await generateAndPersistTeluguCommentary({
    supabase,
    matchId: parsed.data.matchId,
    inningsId: latestBall?.innings_id ?? null,
    ball: (latestBall as BallEvent | null) ?? null,
    outcomeType: latestBall ? "ball" : "match_win",
    forceRegenerate: true,
  });

  if (!res.entry) {
    return NextResponse.json(
      { error: res.reason || "No active delivery or innings found to commentate" },
      { status: 400 }
    );
  }

  return NextResponse.json({ entry: res.entry });
}

export async function DELETE(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json(
      { error: "Commentary id is required" },
      { status: 400 }
    );
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 500 }
    );
  }

  const { error } = await supabase
    .from("telugu_commentary_history")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "delete_telugu_commentary",
    entityType: "telugu_commentary_history",
    entityId: id,
  });

  return NextResponse.json({ success: true });
}
