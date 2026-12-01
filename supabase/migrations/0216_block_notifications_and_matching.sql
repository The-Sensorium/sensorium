-- 0216_block_notifications_and_matching.sql
-- Second half of blocking: notification suppression and matching exclusion.
--
-- Every function below is the live body copied verbatim from its latest
-- migration, with one added condition. Notification guards now also drop
-- blocked pairs (0163 already had the mute equivalent), and matching refuses
-- to place a blocked pair in the same cluster.
--
-- Governance and staff notification types are untouched: vote started/result,
-- replacement, cluster formed, queue updates and moderation notices still
-- arrive, exactly as with mute.

create or replace function public.send_message(
  p_cluster_id uuid,
  p_content text default null,
  p_image_url text default null,
  p_reply_to_id uuid default null,
  p_audio_url text default null,
  p_audio_duration_sec integer default null,
  p_audio_waveform jsonb default null,
  p_audio_mime text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_msg_id uuid;
  v_mentions uuid[];
  v_broadcast boolean := false;
  v_author_name text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  if not (public.is_active_member(p_cluster_id) and public.cluster_unlocked(p_cluster_id)) then
    raise exception 'chat_locked';
  end if;
  if p_content is null and p_image_url is null and p_audio_url is null then
    raise exception 'empty_message';
  end if;
  if p_image_url is not null and p_audio_url is not null then
    raise exception 'single_media_only';
  end if;
  if p_audio_url is not null then
    if p_audio_duration_sec is null or p_audio_duration_sec < 1 or p_audio_duration_sec > 120 then
      raise exception 'audio_duration_out_of_range';
    end if;
    if p_audio_mime is null or p_audio_mime not in
      ('audio/mp4', 'audio/m4a', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/mpeg') then
      raise exception 'audio_mime_unsupported';
    end if;
    if p_audio_waveform is not null
      and (jsonb_typeof(p_audio_waveform) <> 'array' or jsonb_array_length(p_audio_waveform) > 64) then
      raise exception 'audio_waveform_invalid';
    end if;
    if p_content is not null then
      raise exception 'audio_caption_not_supported';
    end if;
    if p_audio_url not like (p_cluster_id::text || '/%') then
      raise exception 'audio_path_invalid';
    end if;
  end if;

  if p_reply_to_id is not null and not exists (
    select 1 from public.messages
    where id = p_reply_to_id
      and cluster_id = p_cluster_id
      and deleted_at is null
  ) then
    raise exception 'invalid_reply_target';
  end if;

  perform public.check_rate_limit('send_message', 120, interval '1 hour');

  insert into public.messages
    (cluster_id, author_id, content, image_url, reply_to_id, audio_url, audio_duration_sec, audio_waveform, audio_mime)
  values
    (p_cluster_id, auth.uid(), p_content, p_image_url, p_reply_to_id,
     p_audio_url, p_audio_duration_sec, p_audio_waveform, p_audio_mime)
  returning id into v_msg_id;

  if p_content is not null then
    v_broadcast := public.is_mentioned_everyone(p_content);

    if v_broadcast then
      select array_agg(distinct cm.user_id) into v_mentions
      from public.cluster_members cm
      where cm.cluster_id = p_cluster_id
        and cm.left_at is null
        and cm.user_id <> auth.uid();
    else
      select array_agg(distinct m.id) into v_mentions
      from public.cluster_members cm
      join public.profiles m on m.id = cm.user_id
      where cm.cluster_id = p_cluster_id
        and cm.left_at is null
        and m.id <> auth.uid()
        and public.is_mentioned(p_content, m.display_name);
    end if;

    if v_mentions is not null then
      select display_name into v_author_name
      from public.profiles
      where id = auth.uid();

      insert into public.notifications (user_id, type, cluster_id, title, body, payload)
      select u, 'mention', p_cluster_id,
             v_author_name || case when v_broadcast then ' mentioned everyone' else ' mentioned you' end,
             null,
             jsonb_build_object('message_id', v_msg_id)
      from unnest(v_mentions) as u
      where not exists (
        select 1 from public.user_mutes m
        where m.user_id = u and m.muted_user_id = auth.uid()
      )
      and not public.is_blocked(u, auth.uid());
    end if;
  end if;

  return v_msg_id;
end; $$;

create or replace function public.fan_out_push_for_message()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_sender text;
  v_cluster text;
  v_line text;
  v_title text;
  v_body text;
  v_data jsonb;
  v_queued integer := 0;
  v_merged integer := 0;
  v_bundling boolean := false;
  c_coalesce_seconds integer := 120;
begin
  if not public.cluster_unlocked(NEW.cluster_id) then
    return NEW;
  end if;

  -- Serialize concurrent fan-outs for one cluster: two messages landing at
  -- once must not both miss the queued row and insert duplicate loud rows.
  -- Transaction-scoped, released at commit, so stalls are impossible.
  perform pg_advisory_xact_lock(hashtext('push-burst-' || NEW.cluster_id::text));

  select coalesce(
    (select bundling_enabled from public.push_settings where id = true),
    false
  ) into v_bundling;

  select coalesce(display_name, 'Someone') into v_sender
  from public.profiles
  where id = NEW.author_id;
  select name into v_cluster
  from public.clusters
  where id = NEW.cluster_id;
  if v_cluster is null or v_cluster = '' then
    v_cluster := 'Sensorium';
  end if;

  v_body := case
    when NEW.audio_url is not null then
      'Voice note (' || (NEW.audio_duration_sec / 60)::text || ':'
        || lpad((NEW.audio_duration_sec % 60)::text, 2, '0') || ')'
    when NEW.content is null then '[Photo]'
    when NEW.content like 'gif:%' then '[GIF]'
    else left(NEW.content, 140)
  end;
  v_line := v_sender || ': ' || v_body;
  v_title := v_cluster;
  v_body := v_line;

  v_data := jsonb_strip_nulls(jsonb_build_object(
    'v', 1,
    'kind', 'message',
    'clusterId', NEW.cluster_id,
    'messageId', NEW.id,
    'count', 1,
    'lines', jsonb_build_array(v_line)
  ));

  -- 1) Merge into the recipient's still-queued burst row for this cluster.
  -- Rolling the preview forward in place means the worker sends one push
  -- per burst, not one per message. All of the user's queued device rows
  -- roll together so multi-token users stay consistent.
  with recipients as (
    select cm.user_id
    from public.cluster_members cm
    join public.profiles pr on pr.id = cm.user_id
    left join public.notification_prefs p
      on p.user_id = cm.user_id and p.cluster_id = NEW.cluster_id
    where cm.cluster_id = NEW.cluster_id
      and cm.left_at is null
      and cm.user_id <> NEW.author_id
      and not (
        NEW.content is not null
        and (
          public.is_mentioned_everyone(NEW.content)
          or public.is_mentioned(NEW.content, coalesce(pr.display_name, ''))
        )
      )
      and not exists (
        select 1 from public.user_mutes m
        where m.user_id = cm.user_id and m.muted_user_id = NEW.author_id
      )
      and not public.is_blocked(cm.user_id, NEW.author_id)
      and public.notification_allowed(p, 'message'::public.notification_type, NEW.cluster_id)
      and not public.push_muted(p)
      and public.is_account_active_internal(cm.user_id)
      and exists (
        select 1 from public.push_tokens pt where pt.user_id = cm.user_id
      )
  ),
  merged as (
    select o.id,
      public.push_burst_lines(o.data -> 'lines', v_line) as nl,
      coalesce(nullif(o.data ->> 'count', '')::integer, 1) + 1 as nc
    from public.push_outbox o
    join recipients r on o.user_id = r.user_id
    where o.type = 'message'::public.notification_type
      and o.status = 'queued'
      and o.data ->> 'clusterId' = NEW.cluster_id::text
  ),
  composed as (
    select m.id, m.nl, m.nc,
      case
        when m.nc > 1 then v_cluster || ' · ' || m.nc || ' new messages'
        else v_cluster
      end as nt,
      public.push_burst_body(m.nl) as nb
    from merged m
  )
  update public.push_outbox o
  set title = c.nt,
      body = c.nb,
      data = o.data || jsonb_build_object(
        'count', c.nc,
        'lines', c.nl,
        'latestMessageId', NEW.id,
        'messageId', NEW.id
      ),
      updated_at = now()
  from composed c
  where o.id = c.id;

  get diagnostics v_merged = row_count;

  -- Collapse duplicate queued rows for one device to a single row. The lock
  -- above stops new duplicates, but rows queued before this migration (or
  -- from a past race) would otherwise each send and buzz. All copies were
  -- just refreshed to the same lines, so any one of them will do; keep
  -- the oldest per device. One row per token is correct for multi-token
  -- users, so the token is part of the dedupe key.
  delete from public.push_outbox a
  using public.push_outbox b
  where a.user_id = b.user_id
    and a.expo_push_token is not distinct from b.expo_push_token
    and a.type = 'message'::public.notification_type
    and b.type = 'message'::public.notification_type
    and a.status = 'queued'
    and b.status = 'queued'
    and a.data ->> 'clusterId' = NEW.cluster_id::text
    and b.data ->> 'clusterId' = NEW.cluster_id::text
    and (a.created_at, a.id) > (b.created_at, b.id);

  -- 2) Tokens without a pending burst row get a fresh row each. The old
  -- user-level guard let one straggler row suppress inserts for every
  -- other token, freezing their rows without the new line. A quiet
  -- follow-up (previous push inside the window and unread) continues the
  -- current burst, inheriting the longest recent lines; a loud row after
  -- read or window expiry starts a new burst with exactly its own line
  -- and can never resurrect older messages.
  insert into public.push_outbox (user_id, type, title, body, data, channel, expo_push_token)
  select cm.user_id, 'message'::public.notification_type,
    case
      when prev.pd is not null and v_bundling
        then v_cluster || ' · ' || (prev.pc + 1) || ' new messages'
      else v_cluster
    end,
    case
      when prev.pd is not null and v_bundling
        then public.push_burst_body(public.push_burst_lines(prev.pl, v_line))
      else v_line
    end,
    jsonb_strip_nulls(jsonb_build_object(
      'v', 1,
      'kind', 'message',
      'clusterId', NEW.cluster_id,
      'messageId', NEW.id,
      'count', case when prev.pd is not null and v_bundling then prev.pc + 1 else 1 end,
      'lines', case when prev.pd is not null and v_bundling
        then public.push_burst_lines(prev.pl, v_line)
        else jsonb_build_array(v_line) end
    )),
    case
      when prev.pd is not null and v_bundling then 'messages-quiet'
      else 'messages'
    end,
    pt.expo_push_token
  from public.cluster_members cm
  join public.profiles pr on pr.id = cm.user_id
  join public.push_tokens pt on pt.user_id = cm.user_id
  left join public.notification_prefs p
    on p.user_id = cm.user_id and p.cluster_id = NEW.cluster_id
  left join lateral (
    select o2.data as pd,
      o2.data -> 'lines' as pl,
      coalesce(nullif(o2.data ->> 'count', '')::integer, 1) as pc
    from public.push_outbox o2
    where o2.user_id = cm.user_id
      and o2.type = 'message'::public.notification_type
      and o2.data ->> 'clusterId' = NEW.cluster_id::text
      and (
        (o2.status = 'sent' and o2.sent_at > now() - make_interval(secs => c_coalesce_seconds)
          and o2.sent_at > cm.last_read_message_at)
        or (o2.status = 'sending' and o2.updated_at > now() - make_interval(secs => c_coalesce_seconds)
          and o2.updated_at > cm.last_read_message_at)
      )
    order by coalesce(nullif(o2.data ->> 'count', '')::integer, 1) desc, o2.updated_at desc
    limit 1
  ) prev on true
  where cm.cluster_id = NEW.cluster_id
    and cm.left_at is null
    and cm.user_id <> NEW.author_id
    and not (
      NEW.content is not null
      and (
        public.is_mentioned_everyone(NEW.content)
        or public.is_mentioned(NEW.content, coalesce(pr.display_name, ''))
      )
    )
    and not exists (
      select 1 from public.user_mutes m
      where m.user_id = cm.user_id and m.muted_user_id = NEW.author_id
    )
    and not public.is_blocked(cm.user_id, NEW.author_id)
    and public.notification_allowed(p, 'message'::public.notification_type, NEW.cluster_id)
    and not public.push_muted(p)
    and public.is_account_active_internal(cm.user_id)
    and not exists (
      select 1 from public.push_outbox o3
      where o3.user_id = cm.user_id
        and o3.expo_push_token is not distinct from pt.expo_push_token
        and o3.type = 'message'::public.notification_type
        and o3.status = 'queued'
        and o3.data ->> 'clusterId' = NEW.cluster_id::text
    );

  get diagnostics v_queued = row_count;
  if (v_queued + v_merged) > 0 and pg_try_advisory_xact_lock(hashtext('push-wake')) then
    perform public.wake_push_worker();
  end if;

  return NEW;
