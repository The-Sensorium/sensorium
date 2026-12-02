-- 0222_write_path_hardening.sql
-- Fixes from a line-by-line review of every write path members can reach.
--
-- 1. Direct table writes that bypassed the RPC rules are revoked. The apps
--    only ever use the RPCs for these:
--      * vote_responses: a member could insert ballots as other members.
--      * invitations UPDATE: a user could retarget an old invitation to any
--        cluster, reset it to pending, and accept it.
--      * queue_entries: any queue_key could be inserted, skipping join_queue's
--        eligibility, cooldown and rate limit.
--      * messages / signal_replies / message_reactions INSERT and signals
--        INSERT/UPDATE: skipped rate limits and account-state checks.
--      * notifications: only read_at stays writable.
-- 2. profiles: email always mirrors auth.users (it was user-writable and not
--    unique, so a user could claim a future moderator's address and receive
--    a role granted by email); created_at is frozen; onboarding_completed_at
--    cannot be cleared once set.
-- 3. New or changed content is validated in triggers: image paths must sit
--    under the row's cluster, GIFs must be https Klipy URLs, and vote names,
--    reactions and meetup week labels are length-capped. Existing rows are
--    untouched.
-- 4. accept_invitation requires a pending, unexpired invitation that is
--    still current for its cluster; decline_invitation only advances the
--    replacement round (or notifies a creator) when it declined a live
--    invitation for the round's current invitee.
-- 5. Storage purges (delete_post, delete_post_comment, delete_message,
--    delete_my_account and the account-deletion object list) delete only
--    objects the user uploaded, instead of paths copied from rows the user
--    controls. Voice notes are now included in account deletion.
-- 6. raise_signal and starting a call are rate limited; moderators can no
--    longer warn staff (matching suspensions).

-- ---------------------------------------------------------------------------
-- 1. Direct writes
-- ---------------------------------------------------------------------------

drop policy if exists "vote responses insert" on public.vote_responses;
drop policy if exists "vote responses delete own" on public.vote_responses;
revoke insert, update, delete on public.vote_responses from authenticated;

drop policy if exists "invitations self update" on public.invitations;
revoke update on public.invitations from authenticated;

drop policy if exists "queue self insert" on public.queue_entries;
drop policy if exists "queue self delete" on public.queue_entries;
revoke insert, update, delete on public.queue_entries from authenticated;

drop policy if exists "signals insert own cluster" on public.signals;
drop policy if exists "signals update raiser only" on public.signals;
revoke insert, update, delete on public.signals from authenticated;

drop policy if exists "messages insert unlocked cluster" on public.messages;
revoke insert on public.messages from authenticated;

drop policy if exists "signal replies insert own cluster" on public.signal_replies;
revoke insert, update, delete on public.signal_replies from authenticated;

drop policy if exists "reactions insert member" on public.message_reactions;
drop policy if exists "reactions delete own member" on public.message_reactions;
revoke insert, update, delete on public.message_reactions from authenticated;

revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Profiles
-- ---------------------------------------------------------------------------

create or replace function public.guard_profile_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auth_email text;
begin
  select email into v_auth_email from auth.users where id = new.id;
  if v_auth_email is not null then
    new.email := lower(v_auth_email);
  end if;

  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    if old.onboarding_completed_at is not null and new.onboarding_completed_at is null then
      new.onboarding_completed_at := old.onboarding_completed_at;
    end if;
  end if;
  return new;
end; $$;

revoke execute on function public.guard_profile_write() from public, anon, authenticated;

create trigger profiles_guard_write
  before insert or update on public.profiles
  for each row execute function public.guard_profile_write();

create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is not null then
    update public.profiles set email = lower(new.email) where id = new.id;
  end if;
  return null;
end; $$;

revoke execute on function public.sync_profile_email() from public, anon, authenticated;

create trigger on_auth_user_email_change
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.sync_profile_email();

update public.profiles p
set email = lower(u.email)
from auth.users u
where u.id = p.id
  and u.email is not null
  and p.email is distinct from lower(u.email);

create unique index profiles_email_unique
  on public.profiles (lower(email))
  where email <> '';

