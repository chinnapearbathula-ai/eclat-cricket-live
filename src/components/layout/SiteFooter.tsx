import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-[#1C2B4A]/70 bg-[#050811] py-8 text-xs text-slate-400">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
        <div>
          <span className="font-semibold text-slate-200">
            ECLAT Engineering Consultants
          </span>{" "}
          — Official Annual Day Sports Event Live Score Platform
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/live" className="hover:text-[#F6DC82]">
            Live Center
          </Link>
          <Link href="/fixtures" className="hover:text-[#F6DC82]">
            Fixtures
          </Link>
          <Link href="/points-table" className="hover:text-[#F6DC82]">
            Points Table
          </Link>
          <Link href="/players" className="hover:text-[#F6DC82]">
            Player Stats
          </Link>
          <Link href="/admin" prefetch={false} className="hover:text-[#F6DC82]">
            Admin Portal
          </Link>
        </div>
      </div>
    </footer>
  );
}
