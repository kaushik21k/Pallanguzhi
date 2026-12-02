# Pallanguzhi Online

Pallanguzhi Online is a Next.js 15 browser game for the traditional South Indian mancala game Pallanguzhi. It includes local pass-and-play, a five-level computer opponent, private invite rooms, public 1-v-1 matchmaking, and a project-selected set of five-seed rules.

**Play online:** [pallanguzhi.vercel.app](https://pallanguzhi.vercel.app)

## Features

- 14-pit, 70-seed five-seed game setup
- Anticlockwise sowing and relay pickup
- Pasu capture, empty-pit capture, multi-round refill, and closed-pit rounds
- Five AI levels: Easy, Casual, Medium, Hard, and Expert
- Local pass-and-play and coached tutorial
- Private room codes and public matchmaking
- Guest sessions with no account required
- Tamil and English interfaces
- PixiJS 2D board, optional illustrated 3D presentation, and an accessible DOM board
- Move animation, sound effects, ambient music, and reduced-motion support
- Match history, profiles, achievements, leaderboards, friends, and tournaments UI

The rules implemented by this project are documented in [How to Play](docs/REFERENCE_REVERSE_ENGINEERING.md) and the in-app rules page.

## Stack

- Next.js 15 and React 19
- TypeScript
- Supabase Postgres
- PixiJS and GSAP
- Vitest and Playwright
- Vercel-compatible server routes

The deterministic rules engine is in `src/lib/game/engine.ts`. It is shared by local play, AI search, tests, and server-side move validation.

## Requirements

- Node.js 20.9 or later
- npm
- A Supabase project for online rooms

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create the local environment file:

   ```bash
   copy .env.example .env.local
   ```

3. Set the Supabase URL and keys in `.env.local`:

   ```text
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key
   GUEST_SESSION_SECRET=replace-with-a-random-secret-of-at-least-32-bytes
   ```

   Generate a separate, high-entropy guest-session secret for production. Never expose `SUPABASE_SERVICE_ROLE_KEY` or `GUEST_SESSION_SECRET` through a `NEXT_PUBLIC_` variable.

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`.

## Supabase setup

Create a Supabase project and add its URL and keys to `.env.local`.

Review and reconcile the migration history before applying SQL to an existing database. The migration directory contains duplicate `0006`, `0007`, and `0008` prefixes, and migrations must not be renamed or edited after Supabase has applied them.

For a new database, inspect `supabase/migrations/` and use a reviewed migration process rather than blindly concatenating or replaying migration files. The important migration sequence includes:

- `0001_schema.sql` through `0011_community_profiles.sql`
- `0010_atomic_rematch.sql`
- `0009_grace_aware_heartbeat_cleanup.sql`

Configure Supabase Cron to run this command once per minute:

```sql
select public.cleanup_expired_rooms();
```

The cleanup policy waits until both players miss the heartbeat grace period before abandoning a room.

## Commands

```bash
npm run dev          # Start the Next.js development server
npm run lint         # Run ESLint
npm run typecheck    # Run TypeScript checks
npm test             # Run Vitest unit tests
npm run build        # Create an optimized production build
npm start            # Start a built application
```

The database integration script has an explicit disposable-project safeguard:

```bash
npm run test:database
```

It refuses to run unless the dedicated disposable Supabase variables are configured and confirmed. See [`.env.example`](.env.example) and [the database concurrency report](docs/DATABASE_CONCURRENCY_REPORT.md).

## Browser E2E

After creating a production build, run:

```bash
node scripts/e2e-browser.mjs
```

The browser script is restricted to the configured Supabase test project. It creates temporary rooms and writes screenshots to `artifacts/e2e/`.

The repository also contains additional browser and visual QA scripts under `scripts/` and recorded screenshots under `artifacts/`.

## Vercel deployment

1. Push the repository to GitHub.
2. Import it into Vercel with the Next.js preset.
3. Configure these environment variables:

   | Variable | Scope | Purpose |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase public/anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server only | Server route access; never expose publicly |
   | `GUEST_SESSION_SECRET` | Server only | Signed guest identity and session secret |

4. Verify the Supabase migration ledger and apply only reviewed, pending migrations.
5. Configure room cleanup Cron and confirm its schedule.
6. Deploy, then test private rooms, matchmaking, refresh recovery, moves, and rematches in two separate browsers.

Use the [desktop deployment checklist](docs/DEPLOYMENT_CHECKLIST.md) for the release process.

## Architecture and security

- Server route handlers are the move authority. Browser clients do not receive table privileges.
- `src/lib/game/engine.ts` produces deterministic next states.
- SQL move commits use expected-version checks, row locks, membership validation, and idempotent move receipts.
- Room bearer cookies contain random tokens; the database stores their hashes.
- Guest-matchmaking identity uses a signed HttpOnly cookie.
- Client synchronization currently uses API polling rather than Supabase Realtime subscriptions.
- The service-role key is used only by server route handlers.

## Launch status

The project is not yet cleared for an open public beta. The source-level implementation and local browser checks pass, but hosted database concurrency, migration deployment, rematch RPC availability, cleanup scheduling, backups, monitoring, and recovery need to be verified against a confirmed disposable or staging project.

Before announcing a public beta:

- reconcile and verify the remote Supabase migration ledger;
- verify `request_pallanguzhi_rematch` and its function grants;
- run the destructive database concurrency checks on a disposable project;
- complete two-browser rematch and timeout tests;
- configure cleanup, backups, monitoring, support, and incident ownership.

See [Public Beta Readiness](docs/PUBLIC_BETA_READINESS.md) for the current assessment and [Production Hardening](docs/PRODUCTION_HARDENING.md) for operational guidance.

## Project documentation

- [Reference rules and reverse engineering](docs/REFERENCE_REVERSE_ENGINEERING.md)
- [Technical audit](docs/PROJECT_TECHNICAL_AUDIT.md)
- [Deployment checklist](docs/DEPLOYMENT_CHECKLIST.md)
- [Database concurrency report](docs/DATABASE_CONCURRENCY_REPORT.md)
- [Production hardening](docs/PRODUCTION_HARDENING.md)
- [Public beta readiness](docs/PUBLIC_BETA_READINESS.md)
- [Security review](docs/SECURITY_REVIEW.md)
- [Visual implementation report](docs/VISUAL_IMPLEMENTATION_REPORT.md)
