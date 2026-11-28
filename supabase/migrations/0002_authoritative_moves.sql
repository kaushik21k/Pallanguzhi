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

