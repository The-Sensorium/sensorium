-- 0217_notification_retention.sql
-- The notification center is read history, not an audit log. Stored rows grew
-- without bound even though get_my_notifications only ever shows the newest
-- 100, so inactive accounts kept months of rows nobody could see.
--
-- Keep a 3-day window (read or unread) and prune the rest in bounded batches
-- from an hourly pg_cron job. Clear all still lets a member empty their own
-- list immediately; this only caps how long history survives by default.
--
-- Deleting notifications does not touch the source data behind them: chat,
-- posts, votes, reports, and appeals all live in their own tables. Push and
-- email rows are written at insert time, so removing an old notification has
-- no delivery effect.

create index if not exists notifications_created_at_idx
  on public.notifications (created_at);

create or replace function public.prune_stale_notifications()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_cutoff timestamptz := now() - interval '3 days';
  v_deleted int;
  v_rounds int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('notification-retention'));
  perform set_config('statement_timeout', '120s', true);

  loop
    delete from public.notifications
    where id in (
      select id
      from public.notifications
      where created_at < v_cutoff
      order by created_at
      limit 5000
    );
    get diagnostics v_deleted = row_count;
    exit when v_deleted < 5000;

    -- Cap one tick at 100k rows. A large backlog drains over several ticks
    -- instead of holding one long transaction.
    v_rounds := v_rounds + 1;
    exit when v_rounds >= 20;
  end loop;
end; $$;

revoke execute on function public.prune_stale_notifications()
  from public, anon, authenticated;
grant execute on function public.prune_stale_notifications() to service_role;

select cron.unschedule('notification-retention')
where exists (select 1 from cron.job where jobname = 'notification-retention');
select cron.schedule('notification-retention', '17 * * * *',
  $$select public.prune_stale_notifications()$$);
