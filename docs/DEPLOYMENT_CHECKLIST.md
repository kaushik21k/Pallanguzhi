# Desktop web deployment checklist

Use this checklist for controlled beta deployment. Production is not cleared until the pending items in [Public beta readiness](PUBLIC_BETA_READINESS.md) have passed.

## Before deployment

- [ ] Confirm this is the intended Vercel project and custom domain.
- [ ] Confirm a separate Supabase test project is used for test runs and production credentials are not in local/preview environments.
- [ ] Compare the remote migration ledger to all migration files. Resolve the duplicated `0006`/`0007` prefixes with a forward-only reviewed plan; do not modify an applied migration.
- [ ] Apply `0010_atomic_rematch.sql` once to the verified test project only after confirming it is pending.
- [ ] Verify `request_pallanguzhi_rematch` exists, has the expected signature, and is executable by `service_role` only.
- [ ] Run the concurrent move, duplicate receipt, simultaneous rematch and matchmaking tests described in [the database report](DATABASE_CONCURRENCY_REPORT.md).
- [ ] Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, then `node scripts/e2e-browser.mjs` against its allow-listed test project.
- [ ] Verify two-browser invite/join, legal moves from each seat, refresh recovery, rematch, public matchmaking and no browser console errors.
- [x] Capture local desktop UI checks at 1920×1080, 1600×900, 1440×900, 1366×768 and 1280×720 in Chrome, Edge and Firefox. All 15 combinations passed; screenshots are in `artifacts/phase-4/browser-compatibility/`. This does not complete multiplayer validation.
- [ ] Verify cleanup Cron calls `select public.cleanup_expired_rooms();` once a minute and the two-minute both-players-away grace policy remains intact.
- [ ] Confirm backups/restores, monitoring, support contact and incident/rollback owner in the actual Supabase/Vercel dashboards. This repository cannot verify those settings.

## Vercel environment variables

Set the following in the correct Vercel environment. Use Production and Preview values intentionally; keep previews protected.

| Variable | Visibility | Requirement |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser-visible | URL for the intended Supabase project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser-visible | Public anon/publishable key only |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | Never prefix with `NEXT_PUBLIC_`; never log or paste into client code |
| `GUEST_SESSION_SECRET` | Server-only | Unique random value with at least 32 bytes; distinct from Supabase keys |

## Release and smoke test

1. Deploy a preview and review the build/runtime logs for errors without sharing secrets.
2. Open the preview in two separate desktop browser contexts. Play a legal move from each seat and refresh one browser to confirm recovery.
3. Test private room creation/join and public matchmaking, then complete and rematch a test game after migration 0010 is verified.
4. Confirm the preview cannot access production data. Remove test rooms through the normal test cleanup policy.
5. Promote only after the beta readiness assessment has no unresolved High findings.

## Rollback and recovery

- Roll back the Vercel deployment to the prior application build if route/runtime errors rise. Do not assume that rolling back code rolls back SQL.
- Treat SQL changes as forward-only unless a reviewed reverse migration is prepared. Preserve the database and inspect state before any manual repair.
- If a room is stuck, use an administrator-only session to inspect status and heartbeats; do not fabricate a winner or rewrite game state to force a result.
- Follow the Supabase project’s configured backup/PITR recovery process only after verifying its availability and restore point in the dashboard. This repository does not claim those settings are enabled.

## Product policy

Keep local play, all five AI levels, seed styles, private rooms and public matchmaking free. Do not add registration, payment gates or paid dependencies as part of release configuration.
