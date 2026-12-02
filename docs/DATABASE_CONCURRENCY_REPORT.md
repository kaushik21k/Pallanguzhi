# Database concurrency report

## Environment and safety

No destructive or write-based database tests were run in this pass. The configured project URL is the one allow-listed by the Playwright script, but the Supabase account lists it as active and the repository is not linked to a project. Its disposable/test-only status could not be independently confirmed. The local database was unavailable (`127.0.0.1:54322` refused the connection), and Docker is not installed.

`supabase migration list --linked` stopped because there is no linked project reference. A read-only call to `request_pallanguzhi_rematch` with a deliberately nonexistent room returned PostgREST `PGRST202`, indicating that the function is not present in the exposed schema cache. This probe did not change a room. It does not reveal the migration ledger or prove whether the function exists but has not been reloaded into the API schema cache.

## Source review

- `save_pallanguzhi_move` in migration 0005 locks the room row with `FOR UPDATE`, checks room expiry/status, expected version, player membership and turn, then updates the state and inserts a `(room_id, move_id)` receipt in the same transaction.
- The unique receipt key and room lock make duplicate move IDs and concurrent requests serialize. A duplicate receipt returns the prior version without applying a second state transition.
- `request_pallanguzhi_rematch` in migration 0010 locks the room, requires a finished/unexpired room and a member UUID, records each seat’s consent and starts a fresh game only after both flags are true. The function is revoked from browser roles and granted to `service_role`.
- Matchmaking uses a transaction-scoped advisory lock and `FOR UPDATE SKIP LOCKED`; the two-context Playwright test confirmed a shared room and opposite seats for one pair.
- The TypeScript move route calculates the state from the deterministic reducer and passes an expected version to the SQL commit function. Hosted function behavior and route/database schema alignment remain unverified.

These are source-review findings, not proof that the routines are deployed or pass concurrent PostgreSQL execution.

## Migration history concern

The repository has two files each with prefix `0006` and `0007`. Do not edit or rename them until the target database migration ledger is inspected. Supabase CLI migration application may treat repeated prefixes as duplicate versions. A clean install and the configured remote history must be reconciled in a disposable database before release. Migration 0010 should not be applied twice or applied to production automatically.

## Required disposable-project test matrix

After confirming a dedicated test project and applying the repository migrations once, automate each case with fresh rooms and unique move IDs. Snapshot the room before and after every rejected operation. Assert seed conservation, one version increment at most, one receipt per accepted move, and equal final room state for both clients.

| Case | Expected result |
| --- | --- |
| Two legal moves submitted concurrently at the same room version | At most one commits; loser receives stale-version/turn rejection; no lost or duplicated seeds |
| Same accepted move ID submitted twice | One state transition and one receipt; retry returns the original receipt version |
| Same move ID from another authorized seat | No second transition; verify the recorded receipt owner and returned behavior |
| Out-of-turn, invalid pit, wrong player, expired room | Rejected; room state/version/receipt count unchanged |
| Two players request rematch concurrently | One fresh game transition, both rematch flags reset, version advances atomically |
| Repeated request after rematch begins | No second reset; response is a safe state conflict/pending result |
| One player requests rematch repeatedly | Consent remains set; the other player can still complete the handshake |
| Two matchmaking claims arrive together | Distinct players share one room and opposite seats; no self-pairing or duplicate room |

No results are claimed for these cases in this report because a disposable PostgreSQL target was unavailable.

The Phase 4.1 safety-gated harness is available as `npm run test:database` (`scripts/test-db-concurrency-phase4.mjs`). It requires dedicated test-project credentials, an exact confirmation phrase, and a project reference that cannot match the configured active project. Its no-credential gate was exercised and refused before connecting. No database test results are claimed. See [the Phase 4.1 blocker resolution](PHASE_4_1_BLOCKER_RESOLUTION.md) for the latest PostgREST probe, browser matrix, and launch decision.

## Safe migration procedure

1. Create or select a dedicated Supabase test project and verify its project reference and name in the dashboard.
2. Link a separate checkout/configuration to that test project; do not reuse production credentials.
3. Read `supabase_migrations.schema_migrations` and compare every recorded version to the migration directory. Resolve duplicate prefixes without changing already-applied files.
4. Confirm migration 0010 is absent from the ledger and the RPC is absent. If either is already present, do not apply the migration again; inspect the deployed function definition instead.
5. Apply migration 0010 once in the test project, reload the PostgREST schema cache if needed, verify its `service_role`-only grant, and run the test matrix.
6. Record the project reference, migration versions and test output without recording credentials or room tokens.

For production, repeat the ledger comparison and review the exact SQL first. Never copy a test-project result into production without a release review and backup/rollback plan.
