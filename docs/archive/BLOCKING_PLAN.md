# Blocking: implementation plan

**Status:** shipped. `0214_user_blocks.sql` adds the table, RLS, and helper; `0215_block_visibility.sql` and `0216_block_notifications_and_matching.sql` add visibility, counter, notification, and matching enforcement. The web and mobile clients expose block/unblock from profiles, member menus, report confirmations, and Settings > Safety.

## Why

Google Play's user-generated content policy requires three things from a social app:
reporting, moderation, and **blocking**. Sensorium has reporting and a full moderation
workflow. It has mute, which is not blocking: mute only hides someone's content from
the person who muted, and the muted user is not affected at all.

Mute also cannot satisfy the policy because a blocked user must not be able to keep
interacting with the person who blocked them.

## Behaviour

Blocking is **mutual and silent**.

- Neither person sees the other's messages, posts, comments, reactions, signals, or
  signal replies, including content created before the block.
- Neither person receives notifications caused by the other.
- Matching never places a blocked pair into the same new cluster.
- The blocked person is not told they were blocked. No notification, no flag.
- Unblocking restores visibility, including history. Nothing is deleted.
- Blocking is not a report. The report flow may offer block afterwards, but block
  never creates a moderation case.

### What blocking must not do

- **Not affect calls.** Voice and video are live and foreground-only. A blocked pair can
  still sit in the same call, and neither the participant list nor the audio is filtered.
- **Not hide the block relationship from staff.** Moderators see reports and content as
  today; block pairs stay private in v1.
- **Not remove cluster membership.** Clusters are permanent groups of eight, and
  governance (name votes, replacements, quorum) needs every member visible. Only
  authored content is filtered; membership, display name, and avatar stay readable.
- **Not affect staff.** Moderators and admins keep full visibility through the staff
  surfaces, which do not run through member RLS paths.
- **Not suppress governance or system notifications.** Vote started/result,
  replacement, cluster formed, queue updates, invitations, and every staff or
  moderation notice still arrive. This mirrors the mute rules in `0163`.

## Data model

New table, mirroring `0090_user_mutes.sql`:

```sql
create table public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_no_self check (blocker_id <> blocked_id)
);
create index user_blocks_blocker_idx on public.user_blocks (blocker_id);
create index user_blocks_blocked_idx on public.user_blocks (blocked_id);
alter table public.user_blocks enable row level security;
```

RLS: select, insert, delete limited to `auth.uid() = blocker_id`, with insert also
requiring `public.is_account_active(auth.uid())`. Grant `select, insert, delete` to
authenticated.

Symmetric helper, so every call site does not need an `or`:

```sql
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b)
       or (blocker_id = b and blocked_id = a)
  );
$$;
revoke execute on function public.is_blocked(uuid, uuid) from public, anon;
grant execute on function public.is_blocked(uuid, uuid) to authenticated;
```

Migrations: `0214_user_blocks.sql` (table, RLS, helper) then
`0215_block_enforcement.sql` (policies, counters, notifications, matching).
Latest applied migration is `0213`.

## Enforcement

Blocking is enforced in the database, not the client. Members read these tables
directly, so RLS is the boundary.

| Surface | Current policy | Change |
|---|---|---|
| `messages` select | `0054` "messages read unlocked cluster" | add `and not public.is_blocked(auth.uid(), author_id)` |
| `posts` select | `0072` | same, on `author_id` |
| `post_comments` select | `0139` | same, on `author_id` |
| `message_reactions` select | `0139` "reactions read" | same, on `user_id` |
| `post_likes`, `comment_likes` select | `0139` | same, on `user_id` |
| signal replies select | `0139` | same, on `author_id` |
| `notifications` select | `0163` insert-side suppression | keep select as is; suppress at insert |
| counters | `get_unread_chat_counts`, `get_post_counts`, `get_post_counts_many`, `get_signal_reply_counts`, `get_unread_notification_count` | exclude blocked rows, otherwise badges point at invisible content |
| matching | queue pairing functions | refuse to place a blocked pair in the same cluster |

Policies must be altered against their **live** definition, not the original migration,
because several have been redefined since. Read the current `create policy` in
`supabase/migrations/` before writing `alter policy`.

### Notification insert points

`0163_mute_notification_suppression.sql` already guards these with
`not exists (select 1 from user_mutes ...)`. Add the block check beside each one:

- `send_message` (mentions and `@everyone`)
- `fan_out_push_for_message` (plain chat push)
- `fn_notify_reaction`
- `create_post_comment` (post author and parent-comment author)
- `toggle_post_like`
- `raise_signal` / `reply_signal`
- `invite_to_created_cluster`

