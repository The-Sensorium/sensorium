-- 0231_call_presence_sync.sql
-- Keep call seats (call_participants) and LiveKit rooms in step.
--
-- Before this, only the app released a seat (leave_call), and nothing told
-- LiveKit when the database ended a call or released a seat:
--   1. A closed tab, killed app, or dropped network left an open seat for up to
--      30 minutes: wrong counts, a call that could not end, a starter that kept
--      ringing everyone, and a used place out of 8.
--   2. The 30-minute limit, end_call, leaving a cluster, and a ban or
--      suspension only ended media if the client hung up on its own. LiveKit
--      refreshes tokens for connected participants, so token expiry does not
--      end a session.
--
-- Inbound: the livekit-webhook Edge Function calls release_call_seat on
-- participant_left. A seat bound to a LiveKit session (retake_call_seat,
-- after a reconnect) goes only with that session. An unbound seat goes only
-- if it was taken before the leaving session started, so a rejoin or a
-- second device (which takes the seat again before connecting) never loses
-- its seat to the old session.
--
-- Outbound: ending a call or releasing a seat queues a call_room_jobs row.
-- The sync-call-rooms Edge Function is woken through pg_net (push pattern,
-- 0103) and deletes the room or removes the participant via LiveKit's
-- RoomService. A one-minute pg_cron pump is the safety net.
--
-- Also: end_call now requires an open seat in the call (any member could end
-- everyone's call through the API), and a ban or suspension releases seats.

-- -- 1) Job queue and worker settings -----------------------------------------

create table public.call_room_jobs (
  id uuid primary key default gen_random_uuid(),
  action text not null check (action in ('close_room', 'remove_participant')),
  call_id uuid not null,
  user_id uuid,
  room text not null,
  status text not null default 'queued'
    check (status in ('queued', 'sending', 'done', 'failed', 'abandoned')),
  attempts int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint remove_has_user check (action <> 'remove_participant' or user_id is not null)
);

create index call_room_jobs_pending_idx
  on public.call_room_jobs (created_at)
  where (status in ('queued', 'sending', 'failed'));

create index call_room_jobs_call_idx on public.call_room_jobs (call_id);

alter table public.call_room_jobs enable row level security;
revoke all on table public.call_room_jobs from anon, authenticated;
grant select, insert, update, delete on public.call_room_jobs to service_role;

create table public.call_sync_settings (
  id boolean primary key default true check (id),
  edge_url text,
  secret text,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.call_sync_settings (id, edge_url, secret, enabled)
values (true, null, null, false);

alter table public.call_sync_settings enable row level security;
revoke all on table public.call_sync_settings from anon, authenticated;
grant select, update on public.call_sync_settings to service_role;

-- -- 2) Queue + wake -----------------------------------------------------------

create or replace function public.call_room_name(p_cluster_id uuid, p_call_id uuid)
returns text
language sql immutable set search_path = public as $$
  select 'cluster:' || p_cluster_id::text || ':' || p_call_id::text;
$$;

create or replace function public.wake_call_room_worker()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_edge_url text;
  v_secret text;
  v_enabled boolean;
begin
  select edge_url, secret, enabled into v_edge_url, v_secret, v_enabled
  from public.call_sync_settings
  where id = true;

  if not coalesce(v_enabled, false) or v_edge_url is null then
    return;
  end if;

  -- pg_net queues the request and sends it after commit, so a rolled-back
  -- transaction never wakes the worker.
  perform net.http_post(
    url := v_edge_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || coalesce(v_secret, '')
    ),
    body := '{}'::jsonb
  );
end; $$;

create or replace function public.wake_call_room_worker_on_insert()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_try_advisory_xact_lock(hashtext('call-room-wake')) then
    perform public.wake_call_room_worker();
  end if;
  return null;
end; $$;

create trigger call_room_jobs_wake
  after insert on public.call_room_jobs
  for each statement execute function public.wake_call_room_worker_on_insert();

