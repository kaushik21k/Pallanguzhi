# Public beta readiness

**Assessment: not yet cleared for public beta.** The website builds and local desktop checks pass, but `request_pallanguzhi_rematch` is not available in the configured Supabase REST schema cache. This does not prove whether migration `0010_atomic_rematch.sql` is absent or the schema cache is stale; rematch is unverified until the migration ledger and actual database definition are checked, then the flow is exercised in a disposable database. Database history and destructive concurrency checks remain unverified. Keep deployment limited to a controlled test environment until the high-severity items below are closed.

## Status by area

| Area | Status | Severity / evidence |
| --- | --- | --- |
| Rematch database function | **Pending** | **High:** a read-only RPC probe to the configured Supabase URL returned `PGRST202` (function not found in the REST schema cache). Do not deploy the updated rematch route until the cause is resolved and the actual deployed function and grants are verified. |
| Migration history | **Pending** | **High:** `supabase migration list --linked` cannot run because this checkout is not linked. The local Supabase database is unavailable and Docker is not installed. Remote migration ledger was not queried. |
| Concurrent moves/rematches | **Pending** | **High:** transaction logic was reviewed in source; no disposable database was available for destructive race tests. |
| Security error responses | **Implemented and unit-tested** | Uncaught API errors now return a generic 500 and structured logs omit exception messages; malformed JSON/schema errors return a generic 400. |
| Authentication and room isolation | **Reviewed; partially tested** | Existing tests cover signed guest IDs, room token validation, sanitization, and CSRF origin comparison. The two-context browser suite passed invite/reconnect and matchmaking. Hosted RLS and RPC grants were not queried. |
| Matchmaking | **Browser-tested** | Two independent browser contexts received one room and opposite seats. Higher-concurrency queue claims remain untested. |
| Game rules and AI | **Automated tests passed previously** | Rules tests cover seed conservation, relay, capture, Pasu, rounds and refill; AI tests check five levels return legal moves. |
| Desktop layout | **Verified** | Playwright captures at 1920×1080, 1600×900, 1440×900, 1366×768 and 1280×720 showed no horizontal overflow. |
| Performance/load | **Pending** | AI opening-position benchmark results are in the Phase 3 report. Concurrent web/database load, long sessions, other hardware, GPU, CPU and memory profiles were not measured. |
| Free-to-play | **Verified in repository** | No payment integration, paid mode, subscription, or registration gate was added. |

## Findings

### High

- The configured database does not expose `request_pallanguzhi_rematch` through its REST schema cache. The route’s final rematch operation may fail until the migration and schema cache are verified. Apply it only after checking migration history, then run the database checks in [the concurrency report](DATABASE_CONCURRENCY_REPORT.md).
- No known disposable database connection is available for destructive testing. The configured project is active, and the repository is not linked to a Supabase project. Do not run race tests or apply SQL there until its test-only status and migration ledger are confirmed.
- The migration directory contains duplicate version prefixes (`0006` and `0007`). Before using the Supabase CLI to deploy migrations, resolve the migration history and confirm how the existing project recorded these versions. Do not rename or edit applied migrations; use a reviewed forward-only plan if renumbering is necessary.

### Medium

- Move logic, rematch locking, idempotency receipts, and rate limiting have source-level protections, but hosted SQL permissions and concurrent behavior have not been tested against PostgreSQL.
- Guest sessions have no account recovery after cookies are lost. This is an accepted guest-mode limitation and should be disclosed in the lobby/help text before broad promotion.
- Public beta operations still depend on a confirmed cleanup schedule, backups/restoration, error monitoring and an incident owner. Configuration was not inspected in the live Supabase or Vercel projects.

### Low

- Client synchronization uses periodic polling. Performance under large numbers of simultaneous rooms is unmeasured; test expected load before inviting a broad audience.

## Verified commands and browser checks

The Phase 4.1 local desktop compatibility matrix passed all 15 Chrome, Edge and Firefox combinations at 1920×1080, 1600×900, 1440×900, 1366×768 and 1280×720. The checks covered the local game, legal seed move, settings, rules dialog, keyboard navigation, 14-pit visibility, and horizontal overflow. Screenshots and results are in `artifacts/phase-4/browser-compatibility/`. This does not verify multiplayer in those browsers. Phase 3 previously recorded invite/reconnect and matchmaking checks in two contexts, but no complete match/rematch lifecycle is verified against a disposable database.

`npm run lint`, `npm run typecheck`, `npm test` (25 tests), and `npm run build` passed after the Phase 4.1 harness was added. The database harness refuses to run without a dedicated, explicitly confirmed disposable project. Its gate was verified, but database integration results remain not run.

## Recommendation

Do not announce an open public beta yet. First use a confirmed disposable Supabase project, reconcile the migration ledger and deployed function against the source, resolve the schema-cache error, and complete rematch and concurrent-move integration tests. Apply migration 0010 only if the verified ledger shows it is pending. Follow the staged launch and rollback steps in [the deployment checklist](DEPLOYMENT_CHECKLIST.md).
