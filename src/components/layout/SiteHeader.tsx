"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ShieldCheck, Trophy, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/live", label: "Live Matches" },
  { href: "/upcoming", label: "Upcoming" },
  { href: "/completed", label: "Completed" },
  { href: "/fixtures", label: "Fixtures" },
  { href: "/points-table", label: "Points Table" },
  { href: "/results", label: "Results" },
  { href: "/players", label: "Player Stats" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#1C2B4A]/80 bg-[#050811]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#131E36] to-[#080E1C] shadow-[0_0_20px_rgba(212,175,55,0.12)] transition group-hover:border-[#D4AF37]">
            <Trophy className="h-5 w-5 text-[#D4AF37]" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-wider text-white sm:text-base">
                ECLAT <span className="text-[#D4AF37]">CRICKET</span>
              </span>
            </div>
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400">
              Engineering Consultants • Annual Day
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-[#D4AF37]/15 text-[#F6DC82] border border-[#D4AF37]/30"
                    : "text-slate-300 hover:bg-[#131E36] hover:text-white"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/admin"
            className="hidden items-center gap-1.5 rounded-lg border border-[#1C2B4A] bg-[#0B1221] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-[#D4AF37]/50 hover:text-[#F6DC82] sm:inline-flex"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
            Admin
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1C2B4A] bg-[#0B1221] text-slate-200 lg:hidden"
            aria-label="Toggle navigation"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#1C2B4A] bg-[#080E1C] px-4 py-3 lg:hidden">
          <div className="grid grid-cols-2 gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-lg px-3 py-2 text-xs font-medium",
                    active
                      ? "bg-[#D4AF37]/15 text-[#F6DC82] border border-[#D4AF37]/30"
                      : "text-slate-300 hover:bg-[#131E36]"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="col-span-2 mt-1 flex items-center justify-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-2 text-xs font-semibold text-[#F6DC82]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin Control Center
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
