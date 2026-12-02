# Pallanguzhi Online

A desktop-focused Next.js and Supabase browser game with private invite rooms and public 1v1 matchmaking. The layout adapts when desktop browser windows are resized and supports keyboard-accessible play. Players use guest names; no Supabase Auth account is required. HttpOnly cookies preserve signed matchmaking identity and room access across refreshes.

## Selected rules

The UI discloses the selected documented Tamil five-seed interpretation: 14 pits, 5 seeds per pit, anticlockwise sowing, relay pickup when the hand empties and the next pit has seeds, capture across an empty pit, and immediate four-seed pasu collection for the pit owner. At round end, remaining seeds are counted for each row; players with enough captured seeds refill their pits and play another round, while unfilled pits stay closed. The match ends when a player cannot refill at least one pit. Regional rules vary; burnt-pit play is outside this version.

## Board presentation

The game board uses an original PixiJS rosewood illustration with carved pit shading, brass detailing, and reusable illustrated Manjadi, Puli Kottai, and Sozhi textures. Board highlights and capture/Pasu effects follow the move trace from the rules engine. Choose **Normal**, **Fast**, or **Skip** for move playback, use the fast-forward control during a move, and adjust synthesized sound effects and ambient music with the volume slider. The header sound button mutes playback. Reduced-motion preferences skip move animation. The board has a labelled, keyboard-operable HTML fallback beneath the Pixi canvas.

## Character dialogue and welcome intro

The first page visit opens a short, skippable GSAP welcome animation with an original rosewood board, illustrated seeds, the existing Ammachi portrait, and a Tamil title. It transitions into the existing game menu and does not replay when returning from a game. Browsers that request reduced motion bypass the animation. During play, Ammachi's manga-style speech bubble reacts to AI thinking, accepted moves, captures and Pasu, round changes, and final results. Use **Dialogue on/off** in the header to hide or restore the character commentary; the choice is remembered in this browser. The dialogue preference is separate from sound volume and does not affect game state or online synchronization.

The intro and dialogue artwork are rendered locally in React/CSS, so they do not depend on remote image or audio downloads. QA screenshots for the intro and desktop viewport sizes are stored in `artifacts/manga-splash-qa/`.

## Run locally

1. Install Node.js 20.9+ and npm.
2. `npm install`
3. Copy `.env.example` to `.env.local` and fill the Supabase URL, anon key, service role key, and a random `GUEST_SESSION_SECRET` (at least 32 bytes).
4. Review [the deployment checklist](docs/DEPLOYMENT_CHECKLIST.md) and reconcile migration history before applying SQL. The migration directory currently has duplicate `0006` and `0007` prefixes; do not apply migrations blindly to an existing database.
5. `npm run dev` and open http://localhost:3000.
6. Verify using `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.

## Browser E2E

After building, run `node scripts/e2e-browser.mjs` to exercise local play, tutorial, AI, private invite/reconnect, and random matchmaking in Playwright. The script refuses to run unless `.env.local` points to its configured Supabase test project. It creates and leaves test rooms and saves screenshots under `artifacts/e2e/`.

## Supabase setup

Create a Supabase project, then copy its Project URL, anon/publishable key, and service_role/secret key into environment variables. The service role key is server-only and must never use a `NEXT_PUBLIC_` prefix. Execute the SQL migrations under `supabase/migrations` in numeric order. RLS is enabled and browser roles have no table privileges; route handlers use the service key. Configure a scheduled Supabase Cron invocation of `select public.cleanup_expired_rooms();` once per minute to expire abandoned matches promptly. The client polls the authoritative room API for refresh recovery and state synchronization.

## Vercel deployment

1. Push this folder to a GitHub repository.
2. In Vercel, import the repository. Use the Next.js framework preset and the project root.
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and a random `GUEST_SESSION_SECRET` under Project Settings → Environment Variables for Production, Preview, and Development as appropriate. Keep both server secrets private; do not use a `NEXT_PUBLIC_` prefix.
4. Deploy. Check the build logs, then open the production URL in two separate browsers and test invite join, turns, refresh resume, rematch, and matchmaking.
5. Run the cleanup schedule in Supabase as described above.

## Architecture and security notes

`src/lib/game/engine.ts` is a deterministic pure rules reducer shared by the AI, server handlers, and tests. The move API computes the next state on the server and delegates its commit to a Postgres transaction which locks the room, validates player membership, turn, and version, and records a unique move receipt. RLS prevents browser table access. The service key is used only in server route handlers. SQL row locking serializes moves and the version field protects against stale writes. Matchmaking guest IDs are held in signed HttpOnly cookies so repeat polls can find the same queue entry and room. Room actions use a separate random HttpOnly bearer cookie whose hash is stored in the room.

## Current limitations

This guest mode has no account recovery; a guest who loses browser cookies can lose access to an active room. Add abuse moderation, monitoring, backup/restore checks, and an operational realtime/queue strategy before large public use. The matchmaking pair operation is transactional; participants poll and claim their room through their signed guest session. The cleanup job abandons a game only after both seats have missed the two-minute heartbeat grace period. Room rows expire after 24 hours and can be cleaned with the scheduled Supabase Cron invocation described above. Rematch resets the existing room to waiting; both players must rejoin the same code.

The free local computer opponent has five strengths: Easy (random), Casual (one-ply), Medium (two-ply), Hard (three-ply), and Expert (four-ply). Search uses alpha-beta pruning and the same multi-round rules reducer.

## Production hardening and Phase 3

The match result card shows the authoritative winner/draw, final captured scores, total collected seeds, move count, and round count; rematches require both online players to agree. The final rematch step uses the atomic `request_pallanguzhi_rematch` RPC. Apply `supabase/migrations/0010_atomic_rematch.sql` before deploying this route update. The `/phase-3-fixtures` visual QA route is hidden unless `PHASE3_VISUAL_FIXTURES=1` is set on a test server; it contains explicitly illustrative data and is not a gameplay state.

See [the Phase 3 report](docs/PHASE_3_IMPLEMENTATION_REPORT.md) for verified checks, desktop screenshots, benchmark conditions, and remaining risks. See [the production hardening guide](docs/PRODUCTION_HARDENING.md) for migration, secrets, cleanup scheduling, backups, monitoring, and recovery steps. To reproduce desktop screenshots at the five supported reference sizes, run `node scripts/capture-phase3.mjs` after building; screenshots are saved under `artifacts/phase-3/desktop/`.

For beta launch status, see the [public beta readiness assessment](docs/PUBLIC_BETA_READINESS.md), [database concurrency report](docs/DATABASE_CONCURRENCY_REPORT.md), [security review](docs/SECURITY_REVIEW.md), and [desktop deployment checklist](docs/DEPLOYMENT_CHECKLIST.md). The assessment records outstanding database verification; a passing build alone does not clear production launch.

The Phase 4.1 investigation and desktop browser matrix are recorded in [the blocker resolution report](docs/PHASE_4_1_BLOCKER_RESOLUTION.md). `npm run test:database` is reserved for an explicitly confirmed disposable Supabase project and refuses to connect without its safeguards.

## Verification

Run the four commands above before calling a deployment production-ready. Configure a real Supabase project and complete the two-browser smoke checks before launch; this repository cannot verify external credentials or hosted configuration.
#   P a l l a n g u z h i  
 