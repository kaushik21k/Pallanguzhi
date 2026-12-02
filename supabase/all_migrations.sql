-- Pallanguzhi Online: combined migration bundle (all source migrations).
-- Existing enum, table, index, and function definitions are guarded or replaced.
-- Existing tables are not altered to repair schema drift; verify the schema first.

-- ============================================================================
-- Source migration: 0001_schema.sql
-- ============================================================================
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


-- ============================================================================
-- Source migration: 0002_authoritative_moves.sql
-- ============================================================================
-- Pure state transition mirrored by the TypeScript engine. This makes the database
-- transaction authoritative and serializes racing clients with the room row lock.
create or replace function public.apply_pallanguzhi_move(s jsonb, player_index int, selected int)
returns jsonb language plpgsql immutable set search_path=public,pg_temp as $$
declare pits int[]; caps int[]; hand int; cursor int; following int; beyond int;
 path jsonb := '[]'::jsonb; steps int := 0; captured int := 0; pasu int := 0;
 owner int; scores jsonb; turn int; state_status text; winner jsonb := 'null'::jsonb;
begin
 if s->>'status' <> 'playing' then raise exception 'Game is not accepting moves'; end if;
 if (s->>'turn')::int <> player_index then raise exception 'It is the other player''s turn'; end if;
 if selected < player_index*7 or selected >= player_index*7+7 then raise exception 'Choose a pit on your side'; end if;
 select array_agg(value::int order by ord) into pits from jsonb_array_elements_text(s->'pits') with ordinality x(value,ord);
 select array_agg(value::int order by ord) into caps from jsonb_array_elements_text(s->'captured') with ordinality x(value,ord);
 if pits[selected+1] <= 0 then raise exception 'That pit is empty'; end if;
 hand:=pits[selected+1]; pits[selected+1]:=0; cursor:=selected;
 loop
  steps:=steps+1; if steps>2000 then raise exception 'Move limit exceeded'; end if;
  cursor:=(cursor+1)%14; pits[cursor+1]:=pits[cursor+1]+1; hand:=hand-1;
  path:=path||to_jsonb(cursor);
  if hand>0 then continue; end if;
  if pits[cursor+1]=4 then
   owner:=case when cursor<7 then 0 else 1 end; pits[cursor+1]:=0; caps[owner+1]:=caps[owner+1]+4; pasu:=4; exit;
  end if;
  following:=(cursor+1)%14;
  if pits[following+1]>0 then cursor:=following; hand:=pits[cursor+1]; pits[cursor+1]:=0; continue; end if;
  beyond:=(following+1)%14;
  if pits[beyond+1]>0 then captured:=pits[beyond+1]; pits[beyond+1]:=0; caps[player_index+1]:=caps[player_index+1]+captured; end if;
  exit;
 end loop;
 if (select bool_or(v>0) from unnest(pits[(1-player_index)*7+1:(1-player_index)*7+7]) as u(v)) is not true then
  if player_index=0 then caps[2]:=caps[2]+(select coalesce(sum(v),0) from unnest(pits[8:14]) as u(v)); pits[8:14]:=array_fill(0,ARRAY[7]);
  else caps[1]:=caps[1]+(select coalesce(sum(v),0) from unnest(pits[1:7]) as u(v)); pits[1:7]:=array_fill(0,ARRAY[7]); end if;
  state_status:='finished';
  if caps[1]>caps[2] then winner:='0'::jsonb; elsif caps[2]>caps[1] then winner:='1'::jsonb; end if;
  turn:=player_index;
 else state_status:='playing'; turn:=1-player_index; end if;
 scores:=jsonb_build_object('pits',to_jsonb(pits),'captured',to_jsonb(caps),'turn',turn,
  'moves',(s->>'moves')::int+1,'status',state_status,'winner',winner,
  'players',s->'players','lastMove',jsonb_build_object('player',player_index,'pit',selected,'path',path,'captured',captured,'pasu',pasu));
 return scores;
end; $$;
revoke all on function public.apply_pallanguzhi_move(jsonb,int,int) from public, anon, authenticated;
grant execute on function public.apply_pallanguzhi_move(jsonb,int,int) to service_role;



