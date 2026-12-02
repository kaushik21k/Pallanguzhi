# Production hardening guide

This application is suitable for a controlled beta after the deployment checks below. It is not an operations-free service: Supabase availability, scheduled cleanup, backups, and abuse monitoring need an owner.

## Database and deployment

1. Use separate Supabase projects for local/preview testing and production. Apply every migration in `supabase/migrations` in numeric order. Migration `0010_atomic_rematch.sql` is required for the serialized rematch route.
2. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and a unique random `GUEST_SESSION_SECRET` (at least 32 random bytes) in the server environment. Only the URL and anon key may be public. Never prefix either secret with `NEXT_PUBLIC_`, commit it, or include it in diagnostics.
3. Configure a Supabase Cron job to call `select public.cleanup_expired_rooms();` once per minute. The cleanup abandons a playing room only after both participants have missed the two-minute heartbeat grace period. Rooms also expire after 24 hours.
4. Use Vercel deployment protection for previews. Deploy to production only after a two-browser invite and matchmaking smoke test against a non-production Supabase project.

## Access and request safety

- Guest room credentials are random bearer tokens stored as hashes in the database and in HttpOnly, SameSite cookies. Matchmaking identity is signed and stored in a separate HttpOnly cookie.
- Room routes validate the guest seat server-side. Browser roles have no table access under RLS; service-role access is limited to server handlers and database RPCs.
- Browser writes use same-origin/CSRF checks, schema validation, and route rate limits. Move commits take a row lock, validate the turn and expected version, and write a unique move receipt in one transaction.
- Rematch agreement uses `request_pallanguzhi_rematch`, which locks the room row, verifies the participant and finished state, and records both consents atomically. It is granted to `service_role` only.
- Do not log cookies, bearer tokens, service keys, or full private room records. Keep public error responses generic.

## Operations and recovery

- Enable Supabase automated backups appropriate to the project tier. Before a schema migration, export/verify a restorable backup. Periodically rehearse restoring into a separate project; never rehearse against production.
- Monitor Vercel route error rates, Supabase database health, cron success, room creation/move failures, and rate-limit responses. Add an error-tracking service only after its data retention and privacy settings are reviewed; no vendor is required by this project.
- If a deployment fails, roll back to the previous Vercel deployment. Database migrations should be forward-compatible; do not assume application rollback reverses a migration.
- To recover a stuck room, inspect its status and heartbeats using an administrator-only Supabase session. Preserve game rows until the normal expiry/cleanup policy applies. Do not edit `game_state` to manufacture a result.
- Keep guest sessions recoverable by retaining the browser cookies. There is no account-based recovery if a player clears them.

## Public beta checklist

- Confirm all migrations including `0010_atomic_rematch.sql` are applied in the intended project.
- Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` on the release commit.
- Run `node scripts/e2e-browser.mjs` only with the configured disposable test project; the script refuses other Supabase URLs.
- Verify private invite, simultaneous matchmaking, refresh, a legal move from each seat, rematch, and two-minute cleanup behavior with two browser contexts.
- Confirm the one-minute cleanup schedule is active and backups are restorable.
- The game has no payments, subscriptions, or gated modes. Infrastructure and hosting costs are the operator's responsibility; all game features remain free to players.
