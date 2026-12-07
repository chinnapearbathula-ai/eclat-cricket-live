export default function GlobalLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="space-y-6 animate-pulse">
        <div className="h-44 rounded-2xl border border-[#1C2B4A] bg-[#0B1221]" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="h-48 rounded-2xl border border-[#1C2B4A] bg-[#0B1221]" />
          <div className="h-48 rounded-2xl border border-[#1C2B4A] bg-[#0B1221]" />
          <div className="h-48 rounded-2xl border border-[#1C2B4A] bg-[#0B1221]" />
        </div>
      </div>
    </div>
  );
}