end; $$;

create or replace function public.fn_notify_reaction() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_author uuid; v_cluster uuid;
begin
  select m.author_id, m.cluster_id into v_author, v_cluster
  from public.messages m
  where m.id = new.message_id;

  if v_author is null or v_author = new.user_id then return new; end if;

  if exists (
    select 1 from public.user_mutes
    where user_id = v_author and muted_user_id = NEW.user_id
  ) or public.is_blocked(v_author, NEW.user_id) then return NEW; end if;

  insert into public.notifications (user_id, type, cluster_id, title, body, payload)
  values (
    v_author,
    'reaction',
    v_cluster,
    (select display_name from public.profiles where id = new.user_id) || ' reacted to your message',
    new.emoji,
    jsonb_build_object('message_id', new.message_id, 'emoji', new.emoji)
  );

  return new;
end; $$;

create or replace function public.create_post_comment(
  p_post_id uuid,
  p_content text default null,
  p_image_url text default null,
  p_gif_url text default null,
  p_parent_comment_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_cluster uuid;
  v_author uuid;
  v_parent_author uuid;
  v_actor uuid := auth.uid();
  v_body text;
  v_id uuid;
  v_mentions uuid[];
  v_broadcast boolean := false;
  v_author_name text;
begin
  if v_actor is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  select cluster_id, author_id into v_cluster, v_author
  from public.posts where id = p_post_id and deleted_at is null;
  if v_cluster is null then raise exception 'post_not_found'; end if;
  if not (public.is_active_member(v_cluster) and public.cluster_unlocked(v_cluster)) then
    raise exception 'posts_locked';
  end if;
  if p_content is null and p_image_url is null and p_gif_url is null then
    raise exception 'empty_comment';
  end if;
  if p_content is not null and (char_length(p_content) < 1 or char_length(p_content) > 1000) then
    raise exception 'content_out_of_range';
  end if;
  if p_image_url is not null and p_gif_url is not null then
    raise exception 'single_media_only';
  end if;
  if p_parent_comment_id is not null and not exists (
    select 1 from public.post_comments
    where id = p_parent_comment_id
      and post_id = p_post_id
      and deleted_at is null
  ) then
    raise exception 'invalid_reply_target';
  end if;

  insert into public.post_comments (post_id, author_id, content, image_url, gif_url, parent_comment_id, cluster_id)
  values (p_post_id, v_actor, p_content, p_image_url, p_gif_url, p_parent_comment_id, v_cluster)
  returning id into v_id;

  insert into public.comment_likes (comment_id, user_id, cluster_id)
  values (v_id, v_actor, v_cluster)
  on conflict do nothing;

  v_body := case
    when p_content is not null and char_length(p_content) > 0 then left(p_content, 100)
    when p_gif_url is not null then '[GIF]'
    when p_image_url is not null then '[Photo]'
    else null
  end;

  -- Mention fan-out (mirrors reply_signal / send_message). Broadcasts reach
  -- every other active member; otherwise match display names by word boundary.
  if p_content is not null then
    v_broadcast := public.is_mentioned_everyone(p_content);

    if v_broadcast then
      select array_agg(distinct cm.user_id) into v_mentions
      from public.cluster_members cm
      where cm.cluster_id = v_cluster
        and cm.left_at is null
        and cm.user_id <> v_actor;
    else
      select array_agg(distinct m.id) into v_mentions
      from public.cluster_members cm
      join public.profiles m on m.id = cm.user_id
      where cm.cluster_id = v_cluster
        and cm.left_at is null
        and m.id <> v_actor
        and public.is_mentioned(p_content, m.display_name);
    end if;

    if v_mentions is not null then
      select display_name into v_author_name
      from public.profiles
      where id = v_actor;

      insert into public.notifications (user_id, type, cluster_id, title, body, payload)
      select u, 'mention', v_cluster,
             v_author_name || case when v_broadcast then ' mentioned everyone' else ' mentioned you' end,
             null,
             jsonb_build_object('post_id', p_post_id, 'comment_id', v_id)
      from unnest(v_mentions) as u
      where not exists (
        select 1 from public.user_mutes m
        where m.user_id = u and m.muted_user_id = v_actor
      )
      and not public.is_blocked(u, v_actor);
    end if;
  end if;

  if v_author is not null and v_author <> v_actor
    and (v_mentions is null or not (v_author = any(v_mentions)))
    and not exists (
      select 1 from public.user_mutes m
      where m.user_id = v_author and m.muted_user_id = v_actor
    )
    and not public.is_blocked(v_author, v_actor) then
    insert into public.notifications (user_id, type, cluster_id, title, body, payload)
    values (v_author, 'post_comment', v_cluster,
            (select display_name from public.profiles where id = v_actor) || ' replied to your post',
            v_body, jsonb_build_object('post_id', p_post_id, 'comment_id', v_id));
  end if;

  if p_parent_comment_id is not null then
    select author_id into v_parent_author
    from public.post_comments where id = p_parent_comment_id;
    if v_parent_author is not null and v_parent_author <> v_actor and v_parent_author is distinct from v_author
      and (v_mentions is null or not (v_parent_author = any(v_mentions)))
      and not exists (
        select 1 from public.user_mutes m
        where m.user_id = v_parent_author and m.muted_user_id = v_actor
      )
      and not public.is_blocked(v_parent_author, v_actor) then
      insert into public.notifications (user_id, type, cluster_id, title, body, payload)
      values (v_parent_author, 'post_comment', v_cluster,
              (select display_name from public.profiles where id = v_actor) || ' replied to your comment',
              v_body, jsonb_build_object('post_id', p_post_id, 'comment_id', v_id));
    end if;
  end if;

  return v_id;
end; $$;

create or replace function public.toggle_post_like(p_post_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_cluster uuid;
  v_author uuid;
  v_member uuid;
  v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  select cluster_id, author_id into v_cluster, v_author
  from public.posts where id = p_post_id;
  if v_cluster is null then raise exception 'post_not_found'; end if;
  if not (public.is_active_member(v_cluster) and public.cluster_unlocked(v_cluster)) then
    raise exception 'posts_locked';
  end if;

  perform public.check_rate_limit('toggle', 120, interval '1 hour');

  select user_id into v_member from public.post_likes
  where post_id = p_post_id and user_id = v_actor;
  if v_member is null then
    insert into public.post_likes (post_id, user_id, cluster_id)
    values (p_post_id, v_actor, v_cluster);

    if v_author is not null and v_author <> v_actor
      and not exists (
        select 1 from public.user_mutes m
        where m.user_id = v_author and m.muted_user_id = v_actor
      )
      and not public.is_blocked(v_author, v_actor) then
      insert into public.notifications (user_id, type, cluster_id, title, body, payload)
      values (v_author, 'post_like', v_cluster,
              (select display_name from public.profiles where id = v_actor) || ' liked your post',
              null, jsonb_build_object('post_id', p_post_id));
    end if;
  else
    delete from public.post_likes where post_id = p_post_id and user_id = v_actor;
  end if;
end; $$;

create or replace function public.reply_signal(p_signal_id uuid, p_content text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_cluster uuid;
  v_author uuid;
  v_actor uuid := auth.uid();
  v_mentions uuid[];
  v_broadcast boolean := false;
  v_author_name text;
begin
  if v_actor is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  select cluster_id, author_id into v_cluster, v_author
  from public.signals where id = p_signal_id;
  if v_cluster is null then raise exception 'signal_not_found'; end if;

  if not exists (
    select 1 from public.cluster_members
    where cluster_id = v_cluster and user_id = v_actor and left_at is null
  ) then raise exception 'not_a_member'; end if;

  insert into public.signal_replies (signal_id, author_id, content, cluster_id)
  values (p_signal_id, v_actor, p_content, v_cluster);

  if p_content is not null then
    v_broadcast := public.is_mentioned_everyone(p_content);

    if v_broadcast then
      select array_agg(distinct cm.user_id) into v_mentions
      from public.cluster_members cm
      where cm.cluster_id = v_cluster
        and cm.left_at is null
        and cm.user_id <> v_actor;
    else
      select array_agg(distinct m.id) into v_mentions
      from public.cluster_members cm
      join public.profiles m on m.id = cm.user_id
      where cm.cluster_id = v_cluster
        and cm.left_at is null
        and m.id <> v_actor
        and public.is_mentioned(p_content, m.display_name);
    end if;

    if v_mentions is not null then
      select display_name into v_author_name
      from public.profiles
      where id = v_actor;

      insert into public.notifications (user_id, type, cluster_id, title, body, payload)
      select u, 'mention', v_cluster,
             v_author_name || case when v_broadcast then ' mentioned everyone' else ' mentioned you' end,
             null,
             jsonb_build_object('signal_id', p_signal_id)
      from unnest(v_mentions) as u
      where not exists (
        select 1 from public.user_mutes m
        where m.user_id = u and m.muted_user_id = v_actor
      )
      and not public.is_blocked(u, v_actor);
    end if;
  end if;

  if v_author is not null and v_author <> v_actor
     and (v_mentions is null or not (v_author = any(v_mentions)))
     and not public.is_blocked(v_author, v_actor) then
    insert into public.notifications (user_id, type, cluster_id, title, body, payload)
    values (v_author, 'signal_reply', v_cluster,
            (select display_name from public.profiles where id = v_actor) || ' replied to your Signal',
            left(p_content, 140),
            jsonb_build_object('signal_id', p_signal_id));
  end if;
end; $$;

create or replace function public.raise_signal(p_cluster_id uuid, p_prompt text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();

  if not exists (
    select 1 from public.cluster_members
    where cluster_id = p_cluster_id and user_id = auth.uid() and left_at is null
  ) then raise exception 'not_a_member'; end if;

  insert into public.signals (cluster_id, author_id, prompt)
  values (p_cluster_id, auth.uid(), p_prompt) returning id into v_id;

  insert into public.notifications (user_id, type, cluster_id, title, body, payload)
  select user_id, 'signal_new', p_cluster_id,
         'A member raised a Signal',
         (select display_name from public.profiles where id = auth.uid()) || ' needs help',
         jsonb_build_object('signal_id', v_id)
  from public.cluster_members
  where cluster_id = p_cluster_id and left_at is null and user_id <> auth.uid()
    and not public.is_blocked(auth.uid(), user_id);

  return v_id;
end; $$;

create or replace function public.create_created_cluster(p_name text, p_invitee_ids uuid[])
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_invitees uuid[] := coalesce(p_invitee_ids, '{}');
  v_id uuid;
  v_cluster_id uuid;
  v_creator_name text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();
  perform public.check_rate_limit('create_cluster', 5, interval '1 day');

  if char_length(v_name) < 1 or char_length(v_name) > 50 then
    raise exception 'invalid_name';
  end if;

  -- Dedup, drop nulls and self.
  select coalesce(array_agg(distinct u), '{}') into v_invitees
  from unnest(v_invitees) as u
  where u is not null and u <> auth.uid();

  if coalesce(array_length(v_invitees, 1), 0) < 2
     or coalesce(array_length(v_invitees, 1), 0) > 7 then
    raise exception 'invalid_invite_count';
  end if;

  perform pg_advisory_xact_lock(hashtext('create-cluster:' || auth.uid()::text));

  -- Every invitee must share cluster history with the creator and hold an
  -- active, onboarded account.
  for v_id in select unnest(v_invitees) loop
    if not exists (
      select 1 from public.profiles p
      where p.id = v_id and p.onboarding_completed_at is not null
    ) then raise exception 'not_eligible:%', v_id; end if;

    if not public.is_account_active_internal(v_id) then raise exception 'not_eligible:%', v_id; end if;

    if not exists (
      select 1 from public.cluster_members mine
      join public.cluster_members theirs on theirs.cluster_id = mine.cluster_id
      where mine.user_id = auth.uid() and theirs.user_id = v_id
    ) then raise exception 'not_eligible:%', v_id; end if;
  end loop;

  insert into public.clusters
    (name, matching_mode, mode_label, queue_key, status,
     introductions_completed_at, origin, created_by)
  values
    (v_name, 'open_mix', 'Created', 'custom:' || gen_random_uuid(),
     'active', now(), 'created', auth.uid())
  returning id into v_cluster_id;

  insert into public.cluster_members (cluster_id, user_id)
  values (v_cluster_id, auth.uid());

  select display_name into v_creator_name from public.profiles where id = auth.uid();

  insert into public.invitations (cluster_id, user_id, inviter_id)
  select v_cluster_id, unnest(v_invitees), auth.uid();

  -- Muted inviters stay silent: the rows exist (creator sees Pending, mute
  -- stays private) but no notification - and therefore no push - is written.
  insert into public.notifications (user_id, type, cluster_id, title, body)
  select uid, 'invitation_received', v_cluster_id,
         'You have been invited to join a cluster',
         coalesce(v_creator_name, 'Someone') || ' invited you to join ' || v_name || '.'
  from unnest(v_invitees) as uid
  where not exists (
    select 1 from public.user_mutes m
    where m.user_id = uid and m.muted_user_id = auth.uid()
  )
  and not public.is_blocked(uid, auth.uid());

  return v_cluster_id;
end; $$;

create or replace function public.invite_to_created_cluster(p_cluster_id uuid, p_invitee_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare v_cluster record; v_total int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.assert_account_can_write();
  perform public.check_rate_limit('create_cluster_invite', 20, interval '1 hour');

  select * into v_cluster from public.clusters where id = p_cluster_id;
  if v_cluster is null or v_cluster.origin <> 'created' then
    raise exception 'not_created_cluster';
  end if;
  if v_cluster.created_by <> auth.uid() then raise exception 'not_creator'; end if;
  if p_invitee_id is null or p_invitee_id = auth.uid() then raise exception 'invalid_invitee'; end if;

  perform pg_advisory_xact_lock(hashtext('created-invite:' || p_cluster_id::text));

  select count(*) into v_total
  from (
    select user_id from public.cluster_members
    where cluster_id = p_cluster_id and left_at is null
    union
    select user_id from public.invitations
    where cluster_id = p_cluster_id and status = 'pending'
  ) t;
  if v_total >= 8 then raise exception 'cluster_full'; end if;

  if exists (
    select 1 from public.cluster_members
    where cluster_id = p_cluster_id and user_id = p_invitee_id and left_at is null
  ) then raise exception 'already_member'; end if;

  if exists (
    select 1 from public.invitations
    where cluster_id = p_cluster_id and user_id = p_invitee_id and status = 'pending'
  ) then raise exception 'already_invited'; end if;

  -- An explicit decline is final for this cluster.
  if exists (
    select 1 from public.invitations
    where cluster_id = p_cluster_id and user_id = p_invitee_id and status = 'declined'
  ) then raise exception 'previously_declined'; end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_invitee_id and p.onboarding_completed_at is not null
  ) then raise exception 'not_eligible'; end if;

  if not public.is_account_active_internal(p_invitee_id) then raise exception 'not_eligible'; end if;

  if not exists (
    select 1 from public.cluster_members mine
    join public.cluster_members theirs on theirs.cluster_id = mine.cluster_id
    where mine.user_id = auth.uid() and theirs.user_id = p_invitee_id
  ) then raise exception 'not_eligible'; end if;

  insert into public.invitations (cluster_id, user_id, inviter_id)
  values (p_cluster_id, p_invitee_id, auth.uid());

  -- Muted inviters stay silent (see create_created_cluster above).
  if not exists (
    select 1 from public.user_mutes m
    where m.user_id = p_invitee_id and m.muted_user_id = auth.uid()
  ) and not public.is_blocked(p_invitee_id, auth.uid()) then
    insert into public.notifications (user_id, type, cluster_id, title, body)
    values (p_invitee_id, 'invitation_received', p_cluster_id,
            'You have been invited to join a cluster',
            (select coalesce(display_name, 'Someone') from public.profiles where id = auth.uid())
            || ' invited you to join ' || v_cluster.name || '.');
  end if;
end; $$;

create or replace function public.maybe_form_cluster(p_mode matching_mode, p_queue_key text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_users uuid[];
  v_candidate uuid;
  v_cluster_id uuid;
  v_label text;
  v_count int;
  v_ids uuid[];
  v_ages smallint[];
  v_mins smallint[];
  v_maxs smallint[];
  v_set int[];
  m int;
  v_ok boolean;
begin
  perform pg_advisory_xact_lock(hashtext('cluster:' || p_mode || ':' || p_queue_key));

  if p_mode not in ('local', 'open_mix') then
    select count(*) into v_count
    from public.queue_entries where mode = p_mode and queue_key = p_queue_key;
    if v_count < 8 then return; end if;

    v_users := '{}';
    for v_candidate in
      select user_id from public.queue_entries
      where mode = p_mode and queue_key = p_queue_key
      order by joined_at
    loop
      if exists (
        select 1 from unnest(v_users) as chosen
        where public.is_blocked(chosen, v_candidate)
      ) then
        continue;
      end if;
      v_users := v_users || v_candidate;
      exit when array_length(v_users, 1) = 8;
    end loop;
  else
    -- Earliest formable 8-clique wins. Each waiter is tried as seed in
    -- joined_at order, so one narrow user at the head cannot stall everyone
    -- behind them; they simply keep waiting (see the longer-wait warning).
    select array_agg(q.user_id order by q.joined_at),
           array_agg(public.age_of(pr.dob) order by q.joined_at),
           array_agg(case when p_mode = 'local' then pr.local_pref_age_min else pr.open_mix_pref_age_min end order by q.joined_at),
           array_agg(case when p_mode = 'local' then pr.local_pref_age_max else pr.open_mix_pref_age_max end order by q.joined_at)
      into v_ids, v_ages, v_mins, v_maxs
    from public.queue_entries q
    join public.profiles pr on pr.id = q.user_id
    where q.mode = p_mode and q.queue_key = p_queue_key
      and pr.dob is not null;
    v_users := '{}';
    for i in 1..coalesce(array_length(v_ids, 1), 0) loop
      v_set := array[i];
      for j in 1..coalesce(array_length(v_ids, 1), 0) loop
        if j = i then continue; end if;
        if array_length(v_set, 1) >= 8 then exit; end if;
        v_ok := true;
        foreach m in array v_set loop
          if public.is_blocked(v_ids[j], v_ids[m]) then
            v_ok := false;
            exit;
          end if;
          if not public.local_age_compatible(
            v_mins[j], v_maxs[j], v_ages[j], v_mins[m], v_maxs[m], v_ages[m]) then
            v_ok := false;
            exit;
          end if;
        end loop;
        if v_ok then v_set := v_set || j; end if;
      end loop;
      if array_length(v_set, 1) >= 8 then
        select array_agg(v_ids[u.idx] order by u.idx) into v_users from unnest(v_set) as u(idx);
        exit;
      end if;
    end loop;

    if coalesce(array_length(v_users, 1), 0) < 8 then return; end if;
  end if;

  if coalesce(array_length(v_users, 1), 0) < 8 then return; end if;
  if exists (
    select 1 from unnest(v_users) a, unnest(v_users) b
    where a < b and public.is_blocked(a, b)
  ) then return; end if;

  v_label := public.fn_mode_label(p_mode, p_queue_key);

  insert into public.clusters (name, matching_mode, mode_label, queue_key, status, introductions_completed_at, introductions_deadline)
  values (v_label || ' Cluster', p_mode, v_label, p_queue_key, 'active', now(), null)
  returning id into v_cluster_id;

  insert into public.cluster_members (cluster_id, user_id)
  select v_cluster_id, unnest(v_users);

  delete from public.queue_entries
  where mode = p_mode and queue_key = p_queue_key
    and user_id = any (v_users);

  insert into public.notifications (user_id, type, cluster_id, title, body, payload)
  select u, 'cluster_formed', v_cluster_id,
         'Your cluster is ready',
         'Say hello, and answer the intro questions when you are ready.',
         jsonb_build_object('cluster_id', v_cluster_id, 'mode', p_mode::text)
  from unnest(v_users) as u;

  perform pg_notify('queue_update', jsonb_build_object('mode', p_mode, 'queue_key', p_queue_key)::text);
end; $$;
