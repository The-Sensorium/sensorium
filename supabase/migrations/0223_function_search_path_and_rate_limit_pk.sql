-- 0223_function_search_path_and_rate_limit_pk.sql
-- Findings from the Supabase database advisors (`supabase db advisors`).
--
-- 1. function_search_path_mutable: ten plain (not security definer) helpers
--    resolved names through the caller's search_path. Pin it so a caller
--    cannot shadow public objects through a schema earlier on its path.
-- 2. no_primary_key: rate_limit_events had no primary key.

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prokind = 'f'
      and p.proname in (
        'age_of',
        'fn_cooldown_interval',
        'fn_quorum',
        'is_allowed_gif_url',
        'is_mentioned',
        'is_mentioned_everyone',
        'local_age_compatible',
        'meetup_quorum',
        'notification_allowed',
        'push_muted'
      )
  loop
    execute format('alter function %s set search_path = public, pg_temp', r.fn);
  end loop;
end $$;

alter table public.rate_limit_events
  add column id bigint generated always as identity primary key;
