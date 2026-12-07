"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, ShieldCheck } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setError(
          "Supabase environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
        );
        return;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(signInError.message);
        return;
      }

      const sessionRes = await fetch("/api/admin/session", {
        cache: "no-store",
      });
      if (!sessionRes.ok) {
        await supabase.auth.signOut();
        setError(
          "This account is not authorized as an ECLAT Admin. Contact the tournament administrator."
        );
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("Authentication failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-3xl border border-[#D4AF37]/30 bg-gradient-to-b from-[#0E172A] to-[#080E1C] p-8 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/15">
          <ShieldCheck className="h-6 w-6 text-[#D4AF37]" />
        </div>
        <h1 className="text-center text-xl font-extrabold text-white">
          ECLAT Match Admin Login
        </h1>
        <p className="mt-1 text-center text-xs text-slate-400">
          Authorized scorers &amp; tournament administrators only
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Admin Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@eclatengineering.com"
              className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#1C2B4A] bg-[#050811] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#D4AF37]"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-bold text-[#050811] transition hover:bg-[#F6DC82] disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {loading ? "Verifying Access..." : "Sign In to Admin Console"}
          </button>
        </form>
      </div>
    </div>
  );
}
