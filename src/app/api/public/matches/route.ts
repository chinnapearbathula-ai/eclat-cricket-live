import { NextResponse } from "next/server";
import { getPublishedMatches } from "@/lib/supabase/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getPublishedMatches();
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    },
  });
}