-- ============================================================================
-- Source migration: 0003_transactions.sql
-- ============================================================================
create or replace function public.commit_pallanguzhi_move(p_code text,p_player uuid,p_move uuid,p_pit int)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.rooms; idx int; next_state jsonb; prior public.move_receipts;
begin
 select * into r from public.rooms where code=p_code and expires_at>now() for update;
 if not found then raise exception 'Room not found or expired'; end if;
 select * into prior from public.move_receipts where room_id=r.id and move_id=p_move;
 if found then return jsonb_build_object('version',prior.version,'duplicate',true); end if;
 if r.status <> 'playing' then raise exception 'Game is not accepting moves'; end if;
 if r.host_id=p_player then idx:=0; elsif r.guest_id=p_player then idx:=1; else raise exception 'Player is not in this room'; end if;
 next_state:=public.apply_pallanguzhi_move(r.game_state,idx,p_pit);
 update public.rooms set game_state=next_state,status=(next_state->>'status')::public.match_status,version=version+1,updated_at=now() where id=r.id returning * into r;
 insert into public.move_receipts(room_id,move_id,player_id,version) values(r.id,p_move,p_player,r.version);
 return jsonb_build_object('version',r.version,'duplicate',false);
end; $$;
revoke all on function public.commit_pallanguzhi_move(text,uuid,uuid,int) from public,anon,authenticated;
grant execute on function public.commit_pallanguzhi_move(text,uuid,uuid,int) to service_role;

