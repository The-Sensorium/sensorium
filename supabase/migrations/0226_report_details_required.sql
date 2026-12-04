-- 0226_report_details_required.sql
-- Reports must say what happened. The web and mobile forms already require
-- details; this enforces it for every writer. Like the rate limit (0126), it is
-- a BEFORE INSERT trigger, so report_member, report_post, and
-- report_post_comment are covered without touching their bodies. Anonymized
-- rows (null reporter) are never checked, matching the rate limit.

create or replace function public.check_report_details()
returns trigger
language plpgsql set search_path = '' as $$
begin
  if NEW.reporter_id is null then
    return NEW;
  end if;
  if NEW.details is null or btrim(NEW.details) = '' then
    raise exception 'details_required';
  end if;
  return NEW;
end; $$;

drop trigger if exists reports_details_required on public.reports;
create trigger reports_details_required
  before insert on public.reports
  for each row execute function public.check_report_details();
