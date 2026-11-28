-- Safe removal of legacy SQL move functions (no longer called by src/app/api/rooms/move/route.ts).
drop function if exists public.commit_pallanguzhi_move(text, uuid, uuid, int);
drop function if exists public.apply_pallanguzhi_move(jsonb, int, int);
