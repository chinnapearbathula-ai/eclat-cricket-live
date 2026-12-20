import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/supabase/admin-auth";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import {
  broadcastMatchUpdate,
  logAdminAudit,
} from "@/lib/supabase/match-writer";

const createMatchSchema = z
  .object({
    match_name: z.string().trim().min(2).max(120),
    team_a_id: z.string().uuid(),
    team_b_id: z.string().uuid(),
    match_date: z.string().min(4),
    venue: z.string().trim().min(2).max(120),
    players_per_team: z.number().int().min(2).max(15),
    team_a_players_count: z.number().int().min(2).max(15).nullable().optional(),
    team_b_players_count: z.number().int().min(2).max(15).nullable().optional(),
    innings_per_team: z.union([z.literal(1), z.literal(2)]),
    overs_per_innings: z.number().int().min(1).max(100),
    innings_overs: z
      .record(z.string(), z.number().int().min(1).max(100))
      .optional(),
    toss_winner_id: z.string().uuid().nullable().optional(),
    toss_decision: z.enum(["bat", "bowl"]).nullable().optional(),
    stage: z
      .enum(["Group Stage", "Quarter Final", "Semi Final", "Third Place", "Final"])
      .optional(),
  })
  .refine((d) => d.team_a_id !== d.team_b_id, {
    message: "Team A and Team B must be different teams.",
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
    .from("matches")
    .select(
      `
      *,
      team_a:teams!matches_team_a_id_fkey(*),
      team_b:teams!matches_team_b_id_fkey(*)
    `
    )
    .order("match_date", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ matches: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = createMatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid match configuration", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const d = parsed.data;

  // Resolve active tournament
  const { data: tourney } = await supabase
    .from("tournament")
    .select("id")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let battingFirstId: string | null = null;
  let bowlingFirstId: string | null = null;
  let status: "upcoming" | "toss" = "upcoming";

  if (d.toss_winner_id && d.toss_decision) {
    const otherTeam =
      d.toss_winner_id === d.team_a_id ? d.team_b_id : d.team_a_id;
    battingFirstId = d.toss_decision === "bat" ? d.toss_winner_id : otherTeam;
    bowlingFirstId = d.toss_decision === "bat" ? otherTeam : d.toss_winner_id;
    status = "toss";
  }

  const totalInningsCount = d.innings_per_team * 2;
  const normalizedInningsOvers: Record<string, number> = {};
  for (let i = 1; i <= totalInningsCount; i++) {
    normalizedInningsOvers[String(i)] =
      d.innings_overs?.[String(i)] ?? d.overs_per_innings;
  }

  const { data: match, error } = await supabase
    .from("matches")
    .insert({
      tournament_id: tourney?.id ?? null,
      match_name: d.match_name,
      team_a_id: d.team_a_id,
      team_b_id: d.team_b_id,
      match_date: new Date(d.match_date).toISOString(),
      venue: d.venue,
      players_per_team: d.players_per_team,
      team_a_players_count: d.team_a_players_count ?? d.players_per_team,
      team_b_players_count: d.team_b_players_count ?? d.players_per_team,
      innings_per_team: d.innings_per_team,
      overs_per_innings: normalizedInningsOvers["1"] ?? d.overs_per_innings,
      innings_overs: normalizedInningsOvers,
      toss_winner_id: d.toss_winner_id ?? null,
      toss_decision: d.toss_decision ?? null,
      batting_first_team_id: battingFirstId,
      bowling_first_team_id: bowlingFirstId,
      status,
      is_published: true,
      created_by: auth.admin.userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Create fixture entry automatically
  const { count } = await supabase
    .from("fixtures")
    .select("id", { count: "exact", head: true });

  await supabase.from("fixtures").insert({
    tournament_id: tourney?.id ?? null,
    match_id: match.id,
    fixture_number: (count ?? 0) + 1,
    stage: d.stage ?? "Group Stage",
    team_a_id: d.team_a_id,
    team_b_id: d.team_b_id,
    scheduled_at: match.match_date,
    venue: d.venue,
    status: "scheduled",
  });

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "create_match",
    entityType: "match",
    entityId: match.id,
    details: { match_name: d.match_name, overs: d.overs_per_innings },
  });

  await broadcastMatchUpdate(match.id, { type: "match_created" });

  return NextResponse.json({ match }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const schema = z.object({
    id: z.string().uuid(),
    match_name: z.string().trim().min(2).max(120).optional(),
    match_date: z.string().optional(),
    venue: z.string().trim().min(2).max(120).optional(),
    overs_per_innings: z.number().int().min(1).max(100).optional(),
    innings_overs: z
      .record(z.string(), z.number().int().min(1).max(100))
      .optional(),
    players_per_team: z.number().int().min(2).max(15).optional(),
    team_a_players_count: z.number().int().min(2).max(15).nullable().optional(),
    team_b_players_count: z.number().int().min(2).max(15).nullable().optional(),
    innings_per_team: z.union([z.literal(1), z.literal(2)]).optional(),
    is_published: z.boolean().optional(),
  });

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const { id, ...fields } = parsed.data;
  const payload = {
    ...fields,
    ...(fields.match_date
      ? { match_date: new Date(fields.match_date).toISOString() }
      : {}),
  };

  const { data, error } = await supabase
    .from("matches")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Sync updated per-innings overs limits onto existing match_innings rows
  if (fields.innings_overs) {
    for (const [innNumStr, limit] of Object.entries(fields.innings_overs)) {
      const innNum = Number(innNumStr);
      if (Number.isInteger(innNum) && innNum >= 1 && innNum <= 4) {
        await supabase
          .from("match_innings")
          .update({ overs_limit: limit })
          .eq("match_id", id)
          .eq("innings_number", innNum);
      }
    }
  }

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "update_match",
    entityType: "match",
    entityId: id,
    details: payload,
  });

  await broadcastMatchUpdate(id, { type: "match_updated" });

  return NextResponse.json({ match: data });
}

export async function DELETE(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Match id is required" }, { status: 400 });
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const { error } = await supabase.from("matches").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "delete_match",
    entityType: "match",
    entityId: id,
  });

  await broadcastMatchUpdate(id, { type: "match_deleted" });

  return NextResponse.json({ success: true });
}