-- A call that ends (status) or disappears (initiator account deleted, cluster
-- deleted) closes its LiveKit room.
create or replace function public.queue_call_room_close()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if TG_OP = 'DELETE' then
    if OLD.status <> 'ended' then
      insert into public.call_room_jobs (action, call_id, room)
      values ('close_room', OLD.id, public.call_room_name(OLD.cluster_id, OLD.id));
    end if;
    return OLD;
  end if;
  insert into public.call_room_jobs (action, call_id, room)
  values ('close_room', NEW.id, public.call_room_name(NEW.cluster_id, NEW.id));
  return NEW;
end; $$;

create trigger calls_queue_room_close
  after update of status on public.calls
  for each row
  when (old.status is distinct from new.status and new.status = 'ended')
  execute function public.queue_call_room_close();

create trigger calls_queue_room_close_on_delete
  after delete on public.calls
  for each row execute function public.queue_call_room_close();

-- A released seat removes that participant from the room. Skipped when the
-- release came from LiveKit itself (the participant is already gone).
create or replace function public.queue_call_participant_removal()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_row public.call_participants;
begin
  if coalesce(current_setting('sensorium.call_release_source', true), '') = 'livekit' then
    return null;
  end if;
  v_row := case when TG_OP = 'DELETE' then OLD else NEW end;
  insert into public.call_room_jobs (action, call_id, user_id, room)
  values ('remove_participant', v_row.call_id, v_row.user_id,
          public.call_room_name(v_row.cluster_id, v_row.call_id));
  return null;
end; $$;

create trigger call_participants_queue_removal
  after update of left_at on public.call_participants
  for each row
  when (old.left_at is null and new.left_at is not null)
  execute function public.queue_call_participant_removal();

create trigger call_participants_queue_removal_on_delete
  after delete on public.call_participants
  for each row
  when (old.left_at is null)
  execute function public.queue_call_participant_removal();

-- -- 3) Worker claim / mark / pump --------------------------------------------

