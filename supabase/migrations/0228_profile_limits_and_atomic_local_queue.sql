-- 0228_profile_limits_and_atomic_local_queue.sql
--
-- 1. Length limits on member-writable profile text. bio, pronouns and
--    current_status were already capped; display_name and local_area were
--    not, so a direct PATCH could store a multi-megabyte name that every
--    cluster member then loads in chat, notifications and emails. The apps
--    already cap display names at 60 characters.
--
-- 2. Local Radius queue changes become single transactions. The apps used to
--    update profiles.local_radius_km / local_area and call join_queue or
--    leave_queue as separate requests, then try to restore the old radius
--    from the client when a later step failed. A failure between steps could
--    leave a member out of the queue or with a radius that did not match it.
--      * join_queue('local', radius) now uses and saves the radius it is
--        given, in the same transaction as the queue entry. Without a radius
--        it falls back to the saved one, as before.
--      * set_local_area saves a new area and drops the old local queue spot.
--      * leave_local_queue drops the local queue spot and clears the radius.

-- ---------------------------------------------------------------------------
-- 1. Profile text limits
-- ---------------------------------------------------------------------------

update public.profiles
set display_name = 'New Member'
where char_length(btrim(display_name)) = 0;

update public.profiles
set display_name = left(btrim(display_name), 60)
where char_length(display_name) > 60;

delete from public.queue_entries q
using public.profiles p
where q.user_id = p.id
  and q.mode = 'local'
  and char_length(p.local_area) > 120;

update public.profiles
set local_area = null
where char_length(local_area) > 120;

alter table public.profiles
  add constraint profiles_display_name_length
  check (char_length(btrim(display_name)) between 1 and 60);

alter table public.profiles
  add constraint profiles_local_area_length
  check (local_area is null or char_length(local_area) <= 120);

-- ---------------------------------------------------------------------------
-- 2. Atomic Local Radius queue changes
-- ---------------------------------------------------------------------------

create or replace function public.join_queue(p_mode matching_mode, p_radius_km int default null)
returns table (queue_key text, waiting int)
language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_radius int;
  v_country text;
  v_key text;
  v_count int;
begin
  if v_user_id is null then raise exception 'not authenticated'; end if;
  perform public.assert_account_can_write();

  select * into v_profile from public.profiles where id = v_user_id;
  if v_profile.dob is null then raise exception 'complete onboarding first'; end if;

  if p_mode = 'birth_month' then raise exception 'mode_retired'; end if;

  if exists (
    select 1 from public.mode_cooldowns
    where user_id = v_user_id and mode = p_mode and available_at > now()
  ) then raise exception 'cooldown_active'; end if;

  if exists (
    select 1 from public.cluster_members cm
    join public.clusters c on c.id = cm.cluster_id
    where cm.user_id = v_user_id and cm.left_at is null
      and c.matching_mode = p_mode and c.origin = 'queue'
  ) then raise exception 'already_in_cluster_of_mode'; end if;

  perform public.check_rate_limit('join_queue', 20, interval '1 hour');

  if p_mode = 'local' then
    v_radius := coalesce(p_radius_km, v_profile.local_radius_km);
    if v_profile.local_area is null or v_radius is null then
      raise exception 'location_not_set';
    end if;
    if v_radius not in (10, 50, 100) then
      raise exception 'invalid_radius';
    end if;
    if v_profile.local_radius_km is distinct from v_radius then
      update public.profiles set local_radius_km = v_radius where id = v_user_id;
    end if;
    delete from public.queue_entries
    where user_id = v_user_id and mode = 'local';
  else
    v_radius := p_radius_km;
  end if;

  if p_mode = 'local' then
    v_country := coalesce(v_profile.local_country_code, v_profile.country_code);
  else
    v_country := v_profile.country_code;
  end if;

  v_key := public.fn_queue_key(p_mode, v_profile.dob, v_country, v_profile.local_area, v_radius);

  insert into public.queue_entries (user_id, mode, queue_key)
  values (v_user_id, p_mode, v_key)
  on conflict on constraint one_queue_per_mode do nothing;

  select count(*) into v_count
  from public.queue_entries q where q.mode = p_mode and q.queue_key = v_key;

  return query select v_key, v_count;
end; $$;

create or replace function public.set_local_area(p_area text, p_country_code text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  if p_area is null or char_length(p_area) > 120 then
    raise exception 'invalid_local_area';
  end if;
  if p_country_code is not null and p_country_code !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country_code';
  end if;

  delete from public.queue_entries
  where user_id = auth.uid() and mode = 'local';

  update public.profiles
  set local_area = p_area,
      local_country_code = p_country_code
  where id = auth.uid();
end; $$;

create or replace function public.leave_local_queue()
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  delete from public.queue_entries
  where user_id = auth.uid() and mode = 'local';

  update public.profiles
  set local_radius_km = null
  where id = auth.uid();
end; $$;

revoke execute on function public.set_local_area(text, text) from public, anon;
revoke execute on function public.leave_local_queue() from public, anon;
grant execute on function public.set_local_area(text, text) to authenticated, service_role;
grant execute on function public.leave_local_queue() to authenticated, service_role;