-- ---------------------------------------------------------------------------
-- 3. Content validation (new or changed values only)
-- ---------------------------------------------------------------------------

create or replace function public.is_allowed_gif_url(p_url text)
returns boolean
language sql
immutable
as $$
  select p_url ~* '^https://([a-z0-9-]+\.)*klipy\.com/[^\s]*$';
$$;

-- Called from the content trigger, which runs as the writing user.
grant execute on function public.is_allowed_gif_url(text) to authenticated, service_role;

create or replace function public.validate_member_content()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_table_name in ('messages', 'posts', 'post_comments') then
    if new.image_url is not null
       and (tg_op = 'INSERT' or new.image_url is distinct from old.image_url)
       and new.image_url not like (new.cluster_id::text || '/%') then
      raise exception 'image_path_invalid';
    end if;
  end if;

  if tg_table_name = 'messages' then
    if new.content like 'gif:%'
       and (tg_op = 'INSERT' or new.content is distinct from old.content)
       and not public.is_allowed_gif_url(substr(new.content, 5)) then
      raise exception 'gif_not_allowed';
    end if;
  elsif tg_table_name in ('posts', 'post_comments') then
    if new.gif_url is not null
       and (tg_op = 'INSERT' or new.gif_url is distinct from old.gif_url)
       and not public.is_allowed_gif_url(new.gif_url) then
      raise exception 'gif_not_allowed';
    end if;
  elsif tg_table_name = 'votes' then
    if new.name_suggestion is not null
       and (tg_op = 'INSERT' or new.name_suggestion is distinct from old.name_suggestion)
       and (char_length(btrim(new.name_suggestion)) < 1 or char_length(new.name_suggestion) > 50) then
      raise exception 'invalid_name';
    end if;
  elsif tg_table_name = 'message_reactions' then
    if tg_op = 'INSERT' and char_length(new.emoji) > 32 then
      raise exception 'emoji_too_long';
    end if;
  elsif tg_table_name = 'meetups' then
    if new.week_label is not null
       and (tg_op = 'INSERT' or new.week_label is distinct from old.week_label)
       and char_length(new.week_label) > 60 then
      raise exception 'week_label_too_long';
    end if;
  end if;
  return new;
end; $$;

revoke execute on function public.validate_member_content() from public, anon, authenticated;

create trigger messages_validate_content
  before insert or update of image_url, content on public.messages
  for each row execute function public.validate_member_content();
create trigger posts_validate_content
  before insert or update of image_url, gif_url on public.posts
  for each row execute function public.validate_member_content();
create trigger post_comments_validate_content
  before insert or update of image_url, gif_url on public.post_comments
  for each row execute function public.validate_member_content();
create trigger votes_validate_content
  before insert or update of name_suggestion on public.votes
  for each row execute function public.validate_member_content();
create trigger message_reactions_validate_content
  before insert on public.message_reactions
  for each row execute function public.validate_member_content();
create trigger meetups_validate_content
  before insert or update of week_label on public.meetups
  for each row execute function public.validate_member_content();

-- ---------------------------------------------------------------------------
-- 4. Invitations
-- ---------------------------------------------------------------------------

