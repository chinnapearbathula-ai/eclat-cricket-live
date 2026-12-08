# ECLAT Cricket Live Score Website

Official Live Cricket Scoreboard and Match Management Platform for **ECLAT Engineering Consultants — Annual Day Sports Event**.

## Tech Stack

- **Frontend:** Next.js 15 (App Router) + TypeScript + Tailwind CSS + Framer Motion
- **Backend & Database:** Supabase PostgreSQL + Supabase Auth + Supabase Realtime
- **Testing:** Vitest unit & MCC Laws scoring engine test suite
- **Hosting & CI/CD:** GitHub (`main`) → Vercel automatic production deployments

## Key Features

- **Public Live Website (No Login Required):**
  - Home, Live Matches, Upcoming Matches, Completed Matches, Match Centre, Full Scorecard, Player Statistics, Player Profiles, Tournament Fixtures, Points Table, and Results.
  - Strictly view-only scorecards with real-time score, batter/bowler stats, lead/trail & target situation, current over, commentary, and full-screen Framer Motion FOUR / SIX / WICKET animations via Supabase Realtime.
  - Zero dummy data — displays official "NO MATCH STARTED YET" stadium backdrop until Admin creates and starts matches.
- **Secure Admin Control Center (`/admin`):**
  - Supabase Auth + `public.users` role verification (`admin` / `scorer`) and Row Level Security.
  - Create, edit, and delete teams, players (with employee IDs), and matches.
  - Independent per-innings overs configuration (`5, 10, 12, 13, 15, 20, 25, 30, 50` or custom overs per innings), 1 or 2 innings per team, and configurable/per-team squad sizes.
  - Integrated Admin Scorecard view (`/admin/matches/[id]/scorecard`), Squad selection (Playing XI, Captain, Wicketkeeper, Substitutes), Toss, Start/Pause/Resume/Finish match controls, ball-by-ball MCC Laws scoring engine with dedicated **MCC Law 36 LBW Umpire Review** modal, Undo Last Ball, and Ball Correction.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment template and fill in your Supabase keys:
   ```bash
   cp .env.example .env.local
   ```
3. Run Supabase migrations (`supabase/migrations/20261207000001_initial_schema.sql` and `20261207000002_rls_and_realtime.sql`) in your Supabase project.
4. Create an Auth user in Supabase and run `supabase/seed_admin.sql` (replacing the email) to grant `admin` role.
5. Run tests and development server:
   ```bash
   npm test
   npm run dev
   ```

## Production Deployment & Custom Domain

- **Production URL:** `https://eclat-cricket-live.vercel.app`
- **Admin Login URL:** `https://eclat-cricket-live.vercel.app/admin/login`
- **Custom Domain Target:** `cricket.eclatengineering.com`

Every push to `main` on GitHub automatically triggers a Vercel production build and deployment.
To bind `cricket.eclatengineering.com`, add the TXT verification and CNAME DNS records provided in Vercel Project → Settings → Domains.
