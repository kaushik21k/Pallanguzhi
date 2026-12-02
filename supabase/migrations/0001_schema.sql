create extension if not exists pgcrypto;
do $$
begin
 if not exists (
   select 1 from pg_type t
   join pg_namespace n on n.oid = t.typnamespace
   where n.nspname = 'public' and t.typname = 'match_status'
 ) then
   create type public.match_status as enum ('waiting','playing','finished','abandoned');
 elsif (
   select array_agg(e.enumlabel::text order by e.enumsortorder)
   from pg_enum e
   join pg_type t on t.oid = e.enumtypid
   join pg_namespace n on n.oid = t.typnamespace
   where n.nspname = 'public' and t.typname = 'match_status'
 ) is distinct from array['waiting','playing','finished','abandoned']::text[] then
   raise exception 'public.match_status exists with unexpected enum values';
 end if;
end;
$$;
create table if not exists public.rooms (
 id uuid primary key default gen_random_uuid(), code text unique not null,
 visibility text not null check (visibility in ('private','public')),
 status public.match_status not null default 'waiting', game_state jsonb not null,
 host_id uuid not null, guest_id uuid, host_name text not null, guest_name text,
 version bigint not null default 0, expires_at timestamptz not null default (now()+interval '24 hours'),
 heartbeat_host timestamptz, heartbeat_guest timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.matchmaking_queue (
 player_id uuid primary key, player_name text not null, enqueued_at timestamptz not null default now()
);
create table if not exists public.move_receipts (
 room_id uuid not null references public.rooms(id) on delete cascade,
 move_id uuid not null, player_id uuid not null, version bigint not null,
 created_at timestamptz not null default now(), primary key(room_id,move_id)
);
create index if not exists rooms_expiry on public.rooms(expires_at);
create index if not exists queue_order on public.matchmaking_queue(enqueued_at);

-- Browser roles cannot read or mutate game, queue, or move records. All actions go through
-- Next.js route handlers using SUPABASE_SERVICE_ROLE_KEY on the server only.
alter table public.rooms enable row level security;
alter table public.matchmaking_queue enable row level security;
alter table public.move_receipts enable row level security;
revoke all on public.rooms, public.matchmaking_queue, public.move_receipts from anon, authenticated;
grant select, insert, update, delete on public.rooms, public.matchmaking_queue, public.move_receipts to service_role;

create or replace function public.cleanup_expired_rooms() returns bigint
language plpgsql security definer set search_path=public as $$
declare n bigint;
begin delete from public.rooms where expires_at < now(); get diagnostics n=row_count;
 update public.rooms set status='abandoned',updated_at=now()
 where status='playing' and ((heartbeat_host is not null and heartbeat_host < now()-interval '2 minutes')
   or (heartbeat_guest is not null and heartbeat_guest < now()-interval '2 minutes'));
 delete from public.matchmaking_queue where enqueued_at < now()-interval '15 minutes'; return n;
end; $$;
revoke all on function public.cleanup_expired_rooms() from public, anon, authenticated;
grant execute on function public.cleanup_expired_rooms() to service_role;
