# Phase 4.1 blocker resolution

## Decision

**Not cleared for public beta.** Desktop browser compatibility is now verified across all requested browser and viewport combinations, and the client bundle check found no service-role credential. The rematch database function is still absent from the configured PostgREST schema document; the migration ledger and actual PostgreSQL definition could not be inspected, and no disposable database is configured for write tests. Multiplayer completion, reconnect/rematch, atomic rematch, and concurrent database move testing therefore remain unverified.

No production deployment was performed. No database writes were made during this pass.

## PGRST202 and migration verification

A read-only request for the configured endpoint's OpenAPI schema returned HTTP 200 but did not list `/rpc/request_pallanguzhi_rematch`. A second probe used the route's exact argument names and random nonexistent room/player IDs; it returned HTTP 404 with `PGRST202` and a schema-cache message. The random room was not present and the function was not invoked.

**Verified proximate cause:** PostgREST does not currently expose this RPC from its schema cache. **Underlying cause is not determined.** Without read access to the migration ledger and PostgreSQL catalogs, these remain possible: migration 0010 was never applied; function creation failed; it exists outside the exposed `public` schema; or the PostgREST schema cache is stale. The OpenAPI omission alone cannot distinguish those cases. A parameter-name mismatch in the application call is not supported by the source comparison, but the deployed function signature remains unknown.

The repository migration defines this expected signature:

```sql
public.request_pallanguzhi_rematch(
  p_code text,
  p_player uuid,
  p_fresh_state jsonb
) returns jsonb
```

The route calls the same name with `p_code`, `p_player`, and `p_fresh_state`. Migration 0010 revokes execution from `public`, `anon`, and `authenticated`, and grants it to `service_role`. These are **repository expectations**, not verification of deployed PostgreSQL state or live grants.

`supabase migration list` could not query the remote ledger because the CLI requires a linked project or a PostgreSQL connection/password, neither is available in this checkout. The repository has duplicate migration version prefixes `0006` and `0007`, so deployment must wait for an administrator to compare the remote ledger and prepare a forward-only migration plan.

## Database and multiplayer tests

No rematch/move writes or concurrency tests were run. The configured project is active, its disposable status is unconfirmed, and there is no separate test-project credential set. The existing `node scripts/e2e-browser.mjs` is deliberately not run because it creates rooms and queues against the configured Supabase endpoint.

Added `scripts/test-db-concurrency-phase4.mjs` and the `npm run test:database` command. The harness refuses to write unless a separately confirmed test project, matching project reference, dedicated service key, and explicit confirmation phrase are supplied. It also hard-blocks the configured active project. It is designed to verify RPC exposure and argument names, single and duplicate rematch consent, simultaneous consent, fresh match state, first move after rematch, same-version move races, idempotent receipts, seed conservation, opposing turn races, invalid identity, and expired rooms, with cleanup limited to its generated room codes.

The safety gate was exercised without test credentials and refused before connecting. Therefore **database integration results: not run**. Network interruption behavior, route cookie authorization, live RLS/function grants, invalid room-token behavior, matchmaking self-pair prevention, duplicate queue prevention, and two-client lifecycle through completed match/rematch are still pending.

## Desktop browser compatibility

The local pass-and-play UI was exercised on the built application. Each combination opened the rules dialog, toggled theme/language/sound, entered local play, changed seed style and animation speed, set sound volume, checked 14 visible pits and no horizontal overflow, checked keyboard focus navigation, and played a move. Screenshots and machine-readable geometry/results are in `artifacts/phase-4/browser-compatibility/`.

| Browser | Version | 1920×1080 | 1600×900 | 1440×900 | 1366×768 | 1280×720 |
| --- | --- | --- | --- | --- | --- | --- |
| Chrome | 158.0.8127.88 | PASS | PASS | PASS | PASS | PASS |
| Microsoft Edge | 158.0.4370.45 | PASS | PASS | PASS | PASS | PASS |
| Firefox | 159.0 | PASS | PASS | PASS | PASS | PASS |

No console or page errors were recorded in the successful run. The first Chrome/Edge pass found a missing `/favicon.ico` request; an original SVG board icon was added and all 15 combinations were rerun successfully. This is a local desktop UI test, not a multiplayer or hosted audio-device test.

## Security review

- Source inspection confirms the service client is created in `src/lib/supabase/admin.ts`; the built `.next/static` directory's 30 JavaScript files were scanned and none contained the configured service-role credential.
- Guest matchmaking identity is signed with HMAC and uses an HttpOnly, SameSite=Lax cookie. Room bearer tokens are stored as hashes and room auth cookies are HttpOnly, SameSite=Lax.
- `.env.local` has no dedicated `GUEST_SESSION_SECRET`; source currently falls back to the service-role key. `.env.example` documents a separate secret, but production/preview settings were not inspected. Configure a unique secret of at least 32 random bytes before release.
- Source migrations enable RLS and revoke browser-role access for room and move tables. Live RLS policies and RPC execute grants were not queried.
- CSRF source rejects a supplied cross-origin `Origin`; an absent Origin is allowed for non-browser calls. Rate limits use shared database functions and fail closed in application code; live thresholds and grants remain unverified.
- API errors return generic client messages and structured logs omit exception messages; unit tests cover this behavior.

No critical issue was confirmed by this limited source review. It is not a penetration test and cannot certify hosted database policies or secrets.

## Verification and remaining launch blockers

`npm run lint`, `npm run typecheck`, `npm test` (25 tests), and `npm run build` passed after the Phase 4.1 harness and package command were added. Browser compatibility script passed all 15 combinations. `npm run test:database` was invoked without disposable project credentials and exited before connecting with the expected refusal asking for the confirmation phrase.

Before public beta: reconcile the migration ledger; inspect actual PostgreSQL function schema, signature, and execute grants; resolve PGRST202 in a disposable environment; run atomic rematch and move concurrency integration tests; run private-room and matchmaking E2E with two independent contexts against that test environment; inspect live RLS, limits, guest secret, backups, monitoring, and cleanup configuration. Follow [the deployment checklist](DEPLOYMENT_CHECKLIST.md). Do not deploy or run write tests against the configured active project.
