# Security review

## Scope

Source review covered guest and room cookies, request validation, CSRF checks, route authorization, rate limiting, RLS/RPC migration definitions, move handling, matchmaking and response sanitization. Existing unit tests cover token validation, signed matchmaking IDs, room response sanitization, CSRF origin comparison and rate-limit fail-closed behavior. No production project configuration or live RLS/grants were inspected.

## Findings

### Critical

- None confirmed in the reviewed source. This is not a complete penetration test or a statement that hosted configuration is safe.

### High

- Migration 0010’s RPC is unavailable from the configured Supabase REST endpoint (`PGRST202` on a nonexistent-room probe). The rematch feature must not be considered production-ready until the migration is reconciled and verified in a test database.
- Supabase migration history is unavailable from this checkout, and two migration version prefixes are duplicated. Deployment state and RPC permissions cannot be certified until the ledger is reviewed.

### Medium

- The current deployment configuration shown by `.env.local` lacks a dedicated `GUEST_SESSION_SECRET`. `src/lib/auth.ts` falls back to the Supabase service-role key for signing if the dedicated value is absent. Configure a unique random secret in every environment and do not rely on that fallback for production.
- The API error helper previously returned raw exception text to callers. It now maps schema/JSON errors to a generic 400, maps unhandled server failures to a generic 500, and logs only structured error type/code metadata without the exception message. Unit tests cover the response shape and message omission.
- CSRF validation rejects a mismatched supplied `Origin`; requests without an Origin are accepted for non-browser calls. Browser state-changing requests should continue to send Origin, and SameSite cookies remain an additional layer. Review this behavior if adding other clients.
- Rate limits use shared database counters and fail closed when the limiter fails. Confirm rate-limit RPC grants and thresholds in the hosted database; this pass did not query them.
- Database security depends on RLS and server-only `service_role` calls. Static migration grants were reviewed, but live policies and grants could not be queried. The local built `.next/static` JavaScript was scanned (30 files) and did not contain the configured service-role credential; this is evidence for that local build only, not a deployed artifact.

### Low

- Guest cookies are bearer credentials with no account recovery. Players who clear cookies can lose an active room. The product should explain this before a player creates or joins a private room.
- Public guest abuse, room-code guessing under distributed IPs, and large request bodies require load/abuse testing. Current shared per-IP limits reduce basic bursts but do not replace an abuse response process.

## Existing protections observed

- Random room bearer tokens are stored as hashes; room routes resolve a seat from the HttpOnly room cookie and remove player IDs/token hashes from sanitized room responses.
- Matchmaking player IDs are signed and kept in an HttpOnly cookie; changing the UUID without a valid signature is rejected.
- State-changing routes use schema checks, same-origin checks when Origin is present, maintenance gates and shared rate limits.
- Move SQL routines use a room row lock, expected version, participant/turn validation and unique move receipts. Browser roles are revoked from server-only function execution in the migration source.
- Matchmaking SQL uses an advisory lock and excludes the current player from its candidate selection.

## Required launch checks

- Set a unique `GUEST_SESSION_SECRET` of at least 32 random bytes in Vercel and every server environment.
- Verify `SUPABASE_SERVICE_ROLE_KEY` is server-only and not present in any `NEXT_PUBLIC_` variable or client bundle.
- Inspect live RLS policies, table grants, function grants and migration ledger using an admin session; save the result without secrets.
- Verify rate-limit behavior and auth isolation in a disposable database with two separate browser contexts.
- Enable deployment protection for previews, backups, cleanup monitoring and an incident owner before inviting the public.
