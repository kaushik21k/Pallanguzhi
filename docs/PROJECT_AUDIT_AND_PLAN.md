# Project audit and safe implementation plan

Review date: 2026-12-01

## Scope and baseline

This is an audit of the checked-out source and repository documentation, not the live Supabase or Vercel environments. The working tree already contains extensive uncommitted changes and generated artifacts; they are treated as the baseline and must be preserved. No database writes or deployment actions are part of this work.

## Stack and routes

- Next.js 15 App Router, React 19, TypeScript, Tailwind CSS 4.
- PixiJS renders the illustrated board, GSAP runs the welcome sequence, Three.js and GLTFLoader are available for a separate 3D table scene.
- Supabase Postgres is accessed through server route handlers using a server-only service client. Vercel config is the existing Next.js app configuration.
- Pages currently present: `/` (the game landing, lobby and gameplay are states in one client component) and `/phase-3-fixtures` (disabled unless `PHASE3_VISUAL_FIXTURES=1`).
- API routes: `/api/rooms/{create,join,matchmake,state,move,heartbeat,leave,rematch}`.

## Existing user journey and features

- Landing asks for a local guest profile (name, age and gender), saved in a readable browser cookie for 30 days. No Supabase Auth login or registration flow is implemented. A persistent signed guest matchmaking ID and a separate HttpOnly room bearer cookie support online rooms.
- Dashboard/game selection are combined on the landing page: private room create/join, public 1v1 matchmaking, pass-and-play, five AI levels and a coached tutorial.
- Lobby is the room-code waiting state. Invite links and copy/share exist. Matchmaking UI polls and has no explicit cancel control/queue removal endpoint.
- Gameplay supports the five-seed Tamil rules variant, 14 pits, relay sowing, capture, Pasu, multi-round refill and result/rematch. Local and online play share the deterministic reducer. Pixi plus keyboard-operable HTML controls render the board.
- English/Tamil labels, generated sound, reduced-motion support, seed styles and animation speed controls exist. Online state is polled for synchronization/reconnection.
- Three GLB character prototypes and a Three.js scene component exist, but the gameplay component currently does not import or mount that scene. Current board presentation is stylized 2D; 3D is not the active gameplay renderer.
- Leaderboards, friends, daily challenges, XP, achievements, tournament pages and durable player match history are not implemented. The current schema contains rooms, matchmaking queue and move receipts, but no player/community tables.

## Backend and security observations

- Migrations define rooms, matchmaking queue, move receipts, RLS, rate limits, server-only move handling, heartbeat cleanup and atomic rematch. Browser roles are denied direct table access in repository migration definitions.
- Move route verifies the cookie seat, computes the reducer outcome server-side and asks the database RPC to commit with version/idempotency controls. Matchmaking uses a signed stable guest ID.
- The repository has duplicate migration prefixes 0006 and 0007 and overlapping legacy-RPC cleanup migrations. Existing reports document that live migration history is unavailable and the configured REST schema did not expose `request_pallanguzhi_rematch` (PGRST202). Treat rematch on the configured remote project as unverified.
- Production secret configuration, live RLS/grants, cleanup schedule, backups, monitoring and Vercel settings cannot be confirmed from source alone. Do not apply migrations to the configured project or deploy as part of this work.

## Gaps and risks

1. 3D character/table work is orphaned from the game UI, so the advertised optional scene is not reachable.
2. Authentication is guest-only; registered accounts and recovery are absent.
3. Community systems and dedicated profile/history/settings routes are absent; adding durable versions requires product decisions and non-destructive schema design.
4. Matchmaking has no cancel action and may leave queue entries until cleanup/expiry.
5. Hosted multiplayer rematch and database concurrency remain unverified due to the documented PGRST202 and lack of a confirmed disposable database.
6. Character assets are procedural stylized prototypes, not photorealistic or motion-captured; this limitation is documented in `docs/character-assets.md`.

## Safe implementation plan

1. Preserve the existing source, database and deployment state; do not reconcile or apply remote migrations without verified environment details.
2. Connect the existing character/table scene as an opt-in, lazy-loaded presentation layer, keeping the Pixi/HTML board and reducer authoritative.
3. Verify the existing type/lint/unit/build checks locally after that integration. Avoid tests that write to the configured Supabase project.
4. Defer account auth, durable community data, queue cancellation, migration reconciliation and production launch checks to separately scoped work because these require backend/product or external-environment decisions.

## Work completed from this plan

- The game now exposes the existing Three.js table through a `View 3D players` control. The GLB scene is lazy-loaded only when selected; players can choose male, female or Ammachi for either seat. The scene receives current pit counts and move animation cues. Pixi and the accessible HTML controls remain the playable board, and the server-side reducer remains authoritative.
- Local verification after integration: `npm run typecheck`, `npm run lint` and `npm run build` passed. `npm test` reported 24 passing tests and one timeout in the existing 15-game randomized engine invariant test (45-second test limit; observed runtime exceeded 51 seconds while checks were running concurrently). No Supabase write tests or external service calls were run.

The other gaps above remain open: registered auth, persistent community/profile features, queue cancellation, hosted migration/RPC verification and public launch readiness. The user brief asks for 3D character realism beyond these procedural prototypes; reaching photorealism requires asset-art work outside this code integration.
