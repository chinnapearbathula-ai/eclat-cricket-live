import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/supabase/admin-auth";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import { logAdminAudit } from "@/lib/supabase/match-writer";

const playerSchema = z.object({
  id: z.string().uuid().optional(),
  team_id: z.string().uuid().nullable().optional(),
  full_name: z.string().trim().min(2).max(100),
  employee_id: z.string().trim().min(2).max(40),
  batting_style: z.string().trim().min(2).max(50).default("Right-hand bat"),
  bowling_style: z.string().trim().min(2).max(50).default("Right-arm medium"),
  playing_role: z
    .enum(["Batter", "Bowler", "All-rounder", "Wicketkeeper"])
    .default("All-rounder"),
  jersey_number: z.number().int().min(0).max(999).nullable().optional(),
  photo_url: z.string().trim().max(500).nullable().optional(),
});

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const { data, error } = await supabase
    .from("players")
    .select("*, team:teams(id, name, short_name)")
    .order("full_name", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ players: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = playerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid player details", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const { data, error } = await supabase
    .from("players")
    .insert({
      team_id: parsed.data.team_id ?? null,
      full_name: parsed.data.full_name,
      employee_id: parsed.data.employee_id,
      batting_style: parsed.data.batting_style,
      bowling_style: parsed.data.bowling_style,
      playing_role: parsed.data.playing_role,
      jersey_number: parsed.data.jersey_number ?? null,
      photo_url: parsed.data.photo_url || null,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "create_player",
    entityType: "player",
    entityId: data.id,
    details: { employee_id: data.employee_id, full_name: data.full_name },
  });

  return NextResponse.json({ player: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = playerSchema.extend({ id: z.string().uuid() }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid player update", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const { id, ...fields } = parsed.data;
  const { data, error } = await supabase
    .from("players")
    .update(fields)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "update_player",
    entityType: "player",
    entityId: id,
    details: fields,
  });

  return NextResponse.json({ player: data });
}

export async function DELETE(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Player id is required" }, { status: 400 });
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const { error } = await supabase.from("players").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "delete_player",
    entityType: "player",
    entityId: id,
  });

  return NextResponse.json({ success: true });
}
