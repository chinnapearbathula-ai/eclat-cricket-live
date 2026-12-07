import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "./server";
import type { UserRole } from "@/types/cricket";

export interface AuthenticatedAdmin {
  userId: string;
  email: string;
  role: UserRole;
}

export async function getAuthenticatedAdmin(): Promise<AuthenticatedAdmin | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const reader = createSupabaseServiceClient() ?? supabase;
  const { data: profile, error: profileError } = await reader
    .from("users")
    .select("id, email, role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return null;
  }

  if (profile.role !== "admin" && profile.role !== "scorer") {
    return null;
  }

  return {
    userId: profile.id,
    email: profile.email,
    role: profile.role as UserRole,
  };
}

export async function requireAdminApi(): Promise<
  | { ok: true; admin: AuthenticatedAdmin }
  | { ok: false; response: NextResponse }
> {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized: Admin authentication required." },
        { status: 401 }
      ),
    };
  }
  return { ok: true, admin };
}
