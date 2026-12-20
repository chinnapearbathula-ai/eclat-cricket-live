import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/supabase/admin-auth";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import { logAdminAudit, recomputePointsTable } from "@/lib/supabase/match-writer";

const teamSchema = z.object({
  name: z.string().trim().min(2).max(80),
  short_name: z.string().trim().min(2).max(10).transform((v) => v.toUpperCase()),
  department: z.string().trim().max(80).optional().nullable(),
  primary_color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).default("#D4AF37"),
});

const updateTeamSchema = teamSchema.partial().extend({
  id: z.string().uuid(),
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
    .from("teams")
    .select("*")
    .order("name", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ teams: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = teamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid team details", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  const { data, error } = await supabase
    .from("teams")
    .insert(parsed.data)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "create_team",
    entityType: "team",
    entityId: data.id,
    details: parsed.data,
  });

  return NextResponse.json({ team: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = updateTeamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid team update", details: parsed.error.flatten() },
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
    .from("teams")
    .update(fields)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "update_team",
    entityType: "team",
    entityId: id,
    details: fields,
  });

  return NextResponse.json({ team: data });
}

export async function DELETE(req: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const cascade = searchParams.get("cascade") === "true";
  if (!id) {
    return NextResponse.json({ error: "Team id is required" }, { status: 400 });
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  let deletedMatchesCount = 0;
  let deletedPlayersCount = 0;
  let tournamentIds: (string | null)[] = [];

  if (cascade) {
    // 1. Delete matches referencing this team (cascades innings, balls, scorecards, FOW, partnerships, playing_xi)
    const { data: teamMatches } = await supabase
      .from("matches")
      .select("id, tournament_id")
      .or(`team_a_id.eq.${id},team_b_id.eq.${id}`);

    const matchIds = (teamMatches ?? []).map((m) => m.id);
    tournamentIds = Array.from(
      new Set((teamMatches ?? []).map((m) => m.tournament_id))
    );
    if (matchIds.length > 0) {
      await supabase.from("fixtures").delete().in("match_id", matchIds);
      const { error: matchDelErr } = await supabase
        .from("matches")
        .delete()
        .in("id", matchIds);
      if (matchDelErr) {
        return NextResponse.json({ error: matchDelErr.message }, { status: 400 });
      }
      deletedMatchesCount = matchIds.length;
    }

    // Delete any standalone fixtures or match_innings referencing this team
    await supabase
      .from("fixtures")
      .delete()
      .or(`team_a_id.eq.${id},team_b_id.eq.${id}`);
    await supabase
      .from("match_innings")
      .delete()
      .or(`batting_team_id.eq.${id},bowling_team_id.eq.${id}`);

    // 2. Delete all players belonging to this team
    const { data: teamPlayers } = await supabase
      .from("players")
      .select("id")
      .eq("team_id", id);

    if ((teamPlayers ?? []).length > 0) {
      const { error: playerDelErr } = await supabase
        .from("players")
        .delete()
        .eq("team_id", id);
      if (playerDelErr) {
        return NextResponse.json({ error: playerDelErr.message }, { status: 400 });
      }
      deletedPlayersCount = teamPlayers?.length ?? 0;
    }

    await supabase.from("points_table").delete().eq("team_id", id);
  }

  const { error } = await supabase.from("teams").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  if (cascade && deletedMatchesCount > 0) {
    for (const tid of tournamentIds) {
      await recomputePointsTable(supabase, tid);
    }
  }

  await logAdminAudit({
    supabase,
    actorId: auth.admin.userId,
    action: "delete_team",
    entityType: "team",
    entityId: id,
    details: { cascade, deletedMatchesCount, deletedPlayersCount },
  });

  return NextResponse.json({
    success: true,
    deletedMatchesCount,
    deletedPlayersCount,
  });
}
