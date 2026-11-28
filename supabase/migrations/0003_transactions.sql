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

