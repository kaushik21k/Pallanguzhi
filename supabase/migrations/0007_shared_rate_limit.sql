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
