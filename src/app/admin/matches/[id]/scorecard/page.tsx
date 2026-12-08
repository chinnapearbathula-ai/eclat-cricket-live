import { notFound, redirect } from "next/navigation";
import { getAuthenticatedAdmin } from "@/lib/supabase/admin-auth";
import { getFullMatchBundle } from "@/lib/supabase/queries";
import { RealtimeMatchProvider } from "@/components/cricket/RealtimeMatchProvider";
import { FullScorecardClient } from "@/components/cricket/FullScorecardClient";

export const dynamic = "force-dynamic";

export default async function AdminMatchScorecardPage({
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <RealtimeMatchProvider initialBundle={bundle} enableAnimations={false}>
        <FullScorecardClient isAdminView={true} />
      </RealtimeMatchProvider>
    </div>
  );
}
