import { getPublishedMatches } from "@/lib/supabase/queries";
import { LiveMatchesFeedClient } from "@/components/cricket/LiveMatchesFeedClient";

export const dynamic = "force-dynamic";

export default async function CompletedMatchesPage() {
  const { matches, inningsByMatch } = await getPublishedMatches();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <LiveMatchesFeedClient
        initialMatches={matches}
        initialInningsByMatch={inningsByMatch}
        mode="completed"
      />
    </div>
  );
}
