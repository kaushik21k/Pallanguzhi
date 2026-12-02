-- Optional additive migration for persistent registered-user community features.
-- Preserves all existing tables (`rooms`, `matchmaking_queue`, `move_receipts`, `rate_limits`).
-- Do NOT apply without administrator review and confirmation.

create table if not exists public.player_profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  display_name text not null,
  character_role text not null default 'female' check (character_role in ('male', 'female', 'ammachi')),
  xp integer not null default 0 check (xp >= 0),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  draws integer not null default 0 check (draws >= 0),
  seeds_captured integer not null default 0 check (seeds_captured >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.match_history (
  id uuid primary key default gen_random_uuid(),
  room_code text,
  host_profile_id uuid references public.player_profiles(id) on delete set null,
  guest_profile_id uuid references public.player_profiles(id) on delete set null,
  host_name text not null,
  guest_name text not null,
  winner_seat smallint check (winner_seat in (0, 1)),
  host_score integer not null check (host_score >= 0),
  guest_score integer not null check (guest_score >= 0),
  moves integer not null default 0,
  rounds integer not null default 1,
  finished_at timestamptz not null default now()
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  owner_auth_id uuid not null references auth.users(id) on delete cascade,
  friend_name text not null,
  friend_code text not null,
  character_role text not null default 'female' check (character_role in ('male', 'female', 'ammachi')),
  created_at timestamptz not null default now()
);

alter table public.player_profiles enable row level security;
alter table public.match_history enable row level security;
alter table public.friendships enable row level security;

-- Public read-only leaderboard projection (no emails or private auth metadata)
drop policy if exists "Public leaderboard read" on public.player_profiles;
create policy "Public leaderboard read"
  on public.player_profiles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Users manage own profile" on public.player_profiles;
create policy "Users manage own profile"
  on public.player_profiles
  for all
  to authenticated
  using (auth.uid() = auth_user_id)
  with check (auth.uid() = auth_user_id);

drop policy if exists "Users read own friendships" on public.friendships;
create policy "Users read own friendships"
  on public.friendships
  for all
  to authenticated
  using (auth.uid() = owner_auth_id)
  with check (auth.uid() = owner_auth_id);

revoke all on public.match_history from anon;
grant select on public.match_history to authenticated;
grant all on public.player_profiles, public.match_history, public.friendships to service_role;
