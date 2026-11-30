-- 0215_block_visibility.sql
-- Hide blocked authors' content in both directions and keep the cached
-- counters in step. Members read these tables directly, so RLS is the boundary;
-- no client-side filtering is required for reads.

-- -- 1) Read policies ---------------------------------------------------------

drop policy "messages read unlocked cluster" on public.messages;
create policy "messages read unlocked cluster"
  on public.messages for select
  using (
    public.is_active_member(cluster_id)
    and public.cluster_unlocked(cluster_id)
    and deleted_at is null
    and moderation_status = 'approved'
    and not public.is_blocked(auth.uid(), author_id)
  );

drop policy "posts read unlocked cluster" on public.posts;
create policy "posts read unlocked cluster"
  on public.posts for select
  using (
    public.is_active_member(cluster_id)
    and public.cluster_unlocked(cluster_id)
    and deleted_at is null
    and moderation_status = 'approved'
    and not public.is_blocked(auth.uid(), author_id)
  );

drop policy "post comments read unlocked cluster" on public.post_comments;
create policy "post comments read unlocked cluster"
  on public.post_comments for select
  using (
    public.is_active_member(cluster_id)
    and public.cluster_unlocked(cluster_id)
    and deleted_at is null
    and moderation_status = 'approved'
    and not public.is_blocked(auth.uid(), author_id)
  );

drop policy "signals read own cluster" on public.signals;
create policy "signals read own cluster"
  on public.signals for select
  using (
    public.is_active_member(cluster_id)
    and not public.is_blocked(auth.uid(), author_id)
  );

drop policy "signal replies read own cluster" on public.signal_replies;
create policy "signal replies read own cluster"
  on public.signal_replies for select
  using (
    public.is_active_member(cluster_id)
    and not public.is_blocked(auth.uid(), author_id)
  );

drop policy "reactions read" on public.message_reactions;
create policy "reactions read"
  on public.message_reactions for select
  using (
    public.is_active_member(cluster_id)
    and not public.is_blocked(auth.uid(), user_id)
  );

drop policy "post likes read" on public.post_likes;
create policy "post likes read"
  on public.post_likes for select
  using (
    public.is_active_member(cluster_id)
    and not public.is_blocked(auth.uid(), user_id)
  );

drop policy "comment likes read" on public.comment_likes;
create policy "comment likes read"
  on public.comment_likes for select
  using (
    public.is_active_member(cluster_id)
    and not public.is_blocked(auth.uid(), user_id)
  );

-- -- 2) Counters --------------------------------------------------------------
-- Counts must exclude what RLS hides, or a badge points at content the member
-- cannot open.

create or replace function public.get_unread_chat_counts()
returns table (
  cluster_id uuid,
  unread_count bigint
)
language sql stable security definer set search_path = public as $$
  with my_clusters as (
    select cm.cluster_id, cm.last_read_message_at
    from public.cluster_members cm
    join public.clusters c on c.id = cm.cluster_id
    left join public.notification_prefs p
      on p.user_id = cm.user_id and p.cluster_id = cm.cluster_id
    where cm.user_id = auth.uid()
      and cm.left_at is null
      and c.introductions_completed_at is not null
      and (p is null or p.messages)
  )
  select mc.cluster_id, count(m.id) as unread_count
  from my_clusters mc
  join public.messages m on m.cluster_id = mc.cluster_id
  where m.deleted_at is null
    and m.moderation_status = 'approved'
    and m.author_id <> auth.uid()
    and not public.is_blocked(auth.uid(), m.author_id)
    and m.created_at > mc.last_read_message_at
  group by mc.cluster_id;
$$;

create or replace function public.get_post_counts(p_cluster_id uuid)
returns table (post_id uuid, likes_count integer, comments_count integer)
language plpgsql
stable
security definer
set search_path = public
as $function$
begin
  if not public.is_active_member(p_cluster_id) then
    return;
  end if;
  if not public.cluster_unlocked(p_cluster_id) then
    return;
  end if;
  return query
    select
      p.id as post_id,
      coalesce(l.cnt, 0)::int as likes_count,
      coalesce(c.cnt, 0)::int as comments_count
    from public.posts p
    left join (
      select pl.post_id, count(*) as cnt
      from public.post_likes pl
      where pl.cluster_id = p_cluster_id
      group by pl.post_id
    ) l on l.post_id = p.id
    left join (
      select pc.post_id, count(*) as cnt
      from public.post_comments pc
      where pc.cluster_id = p_cluster_id
        and pc.deleted_at is null
        and pc.moderation_status = 'approved'
        and not public.is_blocked(auth.uid(), pc.author_id)
      group by pc.post_id
    ) c on c.post_id = p.id
    where p.cluster_id = p_cluster_id
      and p.deleted_at is null
      and p.moderation_status = 'approved'
      and not public.is_blocked(auth.uid(), p.author_id);
end;
$function$;

revoke execute on function public.get_post_counts(uuid) from public, anon;
grant execute on function public.get_post_counts(uuid) to authenticated;

create or replace function public.get_post_counts_many(p_cluster_ids uuid[])
returns table (post_id uuid, likes_count integer, comments_count integer)
language plpgsql
stable
security definer
set search_path = public
as $function$
begin
  if p_cluster_ids is null or cardinality(p_cluster_ids) = 0 then
    return;
  end if;
  if cardinality(p_cluster_ids) > 50 then
    raise exception 'too_many_clusters';
  end if;
  return query
    select
      p.id as post_id,
      coalesce(l.cnt, 0)::int as likes_count,
      coalesce(c.cnt, 0)::int as comments_count
    from public.posts p
    left join (
      select pl.post_id, count(*) as cnt
      from public.post_likes pl
      where pl.cluster_id = any (p_cluster_ids)
      group by pl.post_id
    ) l on l.post_id = p.id
    left join (
      select pc.post_id, count(*) as cnt
      from public.post_comments pc
      where pc.cluster_id = any (p_cluster_ids)
        and pc.deleted_at is null
        and pc.moderation_status = 'approved'
        and not public.is_blocked(auth.uid(), pc.author_id)
      group by pc.post_id
    ) c on c.post_id = p.id
    where p.cluster_id = any (p_cluster_ids)
      and public.is_active_member(p.cluster_id)
      and public.cluster_unlocked(p.cluster_id)
      and p.deleted_at is null
      and p.moderation_status = 'approved'
      and not public.is_blocked(auth.uid(), p.author_id);
end;
$function$;

revoke execute on function public.get_post_counts_many(uuid[]) from public, anon;
grant execute on function public.get_post_counts_many(uuid[]) to authenticated;

create or replace function public.get_signal_reply_counts(p_cluster_id uuid)
returns table (signal_id uuid, reply_count integer)
language plpgsql
stable
security definer
set search_path = public
as $function$
begin
  if not public.is_active_member(p_cluster_id) then
    return;
  end if;
  return query
    select
      s.id as signal_id,
      coalesce(r.cnt, 0)::int as reply_count
    from public.signals s
    left join (
      select sr.signal_id, count(*) as cnt
      from public.signal_replies sr
      where sr.cluster_id = p_cluster_id
        and not public.is_blocked(auth.uid(), sr.author_id)
      group by sr.signal_id
    ) r on r.signal_id = s.id
    where s.cluster_id = p_cluster_id
      and not public.is_blocked(auth.uid(), s.author_id);
end;
$function$;

revoke execute on function public.get_signal_reply_counts(uuid) from public, anon;
grant execute on function public.get_signal_reply_counts(uuid) to authenticated;
