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
