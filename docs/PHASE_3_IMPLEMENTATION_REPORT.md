# Phase 3 implementation report

## Completed in this pass

- Kept the existing Next.js, Supabase, deterministic rules reducer, matchmaking, signed guest sessions, Pixi board, and AI architecture.
- Replaced the non-transactional rematch read/update flow with `request_pallanguzhi_rematch`, a `SECURITY DEFINER` Postgres function that locks the room, validates the seat and finished state, accumulates both players' consent, and resets the room only once both consent. Execution is revoked from browser roles and granted to `service_role`.
- Improved the actual finished-game result card: authoritative winner/draw, both player names and captured scores, match round, total captured seeds, move count, light celebration motion, and a working return-to-lobby action. Reduced-motion styles remain in place. Meena Paati now uses its existing winning/losing animations after the actual final result.
- Added a deterministic visual fixture route guarded by `PHASE3_VISUAL_FIXTURES=1`. It is labeled as a preview with illustrative values, is unavailable by default, and is not connected to or presented as a real match.
- Added a production hardening guide and documented that migration `0010_atomic_rematch.sql` must be applied before deploying the updated route.
- Added a reproducible five-level opening-position AI latency script. It verifies that each measured choice is legal.

The prior visual implementation remains in place: PixiJS rosewood board and reusable seed textures (Manjadi, Puli Kottai, Sozhi), trace-driven movement, capture/Pasu effects, responsive fallback controls, speed/fast-forward/reduced-motion controls, synthesized audio, and the five existing AI levels.

## Verification results

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm test` — passed: 4 test files, 23 tests.
- `npm run build` — passed after the rematch and result-card implementation.
- `node scripts/e2e-browser.mjs` — passed: Tamil/theme, tutorial and Pixi canvas, local keyboard/skip/mute, Easy AI, two-context private invite/reconnect, two-context random matchmaking, and zero browser console errors.
- Desktop browser layout checks — passed with no horizontal overflow at 1920×1080, 1600×900, 1440×900, 1366×768, and 1280×720. Lobby, playable tutorial board, and deterministic victory fixture are captured at every requested size.
- `node_modules/.bin/vite-node.cmd scripts/benchmark-ai.ts` — 30 opening-position samples per difficulty on 13th Gen Intel Core i5-13420H, Node v24.12.0. Median / p95: Easy 0.01 / 0.02 ms; Casual 0.09 / 0.33 ms; Medium 0.32 / 0.55 ms; Hard 0.49 / 0.96 ms; Expert 0.91 / 2.26 ms. These are desktop opening-position measurements, not a guarantee for worst-case positions.

Existing game-board screenshots were carried forward from actual prior browser visual QA. The new result-screen images are deterministic, clearly labeled visual fixtures; they are not screenshots of completed games. Desktop board presentation was visually inspected at 1440×900.

## Screenshot locations

- `artifacts/phase-3/desktop/` — lobby, playable board, and deterministic victory fixture at the five requested desktop sizes.
- `artifacts/phase-3/board/` — prior actual desktop board and the three seed-style captures.
- `artifacts/visual-qa/` — original captures of board, sowing, capture, Pasu, and all three seed styles.
- `artifacts/e2e/` — Playwright E2E captures.

## Changed files in this pass

- `src/app/api/rooms/rematch/route.ts`
- `supabase/migrations/0010_atomic_rematch.sql`
- `src/components/game-app.tsx`
- `src/app/globals.css`
- `src/app/phase-3-fixtures/page.tsx`
- `scripts/capture-phase3.mjs`
- `scripts/benchmark-ai.ts`
- `README.md`
- `docs/PRODUCTION_HARDENING.md`
- `docs/PHASE_3_IMPLEMENTATION_REPORT.md`

## Remaining gaps and beta risks

- Apply migration `0010_atomic_rematch.sql` to the target Supabase project before the new rematch endpoint is deployed. The browser suite passed against the configured test project, but that suite does not complete a match/rematch or prove that this new RPC is deployed there.
- The E2E checks cover private invite/reconnect and random matchmaking; they do not cover simultaneous database move commits, duplicate SQL receipts, stale-version races, every disconnect timing, cleanup cron, or completed remote rematch. No destructive database concurrency test was run.
- The reducer does not persist per-round score history, so the result view reports total score, moves, and number of rounds rather than inventing round-by-round summaries.
- CPU/GPU use and memory pressure on other hardware remain unmeasured. Playwright desktop viewport checks establish layout and overflow at the stated dimensions, not real-browser GPU performance.
- The AI benchmark measures the opening position on the reported desktop CPU only; worst-case-position latency still needs profiling.
- Guest identity is cookie-based and has no account recovery. Before broad public launch, operators still need to configure backups and restoration drills, cleanup Cron, monitoring, abuse response, and incident ownership as described in `PRODUCTION_HARDENING.md`.

## Deployment

Follow the existing Vercel and Supabase setup in `README.md`. Add only server-side `SUPABASE_SERVICE_ROLE_KEY` and `GUEST_SESSION_SECRET`; never expose them to the browser. Apply all numbered migrations, including `0010_atomic_rematch.sql`, and schedule `select public.cleanup_expired_rooms();` once per minute. Run the checks above and the two-browser smoke test against a separate test project before promoting to production. All game modes and AI levels remain free; no paid dependency or monetization was added.
