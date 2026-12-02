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
