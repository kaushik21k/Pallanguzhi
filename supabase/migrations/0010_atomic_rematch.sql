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
