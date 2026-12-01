-- 0218_lock_down_internal_functions.sql
-- Postgres grants EXECUTE on every new function to PUBLIC. Most public-schema
-- functions never revoked it, so anon (the public anon key, no session) and
-- every signed-in user could call internal security definer helpers through
-- PostgREST: notify_staff (spoofed staff notifications), start_replacement /
-- source_candidates / advance_round_on_invitation_void / create_invitation
-- (tamper with any cluster's replacement round), maybe_form_cluster, the cron
-- jobs, and fn_candidate_eligible (leaks another user's cluster state).
--
-- This migration:
--   1. Keeps today's effective access for authenticated and service_role by
--      granting it explicitly wherever it only came through PUBLIC.
--   2. Revokes EXECUTE from PUBLIC and anon on every public function. The app
--      always signs in, matching the anon-gets-nothing rule for tables (0113).
--   3. Revokes EXECUTE from authenticated on internal helpers and cron jobs.
--      They stay callable by postgres (pg_cron, security definer callers) and
--      service_role.
--   4. Stops PUBLIC from getting EXECUTE on functions created later, so every
--      new RPC needs an explicit grant to authenticated.
--   5. Scopes storage policies to authenticated (anon used to evaluate them
--      and would now hit the revoked helpers), and limits UPDATE and DELETE
--      on chat-images, posts-images and voice-notes to the uploader.
--      Member-wide access let any member delete another member's media or
--      overwrite an approved image after moderation.
--
-- Trigger functions are unaffected at runtime: EXECUTE is checked only when a
-- trigger is created, not when it fires.
-- tests/integration/function-privileges.test.ts guards these invariants.

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as fn,
           has_function_privilege('authenticated', p.oid, 'execute') as auth_exec,
           has_function_privilege('service_role', p.oid, 'execute') as sr_exec
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prokind = 'f'
  loop
    if r.auth_exec then
      execute format('grant execute on function %s to authenticated', r.fn);
    end if;
    if r.sr_exec then
      execute format('grant execute on function %s to service_role', r.fn);
    end if;
    execute format('revoke execute on function %s from public, anon', r.fn);
  end loop;
end $$;

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'advance_round_on_invitation_void',
        'app_url',
        'check_intro_deadlines',
        'close_expired_votes',
        'create_invitation',
        'detect_moderation_sla_breaches',
        'expire_invitations',
        'fn_candidate_eligible',
        'lift_expired_suspensions',
        'maybe_form_cluster',
        'notify_staff',
        'progress_replacements',
        'source_candidates',
        'start_replacement'
      )
  loop
    execute format('revoke execute on function %s from authenticated', r.fn);
    execute format('grant execute on function %s to service_role', r.fn);
  end loop;
end $$;

alter default privileges for role postgres revoke execute on functions from public;

drop policy if exists chat_images_member_update on storage.objects;
drop policy if exists chat_images_member_delete on storage.objects;
drop policy if exists posts_images_member_update on storage.objects;
drop policy if exists posts_images_member_delete on storage.objects;
drop policy if exists voice_notes_member_update on storage.objects;
drop policy if exists voice_notes_member_delete on storage.objects;

create policy chat_images_owner_update
  on storage.objects for update
  using (
    bucket_id = 'chat-images'
    and owner_id = (select auth.uid())::text
    and public.is_active_member(split_part(name, '/', 1)::uuid)
  )
  with check (
    bucket_id = 'chat-images'
    and owner_id = (select auth.uid())::text
    and public.is_active_member(split_part(name, '/', 1)::uuid)
  );

create policy chat_images_owner_delete
  on storage.objects for delete
  using (
    bucket_id = 'chat-images'
    and owner_id = (select auth.uid())::text
    and public.is_active_member(split_part(name, '/', 1)::uuid)
  );

create policy posts_images_owner_update
  on storage.objects for update
  using (
    bucket_id = 'posts-images'
    and owner_id = (select auth.uid())::text
    and public.is_active_member(split_part(name, '/', 1)::uuid)
  )
  with check (
    bucket_id = 'posts-images'
    and owner_id = (select auth.uid())::text
    and public.is_active_member(split_part(name, '/', 1)::uuid)
  );

create policy posts_images_owner_delete
  on storage.objects for delete
  using (
    bucket_id = 'posts-images'
    and owner_id = (select auth.uid())::text
    and public.is_active_member(split_part(name, '/', 1)::uuid)
  );

create policy voice_notes_owner_update
  on storage.objects for update
  using (
    bucket_id = 'voice-notes'
    and owner_id = (select auth.uid())::text
    and public.is_active_member(split_part(name, '/', 1)::uuid)
  )
  with check (
    bucket_id = 'voice-notes'
    and owner_id = (select auth.uid())::text
    and public.is_active_member(split_part(name, '/', 1)::uuid)
  );

create policy voice_notes_owner_delete
  on storage.objects for delete
  using (
    bucket_id = 'voice-notes'
    and owner_id = (select auth.uid())::text
    and public.is_active_member(split_part(name, '/', 1)::uuid)
  );

-- Storage policies were written for role public, so anon requests evaluated
-- them and now fail on the helpers revoked above (is_active_member,
-- can_moderate). Every bucket is member-only, so scope them to authenticated:
-- anon matches no policy and sees an empty result, as before.
do $$
declare
  r record;
begin
  for r in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and roles = '{public}'
  loop
    execute format('alter policy %I on storage.objects to authenticated', r.policyname);
  end loop;
end $$;
