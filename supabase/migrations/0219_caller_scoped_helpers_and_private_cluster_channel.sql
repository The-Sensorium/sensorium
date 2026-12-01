-- 0219_caller_scoped_helpers_and_private_cluster_channel.sql
-- Follow-up hardening to 0218.
--
-- 1. is_blocked(a, b), can_moderate(uuid), can_manage_roles(uuid) and
--    has_platform_role(uuid, role) took any user id, so a signed-in user could
--    learn who blocked whom and who holds a staff role. Policies only ever
--    asked about the caller, so they now use caller-scoped wrappers and the
--    raw helpers are revoked from authenticated (security definer callers run
--    as the owner and keep working).
--
-- 2. get_intro_progress listed the members of any cluster id. It now returns
--    rows only to active members of that cluster.
--
-- 3. Deletion broadcasts on the public cluster:<id> channel could be sent by
--    anyone holding the anon key, hiding messages from members' screens. The
--    database now sends message_deleted itself on a private channel that only
--    active members can join (Realtime Authorization), and clients no longer
--    broadcast. The public send remains only for app builds that predate the
--    private channel; drop it once those builds are retired.

create or replace function public.caller_is_blocked_with(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_blocks
    where (blocker_id = (select auth.uid()) and blocked_id = p_other)
       or (blocker_id = p_other and blocked_id = (select auth.uid()))
  );
$$;

create or replace function public.caller_can_moderate()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_moderate((select auth.uid()));
$$;

revoke execute on function public.caller_is_blocked_with(uuid) from public, anon;
revoke execute on function public.caller_can_moderate() from public, anon;
grant execute on function public.caller_is_blocked_with(uuid) to authenticated, service_role;
grant execute on function public.caller_can_moderate() to authenticated, service_role;

do $$
declare
  r record;
  v_qual text;
  v_check text;
  v_sql text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname in ('public', 'storage')
      and (coalesce(qual, '') || coalesce(with_check, ''))
          ~ '(is_blocked\(auth\.uid\(\), |can_moderate\(auth\.uid\(\)\))'
  loop
    v_qual := replace(replace(r.qual,
      'is_blocked(auth.uid(), ', 'caller_is_blocked_with('),
      'can_moderate(auth.uid())', 'caller_can_moderate()');
    v_check := replace(replace(r.with_check,
      'is_blocked(auth.uid(), ', 'caller_is_blocked_with('),
      'can_moderate(auth.uid())', 'caller_can_moderate()');
    v_sql := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if v_qual is not null then
      v_sql := v_sql || format(' using (%s)', v_qual);
    end if;
    if v_check is not null then
      v_sql := v_sql || format(' with check (%s)', v_check);
    end if;
    execute v_sql;
  end loop;
end $$;

revoke execute on function public.is_blocked(uuid, uuid) from authenticated;
revoke execute on function public.can_moderate(uuid) from authenticated;
revoke execute on function public.can_manage_roles(uuid) from authenticated;
grant execute on function public.is_blocked(uuid, uuid) to service_role;
grant execute on function public.can_moderate(uuid) to service_role;
grant execute on function public.can_manage_roles(uuid) to service_role;
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'has_platform_role'
  loop
    execute format('revoke execute on function %s from authenticated', r.fn);
  end loop;
end $$;

create or replace function public.get_intro_progress(p_cluster_id uuid)
returns table(user_id uuid, display_name text, intro_completed_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select cm.user_id, p.display_name, cm.intro_completed_at
  from public.cluster_members cm
  join public.profiles p on p.id = cm.user_id
  where cm.cluster_id = p_cluster_id
    and cm.left_at is null
    and public.is_active_member(p_cluster_id)
  order by cm.intro_completed_at nulls last, cm.joined_at;
$$;

create or replace function public.broadcast_message_deleted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payload jsonb := jsonb_build_object('message_id', new.id);
  v_topic text := 'cluster:' || new.cluster_id;
begin
  perform realtime.send(v_payload, 'message_deleted', v_topic, true);
  perform realtime.send(v_payload, 'message_deleted', v_topic, false);
  return null;
end; $$;

revoke execute on function public.broadcast_message_deleted() from public, anon, authenticated;

create trigger messages_broadcast_deleted
  after update of deleted_at on public.messages
  for each row
  when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.broadcast_message_deleted();

create policy cluster_channel_members_receive
  on realtime.messages for select
  to authenticated
  using (
    case
      when (select realtime.topic()) ~ '^cluster:[0-9a-f-]{36}$'
        then public.is_active_member(substring((select realtime.topic()) from 9)::uuid)
      else false
    end
  );
