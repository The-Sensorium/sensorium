-- 0233_cron_history_retention.sql
-- pg_cron logs every job run in cron.job_run_details and never deletes them.
-- With several jobs running each minute the log reached 138 MB in production,
-- most of the database, and get_admin_ops_health hit the statement timeout
-- because it scanned the whole table once per job.
--
-- 1) Read the newest successful run through the runid primary key instead of
--    scanning. Pruning alone would not fix the scan: deleted rows leave the
--    table file at its old size.
-- 2) Keep 7 days of history and prune the rest in bounded batches from an
--    hourly pg_cron job. Each job's newest successful run is kept however old
--    it is, so staff can still see when a broken job last worked.

-- 1) Last successful run ------------------------------------------------------
-- runid is assigned in start order, so walking it backwards stops at the newest
-- successful run. A missing cron schema or job yields null, never a failure.
create or replace function public.last_cron_success_at(p_jobname text)
returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare
  v_jobid bigint;
  v_at timestamptz;
begin
  select jobid into v_jobid from cron.job where jobname = p_jobname;
  if v_jobid is null then return null; end if;

  select end_time into v_at
  from cron.job_run_details
  where jobid = v_jobid and status = 'succeeded'
  order by runid desc
  limit 1;
  return v_at;
exception when others then
  return null;
end; $$;

revoke execute on function public.last_cron_success_at(text)
  from public, anon, authenticated;
grant execute on function public.last_cron_success_at(text) to service_role;

-- Same results as 0126; only the three heartbeat reads change.
create or replace function public.get_admin_ops_health()
returns table (
  email_queued integer,
  email_stuck_sending integer,
  email_failed_24h integer,
  email_abandoned integer,
  push_queued integer,
  push_stuck_sending integer,
  push_failed_24h integer,
  push_abandoned integer,
  reports_breached_open integer,
  appeals_overdue_open integer,
  last_email_pump_at timestamptz,
  last_push_pump_at timestamptz,
  last_sla_watch_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_can_manage_roles();

  return query
  select
    (select count(*)::int from public.outbound_emails where status = 'queued'),
    (select count(*)::int from public.outbound_emails
      where status = 'sending' and updated_at < now() - interval '2 minutes'),
    (select count(*)::int from public.outbound_emails
      where status = 'failed' and created_at > now() - interval '24 hours'),
    (select count(*)::int from public.outbound_emails where status = 'abandoned'),
    (select count(*)::int from public.push_outbox where status = 'queued'),
    (select count(*)::int from public.push_outbox
      where status = 'sending' and updated_at < now() - interval '2 minutes'),
    (select count(*)::int from public.push_outbox
      where status = 'failed' and created_at > now() - interval '24 hours'),
    (select count(*)::int from public.push_outbox where status = 'abandoned'),
    (select count(*)::int from public.reports
      where status in ('pending', 'reviewing') and due_at is not null and due_at < now()),
    (select count(*)::int from public.appeals
      where status = 'submitted' and review_due_at is not null and review_due_at < now()),
    public.last_cron_success_at('email-pump'),
    public.last_cron_success_at('push-pump'),
    public.last_cron_success_at('moderation-sla-watch');
end; $$;

-- Same results as 0150; only the last-rollup read changes.
create or replace function public.get_metrics_overview()
returns table (
  total_clusters int,
  active_clusters int,
  daily_active_clusters int,
  messages_30d int,
  avg_clusters_per_user numeric,
  data_through_day date,
  last_rollup_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_can_manage_roles();

  return query
  select
    (select count(*)::int from public.clusters),
    (select count(*)::int from public.clusters where status = 'active'),
    (select count(*)::int from public.clusters c
      where c.status = 'active' and (
        exists (select 1 from public.messages m
          where m.cluster_id = c.id and m.created_at > now() - interval '24 hours')
        or exists (select 1 from public.calls ca
          where ca.cluster_id = c.id and ca.created_at > now() - interval '24 hours')
      )),
    (select count(*)::int from public.messages
      where created_at > now() - interval '30 days'),
    (select coalesce(
      (select count(*)::numeric from public.cluster_members cm
        join public.clusters c on c.id = cm.cluster_id
        where cm.left_at is null and c.status = 'active')
      / nullif((select count(distinct cm.user_id)::numeric from public.cluster_members cm
        join public.clusters c on c.id = cm.cluster_id
        where cm.left_at is null and c.status = 'active'), 0), 0)),
    (select max(s.day) from public.mode_daily_stats s),
    public.last_cron_success_at('rollup-daily-metrics');
end; $$;

-- 2) Retention ----------------------------------------------------------------
create or replace function public.prune_cron_history()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_last_expired bigint;
  v_keep bigint[];
  v_deleted int;
  v_rounds int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('cron-history-retention'));
  perform set_config('statement_timeout', '120s', true);

  -- start_time has no index and is null for runs that never started, so find
  -- the newest expired run once and delete up to it by primary key.
  select runid into v_last_expired
  from cron.job_run_details
  where start_time < now() - interval '7 days'
  order by runid desc
  limit 1;
  if v_last_expired is null then return; end if;

  select coalesce(array_agg(s.runid), '{}') into v_keep
  from cron.job j
  cross join lateral (
    select d.runid
    from cron.job_run_details d
    where d.jobid = j.jobid and d.status = 'succeeded'
    order by d.runid desc
    limit 1
  ) s;

  loop
    delete from cron.job_run_details
    where runid in (
      select runid
      from cron.job_run_details
      where runid <= v_last_expired
        and runid <> all (v_keep)
      order by runid
      limit 5000
    );
    get diagnostics v_deleted = row_count;
    exit when v_deleted < 5000;

    -- Cap one tick at 100k rows. The existing backlog drains over several
    -- ticks instead of holding one long transaction.
    v_rounds := v_rounds + 1;
    exit when v_rounds >= 20;
  end loop;
end; $$;

revoke execute on function public.prune_cron_history()
  from public, anon, authenticated;
grant execute on function public.prune_cron_history() to service_role;

select cron.unschedule('cron-history-retention')
where exists (select 1 from cron.job where jobname = 'cron-history-retention');
select cron.schedule('cron-history-retention', '51 * * * *',
  $$select public.prune_cron_history()$$);