create or replace function public.matchmaking_pair(p_player uuid,p_name text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare peer public.matchmaking_queue; new_code text; room public.rooms; state jsonb;
begin
 perform pg_advisory_xact_lock(hashtext('pallanguzhi_matchmaking'));
 delete from public.matchmaking_queue where enqueued_at < now()-interval '15 minutes';
 select * into peer from public.matchmaking_queue where player_id<>p_player order by enqueued_at limit 1 for update skip locked;
 delete from public.matchmaking_queue where player_id=p_player;
 if peer.player_id is not null then
  delete from public.matchmaking_queue where player_id=peer.player_id;
  new_code:=upper(substr(encode(gen_random_bytes(8),'hex'),1,8));
  state:=jsonb_build_object('pits',array_fill(5,ARRAY[14]),'captured',ARRAY[0,0],
   'players',jsonb_build_array(jsonb_build_object('id',peer.player_id,'name',peer.player_name),jsonb_build_object('id',p_player,'name',p_name)),
   'turn',0,'moves',0,'status','playing','winner',null,'lastMove',null);
  insert into public.rooms(code,visibility,status,game_state,host_id,host_name,guest_id,guest_name,heartbeat_host,heartbeat_guest)
   values(new_code,'public','playing',state,peer.player_id,peer.player_name,p_player,p_name,now(),now()) returning * into room;
  return jsonb_build_object('room',to_jsonb(room));
 end if;
 insert into public.matchmaking_queue(player_id,player_name,enqueued_at) values(p_player,p_name,now())
  on conflict(player_id) do update set player_name=excluded.player_name,enqueued_at=now();
 return jsonb_build_object('queued',true);
end; $$;
revoke all on function public.matchmaking_pair(uuid,text) from public,anon,authenticated;
grant execute on function public.matchmaking_pair(uuid,text) to service_role;



-- ============================================================================
-- Source migration: 0004_player_auth.sql
-- ============================================================================
-- Add server-only token hashes for host and guest authentication.
alter table public.rooms
  add column if not exists host_token_hash text,
  add column if not exists guest_token_hash text;

-- Expire legacy rooms that lack token hashes instead of accepting old leaked IDs.
update public.rooms
set status = 'abandoned',
    expires_at = now(),
    updated_at = now()
where host_token_hash is null
  and (status <> 'abandoned' or expires_at > now());


-- ============================================================================
-- Source migration: 0005_ts_engine_and_rematch.sql
-- ============================================================================
-- Stage 4/5: TypeScript engine as single source of truth + two-player rematch agreement.
alter table public.rooms
  add column if not exists rematch_host boolean not null default false,
  add column if not exists rematch_guest boolean not null default false;

create or replace function public.save_pallanguzhi_move(
  p_code text,
  p_player uuid,
  p_move uuid,
  p_expected_version bigint,
  p_next_state jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  r public.rooms;
  idx int;
  prior public.move_receipts;
begin
  select * into r from public.rooms where code = p_code and expires_at > now() for update;
  if not found then
    raise exception 'Room not found or expired';
  end if;

  select * into prior from public.move_receipts where room_id = r.id and move_id = p_move;
  if found then
    return jsonb_build_object('version', prior.version, 'duplicate', true);
  end if;

  if r.status <> 'playing' then
    raise exception 'Game is not accepting moves';
  end if;

  if r.version <> p_expected_version then
    raise exception 'Stale room version';
  end if;

  if r.host_id = p_player then
    idx := 0;
  elsif r.guest_id = p_player then
    idx := 1;
  else
    raise exception 'Player is not in this room';
  end if;

  if (r.game_state->>'turn')::int <> idx then
    raise exception 'It is the other player''s turn';
  end if;

  update public.rooms
  set game_state = p_next_state,
      status = (p_next_state->>'status')::public.match_status,
      version = version + 1,
      updated_at = now()
  where id = r.id
  returning * into r;

  insert into public.move_receipts(room_id, move_id, player_id, version)
  values (r.id, p_move, p_player, r.version);

  return jsonb_build_object('version', r.version, 'duplicate', false);
end;
$$;

revoke all on function public.save_pallanguzhi_move(text, uuid, uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.save_pallanguzhi_move(text, uuid, uuid, bigint, jsonb) to service_role;


-- ============================================================================
-- Source migration: 0006_drop_legacy_move_rpcs.sql
-- ============================================================================
-- Safe removal of legacy SQL move functions (no longer called by src/app/api/rooms/move/route.ts).
drop function if exists public.commit_pallanguzhi_move(text, uuid, uuid, int);
drop function if exists public.apply_pallanguzhi_move(jsonb, int, int);


-- ============================================================================
-- Source migration: 0006_fix_matchmaking_pgcrypto.sql
-- ============================================================================
-- Fix matchmaking_pair on hosted Supabase where pgcrypto is in extensions schema.
-- Replaces gen_random_bytes(8) with gen_random_uuid() while preserving the exact 8-char uppercase hex room code.
create or replace function public.matchmaking_pair(p_player uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  peer public.matchmaking_queue;
  new_code text;
  room public.rooms;
  state jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('pallanguzhi_matchmaking'));
  delete from public.matchmaking_queue where enqueued_at < now() - interval '15 minutes';
  select * into peer from public.matchmaking_queue where player_id <> p_player order by enqueued_at limit 1 for update skip locked;
  delete from public.matchmaking_queue where player_id = p_player;
  if peer.player_id is not null then
    delete from public.matchmaking_queue where player_id = peer.player_id;
    new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    state := jsonb_build_object(
      'pits', array_fill(5, ARRAY[14]),
      'closed', array_fill(false, ARRAY[14]),
      'captured', ARRAY[0, 0],
      'players', jsonb_build_array(
        jsonb_build_object('id', peer.player_id, 'name', peer.player_name),
        jsonb_build_object('id', p_player, 'name', p_name)
      ),
      'turn', 0,
      'moves', 0,
      'round', 1,
      'roundStarter', 0,
      'status', 'playing',
      'winner', null,
      'lastMove', null
    );
    insert into public.rooms(code, visibility, status, game_state, host_id, host_name, guest_id, guest_name, heartbeat_host, heartbeat_guest)
    values (new_code, 'public', 'playing', state, peer.player_id, peer.player_name, p_player, p_name, now(), now())
    returning * into room;
    return jsonb_build_object('room', to_jsonb(room));
  end if;
  insert into public.matchmaking_queue(player_id, player_name, enqueued_at)
  values (p_player, p_name, now())
  on conflict (player_id) do update set player_name = excluded.player_name, enqueued_at = now();
  return jsonb_build_object('queued', true);
end;
$$;

revoke all on function public.matchmaking_pair(uuid, text) from public, anon, authenticated;
grant execute on function public.matchmaking_pair(uuid, text) to service_role;


-- ============================================================================
-- Source migration: 0007_drop_legacy_move_rpcs.sql
-- ============================================================================
-- Safe removal of legacy SQL move functions (no longer called by src/app/api/rooms/move/route.ts).
drop function if exists public.commit_pallanguzhi_move(text, uuid, uuid, int);
drop function if exists public.apply_pallanguzhi_move(jsonb, int, int);


-- ============================================================================
-- Source migration: 0007_shared_rate_limit.sql
-- ============================================================================
-- Shared, atomic, server-only rate limiting in Supabase (no raw IP stored).
create table if not exists public.rate_limits (
  key_hash text primary key,
  count int not null default 1,
  reset_at timestamptz not null
);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.rate_limits to service_role;

create or replace function public.check_rate_limit(
  p_key_hash text,
  p_max int,
  p_window_ms int
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_reset timestamptz := v_now + (p_window_ms || ' milliseconds')::interval;
  v_count int;
begin
  delete from public.rate_limits where reset_at <= v_now and key_hash = p_key_hash;

  insert into public.rate_limits(key_hash, count, reset_at)
  values (p_key_hash, 1, v_reset)
  on conflict (key_hash) do update
    set count = case
      when public.rate_limits.reset_at <= v_now then 1
      else public.rate_limits.count + 1
    end,
    reset_at = case
      when public.rate_limits.reset_at <= v_now then v_reset
      else public.rate_limits.reset_at
    end
  returning count into v_count;

  return v_count <= p_max;
end;
$$;

revoke all on function public.check_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, int, int) to service_role;


-- ============================================================================
-- Source migration: 0008_drop_legacy_move_rpcs.sql
-- ============================================================================
-- Safe removal of legacy SQL move functions (apply only after soak).
drop function if exists public.commit_pallanguzhi_move(text, uuid, uuid, int);
drop function if exists public.apply_pallanguzhi_move(jsonb, int, int);


-- ============================================================================
-- Source migration: 0009_grace_aware_heartbeat_cleanup.sql
-- ============================================================================
-- A room remains recoverable while either participant is still checking in.
-- Two stale heartbeats indicate that both seats have been away for the grace window.
create or replace function public.cleanup_expired_rooms() returns bigint
language plpgsql security definer set search_path=public,pg_temp as $$
declare n bigint;
begin
  delete from public.rooms where expires_at < now();
  get diagnostics n = row_count;

  update public.rooms
  set status = 'abandoned', updated_at = now()
  where status = 'playing'
    and heartbeat_host is not null
    and heartbeat_guest is not null
    and heartbeat_host < now() - interval '2 minutes'
    and heartbeat_guest < now() - interval '2 minutes';

  delete from public.matchmaking_queue where enqueued_at < now() - interval '15 minutes';
  return n;
end;
$$;

revoke all on function public.cleanup_expired_rooms() from public, anon, authenticated;
grant execute on function public.cleanup_expired_rooms() to service_role;


-- ============================================================================
-- Source migration: 0010_atomic_rematch.sql
-- ============================================================================
-- Serialize rematch consent so simultaneous requests cannot overwrite each other.
create or replace function public.request_pallanguzhi_rematch(
  p_code text,
  p_player uuid,
  p_fresh_state jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  r public.rooms;
  seat int;
  ready boolean;
begin
  select * into r from public.rooms where code = p_code and expires_at > now() for update;
  if not found then raise exception 'Room not found or expired'; end if;
  if r.status <> 'finished' then raise exception 'Game is not finished'; end if;

  if r.host_id = p_player then seat := 0;
  elsif r.guest_id = p_player then seat := 1;
  else raise exception 'Player is not in this room'; end if;

  -- A retry from a player who already consented is idempotent: do not
  -- advance the room version or disturb the other player's pending consent.
  if (seat = 0 and r.rematch_host) or (seat = 1 and r.rematch_guest) then
    return jsonb_build_object('room', to_jsonb(r), 'rematchReady', false);
  end if;

  ready := (r.rematch_host or seat = 0) and (r.rematch_guest or seat = 1);
  if ready then
    update public.rooms set
      status = 'playing',
      game_state = p_fresh_state,
      rematch_host = false,
      rematch_guest = false,
      version = version + 1,
      expires_at = now() + interval '24 hours',
      heartbeat_host = now(),
      heartbeat_guest = now(),
      updated_at = now()
    where id = r.id returning * into r;
  else
    update public.rooms set
      rematch_host = rematch_host or seat = 0,
      rematch_guest = rematch_guest or seat = 1,
      version = version + 1,
      updated_at = now()
    where id = r.id returning * into r;
  end if;

  return jsonb_build_object('room', to_jsonb(r), 'rematchReady', ready);
end;
$$;

revoke all on function public.request_pallanguzhi_rematch(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.request_pallanguzhi_rematch(text, uuid, jsonb) to service_role;
