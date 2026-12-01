-- 0221_meetup_touch_parent.sql
-- Cluster channels subscribed to meetup_slots, meetup_votes, meetup_rsvps and
-- meetup_feedback with no filter (those tables have no cluster_id), so every
-- change was authorized against RLS for every member viewing any cluster.
-- Realtime also cannot filter DELETE events.
--
-- Instead, any write to a child table bumps meetups.updated_at once per
-- statement. Clients already subscribe to meetups filtered by cluster_id, and
-- that handler invalidates the same caches, so the four child subscriptions
-- are dropped.

alter table public.meetups
  add column updated_at timestamptz not null default now();

create or replace function public.touch_meetup_from_children()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public.meetups m set updated_at = now()
    where m.id in (select distinct meetup_id from old_rows);
  else
    update public.meetups m set updated_at = now()
    where m.id in (select distinct meetup_id from new_rows);
  end if;
  return null;
end; $$;

revoke execute on function public.touch_meetup_from_children() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['meetup_slots', 'meetup_votes', 'meetup_rsvps', 'meetup_feedback'] loop
    execute format(
      'create trigger %1$s_touch_meetup_ins after insert on public.%1$I
         referencing new table as new_rows
         for each statement execute function public.touch_meetup_from_children()', t);
    execute format(
      'create trigger %1$s_touch_meetup_upd after update on public.%1$I
         referencing new table as new_rows
         for each statement execute function public.touch_meetup_from_children()', t);
    execute format(
      'create trigger %1$s_touch_meetup_del after delete on public.%1$I
         referencing old table as old_rows
         for each statement execute function public.touch_meetup_from_children()', t);
  end loop;
end $$;
