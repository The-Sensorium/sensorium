-- 0230_read_receipt_retention.sql
-- message_reads holds one row per (message, reader), up to seven per message in
-- an eight-member cluster, and nothing deletes them except a message or account
-- delete. The table grows with every message read for as long as the app runs.
-- Its only reader is get_message_reads, the "Seen by" list for one message;
-- unread counts and badges use the cluster_members.last_read_message_at
-- watermark instead.
--
-- Keep receipts for 90 days and prune older ones in bounded batches from an
-- hourly pg_cron job. A receipt is never older than its message, so every
-- pruned row belongs to a message at least 90 days old. Pruned receipts are
-- not re-created: mark_cluster_read and mark_all_read only insert receipts for
-- messages past the reader's watermark.

create index if not exists message_reads_read_at_idx
  on public.message_reads (read_at);

create or replace function public.prune_old_message_reads()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_cutoff timestamptz := now() - interval '90 days';
  v_deleted int;
  v_rounds int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('message-reads-retention'));
  perform set_config('statement_timeout', '120s', true);

  loop
    delete from public.message_reads
    where (message_id, user_id) in (
      select message_id, user_id
      from public.message_reads
      where read_at < v_cutoff
      order by read_at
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

revoke execute on function public.prune_old_message_reads()
  from public, anon, authenticated;
grant execute on function public.prune_old_message_reads() to service_role;

select cron.unschedule('message-reads-retention')
where exists (select 1 from cron.job where jobname = 'message-reads-retention');
select cron.schedule('message-reads-retention', '29 * * * *',
  $$select public.prune_old_message_reads()$$);