create or replace function public.accept_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_inv record; v_active int; v_joiner_name text; v_origin text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  select * into v_inv from public.invitations where id = p_invitation_id;
  if v_inv.id is null then raise exception 'invitation_not_found'; end if;
  if v_inv.user_id is distinct from auth.uid() then raise exception 'not_yours'; end if;
  if v_inv.status is distinct from 'pending' then raise exception 'already_responded'; end if;
  if v_inv.expires_at is not null and v_inv.expires_at <= now() then
    raise exception 'invitation_expired';
  end if;

  select origin into v_origin from public.clusters where id = v_inv.cluster_id;

  if v_origin = 'created' then
    perform pg_advisory_xact_lock(hashtext('created:' || v_inv.cluster_id));

    select count(*) into v_active
    from public.cluster_members
    where cluster_id = v_inv.cluster_id and left_at is null;
    if v_active >= 8 then raise exception 'cluster_full'; end if;

    update public.invitations set status = 'accepted', responded_at = now()
    where id = p_invitation_id;

    insert into public.cluster_members (cluster_id, user_id)
    values (v_inv.cluster_id, v_inv.user_id)
    on conflict (cluster_id, user_id) do update set left_at = null;

    select display_name into v_joiner_name from public.profiles where id = v_inv.user_id;

    insert into public.notifications (user_id, type, cluster_id, title, body, payload)
    select user_id, 'replacement', v_inv.cluster_id, 'A new member has joined',
      coalesce(v_joiner_name, 'A new member') || ' joined the cluster.',
      jsonb_build_object('new_member_id', v_inv.user_id)
    from public.cluster_members
    where cluster_id = v_inv.cluster_id and left_at is null
      and user_id <> v_inv.user_id;

    -- Activation: the third confirmed member opens the cluster, once only.
    -- A later leave plus re-accept must not re-fire the banner.
    select count(*) into v_active
    from public.cluster_members
    where cluster_id = v_inv.cluster_id and left_at is null;
    if v_active = 3 and not exists (
      select 1 from public.notifications
      where cluster_id = v_inv.cluster_id and type = 'cluster_formed'
    ) then
      insert into public.notifications (user_id, type, cluster_id, title, body, payload)
      select user_id, 'cluster_formed', v_inv.cluster_id, 'Your cluster is active',
        'Three members have joined. The cluster is now open.',
        jsonb_build_object('cluster_id', v_inv.cluster_id)
      from public.cluster_members
      where cluster_id = v_inv.cluster_id and left_at is null;
    end if;
    return;
  end if;

  if exists (
    select 1 from public.cluster_members cm
    join public.clusters c on c.id = cm.cluster_id
    where cm.user_id = auth.uid() and cm.left_at is null
      and c.matching_mode = (select matching_mode from public.clusters where id = v_inv.cluster_id)
      and c.origin = 'queue'
  ) then raise exception 'already_in_cluster_of_mode'; end if;

  perform pg_advisory_xact_lock(hashtext('replacement:' || v_inv.cluster_id));

  -- Defensive: never grow a cluster past 8 (legacy orphan invitations/races).
  select count(*) into v_active
  from public.cluster_members
  where cluster_id = v_inv.cluster_id and left_at is null;
  if v_active >= 8 then raise exception 'cluster_full'; end if;

  -- A replacement invitation is only valid while its round is still inviting
  -- this user; a superseded or closed round voids it.
  if not exists (
    select 1 from public.replacement_rounds
    where cluster_id = v_inv.cluster_id
      and status = 'inviting'
      and invited_user_id = v_inv.user_id
  ) then
    raise exception 'invitation_not_current';
  end if;

  update public.invitations set status = 'accepted', responded_at = now()
  where id = p_invitation_id;

  insert into public.cluster_members (cluster_id, user_id)
  values (v_inv.cluster_id, v_inv.user_id);

  delete from public.queue_entries where user_id = v_inv.user_id;

  update public.replacement_rounds
  set status = 'filled', invited_user_id = v_inv.user_id, updated_at = now()
  where cluster_id = v_inv.cluster_id and status = 'inviting';

  select display_name into v_joiner_name from public.profiles where id = v_inv.user_id;

  insert into public.notifications (user_id, type, cluster_id, title, body, payload)
  select user_id, 'replacement', v_inv.cluster_id, 'A new member has joined',
    coalesce(v_joiner_name, 'A new member') || ' joined the cluster.',
    jsonb_build_object('new_member_id', v_inv.user_id)
  from public.cluster_members
  where cluster_id = v_inv.cluster_id and left_at is null
    and user_id <> v_inv.user_id;

  -- Continuous refill: chain the next cycle while still below 8 members.
  -- The just-filled round is terminal, so at most one invitation is ever
  -- pending per cluster (sequential, never parallel).
  select count(*) into v_active
  from public.cluster_members
  where cluster_id = v_inv.cluster_id and left_at is null;
  if v_active < 8 then
    if not exists (
      select 1 from public.replacement_rounds
      where cluster_id = v_inv.cluster_id
        and status in ('selecting_candidates', 'voting', 'inviting')
    ) then
      perform public.start_replacement(v_inv.cluster_id);
    end if;
  end if;
end; $$;

