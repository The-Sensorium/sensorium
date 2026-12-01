-- 0219_fk_indexes_and_policy_initplan.sql
-- Performance pass from the 2026-12 review.
--
-- 1. Index every public foreign key column that had no index with that column
--    leading. Without one, deleting a parent row (account deletion cascades,
--    message deletes) scans the child table, and author/user lookups used by
--    block checks and moderation tooling fall back to sequential scans.
--
-- 2. Rewrite RLS policies so auth.uid() is wrapped as (select auth.uid()).
--    Postgres then evaluates it once per statement (an initplan) instead of once
--    per row, which Supabase recommends for every policy. The rewrite is
--    mechanical: the deparsed USING / WITH CHECK text is kept and only bare
--    auth.uid() calls are wrapped. Policy names, commands and roles are
--    unchanged.

create index if not exists account_restrictions_changed_by_fk_idx on public.account_restrictions (changed_by);
create index if not exists account_restrictions_lifted_by_fk_idx on public.account_restrictions (lifted_by);
create index if not exists appeals_decided_by_fk_idx on public.appeals (decided_by);
create index if not exists appeals_original_action_id_fk_idx on public.appeals (original_action_id);
create index if not exists appeals_original_report_id_fk_idx on public.appeals (original_report_id);
create index if not exists appeals_second_review_requested_by_fk_idx on public.appeals (second_review_requested_by);
create index if not exists call_participants_user_id_fk_idx on public.call_participants (user_id);
create index if not exists calls_initiated_by_fk_idx on public.calls (initiated_by);
create index if not exists clusters_created_by_fk_idx on public.clusters (created_by);
create index if not exists comment_likes_user_id_fk_idx on public.comment_likes (user_id);
create index if not exists intro_answers_cluster_id_fk_idx on public.intro_answers (cluster_id);
create index if not exists intro_answers_question_id_fk_idx on public.intro_answers (question_id);
create index if not exists invitations_cluster_id_fk_idx on public.invitations (cluster_id);
create index if not exists meetup_feedback_user_id_fk_idx on public.meetup_feedback (user_id);
create index if not exists meetup_rsvps_user_id_fk_idx on public.meetup_rsvps (user_id);
create index if not exists meetup_slots_created_by_fk_idx on public.meetup_slots (created_by);
create index if not exists meetup_votes_user_id_fk_idx on public.meetup_votes (user_id);
create index if not exists meetups_call_id_fk_idx on public.meetups (call_id);
create index if not exists meetups_created_by_fk_idx on public.meetups (created_by);
create index if not exists message_reactions_user_id_fk_idx on public.message_reactions (user_id);
create index if not exists message_reads_user_id_fk_idx on public.message_reads (user_id);
create index if not exists messages_author_id_fk_idx on public.messages (author_id);
create index if not exists messages_reply_to_id_fk_idx on public.messages (reply_to_id);
create index if not exists moderation_actions_comment_id_fk_idx on public.moderation_actions (comment_id);
create index if not exists moderation_actions_message_id_fk_idx on public.moderation_actions (message_id);
create index if not exists moderation_actions_post_id_fk_idx on public.moderation_actions (post_id);
create index if not exists moderation_case_notes_author_id_fk_idx on public.moderation_case_notes (author_id);
create index if not exists notification_prefs_cluster_id_fk_idx on public.notification_prefs (cluster_id);
create index if not exists notifications_cluster_id_fk_idx on public.notifications (cluster_id);
create index if not exists post_comments_author_id_fk_idx on public.post_comments (author_id);
create index if not exists post_likes_user_id_fk_idx on public.post_likes (user_id);
create index if not exists replacement_rounds_cluster_id_fk_idx on public.replacement_rounds (cluster_id);
create index if not exists replacement_rounds_select_candidate_vote_id_fk_idx on public.replacement_rounds (select_candidate_vote_id);
create index if not exists reports_cluster_id_fk_idx on public.reports (cluster_id);
create index if not exists reports_escalated_by_fk_idx on public.reports (escalated_by);
create index if not exists reports_reviewed_by_fk_idx on public.reports (reviewed_by);
create index if not exists reports_target_user_id_fk_idx on public.reports (target_user_id);
create index if not exists signal_replies_author_id_fk_idx on public.signal_replies (author_id);
create index if not exists signals_author_id_fk_idx on public.signals (author_id);
create index if not exists signals_resolved_by_fk_idx on public.signals (resolved_by);
create index if not exists user_roles_granted_by_fk_idx on public.user_roles (granted_by);
create index if not exists user_roles_revoked_by_fk_idx on public.user_roles (revoked_by);
create index if not exists vote_responses_user_id_fk_idx on public.vote_responses (user_id);
create index if not exists votes_initiated_by_fk_idx on public.votes (initiated_by);
create index if not exists votes_target_member_id_fk_idx on public.votes (target_member_id);

do $$
declare
  r record;
  v_qual text;
  v_check text;
  v_sql text;
begin
  for r in
    select tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') || coalesce(with_check, '')) ~ '(?<!SELECT )auth\.uid\(\)'
  loop
    v_qual := regexp_replace(r.qual, '(?<!SELECT )auth\.uid\(\)', '(SELECT auth.uid())', 'g');
    v_check := regexp_replace(r.with_check, '(?<!SELECT )auth\.uid\(\)', '(SELECT auth.uid())', 'g');
    v_sql := format('alter policy %I on public.%I', r.policyname, r.tablename);
    if v_qual is not null then
      v_sql := v_sql || format(' using (%s)', v_qual);
    end if;
    if v_check is not null then
      v_sql := v_sql || format(' with check (%s)', v_check);
    end if;
    execute v_sql;
  end loop;
end $$;
