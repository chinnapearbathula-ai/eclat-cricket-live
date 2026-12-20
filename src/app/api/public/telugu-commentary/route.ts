import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getConfiguredAiProviderInfo,
  isMatchCommentaryEnabled,
} from "@/lib/ai/telugu-commentary";
import { getOrCreateTeluguSettings } from "@/lib/supabase/telugu-commentary-writer";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const matchId = searchParams.get("matchId");
  const visitorId = searchParams.get("visitorId");

  if (!matchId) {
    return NextResponse.json(
      { error: "matchId is required" },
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

  const settings = await getOrCreateTeluguSettings(supabase);
  const enabledForMatch = isMatchCommentaryEnabled(settings, matchId);

  const { data: history } = await supabase
    .from("telugu_commentary_history")
    .select("*")
    .eq("match_id", matchId)
    .order("created_at", { ascending: false })
    .limit(60);

  let userPreferences = null;
  if (visitorId && visitorId.length >= 8 && visitorId.length <= 100) {
    const { data: pref } = await supabase
      .from("user_commentary_preferences")
      .select("*")
      .eq("visitor_id", visitorId)
      .maybeSingle();
    userPreferences = pref ?? null;
  }

  const aiInfo = getConfiguredAiProviderInfo();

  return NextResponse.json(
    {
      enabledForMatch,
      settings: {
        is_enabled: settings.is_enabled,
        style: settings.style,
        language_mode: settings.language_mode,
      },
      aiProviderConfigured: aiInfo.configured,
      history: history ?? [],
      userPreferences,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      },
    }
  );
}

const prefSchema = z.object({
  visitorId: z.string().trim().min(8).max(100),
  commentaryEnabled: z.boolean(),
  voiceEnabled: z.boolean(),
  isMuted: z.boolean(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = prefSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid preferences payload" },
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

  const { data, error } = await supabase
    .from("user_commentary_preferences")
    .upsert(
      {
        visitor_id: parsed.data.visitorId,
        commentary_enabled: parsed.data.commentaryEnabled,
        voice_enabled: parsed.data.voiceEnabled,
        is_muted: parsed.data.isMuted,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "visitor_id" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ preferences: data });
}
