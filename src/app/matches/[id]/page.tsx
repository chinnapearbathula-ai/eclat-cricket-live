import { notFound } from "next/navigation";
import { getFullMatchBundle } from "@/lib/supabase/queries";
import { RealtimeMatchProvider } from "@/components/cricket/RealtimeMatchProvider";
import { LiveScoreboardClient } from "@/components/cricket/LiveScoreboardClient";

export const dynamic = "force-dynamic";

export default async function MatchDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const bundle = await getFullMatchBundle(id);
  if (!bundle) notFound();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <RealtimeMatchProvider initialBundle={bundle}>
        <LiveScoreboardClient />
      </RealtimeMatchProvider>
    </div>
  );
}
