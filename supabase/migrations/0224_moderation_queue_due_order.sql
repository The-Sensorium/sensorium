-- Report queue: add a 'due' order that lists the soonest SLA deadline first.
-- Overdue and urgent cases lead, so staff work the queue by risk rather than
-- by arrival time. Rows with no deadline sort last. The keyset cursor gains
-- due_at; the asc/desc orders are unchanged.

create or replace function public.get_moderation_queue_v2(
  p_filters jsonb default '{}'::jsonb,
  p_limit integer default 25,
  p_cursor jsonb default null
)
returns table (
  id uuid,
  cluster_id uuid,
  cluster_name text,
  reporter_display_name text,
  target_user_id uuid,
  target_display_name text,
  reason public.report_reason,
  severity public.moderation_severity,
  priority_score integer,
  status public.report_status,
  assigned_to uuid,
  assigned_to_display_name text,
  created_at timestamptz,
  due_at timestamptz,
  last_activity_at timestamptz,
  target_kind text,
  snippet text,
  message_id uuid,
  post_id uuid,
  comment_id uuid,
  duplicate_open_reports integer,
  prior_target_reports integer
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_status public.report_status;
  v_assignee text;
  v_kind text;
  v_reason public.report_reason;
  v_severity public.moderation_severity;
  v_sla text;
  v_search text;
  v_from timestamptz;
  v_to timestamptz;
  v_order text := 'desc';
  v_cursor_at timestamptz;
  v_cursor_id uuid;
  v_cursor_due timestamptz;
  v_limit integer;
begin
  perform public.assert_can_moderate();

  v_status := nullif(p_filters ->> 'status', '')::public.report_status;
  v_assignee := coalesce(nullif(p_filters ->> 'assignee', ''), 'all');
  v_kind := nullif(p_filters ->> 'target_kind', '');
  v_reason := nullif(p_filters ->> 'reason', '')::public.report_reason;
  v_severity := nullif(p_filters ->> 'severity', '')::public.moderation_severity;
  v_sla := coalesce(nullif(p_filters ->> 'sla', ''), 'all_open');
  v_search := nullif(p_filters ->> 'search', '');
  v_from := nullif(p_filters ->> 'date_from', '')::timestamptz;
  v_to := nullif(p_filters ->> 'date_to', '')::timestamptz;
  if coalesce(p_filters ->> 'order', 'desc') in ('asc', 'desc', 'due') then
    v_order := p_filters ->> 'order';
  end if;
  v_cursor_at := nullif(p_cursor ->> 'created_at', '')::timestamptz;
  v_cursor_id := nullif(p_cursor ->> 'id', '')::uuid;
  v_cursor_due := coalesce(nullif(p_cursor ->> 'due_at', '')::timestamptz, 'infinity'::timestamptz);
  v_limit := greatest(1, least(coalesce(p_limit, 25), 100));

  return query
  select
    r.id,
    r.cluster_id,
    c.name,
    rp.display_name,
    r.target_user_id,
    t.display_name,
    r.reason,
    r.severity,
    r.priority_score,
    r.status,
    r.assigned_to,
    ap.display_name,
    r.created_at,
    r.due_at,
    r.last_activity_at,
    case
      when r.post_id is not null then 'post'
      when r.comment_id is not null then 'comment'
      when r.message_id is not null then 'message'
      else 'member'
    end,
    left(coalesce(r.details, ''), 140),
    r.message_id,
    r.post_id,
    r.comment_id,
    (select count(*)::int from public.reports d
      where d.id <> r.id and d.status in ('pending', 'reviewing')
        and ((d.target_user_id = r.target_user_id and r.target_user_id is not null)
          or (d.message_id = r.message_id and r.message_id is not null)
          or (d.post_id = r.post_id and r.post_id is not null)
          or (d.comment_id = r.comment_id and r.comment_id is not null))),
    (select count(*)::int from public.reports h
      where h.target_user_id = r.target_user_id and h.id <> r.id and r.target_user_id is not null)
  from public.reports r
  join public.clusters c on c.id = r.cluster_id
  left join public.profiles rp on rp.id = r.reporter_id
  left join public.profiles t on t.id = r.target_user_id
  left join public.profiles ap on ap.id = r.assigned_to
  where (v_status is null or r.status = v_status)
    and (v_reason is null or r.reason = v_reason)
    and (v_severity is null or r.severity = v_severity)
    and (
      case v_sla
        when 'breached' then (r.status in ('pending', 'reviewing') and r.due_at is not null and r.due_at < now())
        when 'open' then (r.status in ('pending', 'reviewing'))
        when 'closed' then (r.status in ('actioned', 'dismissed'))
        when 'all' then true
        else (r.status in ('pending', 'reviewing'))
      end
    )
    and (
      case v_assignee
        when 'all' then true
        when 'unassigned' then r.assigned_to is null and r.status in ('pending', 'reviewing')
        when 'mine' then r.assigned_to = v_me
        else r.assigned_to = nullif(v_assignee, '')::uuid
      end
    )
    and (v_kind is null or
      case
        when r.post_id is not null then 'post'
        when r.comment_id is not null then 'comment'
        when r.message_id is not null then 'message'
        else 'member'
      end = v_kind)
    and (v_from is null or r.created_at >= v_from)
    and (v_to is null or r.created_at <= v_to)
    and (v_search is null or (
      coalesce(t.display_name, '') ilike '%' || public.escape_like_pattern(v_search) || '%' escape '\'
      or coalesce(rp.display_name, '') ilike '%' || public.escape_like_pattern(v_search) || '%' escape '\'
      or coalesce(c.name, '') ilike '%' || public.escape_like_pattern(v_search) || '%' escape '\'
      or coalesce(r.details, '') ilike '%' || public.escape_like_pattern(v_search) || '%' escape '\'
    ))
    and (
      v_cursor_at is null
      or (v_order = 'asc' and (r.created_at, r.id) > (v_cursor_at, coalesce(v_cursor_id, r.id)))
      or (v_order = 'desc' and (r.created_at, r.id) < (v_cursor_at, coalesce(v_cursor_id, r.id)))
      or (v_order = 'due' and (coalesce(r.due_at, 'infinity'::timestamptz), r.id) > (v_cursor_due, coalesce(v_cursor_id, r.id)))
    )
  order by
    case when v_order = 'due' then coalesce(r.due_at, 'infinity'::timestamptz) end asc,
    case when v_order = 'due' then r.id end asc,
    case when v_order = 'desc' then r.created_at end desc,
    case when v_order = 'desc' then r.id end desc,
    case when v_order = 'asc' then r.created_at end asc,
    case when v_order = 'asc' then r.id end asc
  limit v_limit;
end; $$;

grant execute on function public.get_moderation_queue_v2(jsonb, integer, jsonb) to authenticated;
grant execute on function public.get_moderation_queue_v2(jsonb, integer, jsonb) to service_role;
