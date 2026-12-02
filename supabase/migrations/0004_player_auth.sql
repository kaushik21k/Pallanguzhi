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
