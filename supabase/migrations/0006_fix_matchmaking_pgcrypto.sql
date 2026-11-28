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
