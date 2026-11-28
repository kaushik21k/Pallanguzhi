# Pallanguzhi Online

A responsive Next.js and Supabase starting point for private invite rooms and public 1v1 matchmaking. Players use guest names; no Supabase Auth account is required. The browser stores a guest UUID and room code locally to resume after refresh.

## Selected rules

The UI discloses the selected documented Tamil five-seed interpretation: 14 pits, 5 seeds per pit, anticlockwise sowing, relay pickup when the hand empties and the next pit has seeds, capture across an empty pit, and immediate four-seed pasu collection for the pit owner. The round ends when the opponent has no seeds; their remaining row is counted. Regional rules vary. Multi-round refill and burnt-pit play are outside this version.

## Run locally

1. Install Node.js 20.9+ and npm.
2. `npm install`
3. Copy `.env.example` to `.env.local` and fill the Supabase URL, anon key, and service role key.
4. Apply all files in `supabase/migrations` in numeric order in Supabase SQL Editor.
5. `npm run dev` and open http://localhost:3000.
6. Verify using `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.

## Supabase setup

Create a Supabase project, then copy its Project URL, anon/publishable key, and service_role/secret key into environment variables. The service role key is server-only and must never use a `NEXT_PUBLIC_` prefix. Execute the SQL migrations under `supabase/migrations` in numeric order. RLS is enabled and browser roles have no table privileges; route handlers use the service key. Configure a scheduled Supabase Cron invocation of `select public.cleanup_expired_rooms();` once per minute to expire abandoned matches promptly. The client polls the authoritative room API for refresh recovery and state synchronization.

## Vercel deployment

1. Push this folder to a GitHub repository.
2. In Vercel, import the repository. Use the Next.js framework preset and the project root.
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` under Project Settings → Environment Variables for Production, Preview, and Development as appropriate.
4. Deploy. Check the build logs, then open the production URL in two separate browsers and test invite join, turns, refresh resume, rematch, and matchmaking.
5. Run the cleanup schedule in Supabase as described above.

## Architecture and security notes

`src/lib/game/engine.ts` is a deterministic pure rules reducer and is used by the tests. The move API delegates to a Postgres transaction which locks the room, validates the guest UUID, turn and pit, and applies the database transition before recording a unique move receipt. RLS prevents browser table access. The service key is used only in server route handlers. SQL row locking serializes moves and the version field protects against stale writes.

## Current limitations

This guest mode is suitable for prototypes and small private groups, but a UUID kept in browser storage is not strong identity proof: anyone who learns a UUID may impersonate that guest. Add signed guest sessions, per-IP rate limiting, abuse moderation, monitoring, backup/restore tests, and an operational realtime/queue strategy before public commercial launch. Matchmaking presently has a basic queue claim flow; it should be upgraded to a transactional queue-claim function for high concurrency. Disconnects refresh heartbeats and allow refresh recovery; automatic forfeits are intentionally not inferred from a momentary network drop. Room rows expire after 24 hours and can be cleaned with the scheduled function. Rematch resets the existing room to waiting; both players must rejoin the same code.

## Verification

Run the four commands above before calling a deployment production-ready. Configure a real Supabase project and complete the two-browser smoke checks before launch; this repository cannot verify external credentials or hosted configuration.