create or replace function public.decline_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_inv record; v_origin text; v_creator uuid; v_decliner_name text; v_updated int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  select * into v_inv from public.invitations where id = p_invitation_id;
  if v_inv.id is null then raise exception 'invitation_not_found'; end if;
  if v_inv.user_id is distinct from auth.uid() then raise exception 'not_yours'; end if;

  select origin, created_by into v_origin, v_creator
  from public.clusters where id = v_inv.cluster_id;

  update public.invitations set status = 'declined', responded_at = now()
  where id = p_invitation_id and status = 'pending';
  get diagnostics v_updated = row_count;

  -- Only a live invitation has anything to decline: repeated or stale calls
  -- must not re-notify the creator or disturb another invitee's round.
  if v_updated = 0 then return; end if;

  if v_origin = 'created' then
    if v_creator is not null and v_creator <> auth.uid() then
      select display_name into v_decliner_name from public.profiles where id = auth.uid();
      insert into public.notifications (user_id, type, cluster_id, title, body)
      values (v_creator, 'replacement', v_inv.cluster_id, 'Invitation declined',
              coalesce(v_decliner_name, 'Someone') || ' declined your cluster invitation.');
    end if;
    return;
  end if;

  if exists (
    select 1 from public.replacement_rounds
    where cluster_id = v_inv.cluster_id
      and status = 'inviting'
      and invited_user_id = v_inv.user_id
  ) then
    perform public.advance_round_on_invitation_void(v_inv.cluster_id, v_inv.user_id);
  end if;
end; $$;

-- ---------------------------------------------------------------------------
-- 5. Storage purges by uploader
-- ---------------------------------------------------------------------------

create or replace function public.get_storage_objects_for_account(
  p_user_id uuid, p_offset integer default 0, p_limit integer default 1000)
