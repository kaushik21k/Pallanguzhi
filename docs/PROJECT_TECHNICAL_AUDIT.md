# Pallanguzhi Online: technical audit

Review date: 2026-11-29

## Project shape

This is an existing Next.js 15 / React 19 / TypeScript application. It uses Supabase Postgres through server route handlers, PixiJS for a rendered board, GSAP, and a deterministic TypeScript game engine. Vitest and Playwright are dependencies. UI, API routes, a rules reducer, and Supabase migrations are present.

## Features found

- Traditional five-seed setup: 14 pits, 70 seeds, relay sowing, four-seed pasu, capture across an empty pit, and conservation tests.
- Project-selected multi-round play: side-owned remainder scoring, refill from captured seeds, closed unfilled pits, alternating round starter, match end when a side cannot refill.
- Local pass-and-play, five-level AI, English/Tamil UI, tutorial, seed choices, sound controls, animation speed settings, and Pixi/DOM board presentation.
- Online private invite rooms with join codes and public 1-vs-1 matchmaking. Guest names require no account. Browser interactions use same-origin route handlers.
- Move requests are validated and reduced in the server route using the TypeScript reducer, then committed with expected-version checking and a Postgres row lock/idempotent move receipt. Browser database roles are denied direct table access by RLS.
- Vercel deployment and Supabase setup instructions exist in README.

## High-priority findings

1. **Matchmaking identity was ephemeral.** The matchmake endpoint generated a fresh UUID on every poll, while the browser polls every three seconds. This could requeue the same browser as a new player, permit self-pairing, and leave the first queued browser unable to claim its match. The route now reads a signed persistent guest ID, checks for its active public room before re-queuing, and derives a stable per-seat room token. This preserves the existing queue RPC and room-token authorization design. See `src/lib/auth.ts` and `src/app/api/rooms/matchmake/route.ts`.
2. **AI did not meet the five-level/minimax requirement.** `src/lib/game/ai.ts` exposed only easy/medium/hard, with random choice, immediate gain, and a two-ply gain-minus-largest-reply heuristic. It did not search minimax with alpha-beta pruning. It now exposes five strengths (random Easy plus four search depths) with bounded alpha-beta minimax.
3. **Database migration history has confusing duplicate cleanups.** `0006_drop_legacy_move_rpcs.sql`, `0007_drop_legacy_move_rpcs.sql`, and `0008_drop_legacy_move_rpcs.sql` all remove legacy routines; these overlap with `0006_fix_matchmaking_pgcrypto.sql` and `0007_shared_rate_limit.sql`. Fresh installs work by numeric ordering, but the history is harder to audit and hand-apply safely. The old SQL move reducer remains in earlier migrations; the later TypeScript move path is the documented current authority.
4. **Cleanup policy was too eager.** The original cleanup function abandoned a room when either player's heartbeat was stale. Migration `0009_grace_aware_heartbeat_cleanup.sql` now waits until both heartbeats are stale for the two-minute grace period, preserving a room while one player is still present.
5. **Private room codes are short and collision handling is not explicit.** A random 8-hex code is inserted once; duplicate-key retries are not implemented. This is unlikely but should be handled in a high-volume service.

## Correctness and operations risks

- The SQL matchmaking function serializes queue pairing with an advisory transaction lock and removes both queue rows atomically. The API retrieval flow, not the pair transaction itself, was the self-match/claim failure.
- Current queue has no explicit cancellation operation or UI request; stale entries expire after 15 minutes. The UI's queue poll starts after successful queue response.
- `save_pallanguzhi_move` accepts a `p_next_state` JSON value from its caller and persists it after SQL-side membership, turn, version, and idempotency checks. Current callers are trusted Next.js server handlers using the service role, which compute that state with the reducer. Keep the service key private and do not expose the RPC to browser roles.
- Room auth uses random bearer tokens in HttpOnly cookies and stores their hashes. The new matchmaking identity is HMAC-signed using `GUEST_SESSION_SECRET`, falling back to the existing server-only Supabase service key. Set a dedicated high-entropy `GUEST_SESSION_SECRET` for production and add it to Vercel environment variables; never use a `NEXT_PUBLIC_` prefix.
- Existing uncommitted changes were present before this audit. They were preserved.

## Compatibility matrix

| Entry path | Current mechanism | Notes |
| --- | --- | --- |
| Invite friend | Private room creation, code/link sharing, guest joins | Uses existing room bearer-cookie auth |
| Random opponent | Shared queue RPC; signed stable guest identity; active-room polling | New identity cookie allows both participants to claim the same room |
| Local play | Browser-only reducer | Supports pass-and-play and AI |

## Tests and deployment

Unit tests cover engine transitions, seed conservation, traces, multi-round refill, token authentication, response sanitization, and CSRF checks. The configured test Supabase project also passed browser E2E for the local/tutorial/AI paths, invite play across two browser contexts with move and reconnect, and random matchmaking into one room with opposite seats. The run reported zero browser console errors. Screenshots are saved under `artifacts/e2e/`. Refresh recovery was exercised in the invite flow; rematch and timeout behavior still need dedicated E2E coverage. A production deploy needs the Supabase migrations and cleanup scheduling described in README.

## Recommended follow-up

1. Measure Expert search latency on low-end mobile devices and tune the depth budget if needed.
2. Add heartbeat migration coverage against a disposable Supabase database.
3. Consolidate migration history for new installs while preserving an explicit safe upgrade path for already-applied migrations.
4. Extend E2E coverage to rematch and timeout behavior.
