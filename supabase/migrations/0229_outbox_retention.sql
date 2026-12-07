-- 0229_outbox_retention.sql
-- push_outbox and outbound_emails are delivery queues, not history. Rows stay
-- after they are sent, failed, or abandoned, and nothing deletes them, so both
-- tables grow with every push and email forever. Nothing reads finished rows
-- back except recent-window checks: push burst bundling looks back seconds and
-- the ops dashboard counts the last 24 hours.
--
-- Keep finished rows for 30 days, for debugging delivery, and prune the rest
-- in bounded batches from a daily pg_cron job. Queued and sending rows are
-- never touched, so nothing in flight is lost.

create index if not exists push_outbox_finished_created_idx
  on public.push_outbox (created_at)
  where status in ('sent', 'failed', 'abandoned');

create index if not exists outbound_emails_finished_created_idx
  on public.outbound_emails (created_at)
  where status in ('sent', 'failed', 'abandoned');

create or replace function public.prune_finished_outbox()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_cutoff timestamptz := now() - interval '30 days';
  v_deleted int;
  v_rounds int;
begin
  perform pg_advisory_xact_lock(hashtext('outbox-retention'));
  perform set_config('statement_timeout', '120s', true);

  -- Cap each table at 100k rows per run. A large backlog drains over several
  -- days instead of holding one long transaction.
  v_rounds := 0;
  loop
    delete from public.push_outbox
    where id in (
      select id
      from public.push_outbox
      where status in ('sent', 'failed', 'abandoned')
        and created_at < v_cutoff
      order by created_at
      limit 5000
    );
    get diagnostics v_deleted = row_count;
    exit when v_deleted < 5000;
    v_rounds := v_rounds + 1;
    exit when v_rounds >= 20;
  end loop;

  v_rounds := 0;
  loop
    delete from public.outbound_emails
    where id in (
      select id
      from public.outbound_emails
      where status in ('sent', 'failed', 'abandoned')
        and created_at < v_cutoff
      order by created_at
      limit 5000
    );
    get diagnostics v_deleted = row_count;
    exit when v_deleted < 5000;
    v_rounds := v_rounds + 1;
    exit when v_rounds >= 20;
  end loop;
end; $$;

revoke execute on function public.prune_finished_outbox()
  from public, anon, authenticated;
grant execute on function public.prune_finished_outbox() to service_role;

select cron.unschedule('outbox-retention')
where exists (select 1 from cron.job where jobname = 'outbox-retention');
select cron.schedule('outbox-retention', '43 3 * * *',
  $$select public.prune_finished_outbox()$$);