create or replace function public.claim_call_room_jobs(p_limit int default 20)
returns table (id uuid, action text, room text, user_id uuid, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  -- Superseded removals finish without a LiveKit call: the room is being
  -- closed anyway, or the user took the seat again after the job was queued
  -- (a rejoin must not be kicked by its own earlier leave).
  update public.call_room_jobs j
  set status = 'done', last_error = 'superseded', updated_at = now()
  where j.action = 'remove_participant'
    and j.status in ('queued', 'failed')
    and (
      exists (
        select 1 from public.call_room_jobs c
        where c.call_id = j.call_id and c.action = 'close_room'
      )
      or exists (
        select 1 from public.call_participants cp
        where cp.call_id = j.call_id
          and cp.user_id = j.user_id
          and cp.left_at is null
          and cp.joined_at >= j.created_at
      )
    );

  return query
  with batch as (
    select j.id
    from public.call_room_jobs j
    where j.status = 'queued' or (j.status = 'failed' and j.attempts < 5)
    order by j.created_at asc, j.id asc
    limit greatest(1, least(p_limit, 100))
    for update of j skip locked
  )
  update public.call_room_jobs j
  set status = 'sending', updated_at = now()
  from batch b
  where j.id = b.id
  returning j.id, j.action, j.room, j.user_id, j.created_at;
end; $$;

create or replace function public.mark_call_room_job(p_id uuid, p_status text, p_error text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('done', 'failed') then
    raise exception 'invalid_job_status';
  end if;

  update public.call_room_jobs
  set status = case
        when p_status = 'failed' and attempts + 1 >= 5 then 'abandoned'
        else p_status
      end,
      attempts = attempts + case when p_status = 'failed' then 1 else 0 end,
      last_error = p_error,
      updated_at = now()
  where id = p_id;
end; $$;

create or replace function public.pump_call_room_jobs()
returns void
language plpgsql security definer set search_path = public as $$
begin
  -- A worker that died mid-batch leaves rows in sending.
  update public.call_room_jobs
  set status = case when attempts + 1 >= 5 then 'abandoned' else 'failed' end,
      attempts = attempts + 1,
      last_error = 'stuck_sending',
      updated_at = now()
  where status = 'sending' and updated_at < now() - interval '2 minutes';

  delete from public.call_room_jobs
  where status in ('done', 'abandoned') and updated_at < now() - interval '7 days';

  if exists (
    select 1 from public.call_room_jobs
    where status = 'queued' or (status = 'failed' and attempts < 5)
  ) then
    perform public.wake_call_room_worker();
  end if;
end; $$;

select cron.unschedule('call-room-sync')
where exists (select 1 from cron.job where jobname = 'call-room-sync');
select cron.schedule('call-room-sync', '* * * * *', $$select public.pump_call_room_jobs()$$);

-- -- 4) Seat release ------------------------------------------------------------

-- Releases a user's open seats in live calls (one cluster, or all of them) and
-- ends any call left empty. Takes the per-cluster call lock (0108).
create or replace function public.release_user_call_seats(p_user_id uuid, p_cluster_id uuid default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_cluster uuid;
begin
  for v_cluster in
    select distinct c.cluster_id
    from public.call_participants cp
    join public.calls c on c.id = cp.call_id
    where cp.user_id = p_user_id
      and cp.left_at is null
      and c.status in ('ringing', 'active')
      and (p_cluster_id is null or c.cluster_id = p_cluster_id)
    order by c.cluster_id
  loop
    perform pg_advisory_xact_lock(hashtextextended(v_cluster::text, 0));

    update public.call_participants cp
    set left_at = now()
    from public.calls c
    where cp.call_id = c.id
      and c.cluster_id = v_cluster
      and cp.user_id = p_user_id
      and cp.left_at is null
      and c.status in ('ringing', 'active');

    update public.calls c
    set status = 'ended', ended_at = coalesce(c.ended_at, now())
    where c.cluster_id = v_cluster
      and c.status in ('ringing', 'active')
      and not exists (
        select 1 from public.call_participants cp
        where cp.call_id = c.id and cp.left_at is null
      );
  end loop;
end; $$;

create or replace function public.release_member_calls()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.left_at is null and new.left_at is not null then
    perform public.release_user_call_seats(new.user_id, new.cluster_id);
  end if;
  return new;
end; $$;

create or replace function public.release_restricted_account_calls()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_account_active_internal(new.user_id) then
    perform public.release_user_call_seats(new.user_id, null);
  end if;
  return new;
end; $$;

create trigger account_restrictions_release_calls
  after insert or update of status, expires_at on public.account_restrictions
  for each row execute function public.release_restricted_account_calls();

-- The LiveKit session (participant sid) that holds a seat, when the app has
-- told us. join_call clears it, because a fresh join is followed by a new
-- session; retake_call_seat sets it once the app is connected.
alter table public.call_participants add column livekit_sid text;

create or replace function public.join_call(p_call_id uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_cluster uuid;
  v_status text;
  v_expires timestamptz;
  v_initiator uuid;
  v_open int;
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if not public.is_account_active(v_me) then raise exception 'account_inactive'; end if;

  select cluster_id into v_cluster from public.calls where id = p_call_id;
  if not found then raise exception 'call_not_found'; end if;
  if not public.is_active_member(v_cluster) then raise exception 'not_member'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_cluster::text, 0));

  select status, expires_at, initiated_by into v_status, v_expires, v_initiator
  from public.calls where id = p_call_id;
  if not found then raise exception 'call_not_found'; end if;
  if v_status = 'ended' or v_expires <= now() then raise exception 'call_ended'; end if;

  select count(*) into v_open
  from public.call_participants
  where call_id = p_call_id and left_at is null and user_id is distinct from v_me;
  if v_open >= 8 then raise exception 'call_full'; end if;

  insert into public.call_participants (call_id, user_id, cluster_id)
  values (p_call_id, v_me, v_cluster)
  on conflict (call_id, user_id)
  do update set left_at = null, joined_at = now(), livekit_sid = null;

  if v_status = 'ringing' and v_me is distinct from v_initiator then
    update public.calls set status = 'active' where id = p_call_id;
  end if;

  return p_call_id;
end; $$;

-- After LiveKit reconnects, the app takes its seat again (the old session's
-- participant_left may have released it) and binds it to its current
-- session, so only that session's departure releases it. Without a session
-- id the seat is taken again unbound.
create or replace function public.retake_call_seat(p_call_id uuid, p_livekit_sid text)
returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if length(p_livekit_sid) > 64 then raise exception 'invalid_session'; end if;
  perform public.join_call(p_call_id);
  update public.call_participants
  set livekit_sid = nullif(p_livekit_sid, '')
  where call_id = p_call_id and user_id = auth.uid();
  return p_call_id;
end; $$;

-- Called by the livekit-webhook Edge Function on participant_left. A seat
-- bound to a session is released only by that session (p_session_sid). An
-- unbound seat is released only if it was taken at or before
-- p_session_started_at (when the leaving session joined): a seat taken later
-- belongs to a newer session (a rejoin, or the same user on another device)
-- and stays. Null session details release unconditionally. Returns whether a
-- seat was released.
create or replace function public.release_call_seat(
  p_call_id uuid,
  p_user_id uuid,
  p_session_started_at timestamptz,
  p_session_sid text default null
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_cluster uuid;
  v_released int;
begin
  select cluster_id into v_cluster from public.calls where id = p_call_id;
  if not found then return false; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_cluster::text, 0));
  perform set_config('sensorium.call_release_source', 'livekit', true);

  update public.call_participants
  set left_at = now()
  where call_id = p_call_id
    and user_id = p_user_id
    and left_at is null
    and case
      when livekit_sid is not null and p_session_sid is not null then livekit_sid = p_session_sid
      else p_session_started_at is null or joined_at <= p_session_started_at
    end;
  get diagnostics v_released = row_count;

  if v_released > 0 and not exists (
    select 1 from public.call_participants
    where call_id = p_call_id and left_at is null
  ) then
    update public.calls
    set status = 'ended', ended_at = coalesce(ended_at, now())
    where id = p_call_id and status <> 'ended';
  end if;

  perform set_config('sensorium.call_release_source', '', true);
  return v_released > 0;
