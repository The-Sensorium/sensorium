-- 0214_user_blocks.sql
-- Mutual blocking: the last of the three user-content controls Play requires
-- (reporting, moderation, blocking). Mute (0090) only hides content for the
-- person who muted; blocking has to work in both directions.
--
-- This migration is schema only: the table, its RLS, the symmetric helper used
-- by every read path, and the list RPC the Safety screen calls. Visibility,
-- counters, notifications and matching land in 0215 and 0216.

create table public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_no_self check (blocker_id <> blocked_id)
);

create index user_blocks_blocker_idx on public.user_blocks (blocker_id);
create index user_blocks_blocked_idx on public.user_blocks (blocked_id);

alter table public.user_blocks enable row level security;

create policy "blocks own read"
  on public.user_blocks for select
  using (auth.uid() = blocker_id);

create policy "blocks own insert"
  on public.user_blocks for insert
  with check (
    auth.uid() = blocker_id
    and public.is_account_active(auth.uid())
  );

create policy "blocks own delete"
  on public.user_blocks for delete
  using (auth.uid() = blocker_id);

grant select, insert, delete on public.user_blocks to authenticated;

-- New tables must opt out of the baseline anon grants explicitly (0113 only
-- swept the tables that existed then). The app always signs in, so anon gets
-- nothing.
revoke all on table public.user_blocks from anon;

-- Symmetric on purpose: one call answers "are these two hidden from each
-- other", so no call site has to write the OR itself.
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_blocks
    where (blocker_id = a and blocked_id = b)
       or (blocker_id = b and blocked_id = a)
  );
$$;

revoke execute on function public.is_blocked(uuid, uuid) from public, anon;
grant execute on function public.is_blocked(uuid, uuid) to authenticated;

-- The viewer's own block list, with the profile fields the Safety screen needs.
-- Profiles are RLS-locked outside cluster context, so names resolve server-side
-- (same shape as get_my_mutes in 0093).
create function public.get_my_blocks()
returns table (
  blocked_id uuid,
  display_name text,
  avatar_url text
)
language sql
stable
security definer
set search_path = public
as $$
  select b.blocked_id, p.display_name, p.avatar_url
  from public.user_blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

grant execute on function public.get_my_blocks() to authenticated;
grant execute on function public.get_my_blocks() to service_role;
