import { redirect } from "next/navigation";
import { getAuthenticatedAdmin } from "@/lib/supabase/admin-auth";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import type { Match, Player, Team } from "@/types/cricket";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  const supabase =
    createSupabaseServiceClient() ?? (await createSupabaseServerClient());

  const [{ data: teams }, { data: players }, { data: matches }] = supabase
    ? await Promise.all([
        supabase.from("teams").select("*").order("name", { ascending: true }),
        supabase
          .from("players")
          .select("*")
          .order("full_name", { ascending: true }),
        supabase
          .from("matches")
          .select(
            `
            *,
            team_a:teams!matches_team_a_id_fkey(*),
            team_b:teams!matches_team_b_id_fkey(*)
          `
          )
          .order("match_date", { ascending: false }),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  return (
    <AdminDashboardClient
      adminEmail={admin.email}
      initialTeams={(teams ?? []) as Team[]}
      initialPlayers={(players ?? []) as Player[]}
      initialMatches={(matches ?? []) as Match[]}
    />
  );
}
