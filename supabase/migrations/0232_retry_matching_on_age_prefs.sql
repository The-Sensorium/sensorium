-- 0232_retry_matching_on_age_prefs.sql
-- maybe_form_cluster() only ran from the queue_entries insert/delete trigger,
-- so widening an age range while queued could complete a compatible set of 8
-- without forming it until someone else joined or left. Both writers now retry
-- matching for the caller's queue when the saved range actually changes.
-- Retries share one budget, sized like join_queue, because each one takes the
-- queue's formation lock. Edits made while not queued stay unlimited.
-- Live bodies: set_local_age_prefs is 0190, set_open_mix_age_prefs is 0191.
-- create or replace keeps their existing grants.

create or replace function public.set_local_age_prefs(p_min smallint default null, p_max smallint default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_queue_key text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();
  if not (p_min is null and p_max is null)
     and not (p_min is not null and p_max is not null and p_min >= 18 and p_max <= 99 and p_min <= p_max)
  then
    raise exception 'invalid_age_range';
  end if;
  update public.profiles
  set local_pref_age_min = p_min,
      local_pref_age_max = p_max
  where id = auth.uid()
    and (local_pref_age_min, local_pref_age_max) is distinct from (p_min, p_max);
  if not found then return; end if;

  select q.queue_key into v_queue_key
  from public.queue_entries q
  where q.user_id = auth.uid() and q.mode = 'local';
  if found then
    perform public.check_rate_limit('age_prefs_retry', 20, interval '1 hour');
    perform public.maybe_form_cluster('local', v_queue_key);
  end if;
end; $$;

create or replace function public.set_open_mix_age_prefs(p_min smallint default null, p_max smallint default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_queue_key text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();
  if not (p_min is null and p_max is null)
     and not (p_min is not null and p_max is not null and p_min >= 18 and p_max <= 99 and p_min <= p_max)
  then
    raise exception 'invalid_age_range';
  end if;
  update public.profiles
  set open_mix_pref_age_min = p_min,
      open_mix_pref_age_max = p_max
  where id = auth.uid()
    and (open_mix_pref_age_min, open_mix_pref_age_max) is distinct from (p_min, p_max);
  if not found then return; end if;

  select q.queue_key into v_queue_key
  from public.queue_entries q
  where q.user_id = auth.uid() and q.mode = 'open_mix';
  if found then
    perform public.check_rate_limit('age_prefs_retry', 20, interval '1 hour');
    perform public.maybe_form_cluster('open_mix', v_queue_key);
  end if;
end; $$;