Only member-activity types. Leave governance and staff types untouched.

Suggested follow-up, not v1: a single `public.notify_allowed(recipient, actor)` helper
that checks mute and block together, so new notification types inherit both.

### Realtime

`postgres_changes` subscriptions respect RLS for the subscriber's JWT, so filtered
messages should not arrive live either. Verify with two accounts before shipping; if
a row leaks through a subscription, the client filter in the next section is the
fallback, not the primary control.

## Client

Extend `src/features/moderation.ts` rather than adding a new module, because
`mobile/scripts/sync-db-types.mjs` already copies that file to mobile. A new
`blocking.ts` would need adding to that list.

```ts
export type BlockedUser = Database['public']['Functions']['get_my_blocks']['Returns'][number]
export function useMyBlocks(enabled = true)
export function blockedIds(blocks: BlockedUser[] | undefined): Set<string>
export function isBlockedAuthor(blocked: Set<string>, authorId: string): boolean
export function useIsBlocked(userId: string | null | undefined): boolean
export function useBlockUser()   // insert, idempotent on 23505, optimistic like useMuteUser
export function useUnblockUser() // delete, optimistic
```

Add `get_my_blocks` returning `blocked_id, display_name, avatar_url, avatar_thumb_url`
with `security definer`, mirroring `0093_my_mutes_with_profiles.sql`.

No client filtering is needed for reads: RLS removes the rows. Keep the id set for UI
affordances only, such as showing "Blocked" on a profile or hiding reply actions on a
stale row.

Invalidate on settle: `my-blocks`, `messages`, `posts`, `post-comments`, `notifications`,
`unread-chat-counts`, `post-counts`.

## UI

- **Message action sheet:** add Block above Report, with a confirm step.
- **Profile page/sheet:** Block or Unblock, driven by `useIsBlocked`.
- **Settings:** "Blocked accounts" list with Unblock, mirroring the muted list if one
  exists; otherwise a simple list.
- **After a report:** the report confirmation offers a secondary "Block this member"
  action. Opt-in only, reusing the block confirm dialog. Never automatic, and visually
  secondary so reporting and blocking are not confused.
- **Copy:** explain the effect in one line, for example "You will no longer see each
  other's messages or posts. They are not told."
- Design tokens only. No new colours, radii, or typefaces.

## Tests

- **Integration** (`tests/integration`, needs `supabase start`): two members in one
  cluster, one blocks the other. Assert each cannot select the other's messages, posts
  and comments; a third member still can; unblock restores; a mute alone still shows
  content; a moderator still sees everything through staff paths.
- **Unit:** helpers and optimistic mutations, mirroring `moderation.test.tsx`.
- **Realtime:** manual, two accounts, confirm no live delivery of blocked content.
- **Counters:** unread badge stays at zero when the only unread messages are blocked.

## Rollout

1. Migrations first. They are additive; old clients are unaffected until they can block.
2. Web ships the UI. Mobile ships in the next build with a version bump and changelog
   entry, since this is user-facing.
3. No backfill. Existing content becomes hidden as soon as a block exists.

## Risks

- **Permanent clusters.** Blocking someone you are stuck with is socially awkward, so
  the UI should stay neutral and reversible. Membership is preserved so votes keep
  working.
- **Silent versus observable.** Content disappearing reveals a block indirectly. That
  is normal for block features; do not add a "you were blocked" notice.
- **Pagination.** Filtered rows make a page shorter than its limit. Infinite scroll
  must key off "did the last query return fewer than N" rather than an exact count.
- **RLS cost.** `is_blocked` runs per row. Both columns are indexed; keep the function
  `stable` and avoid joins inside it.

## Decisions (agreed 30 Nov 2026)

- Mutual invisibility, not one-way.
- Hides all history, past and future. Unblock restores it.
- Cluster membership is untouched; names and avatars stay visible to each other because
  votes and replacements need all eight.
- Calls are out of scope for v1.
- Matching excludes blocked pairs.
- Block is global, not per cluster.
- Staff do not see block pairs in v1.
- Entry points: message action sheet, profile page, settings list, and an opt-in
  "Block this member" on the report confirmation.
- `@everyone` broadcasts follow the same suppression as direct mentions, since both are
  member activity.

## Out of scope

Moderator-initiated blocks, IP or device blocking, blocking by email, appeals against a
block, calls, and any change to the reporting workflow.
