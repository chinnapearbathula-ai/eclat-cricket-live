import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export const metadata: Metadata = {
  title: "ECLAT Cricket | Annual Day Sports Event — Live Scoreboard",
  description:
    "Official live cricket scores, ball-by-ball commentary, scorecards, fixtures, points table, and player statistics for ECLAT Engineering Consultants Annual Day Sports Event.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#050811] text-slate-100 antialiased selection:bg-[#D4AF37]/30 selection:text-[#F6DC82]">
        <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_rgba(212,175,55,0.08)_0%,_rgba(10,17,32,0.5)_40%,_#050811_80%)]" />
        <div className="flex min-h-screen flex-col">
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