returns table(bucket text, path text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_user_id is null then return; end if;

  return query
  select o.bucket_id::text, o.name::text
  from storage.objects o
  where (o.bucket_id in ('chat-images', 'posts-images', 'voice-notes')
         and o.owner_id = p_user_id::text)
     or (o.bucket_id = 'avatars'
         and (o.owner_id = p_user_id::text
              or (storage.foldername(o.name))[1] = p_user_id::text))
  order by 1, 2
  limit greatest(least(coalesce(p_limit, 1000), 1000), 0)
  offset greatest(coalesce(p_offset, 0), 0);
end; $$;

create or replace function public.delete_message(p_message_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
  v_image text;
  v_audio text;
  v_deleted_at timestamptz;
begin
  select author_id, image_url, audio_url, deleted_at
  into v_author, v_image, v_audio, v_deleted_at
  from public.messages
  where id = p_message_id;

  if not found then raise exception 'message_not_found'; end if;
  if v_author is distinct from auth.uid() then raise exception 'not_author'; end if;
  if not public.is_account_active(auth.uid()) then raise exception 'account_inactive'; end if;

  if v_deleted_at is not null then
    return v_image;
  end if;

  update public.messages
  set deleted_at = now()
  where id = p_message_id
    and author_id = auth.uid()
    and deleted_at is null;

  if v_audio is not null then
    perform set_config('storage.allow_delete_query', 'true', true);

    delete from storage.objects
    where bucket_id = 'voice-notes'
      and name = v_audio
      and owner_id = auth.uid()::text;

    perform set_config('storage.allow_delete_query', 'false', true);
  end if;

  return v_image;
end; $$;

create or replace function public.delete_post(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
  v_image text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  select image_url into v_image
  from public.posts where id = p_post_id and author_id = auth.uid() and deleted_at is null;

  update public.posts
  set deleted_at = now()
  where id = p_post_id and author_id = auth.uid() and deleted_at is null;
  get diagnostics v_updated = row_count;
  if v_updated = 0 then raise exception 'post_not_deletable'; end if;

  -- Hide the post's comments along with it so the thread has no orphans.
  update public.post_comments
  set deleted_at = now()
  where post_id = p_post_id and deleted_at is null;

  if v_image is not null then
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects o
    where o.bucket_id = 'posts-images' and o.name = v_image
      and o.owner_id = auth.uid()::text;
    perform set_config('storage.allow_delete_query', 'false', true);
  end if;
end; $$;

create or replace function public.delete_post_comment(p_comment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
  v_image text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  -- The caller owns the comment they are deleting; only its own image is purged.
  select image_url into v_image
  from public.post_comments
  where id = p_comment_id and author_id = auth.uid() and deleted_at is null;

  -- Soft-delete the comment and every descendant. The anchor guard keeps the
  -- caller unable to delete comments they did not author.
  with recursive thread as (
    select id
    from public.post_comments
    where id = p_comment_id and author_id = auth.uid() and deleted_at is null
    union all
    select c.id
    from public.post_comments c
    join thread t on c.parent_comment_id = t.id
  )
  update public.post_comments
  set deleted_at = now()
  where id in (select id from thread) and deleted_at is null;

  get diagnostics v_updated = row_count;
  if v_updated = 0 then raise exception 'comment_not_deletable'; end if;

  if v_image is not null then
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects o
    where o.bucket_id = 'posts-images' and o.name = v_image
      and o.owner_id = auth.uid()::text;
    perform set_config('storage.allow_delete_query', 'false', true);
  end if;
end; $$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_cluster record;
  v_leaver_name text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then raise exception 'not_authenticated'; end if;

  if exists (
    select 1 from public.user_roles
    where user_id = v_user_id and role = 'admin' and revoked_at is null
  ) and not exists (
    select 1 from public.user_roles
    where role = 'admin' and revoked_at is null and user_id <> v_user_id
  ) then
    raise exception 'last_admin_required';
  end if;

  update public.user_roles
  set revoked_at = now(), revoked_by = v_user_id
  where user_id = v_user_id and revoked_at is null;

  -- Only objects this user uploaded: paths stored in rows are user-written
  -- and could name someone else's file.
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects o
  where (o.bucket_id in ('chat-images', 'posts-images', 'voice-notes')
         and o.owner_id = v_user_id::text)
     or (o.bucket_id = 'avatars'
         and (o.owner_id = v_user_id::text
              or (storage.foldername(o.name))[1] = v_user_id::text));
  perform set_config('storage.allow_delete_query', 'false', true);

  select display_name into v_leaver_name
  from public.profiles where id = v_user_id;

  for v_cluster in
    select distinct cm.cluster_id
    from public.cluster_members cm
    where cm.user_id = v_user_id and cm.left_at is null
  loop
    update public.cluster_members set left_at = now()
    where cluster_id = v_cluster.cluster_id and user_id = v_user_id;

    insert into public.notifications (user_id, type, cluster_id, title, body)
    select cm.user_id, 'replacement', v_cluster.cluster_id,
           coalesce(v_leaver_name, 'A member') || ' left the cluster',
           'A spot just opened - we are finding a new member to fill it.'
    from public.cluster_members cm
    where cm.cluster_id = v_cluster.cluster_id and cm.left_at is null;

    perform public.start_replacement(v_cluster.cluster_id);
  end loop;

  delete from auth.users where id = v_user_id;
end; $$;

-- ---------------------------------------------------------------------------
-- 6. Rate limits and staff warnings
-- ---------------------------------------------------------------------------

create or replace function public.raise_signal(p_cluster_id uuid, p_prompt text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  if not exists (
    select 1 from public.cluster_members
    where cluster_id = p_cluster_id and user_id = auth.uid() and left_at is null
  ) then raise exception 'not_a_member'; end if;

  perform public.check_rate_limit('raise_signal', 10, interval '1 hour');

  insert into public.signals (cluster_id, author_id, prompt)
  values (p_cluster_id, auth.uid(), p_prompt) returning id into v_id;

  insert into public.notifications (user_id, type, cluster_id, title, body, payload)
  select user_id, 'signal_new', p_cluster_id,
         'A member raised a Signal',
         (select display_name from public.profiles where id = auth.uid()) || ' needs help',
         jsonb_build_object('signal_id', v_id)
  from public.cluster_members
  where cluster_id = p_cluster_id and left_at is null and user_id <> auth.uid()
    and not public.is_blocked(auth.uid(), user_id);

  return v_id;
end; $$;

create or replace function public.start_call(p_cluster_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_status public.cluster_status;
  v_cluster_name text;
  v_name text;
  v_live uuid;
  v_open int;
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if not public.is_account_active(v_me) then raise exception 'account_inactive'; end if;
  if not public.is_active_member(p_cluster_id) then raise exception 'not_member'; end if;

  select status, name into v_status, v_cluster_name
  from public.clusters where id = p_cluster_id;
  if not found then raise exception 'cluster_not_found'; end if;
  if v_status = 'archived' then raise exception 'cluster_archived'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_cluster_id::text, 0));

  update public.calls
  set status = 'ended', ended_at = coalesce(ended_at, now())
  where cluster_id = p_cluster_id and status in ('ringing', 'active') and expires_at <= now();

  update public.call_participants cp
  set left_at = coalesce(cp.left_at, now())
  from public.calls c
  where cp.call_id = c.id and cp.left_at is null and c.status = 'ended'
    and c.cluster_id = p_cluster_id;

  select id into v_live
  from public.calls
  where cluster_id = p_cluster_id and status in ('ringing', 'active')
  order by created_at desc
  limit 1;
  if found then
    select count(*) into v_open
    from public.call_participants
    where call_id = v_live and left_at is null and user_id is distinct from v_me;
    if v_open >= 8 then raise exception 'call_full'; end if;

    insert into public.call_participants (call_id, user_id, cluster_id)
    values (v_live, v_me, p_cluster_id)
    on conflict (call_id, user_id)
    do update set left_at = null, joined_at = now();
    return v_live;
  end if;

  -- Starting a new call rings every member, so it is rate limited; joining a
  -- live call above is not.
  perform public.check_rate_limit('start_call', 10, interval '1 hour');

  insert into public.calls (cluster_id, initiated_by)
  values (p_cluster_id, v_me)
  returning id into v_live;

  insert into public.call_participants (call_id, user_id, cluster_id)
  values (v_live, v_me, p_cluster_id);

  select display_name into v_name from public.profiles where id = v_me;

  insert into public.notifications (user_id, type, cluster_id, title, body, payload)
  select cm.user_id,
         'incoming_call'::public.notification_type,
         p_cluster_id,
         coalesce(v_name, 'A member') || ' started a call',
         coalesce(v_cluster_name, 'Your cluster') || '. Tap to join.',
         jsonb_build_object('call_id', v_live)
  from public.cluster_members cm
  where cm.cluster_id = p_cluster_id
    and cm.left_at is null
    and cm.user_id <> v_me;

  return v_live;
end; $$;

create or replace function public.issue_warning(
  p_user_id uuid, p_reason text, p_report_id uuid default null, p_policy_code text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  perform public.assert_can_moderate();
  if p_user_id = v_actor then raise exception 'cannot_warn_self'; end if;
  if p_reason is null or char_length(p_reason) = 0 then raise exception 'reason_required'; end if;
  if char_length(p_reason) > 2000 then raise exception 'reason_too_long'; end if;
  perform public.assert_valid_policy_code(p_policy_code);

  if not public.can_manage_roles(v_actor) and exists (
    select 1 from public.user_roles
    where user_id = p_user_id and revoked_at is null
  ) then
    raise exception 'cannot_restrict_staff';
  end if;

  if p_report_id is not null then
    perform public.assert_report_actionable(p_report_id, null, p_user_id);
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  insert into public.moderation_actions (actor_id, target_user_id, report_id, action, reason, metadata, policy_code)
  values (v_actor, p_user_id, p_report_id, 'warning_issued', p_reason,
          jsonb_build_object('type', 'warning'), p_policy_code);

  insert into public.notifications (user_id, type, cluster_id, title, body)
  values (p_user_id, 'moderation_notice', null,
          'A warning was issued on your account',
          'Please review the community guidelines to avoid further action.');

  perform public.enqueue_email(
    p_user_id,
    'warning-issued',
    jsonb_build_object(
      'display_name', (select display_name from public.profiles where id = p_user_id)
    )
  );

  if p_report_id is not null then
    perform public.close_report_as_actioned(p_report_id, p_reason, null, p_user_id);
  end if;
end; $$;