end; $$;

-- -- 5) end_call needs a seat ---------------------------------------------------

create or replace function public.end_call(p_call_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_cluster uuid;
begin
  if v_me is null then raise exception 'not_signed_in'; end if;
  if not public.is_account_active(v_me) then raise exception 'account_inactive'; end if;

  select cluster_id into v_cluster from public.calls where id = p_call_id;
  if not found then raise exception 'call_not_found'; end if;
  if not public.is_active_member(v_cluster) then raise exception 'not_member'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_cluster::text, 0));

  if not exists (
    select 1 from public.call_participants
    where call_id = p_call_id and user_id = v_me and left_at is null
  ) then
    raise exception 'not_participant';
  end if;

  update public.calls
  set status = 'ended', ended_at = coalesce(ended_at, now())
  where id = p_call_id and status <> 'ended';

  update public.call_participants
  set left_at = coalesce(left_at, now())
  where call_id = p_call_id and left_at is null;
end; $$;

-- -- 6) Grants ------------------------------------------------------------------

revoke execute on function
  public.wake_call_room_worker(),
  public.wake_call_room_worker_on_insert(),
  public.queue_call_room_close(),
  public.queue_call_participant_removal(),
  public.claim_call_room_jobs(int),
  public.mark_call_room_job(uuid, text, text),
  public.pump_call_room_jobs(),
  public.release_user_call_seats(uuid, uuid),
  public.release_member_calls(),
  public.release_restricted_account_calls(),
  public.release_call_seat(uuid, uuid, timestamptz, text)
  from public, anon, authenticated;

grant execute on function
  public.wake_call_room_worker(),
  public.claim_call_room_jobs(int),
  public.mark_call_room_job(uuid, text, text),
  public.pump_call_room_jobs(),
  public.release_call_seat(uuid, uuid, timestamptz, text)
  to service_role;

revoke all on function public.join_call(uuid) from public, anon;
grant execute on function public.join_call(uuid) to authenticated, service_role;
revoke all on function public.retake_call_seat(uuid, text) from public, anon;
grant execute on function public.retake_call_seat(uuid, text) to authenticated, service_role;

revoke all on function public.end_call(uuid) from public, anon;
grant execute on function public.end_call(uuid) to authenticated, service_role;
