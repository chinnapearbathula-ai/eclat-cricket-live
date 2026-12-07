import { notFound, redirect } from "next/navigation";
import { getAuthenticatedAdmin } from "@/lib/supabase/admin-auth";
import { getFullMatchBundle } from "@/lib/supabase/queries";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import { LiveScorerClient } from "@/components/admin/LiveScorerClient";
import type { Player } from "@/types/cricket";

export const dynamic = "force-dynamic";

export default async function AdminMatchScorePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  const { id } = await params;
  const bundle = await getFullMatchBundle(id);
  if (!bundle) notFound();

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());

  const [{ data: teamAPlayers }, { data: teamBPlayers }] = supabase
    ? await Promise.all([
        supabase
          .from("players")
          .select("*")
          .eq("team_id", bundle.match.team_a_id)
          .order("full_name", { ascending: true }),
        supabase
          .from("players")
          .select("*")
          .eq("team_id", bundle.match.team_b_id)
          .order("full_name", { ascending: true }),
      ])
    : [{ data: [] }, { data: [] }];

  return (
    <LiveScorerClient
      initialBundle={bundle}
      allTeamAPlayers={(teamAPlayers ?? []) as Player[]}
      allTeamBPlayers={(teamBPlayers ?? []) as Player[]}
    />
  );
}
