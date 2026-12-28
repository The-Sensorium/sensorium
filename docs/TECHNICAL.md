# Technical Architecture

This is the deep technical reference for Sensorium. Read [`ARCHITECTURE.md`](ARCHITECTURE.md) first for the high-level mental model; this document fills in the details: exact libraries, the database schema, migrations, storage, realtime, environment variables, and how the project is built and deployed.

For a quick start and the front-door overview, see the [README](../README.md).

## Tech Stack

### Frontend

| Layer | Choice |
|---|---|
| Framework | React 19 |
| Router | react-router 8 |
| Data fetching | TanStack Query 5 |
| Styling | Tailwind CSS 4 via the Vite plugin |
| Icons | lucide-react (web), phosphor-react-native (mobile) |
| Fonts | Plus Jakarta Sans, Special Elite (via @fontsource) |
| Build tool | Vite 8, TypeScript ~6.0 (project references) |
| Linting | oxlint |
| Unit tests | Vitest 4 + Testing Library, jsdom |
| E2E tests | Playwright |

### Backend

| Layer | Choice |
|---|---|
| Database | Supabase Postgres |
| Auth | Supabase Auth (email/password + Google OAuth) |
| Storage | Supabase Storage (private buckets) |
| Realtime | Supabase Realtime |
| Edge Functions | Deno: `send-emails` (Resend), `send-push` (Expo), `create-call-token`, `livekit-webhook`, and `sync-call-rooms` (LiveKit), `revoke-apple-token` (Sign in with Apple revoke on account deletion), `delete-account-storage` (account media cleanup) |
| Calls | LiveKit (audio/video rooms per cluster) |
| Scheduled jobs | pg_cron over database functions |
| CLI | Supabase CLI (local stack via Docker) |

### Mobile

The member-only Android and iOS app lives in `mobile/` and shares the web backend. See [`../mobile/README.md`](../mobile/README.md) for setup and conventions.

| Layer | Choice |
|---|---|
| Runtime | Expo SDK 58, React Native 0.88, React 19 |
| Router | `expo-router` (file-based, typed routes) |
| Data fetching | TanStack Query 5 + Supabase Realtime |
| Auth | Supabase Auth (email/password + Google OAuth via `expo-web-browser`, plus native Sign in with Apple on iOS) |
| Calls | `@livekit/react-native` + `@livekit/react-native-webrtc` |
| Push | `expo-notifications` → Expo Push → FCM on Android (`google-services.json`, gitignored) and APNs on iOS |
| GIFs | KLIPY |
| Builds | EAS + the Android APK/AAB CI workflows; iOS through EAS and TestFlight |

## Repository Layout

```
sensorium/
├─ docs/                  # product, design, and architecture documentation
│  └─ archive/            # design records for shipped features
├─ mobile/                # Expo/React Native Android and iOS app (member-only)
│  ├─ app/                # expo-router routes
│  └─ src/                # features, components, lib (mirrors web where shared)
├─ supabase/
│  ├─ config.toml         # local Supabase stack configuration
│  ├─ migrations/         # order-dependent SQL: schema, RLS, functions, cron
│  └─ functions/          # Edge Functions (send-emails, send-push, create-call-token, delete-account-storage, livekit-webhook, sync-call-rooms, revoke-apple-token + shared)
├─ src/
│  ├─ app/                # router, providers, guards, auth + session-role context, layouts (AppShell, PublicLayout, ClusterLayout, ModeratorLayout, AdminLayout)
│  ├─ pages/              # route page components
│  ├─ components/         # shared and feature components
│  ├─ features/           # domain hooks, TanStack Query sources, realtime subscriptions
│  ├─ lib/                # supabase client, typed database, modes, theme, geo, countries, images, audio, links, time zones, device, error, query-retry, Turnstile, shared hooks, utils
│  └─ test/               # unit test helpers
├─ e2e/                   # Playwright E2E specs (golden path, cluster lifecycle/room/unread, created clusters, meetups, posts, safety, settings, notifications, seen-by, MFA)
├─ tests/integration/     # Vitest integration suite against the local Supabase stack
├─ scripts/               # demo/showcase/chat-history seeders, chat load test, release-merge dry run, legal sync
├─ public/                # favicons and static assets
├─ vercel.json            # SPA rewrites for Vercel
├─ .env.example           # local environment variables
└─ package.json
```

## Feature Areas

The app is organized into feature modules in `src/features/`. Each module owns one domain and exposes its data hooks, TanStack Query sources, mutations, and realtime subscriptions.

| Module | Responsibility |
|---|---|
| `matching.ts` | queue entry, matching status, join/leave mutations, local/open-mix age preferences |
| `created-clusters.ts` | user-created clusters: eligibility, create/invite/accept/decline flows, pending vs active derivation |
| `introductions.ts` | the five-question shared intro checklist (optional, never gates access) |
| `cluster.ts` | cluster data, realtime chat, chat-image and voice-note signed URLs, message send/edit/delete/reactions |
| `cluster-calls.ts` | cluster call state (active call, participants), start/join/leave mutations, LiveKit token fetch |
| `meetups.ts` | cluster meetup proposals, slot voting, confirmation, join/check-in, reminders, feedback |
| `realtime.ts` | shared realtime subscription plumbing |
| `signals.ts` | request-for-help threads, reply/status notifications, reply mentions |
| `votes.ts` | governance votes (replace member, rename) and replacement invitations |
| `notifications.ts` | user notifications, per-cluster unread chat counts, push preferences and per-cluster mute |
| `discovery.ts` | matching-mode directory and public cluster counts |
| `access.ts` | the caller's platform role and capabilities (staff guards) |
| `staff-mfa.ts` | staff TOTP assurance level and enrollment/verify helpers |
| `moderation.ts` | reporting, moderation queue and case actions, account restriction status, per-user mute, mutual blocking, and "My Reports" |
| `admin-moderation.ts` | admin-only moderation/role administration queries |
| `avatars.ts` | avatar signed URLs (thumb + full variants) and storage paths |
| `mentions.ts` | mention parsing and linkification (per-member plus `@everyone` broadcast) |
| `gifs.ts` | KLIPY GIF search and result parsing |
| `appeals.ts` | in-app appeals (restricted users) and the admin appeal queue |
| `admin-accounts.ts` | admin account operations surfaced in the staff workspace |
| `metrics.ts` | admin success-metrics dashboard queries (`/admin/metrics`) |
| `voice-notes.ts` | voice-note recording drafts, single-playback focus, upload/send/delete |
| `posts.ts` | standalone cluster-scoped posts feed (`/posts`), optional post title, heart likes (post + comment/reply), threaded replies, comment edits, post/comment-image signed URLs, comment/reply + like/mention notifications |
| `posts-badge.ts` | per-cluster "new posts since you last opened this cluster" counts |

### Email pipeline

Email is outbound-only and queued in the DB. `outbound_emails` rows are written by enforcement/appeal RPC functions in the same transaction as the action; a pg_cron job (`pump_outbound_emails`) POSTs batches to the `send-emails` Edge Function (guarded by a shared secret against `SENSORIUM_EMAIL_SECRET`), which claims rows, renders a template, forwards to Resend, and marks each row sent/failed. `recover_stuck_sending` re-queues rows stuck in `sending`. Cluster formation also emails every member: an `AFTER INSERT` trigger on `notifications` (`type = 'cluster_formed'`) calls `enqueue_email` with the cluster name and `/cluster/{id}` link, so the email follows the same row that drives the inbox and push. There is no opt-out; formation is rare and tied to a member action. The `anon`/`authenticated` roles hold no grants on `outbound_emails` or `email_settings`; only `service_role` (and postgres for cron) touch them. See `docs/archive/EMAIL_NOTIFICATIONS_APPEALS_PLAN.md` for the moderation design and `docs/archive/CLUSTER_FORMATION_EMAIL_PLAN.md` for this one.

### Push pipeline

Push mirrors the email pipeline on the DB side. A `notifications` INSERT trigger fans out into `push_outbox` (one row per recipient token), gated by the per-cluster notification prefs, account-active state, and token presence. Plain chat writes no notification row, so a second trigger on `messages` INSERT fans out message pushes directly (same gates, author and mentioned members excluded, `@everyone` broadcast recipients count as mentioned, recipients who muted the author skipped, title/body preview mirroring the old center rows); the notification center holds stored rows only while per-cluster unread chat lives on the cluster cards (`get_unread_chat_counts`, 0156). Muted-author suppression (0163) lands at fan-out time: `mention` (including `@everyone`), `reaction`, `post_comment`, and `post_like` rows are never created for recipients who muted the actor, so their push (and any row-keyed email) dies with the row; governance, signals, invitations, cluster lifecycle, and staff/moderation types are unaffected. `send_message` treats a word-boundary `@everyone` token as a mention of every other active member (type `mention`, title `<author> mentioned everyone`). A pg_cron pump POSTs batches to the `send-push` Edge Function (guarded by `SENSORIUM_PUSH_SECRET`), which claims rows under the service-role key, sends through the Expo Push API (using `EXPO_ACCESS_TOKEN` when set), marks rows sent/failed, and deletes tokens Expo reports as `DeviceNotRegistered`. An immediate-wake path nudges the worker when a row lands so delivery is not stuck waiting for the next cron tick. Plain-chat pushes are bundled per cluster (`0202-0204`, `0206`): they use the quiet `messages-quiet` Android channel, share a cluster tag so follow-ups replace the shown row, carry the cluster name in the title, and accumulate up to the last five burst lines with an exact count. A per-cluster mute (`0205`) suppresses push rows for that user and cluster with an optional expiry, while the notification center, unread badges, and per-type preferences stay untouched. While a room is focused, its pushes arrive banner-free (the messages are on screen). See `docs/archive/PUSH_NOTIFICATIONS_PLAN.md` and `docs/archive/CHAT_PUSH_BUNDLING_PLAN.md`.

### Posts

Posts are a cluster-scoped surface reached from the top nav (`/posts`) and
deep-linked per item (`/posts/:postId`), laid out Reddit/Twitter-style. A post
belongs to exactly one cluster and is visible only to its active members
(`is_active_member` + `cluster_unlocked`); the feed shows one selected cluster at
a time.

- **Schema (0072-0082)**: `posts` (`title` optional, `content`, `image_url`,
  `gif_url`, `moderation_status`), `post_comments` (flat thread with a
  `parent_comment_id` reply target), `post_likes`, and `comment_likes`. Post and
  comment media live in a private `posts-images` bucket; GIFs are remote KLIPY
  URLs.
- **Replies (Instagram-style)**: replies render indented under their parent
  comment as a single thread; a reply that targets another reply is prefixed with
  `@name`. Any comment can be replied to, but replies stay one visual level.
- **Editing (0208)**: an author edits their own comment body in place
  (`edit_post_comment`, mirroring `edit_post`): the RPC re-checks authorship and
  content length and stamps `edited_at`, and clients show an "edited" marker next
  to the timestamp. Editing fires no notification (mention/reply rows are
  insert-only), matching chat and post edits, and it broadcasts to other open
  viewers via the `post_comments` realtime UPDATE subscription (a soft delete
  stays undelivered because it fails the read policy).
- **Likes**: a single heart per user per post and per comment/reply
  (`toggle_post_like`, `toggle_comment_like`), applied optimistically in the UI.
  Likes are counted client-side from the likes query; `comment_likes` is the only
  new realtime table (0074 publication is extended by 0082).
- **Moderation**: posts/comments carry `moderation_status`; members report them
  via `report_post` / `report_post_comment`, and moderators hide/restore them
  (`hide_post`, `restore_post`, `hide_post_comment`, `restore_post_comment`),
  writing to `moderation_actions` and emitting a `moderation_notice`.
- **Notifications**: `create_post_comment` notifies the post author ("replied to
  your post") and, on a reply, the parent-comment author ("replied to your
  comment"); `toggle_post_like` notifies the post author. They are gated at
  read-time by `notification_allowed` via the `post_comment` / `post_like`
  preference columns (0080), and at fan-out time by muted-author suppression
  (0163): recipients who muted the actor get no row, no push, and no email. Since 0162 the `post_comment` payload carries
  `post_id` plus `comment_id` (the new comment row id); legacy rows carry
  `post_id` only and clients fall back to the post top. Comments also fan out
  `mention` rows (0207) for `@`-named members and `@everyone`, titled
  `<author> mentioned you` / `<author> mentioned everyone` with the same
  `post_id` plus `comment_id` payload; a post or parent author who was mentioned
  gets the `mention` row instead of the generic `post_comment` row. Chat `mention` and
  `reaction` payloads carry `message_id`. The center deep-links chat rows to
  `/cluster/:id?message=<id>` and post comment rows to
  `/posts/:postId?comment=<id>`; the room and post detail screens scroll the
  target into view and flash the standard highlight.

### Created clusters

Members can create a cluster from people they have already shared a cluster with, independent of queue matching.

- **Schema and derivation (0168)**: `clusters.origin` is `queue` or `created` and `clusters.created_by` records the creator; `invitations.inviter_id` records who invited whom. Created rows stay `status = 'active'`; Pending vs Active is derived from the member count (fewer than 3 confirmed is Pending, otherwise Active). `matching_mode = 'open_mix'` is only a storage sentinel, with `mode_label = 'Created'` and a `custom:<uuid>` queue key.
- **Lifecycle**: the creator is member one. Invitations expire after 72 hours; accepting takes the cluster to active at three confirmed members and can continue to eight. Explicit declines are final for that cluster, while expiry and creator cancellation remain re-invitable. Queue machinery (join/status/replacement refills) ignores created-origin rows, and leaving writes no cooldown.
- **Guards**: eligibility is limited to current or former co-members; creation is capped at 5 per day and top-up invites at 20 per hour. Muting is honored silently (no notification or push, and the invitee is hidden from the pending list) and suspended or banned accounts are ineligible.
- **Clients**: `/clusters/new` runs the create wizard, `/invites/:invitationId` handles accept/decline, and pending clusters expose only the members and settings surfaces until they activate. The `created-clusters.ts` module is shared with mobile through the sync script.

### Voice notes

Cluster chat accepts voice notes on web and mobile.

- **Schema and storage (0200)**: `messages` gains `audio_url`, `audio_duration_sec`, `audio_waveform`, and `audio_mime`. Audio lives in the private `voice-notes` bucket, keyed `voice-notes/{cluster_id}/{message_id}.m4a`, and is served through signed URLs.
- **Validation**: `send_message` accepts 1 to 120 second notes, AAC first (`audio/mp4`, `audio/m4a`, `audio/aac`, plus tolerated webm/ogg/mpeg), a path under the cluster, and a waveform of at most 64 points. Audio cannot carry a caption or be edited, and deleting a message removes the stored object.
- **Clients**: `voice-notes.ts` owns recording drafts, upload, and the single-playback focus so two notes never play at once. On web, playback is a simple play/pause with elapsed/total time and peaks are not rendered. Mobile renders the peaks, seeks on them, and offers 1x, 1.5x, and 2x speed. Mobile keeps a forked send hook because React Native uploads an ArrayBuffer rather than a Blob.

### Blocking

Blocking is mutual and silent, and enforced in the database.

- **Schema and visibility (0214-0216)**: `user_blocks` stores one row per blocker/blocked pair, readable and writable only by the blocker, with a symmetric `is_blocked(a, b)` helper. Read policies for messages, posts, post comments, signals, signal replies, and reactions hide either direction's content, including history. Cached counters exclude hidden rows, notification fan-out drops blocked pairs, and matching refuses to place a blocked pair in the same cluster.
- **Boundaries**: blocks do not remove cluster membership, hide identity/avatars, affect live calls, or hide anything from staff surfaces. Unblocking restores history; nothing is deleted.
- **Clients**: `moderation.ts` exposes `useMyBlocks`, `useIsBlocked`, `useBlockUser`, and `useUnblockUser`. Block is offered from a profile, the member menu, and the report confirmation, with the blocked-accounts list under Settings > Safety (`/settings/blocked`). The caller-scoped helper cleanup is in 0219.

### Staff MFA

Staff can enroll Supabase Auth TOTP, and enforcement is opt-in per staff account.

- **Enforcement (0157, 0170)**: `assert_can_moderate` and `assert_can_manage_roles` require an AAL2 session when the caller holds a verified TOTP factor; staff with no factor keep working at AAL1. `has_verified_totp_factor` reads `auth.mfa_factors` through a `security definer` helper because signed-in users cannot read that table directly. 0170 closes role/MFA enumeration oracles.
- **Clients**: `staff-mfa.ts` reads the assurance level and factors through TanStack Query. `/mfa-setup` enrolls an authenticator and `/mfa-verify` completes the step; the route guards send staff with an enrolled factor to `/mfa-verify` before any staff shell. TOTP is enabled for the local stack in `config.toml`; staging and production enable it in the Supabase dashboard.

### Matching age preferences

Local Radius and Open Mix support an optional mutual age filter.

- **Schema and matching (0190-0192)**: `profiles.local_pref_age_min/max` and `open_mix_pref_age_min/max` are separate so the modes never couple. `age_of` and `local_age_compatible` drive a greedy 8-way mutual clique in `maybe_form_cluster` and a mutual check in `source_candidates`; `set_local_age_prefs` / `set_open_mix_age_prefs` write the ranges and the matching modules render them. Since 0232, saving a changed range while queued also reruns `maybe_form_cluster`, so a set of 8 that becomes compatible forms right away (at most 20 retries per hour per member, shared by both modes). Because 8 waiters are not always a compatible 8, these modes show a plain waiting count with no n/8 bar (`queueCountLabel` in `mode-availability.ts`). Local clusters suppress `birth_year` in `get_member_profiles`.
- **Location**: Local matching keys off the reverse-geocoded area slug (`local_area` / `local_country_code`) and radius, never raw coordinates. `profiles.latitude/longitude` remain unused and are nulled in 0192.
- **Current UI**: Local Radius remains fully implemented but is hidden from both clients through `HIDDEN_MODES`; Open Mix stays visible.

### Cluster calls

Calls are audio/video rooms scoped to a cluster, backed by LiveKit, on both the web SPA and the Expo app.

- **Schema (0107-0112)**: a `calls` table (one live call per cluster, `status` `ringing`/`active`/`ended`, `expires_at`) and `call_participants`. `start_call`, `join_call`, `leave_call`, and `end_call` are `security definer` RPCs that enforce active membership and the single-active-call invariant; a duration limit is enforced in `0110`, and leaving/departing a cluster cleans up memberships in `0111`. Since `0231`, `end_call` needs an open seat in the call.
- **Tokens**: `create-call-token` (Edge Function) verifies membership and mints a short-lived LiveKit token. The client never holds the LiveKit API secret; the secret lives only in the function environment.
- **Realtime**: `calls` / `call_participants` changes are published so the cluster's "ringing" banner and participant list update live.
- **Presence sync (0231)**: seats and LiveKit rooms stay in step in both directions. Inbound, LiveKit's `participant_left` webhook reaches `livekit-webhook` (verified with LiveKit's signed JWT, `verify_jwt = false`), which first asks RoomService (`GetParticipant`) whether the room already holds a newer session for that identity (a reconnect, or the same account on another device) and keeps the seat if so; otherwise it calls the service-role `release_call_seat`. A seat bound to a LiveKit session (`call_participants.livekit_sid`) is released only by that session; an unbound seat only if it was taken before the leaving session joined, so a rejoin keeps its seat (`join_call` clears the binding, because a new session follows). The last seat out ends the call. After LiveKit reports `Reconnected`, web and mobile call `retake_call_seat` with their current participant sid, which takes the seat again (a seat released while the network was down comes back) and binds it, so only that session's departure releases it. The retake retries network errors through TanStack Query's mutation retry and pauses while offline; a refused seat hangs up, and a hang-up while the retake is in flight gives the seat straight back. While the mobile app is reconnecting, a missing seat does not end its call. Returning to a call on web also goes through `join_call`. A closed tab, killed app, or lost network therefore frees its seat within LiveKit's departure timeout instead of holding it for 30 minutes. Outbound, a call that ends (any path, including the time limit and a deleted cluster or account) queues a `close_room` row in `call_room_jobs`, and a released seat queues `remove_participant` (skipped when LiveKit itself reported the leave). `sync-call-rooms` is woken through pg_net like `send-push` (`call_sync_settings`, `SENSORIUM_CALL_SYNC_SECRET`, plus the `call-room-sync` cron as the safety net) and calls LiveKit's RoomService `DeleteRoom` / `RemoveParticipant`. LiveKit refreshes tokens for connected participants, so this, not token expiry, is what enforces the time limit, `end_call`, leaving a cluster, and a ban or suspension (which now releases the account's seats) at the media plane. Removals superseded by a rejoin or a room close finish without a LiveKit call, and since `RemoveParticipant` acts on an identity, the worker first looks the identity up and skips the removal when its current session started after the job was queued.
- **Join order**: both clients ask for microphone and camera choices before calling `start_call` / `join_call`, so nobody is rung and no seat is taken until the user commits. A session that LiveKit disconnects with `DUPLICATE_IDENTITY` (the same account joined on another tab or device) closes locally without `leave_call`, because the seat belongs to the newer session.
- **App-wide ringing (0212-0213)**: `start_call` writes an ephemeral `incoming_call` notification for every other active member. The push fan-out sends it on the high-importance `calls` channel with `callId`, bypassing the per-cluster push mute. These rows are excluded from `get_my_notifications` / the unread count and deleted when the call ends. Mobile follows `calls` app-wide with `useRingingCall` and shows an `IncomingCallOverlay` (ringtone + Join/Dismiss); a push tap or Join opens the call screen, which asks for devices and then joins (a call that already ended lands on the room). Web still rings only inside the room.
- **Clients**: web renders the call UI inside the cluster room (`@livekit/components-react`); mobile has a hand-built call screen (`mobile/app/(app)/cluster/[clusterId]/call.tsx`, `@livekit/react-native`).

### Cluster meetups

Meetups are cluster-scoped scheduled gatherings, one active per cluster, on both the web SPA and the Expo app.

- **Schema (0171)**: `meetups` (status lifecycle `voting` / `confirmed` / `starting` / `active` / `completed` / `cancelled`, `confirmed_slot_id`, `starts_at`, `ends_at`, idempotent reminder flags, `cancelled_reason`), `meetup_slots`, `meetup_votes` (one row per member per meetup, changeable by upsert), `meetup_rsvps` (attendance via `checked_in_at`), and `meetup_feedback`.
- **Proposal and quorum (0172, 0175, 0177-0180)**: `create_meetup` takes 2-5 slots (each at least 3h out and within 7 days) with voting closing at least 1h before the earliest slot; only the creator can withdraw while voting. `vote_meetup_slot` upserts the caller's vote and confirms inline once a slot reaches quorum (3), fanning out `meetup_confirmed`. `rsvp_meetup` / `check_in_meetup` track attendance. `submit_meetup_feedback` (RPC plus `meetup_feedback` table retained in the backend) opens at start and closes 7 days after the end, but no client collects it since the feedback UI was removed.
- **Expiry and reminders (0173)**: `expire_meetups` (every 5m) cancels quorum-less ballots and completes past meetups; `pump_meetup_reminders` (every minute) sends `meetup_reminder_24h`, flips to `starting` with `meetup_reminder_15m`, and emits `meetup_starting` at start.
- **Realtime**: `meetups` (cluster-scoped) plus the child tables publish changes; clients invalidate the meetup queries.
- **Notifications**: invite, confirmation, and reminder types route through a dedicated `meetups` preference column (0181; existing rows inherit their `votes` value). The center deep-links meetup rows to `/cluster/:id/meetups`.
- **Clients**: joining starts (or joins) a normal cluster `calls` row via the existing call RPCs, so no new WebRTC code exists. Web renders `MeetupsView` plus a dismissible room banner (`MeetupCard`); mobile mirrors both, with its own `realtime.ts` pin. The mobile propose screen sums up each time in one line (`mobile/src/lib/slot-summary.ts`, 6:00 to 20:00 local counts as working) and lists local times on tap; the mobile ballot is one screen with a card per time (`MeetupBallot`), and slot times follow the device clock format. See `docs/archive/CLUSTER_MEETUP_PLAN.md` for the original design.

### Chat read receipts

Room members each carry a read watermark, `cluster_members.last_read_message_at`
(migration 0038), maintained by `mark_cluster_read` / `mark_all_read` and cleared
on join. It drives unread counts. Unread chat surfaces in the notification
center as one `message` entry per cluster (0051), and the header badge is derived
from that same projection (0114), so the two never disagree even when a cluster
has several unread messages. The watermark is a cursor - it advances to
`now()` on every read - so it is **not** the read time shown in receipts.

Per-message read times live in `message_reads` (0049): one immutable
`(message_id, user_id, read_at)` row is written the first time a member's
watermark passes a message (inside `mark_cluster_read` / `mark_all_read`, same
transaction as the watermark advance). Both the backfill and every later
`mark_cluster_read` only record reads for messages sent after a member joined
(`created_at > joined_at`), so a member who joins after a message was sent is
listed under "Not seen yet" for it permanently - they were never present to read
it. Backfilled read times use the member's watermark as a frozen approximation
of their first read, not the true first-read instant (the live path records
`now()` exactly). `get_message_reads` (0049) exposes a message's readers to its
active members, guarded like `get_member_profiles`.

When a sender taps **Info** on their message (`RoomView` → `MessageInfoModal`),
`useMessageReads` fetches `get_message_reads` for that message; the pure helpers
in `src/pages/cluster/room/seen-by.ts` split readers into the seen list and the
remaining active members (author excluded) into the not-seen list. Every
`mark_cluster_read` also bumps the watermark, so the existing `cluster_members`
UPDATE realtime handler invalidates `['message-reads', clusterId]` and an open
dialog updates live - while each member's read time stays frozen at first read.

## Frontend Patterns

- **Routing**: declarative routes in `src/app/router.tsx`, with layout components (`AppShell`, `PublicLayout`, `ClusterLayout`, `ModeratorLayout`, `AdminLayout`) and guard components (`RequireAuth`, `RequireGuest`, `RequireOnboarded`, `RequireActiveAccount`, `RequireCapability`, `RequireRestricted`, `RequireSessionRole`) that redirect based on auth, onboarding, restriction, and staff capability state.
- **Server state**: every server read goes through a feature module that wraps TanStack Query. Components call hooks; they never talk to Supabase directly.
- **Typed client**: a single typed Supabase client instance in `src/lib/supabase.ts`, with a generated TypeScript type for the database in `src/lib/database.types.ts`.
- **Styling**: Tailwind utility classes restricted to the tokens in `docs/DESIGN.md`, mirrored into `src/index.css` except the known gaps (`surface-variant` light-only and the `tertiary-fixed` family dark-only are not emitted). No new colors, typefaces, or radii outside the documented tokens.

## Database

All schema lives in `supabase/migrations/` and is **order-dependent**. Migrations build on each other and are never edited after they have been applied; changes come as new ordered files on top.

- **Core schema (0001-0010)**: enums, profiles, queues and clusters, chat, signals, status badges (the availability column was later removed in 0189), votes and member replacement, notifications, reports, and demo seed data.
- **Functions (0011-0015)**: matching, intro and social helpers, vote and replacement functions, and the pg_cron schedule.
- **Storage, grants, realtime (0016-0024)**: storage buckets, grants, and realtime publications for chat, signal replies, governance events, and notification payloads. Note: `0018` (`fn_queue_key`) and `0020` (`fn_mode_label`) are matching helpers that landed in this numeric range.
- **Hardening (0025-0034)**: RLS and privilege tightening, account deletion, private storage buckets, member read access, avatar privacy, and discovery-in-cluster.
- **Chat and profile UX (0035-0051)**: content-length and duplicate-report guards, member counts, the read watermark (`0038`), idempotent cron, the public cluster directory, reaction/vote RLS hardening, the intro-unlock guard, message replies (`0046`), pronouns (`0047`), read receipts (`0048`), per-message `message_reads` (`0049`), storage object GC (`0050`), and the notification center (`0051`).
- **Moderation and platform roles (0052-0067)**: platform access primitives (`user_roles`, `account_restrictions`, `moderation_actions`), the reports queue and claim/release/resolve workflow, content enforcement (hide/restore), warnings, temporary suspensions and permanent bans, platform role administration, staff status guards, and moderation workflow guards (claim locks, action-close-report, report validation, restriction-lift no-ops). The access model is enforced by the `access.ts` / `admin-moderation.ts` modules.
- **Email and appeals (0068-0071, 0101)**: the `outbound_emails` outbox + `email_settings`, the appeals table and RPCs, enforcement-time enqueue, and the email pump cron (with the outbox retry fix in `0101`).
- **Posts (0072-0085)**: the standalone cluster posts surface - schema (`posts`, `post_comments`, `post_likes`, `comment_likes`), RPCs (create/edit/delete, like toggles, report, hide/restore), realtime, the private `posts-images` bucket, post/comment + like notifications, the optional post title, and threaded comment deletion. See the Posts subsection above.
- **Staff notifications (0086-0088)**: `report_new` / `appeal_new` notification types, fan-out to eligible staff, and the role-guarded per-user read RPC.
- **Safety and self-service (0089-0093)**: queue ordering, per-user `user_mutes`, and the "My Reports" RPCs (`get_my_reports`, with target profiles).
- **Push (0094, 0097, 0100, 0102-0105, plus 0130, 0137, 0153)**: owner-scoped `push_tokens` (single-owner enforced in `0130`), the `push_outbox` queue and fan-out trigger, per-token delivery, an immediate-wake path (`0137` single-wake), plain-chat message push fan-out (`0153`), and the pump/recovery grants.
- **Messaging polish (0095-0096, 0098-0099, 0106, plus 0139)**: idempotent message deletion, self-likes on posts and comments, the atomic `toggle_message_reaction` RPC, and child-cluster RPC scoping (`0139`).
- **Cluster calls (0107-0112, 0212-0213, 0231)**: the `calls` / `call_participants` schema, call RPCs, leave/end, the duration limit, membership cleanup, and service-role grants. The later pair adds the ephemeral `incoming_call` notification and app-wide ringing; `0231` adds LiveKit presence sync (`release_call_seat`, `retake_call_seat`, `call_participants.livekit_sid`, `call_room_jobs`) and limits `end_call` to people in the call. See the Cluster calls subsection above.
- **Public table grants (0113)**: the explicit grant surface for public tables.
- **Consistent unread badge (0114)**: `get_unread_notification_count` is derived from `get_my_notifications`, so the badge always equals the number of unread rows the center shows - one consolidated entry per cluster for chat, and excluding moderation-hidden messages.
- **Chat volume in the center (0115)**: the consolidated chat entry titles itself "N new messages" when a cluster has more than one unread message (single messages keep "X sent a message").
- **Seen-vs-clear center (0116, 0133, 0169)**: `get_my_notifications` returns recent read and unread stored rows, so a single read greys the card instead of dropping it; `mark_all_read` marks every stored row read (history stays) while `clear_all_notifications` deletes the caller's rows. Both advance chat watermarks. Since 0156 the center holds stored rows only; opening a room advances the cluster watermark that clears that cluster's card badge (`get_unread_chat_counts`). The header badge counts stored unread only, so plain chat never badges the Notifications tab.
- **Open Mix (0131-0132)**: the `open_mix` matching-mode enum value, `fn_queue_key` global `'open'` queue, `fn_mode_label` "Open Mix", `fn_cooldown_interval` (7 days for `open_mix`, 30 days otherwise at the time) used by `leave_cluster` and vote-removal, and the `get_my_matching_status` branch.
- **Cluster lifecycle simplification (0142-0143)**: clusters form `active` with `introductions_completed_at` stamped at formation (open at 8; intros are checklist-only, `check_intro_deadlines` is a no-op and the `intro-deadline` cron is unscheduled); replacement invites the longest-waiting eligible candidate deterministically (`candidate_pool=[selected]`, no candidate votes - `vote_on`/`close_expired_votes` are governance-only, stray candidate votes close as `superseded`); `leave_cluster` no longer supersedes an in-flight round and `accept_invitation` chains the next cycle while below 8 with a `cluster_full` guard, plus a `progress_replacements()` safety net so active clusters continuously return to 8.
- **Final declines (0209)**: `source_candidates()` and `fn_candidate_eligible()` treat a declined invitation as a permanent per-cluster exclusion, so a later replacement round never re-invites the same person to that cluster. This matches the created-cluster `previously_declined` rule; expiry and creator-cancelled invites stay re-invitable.
- **Join-notice follow-ups (0144-0145)**: `accept_invitation` no longer notifies the joiner about themselves (the fan-out excludes `v_inv.user_id`); the `A new member has joined` notice names the joiner (`<display name> joined the cluster.`) and carries `payload.new_member_id`, which the push fan-out passes through as `newMemberId`. Clients route join notices to the joiner's profile (`/profile/:id?cluster=:id`; legacy title-only rows without a payload fall back to the members tab) while other `replacement` notices stay on the votes tab.
- **Success-metrics telemetry (0148-0152)**: aggregate-only Postgres telemetry for the product success metrics - `cluster_daily_stats` / `mode_daily_stats` snapshot tables (RLS-closed, no `user_id` columns), a queue-join counting trigger (`queue_entries` rows vanish at formation, so joins are counted at insert), an idempotent nightly `rollup_daily_metrics()` `pg_cron` job (03:00 UTC) with history backfill and 24-month purge, and four admin-guarded RPCs (`get_metrics_overview`, `get_retention`, `get_mode_breakdown`, `get_cluster_activity`) surfaced on the admin-only `/admin/metrics` page. Retention = still active with ≥ 6 members and a trailing-30d message, over 7/30/90-day formation cohorts. Service role holds execute on the rollup for manual refills (0149). The overview RPC additionally exposes `data_through_day` + `last_rollup_at` so the dashboard header states measured freshness (0150). Follow-ups: the depth average excludes the partial today row (0151) and the activity list is capped at 500 rows (0152).
- **Generation mode (0146-0147)**: the `generation` matching-mode enum value (0-anchored 5-year birth cohorts, e.g. `1995-1999` via `floor(year/5)*5`), `fn_queue_key` `start-end` keys, `fn_mode_label` `Born <range>`, and a `join_queue` `mode_retired` guard for `birth_month`. Beta-only cleanup deletes all `birth_month` queues, clusters (cascade, plus explicit `reports` delete - the one non-cascade child), and cooldowns. The `birth_month` enum value stays in the type, unused and join-blocked. Cooldown stayed 30 days at the time via the `fn_cooldown_interval` else branch; `get_my_matching_status`/`maybe_form_cluster`/replacement pick the mode up generically.
- **Moderation and admin v2 (0117-0128)**: severity and queue v2, case workspace, post and comment cases, admin account ops, policy templates, case-v2 targets, appeals v2, audit export, rate limits and SLA watch, staff grants, and restore/reopen flows.
- **Queue, feed, and hardening follow-ups (0129-0130, 0134-0141)**: Local radius fallback on join (`0129`), single-owner push tokens (`0130`), unread perf (`0134`), scoped queue counts (`0135`), cron batch limits (`0136`), single-wake push (`0137`), hot-write rate limits (`0138`), child cluster scoping (`0139`), feed counts (`0140`), and inline source candidates (`0141`).
- **Plain-chat push (0153)**: the message-to-`push_outbox` fan-out trigger so plain chat writes produce pushes while plain chat stays out of the stored inbox (mentions and other events only).
- **Read-receipt batch cap + outbox retry indexes (0154)**: `mark_cluster_read` / `mark_all_read` freeze receipts in bounded 2000-row batches (same rows, same instant, same watermark), with room screens throttled to one mark per 5s plus a hide/background/leave flush (web `RoomView`, mobile `room.tsx`; leaving while pinned fires a pending trailing mark so the card badge never goes stale), partial retry indexes cover the outbox claim predicates (`queued` + retryable `failed`).
- **@everyone broadcast mention (0155)**: `is_mentioned_everyone()` word-boundary helper; `send_message` fans a broadcast out to every other active member as `mention` rows titled `<author> mentioned everyone`; the plain-chat push trigger skips broadcast recipients so they get only the `mention` push.
- **Per-cluster unread badge (0156)**: `get_unread_chat_counts()` returns one row per cluster with unread chat (watermark vs `messages`, prefs gated, `messages_unread_idx`); `get_my_notifications()` drops the synthesized `message` branch (stored rows only, mentions kept); `get_unread_notification_count()` counts stored unread only, so plain chat never badges the Notifications tab and lives on the cards. Cards (`MemberClusterCard` web + mobile) render the count via one `useUnreadChatCounts` call per list on the existing unread invalidation path.
- **Call-token mint limit (0158)**: `get_call_token_context` allows 30 mints per user per 10 minutes (up from 10), so back-out-and-rejoin bursts and flaky-network retries no longer lock callers out with a generic join failure; clients map the 429 to a wait-and-retry message.
- **Vote early close (0159)**: governance votes close inside `vote_on()` once decided (`yes >= quorum` passes, `no >= quorum` fails, full turnout applies the normal pass/fail rule) via a shared `close_single_vote()` helper also used by `close_expired_votes()`; undecided votes still wait for `closes_at`. Mobile votes screens read totals from `get_vote_counts()` instead of counting RLS-visible `vote_responses` rows, and Active cards show neutral `X of Y votes cast` copy.
- **Notification deep links (0162)**: `create_post_comment` adds `comment_id` to both `post_comment` payloads (`post_id` plus the new row id). No RLS, prefs, badge, push, or email change; pre-migration rows fall back to post top.
- **Muted-author suppression (0163)**: `send_message` skips `mention` rows (direct and `@everyone`) for recipients who muted the sender; `fn_notify_reaction`, `create_post_comment`, and `toggle_post_like` skip their rows the same way; `fan_out_push_for_message` skips plain-chat pushes to recipients who muted the author. History stays visible and unmuting restores future delivery only. No schema, RLS, prefs, badge, or frontend change; verified no separate member-activity email trigger exists (outbound email stays moderation/appeals/staff only).
- **Shorter cooldowns (0167)**: `fn_cooldown_interval` returns 7 days for date modes and 3 days for `local` and `open_mix` (was 30 and 7). All writers read the function, so `leave_cluster`, vote-removal, and moderation paths move together; web and mobile `cooldownDaysForMode` plus join error copy mirror it.
- **Staff MFA (0157, 0170)**: opt-in AAL2 enforcement in the two staff asserts (staff with a verified TOTP factor must present AAL2; staff with none keep working at AAL1), the `has_verified_totp_factor` helper over `auth.mfa_factors`, and role/MFA enumeration hardening. See the Staff MFA subsection above.
- **Created clusters (0168, 0170)**: `clusters.origin` / `created_by`, `invitations.inviter_id`, creator/invitee eligibility, the pending-below-3 lifecycle, 72-hour invites, final declines, creation/top-up caps, silent mute handling, and queue separation. `0170` routes cross-user eligibility checks through a grantless `is_account_active_internal`. See the Created clusters subsection above.
- **Cluster meetups (0171-0185)**: the `meetups` / `meetup_slots` / `meetup_votes` / `meetup_rsvps` / `meetup_feedback` schema, proposal/vote/RSVP/check-in RPCs with quorum-3 inline confirmation (`submit_meetup_feedback` retained in the backend but no longer collected by any client), creator-only withdrawal, realtime publications, the `expire_meetups` / `pump_meetup_reminders` crons, server-side slot-window enforcement (0179-0180), and the dedicated `meetups` notification preference with a votes backfill (0181). Clients render live from `starts_at` until `ends_at`, then read as finished; `expire_meetups` completes the row on the first tick after `ends_at` unless a cluster call is still live (0185), and proposing again unlocks once expiry completes the old row (`meetup_active` guards until then). See the Cluster meetups subsection above.
- **Meetup follow-ups (0182-0187)**: confirmed meetups seed their voters as going and let late joiners RSVP, `get_meetup_state` exposes the live going ids, declining clears a stale check-in, and the confirmation/reminder notification copy and 24-hour reminder title were corrected. No schema change.
- **Availability removed and age preferences (0188-0192)**: `profiles.availability` and its enum were dropped (0189) after the short-lived manual status column landed (0188); both clients had already stopped surfacing the badge. Local and Open Mix gained separate mutual age-preference columns and matching helpers (0190-0191), and Local matching stopped storing or reading raw coordinates (0192). See the Matching age preferences subsection above.
- **Account storage cleanup and avatar thumbnails (0193-0196)**: posts/comment images moved into the account-deletion cleanup path, `delete-account-storage` deletes owned objects under the service-role key (paged through `get_storage_objects_for_account`), and `profiles.avatar_thumb_url` stores the 256px list variant beside the 1024px full image. See the Storage section.
- **Signal follow-ups (0197-0199)**: new `signal_reply` and `signal_status` notification types notify the Signal author and distinct repliers, and reply `@`-mentions (including `@everyone`) reuse the chat mention pipeline with a `signal_id` payload.
- **Voice notes and send rate limit (0200-0201)**: audio columns, the private `voice-notes` bucket, `send_message` duration/MIME/path/waveform validation, voice-aware push previews, and deletion cleanup. The chat send budget rose from 60 to 120 messages per hour. See the Voice notes subsection above.
- **Chat push polish (0202-0206)**: the quiet `messages-quiet` channel, per-cluster tags and bundling, the cluster name in titles, up to five burst lines, per-token row inheritance, and per-cluster push mute with optional expiry. See the Push pipeline.
- **Cluster formation email (0210-0211)**: the `cluster_formed` notification INSERT trigger calls `enqueue_email` once per member with the cluster name and `/cluster/{id}` link. It rides the same row as the inbox and push, so queue matching and created-cluster activation share one path.
- **Blocking (0214-0216)**: `user_blocks`, the symmetric `is_blocked` helper, read-policy and counter exclusions, notification suppression, and matching exclusion. See the Blocking subsection above.
- **Notification retention (0217)**: an hourly `pg_cron` job (`prune_stale_notifications`, :17) deletes stored notifications older than 3 days in 5,000-row batches (capped at 100k per tick), read or unread. This bounds the table and the staff badges without touching chat, posts, reports, or appeals; service role holds execute for manual maintenance.
- **FK indexes and policy initplans (0220)**: every public foreign key column has an index with that column leading, and every public RLS policy calls `(select auth.uid())` so it is evaluated once per statement instead of per row. `tests/integration/schema-performance.test.ts` fails if a new FK or policy drifts. On the client, `useNotificationsChannel` subscribes to `messages` and `posts` INSERTs with a `cluster_id=in.(...)` filter built from `useMyClusters`, so Realtime only authorizes a change for members of that cluster instead of for every connected user.
- **Meetup change signal (0221)**: `meetups.updated_at` is bumped once per statement by triggers on `meetup_slots`, `meetup_votes`, `meetup_rsvps`, and `meetup_feedback`. Cluster channels listen only to `meetups` filtered by `cluster_id`, replacing four unfiltered child-table subscriptions (those tables have no `cluster_id`, and Realtime cannot filter DELETE events). On the web build, LiveKit ships only in the lazy `CallOverlay` chunk; `vite.config.ts` has no manual livekit group because a group pulls its dependencies in recursively and was preloaded at startup.
- **Write path hardening (0222)**: members write `vote_responses`, `queue_entries`, `invitations`, `signals`, `signal_replies`, `message_reactions`, and new `messages` only through their RPCs (direct grants revoked; `notifications` keeps only `read_at` writable). `profiles.email` always mirrors `auth.users` (trigger plus a unique index), `created_at` is frozen, and `onboarding_completed_at` cannot be cleared. A content trigger checks new or changed rows: image paths must start with `<cluster_id>/`, GIFs must be https Klipy URLs (`is_allowed_gif_url`), and vote names (50), reactions (32), and meetup week labels (60) are capped. `accept_invitation` requires a pending, unexpired invitation whose replacement round still invites the caller; `decline_invitation` only advances the round for the current invitee. Storage purges and `get_storage_objects_for_account` select objects by uploader (`owner_id`), never by paths stored in rows, and now include voice notes. `raise_signal` and starting a call allow 10 per hour; moderators cannot warn staff. `tests/integration/write-path-hardening.test.ts` reproduces each fixed exploit.
- **Profile limits and atomic Local Radius (0228)**: `profiles.display_name` must be 1 to 60 characters after trimming and `local_area` at most 120, matching the existing caps on `bio`, `pronouns` and `current_status`. Local Radius changes are single transactions: `join_queue('local', radius)` saves the radius it is given with the queue entry (falling back to the saved radius when none is passed), `set_local_area(area, country)` saves a new area and drops the old local queue spot, and `leave_local_queue()` drops the spot and clears the radius. The apps call these through `useJoinQueue`, `useSetLocalArea` and `useLeaveLocalQueue` instead of writing `profiles` and then restoring it from the client on failure.
- **Read receipt retention (0230)**: an hourly `pg_cron` job (`prune_old_message_reads`, :29) deletes `message_reads` rows older than 90 days by `read_at`, in 5,000-row batches capped at 100k per tick, using a new `read_at` index. A receipt is never older than its message, so only messages at least 90 days old lose receipts; Message info on web and mobile shows a "kept for 90 days" note for those (`readReceiptsExpired` in `seen-by.ts`) instead of listing every member as not seen. Unread counts use the `last_read_message_at` watermark and are unaffected, and pruned receipts are not re-created because `mark_cluster_read` and `mark_all_read` only insert receipts past the watermark. Service role holds execute for manual maintenance.
- **Queue due order (0224)**: `get_moderation_queue_v2` accepts `order: 'due'`, sorting by `coalesce(due_at, infinity)` then `id` with a matching keyset cursor (`due_at` + `id`; `created_at` stays in the cursor so asc/desc are unchanged). The staff queue uses it by default for open views; the case page uses it to pick the next unclaimed case.
- **Database advisor fixes (0223)**: the ten plain helpers that resolved names through the caller's `search_path` now pin it, and `rate_limit_events` gained the primary key the advisors flagged.
- **Report case polish (0225-0227)**: the reporter summary now includes cluster names alongside the reported member, reports require details at the trigger level for every writer, and `user_roles` grants cascade with the account instead of being left ownerless after an out-of-band deletion.
- **Outbox retention (0229)**: a daily `pg_cron` job (`outbox-retention`, 03:43) deletes finished `push_outbox` and `outbound_emails` rows older than 30 days in bounded batches. Queued and `sending` rows are never touched, so nothing in flight is lost.
- **Cron history retention (0233)**: an hourly `pg_cron` job (`cron-history-retention`, :51) deletes `cron.job_run_details` rows older than 7 days in 5,000-row batches capped at 100k per tick, always keeping each job's newest successful run. The staff health and metrics RPCs read each job's last success through `last_cron_success_at(jobname)`, which walks the primary key backwards instead of scanning the log. Use it for any new heartbeat.
- **Push fan-out lookup (0234)**: `fan_out_push_for_message` runs inside the sender's transaction, so its search for a recent push to bundle with is bounded on `updated_at` (the last column of `push_outbox_burst_idx`). It reads only the 2-minute window instead of every sent push kept for that member and cluster.
- **Manual profile status removed**: live presence (online dots, "here" counts, typing) and the `profile_status` picker were removed from web and mobile. The `profiles.manual_status` column remains in the DB unused; the room keeps a plain member strip with no status indicators.

- **Function privilege lockdown (0218)**: `EXECUTE` is revoked from `PUBLIC` and `anon` on every public function, and from `authenticated` on internal helpers and cron jobs (`notify_staff`, `start_replacement`, `source_candidates`, `maybe_form_cluster`, `close_expired_votes`, and others). Default privileges no longer grant `PUBLIC` execute on new functions, so **every new client-facing RPC needs an explicit `grant execute ... to authenticated`**. `chat-images`, `posts-images`, and `voice-notes` UPDATE/DELETE are limited to the uploader (`owner_id`). `tests/integration/function-privileges.test.ts` guards this.
- **Caller-scoped helpers and private cluster channel (0219)**: RLS policies use `caller_is_blocked_with(other)` and `caller_can_moderate()`, and `is_blocked`, `can_moderate(uuid)`, `can_manage_roles(uuid)`, and `has_platform_role` are no longer callable by signed-in users (they leaked block relationships and staff roles). `get_intro_progress` returns rows only to active members. The `cluster:<id>` Realtime channel is private: a `realtime.messages` policy admits only active members, and a `messages` trigger sends `message_deleted` from the database, so clients never broadcast. The trigger also sends on the public topic for app builds that predate the private channel; remove that send once those builds are retired.

Every table has **Row Level Security enabled**. The frontend never writes tables directly except through Postgres RPC functions or RLS-permitted inserts. Privileged operations live in `security definer` functions guarded by grants, not by trusting the caller.

### Scheduled jobs

Database functions run on a pg_cron schedule: closing expired votes, expiring invitations and lapsed suspensions, expiring calls, watching moderation SLAs, rolling up daily metrics, expiring meetups and pumping meetup reminders, pruning notifications older than 3 days, pruning read receipts older than 90 days, pruning finished email/push outbox rows older than 30 days, pruning pg_cron run history older than 7 days, rebalancing membership via replacement progress, pumping the email and push outboxes (with recovery jobs for rows stuck in `sending`), and the call-room sync safety net. The legacy `intro-deadline` schedule is unscheduled and `check_intro_deadlines()` is a no-op since clusters open at formation. Each schedule is defined in a migration and is idempotent.

## Storage

Media is stored in private buckets and served through short-lived signed URLs, never through the public object URL.

| Bucket | Access rule |
|---|---|
| `chat-images` | readable only by active members of the owning cluster (`is_active_member(cluster_id)`) |
| `avatars` | readable by any authenticated user; each upload stores a 1024px full (`avatar_url`) plus a 256px thumb (`avatar_thumb_url`) |
| `posts-images` | readable only by active members of the owning cluster (`is_active_member(cluster_id)`) |
| `voice-notes` | readable only by active members of the owning cluster (`is_active_member(cluster_id)`); 5 MB cap, up to 2 minute notes, AAC-first (`audio/mp4`, `audio/m4a`) with Opus containers tolerated on ingest |

The browser obtains a signed URL with a short TTL, uses it to render the media, and requests a fresh URL before expiry. Uploads store the bare storage path so URLs are never persisted. See `src/features/avatars.ts`, `src/features/cluster.ts`, `src/features/voice-notes.ts`, and `src/features/posts.ts`.

## Auth

Authentication uses Supabase Auth with email/password and Google OAuth, plus native Sign in with Apple on iOS (the mobile app exchanges the Apple identity token with `signInWithIdToken`). Platform access (member vs moderator vs admin) is layered on top via `user_roles` and the `access.ts` capabilities, not via auth itself; staff workspaces are reachable only with the matching role and capability. Staff can enroll TOTP MFA: once a verified factor exists, the staff asserts require AAL2, while staff without a factor keep working at AAL1 so nobody is locked out. Account deletion leaves the clusters clean: the deleting user departs each cluster before the profile is removed (migration 0028), and `delete-account-storage` removes the caller's stored media under the service-role key. Moderation records survive deletion but are anonymized, because `reports`, `moderation_actions`, and `account_restrictions` reference profiles with `on delete set null` (0052-0053). Role grants cascade with the account instead of being left ownerless (0227).

Bot protection is Supabase Auth CAPTCHA with Cloudflare Turnstile, enforced server-side per project (dashboard Authentication > Bot and Abuse Protection; not in `config.toml`, where `[auth.captcha]` stays disabled for the local stack). Once enabled, every `signUp`/`signInWithPassword`/`resetPasswordForEmail`/`resend` must carry a `captchaToken`. Web sends it from an inline widget (`src/components/TurnstileWidget.tsx`, gated submit, fail-open only when `VITE_TURNSTILE_SITE_KEY` is unset). The native app has no Turnstile SDK, so it solves the challenge in a modal WebView pointed at the public `/auth/mobile-challenge` page (`mobile/src/components/captcha-sheet.tsx`, `EXPO_PUBLIC_WEB_URL` origin) and submits the posted token. The sheet only accepts messages and navigations from the challenge origin, and release builds fail closed when the challenge URL is unset. Design record: [`archive/TURNSTILE_BOT_PROTECTION_PLAN.md`](archive/TURNSTILE_BOT_PROTECTION_PLAN.md).

Email confirmation and password reset links use `token_hash` templates (`supabase/templates/`, mirrored by hand in each hosted project): `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` (or `type=recovery`). They work on any device because nothing depends on a code verifier. On web, the public `/auth/confirm` page (`ConfirmEmailLinkPage`, outside `RequireGuest`) removes the token from the address bar and calls `verifyOtp` only when the user presses the button, so mail scanners that prefetch links cannot spend the token. Recovery continues to `/auth/reset-password`, other types to `/entry`, and an expired or used link shows the `otp_expired` copy. Vercel Analytics drops events on that path (`src/lib/analytics.ts`). With the native app installed, the same URL opens the app through Android App Links and iOS Universal Links (`public/.well-known/`, served as JSON by `vercel.json`); see [`../mobile/README.md`](../mobile/README.md). Each project's Site URL must be the exact host the app claims (`https://www.thesensorium.online` in production, `https://preview.thesensorium.online` on staging): the apex redirects to `www`, and a redirected association file fails verification.

## Security

Security lives in the database, not in the client. The browser holds only the public anon key and is never trusted; Row Level Security and RPC functions are the enforcement point. See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the mental model.

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | yes | public anon (publishable) key |
| `VITE_KLIPY_APP_KEY` | no | KLIPY app key that enables the chat/post GIF picker |
| `VITE_KLIPY_ENDPOINT` | no | KLIPY API base URL (defaults to `https://api.klipy.com/api/v1`); useful for pointing at a mirror in non-production |
| `VITE_GEOCODING_ENDPOINT` | no | Geocoding endpoint override used by Local Radius mode (falls back to keyless BigDataCloud, then raw coordinates) |
| `VITE_TURNSTILE_SITE_KEY` | no | Cloudflare Turnstile site key for auth bot protection; empty means the widget is hidden (local dev only) |
| `VITE_SENTRY_DSN` | no | Sentry DSN for web error reporting; empty disables reporting |
| `VITE_SENTRY_ENVIRONMENT` | no | Sentry environment label (`development`, `staging`, `production`); defaults to the Vite mode |

Source-map upload runs only when `SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN` are present at build time (set them in Vercel for Preview and Production, or export them in the shell for a local build). Without them the build still succeeds, but stack traces stay minified. Error reporting collects no user identity, cookies, headers, request bodies, or URL query parameters, and `src/lib/sentry-scrub.ts` removes emails, tokens, and cookies before an event leaves the browser.

The mobile app uses the `EXPO_PUBLIC_` equivalents (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_KLIPY_APP_KEY`, `EXPO_PUBLIC_KLIPY_ENDPOINT`, `EXPO_PUBLIC_GEOCODING_ENDPOINT`) plus `EXPO_PUBLIC_WEB_URL` (web origin hosting `/auth/mobile-challenge`; required on device builds, empty only for local dev); see [`../mobile/README.md`](../mobile/README.md).

Only the anon/publishable key is used in the clients. All privileged operations run through Postgres RPC functions guarded by Row Level Security. No secrets ship in the client.

Server-side secrets live only in the Edge Function environments and the matching DB rows seeded by the migration workflows:

| Variable | Environment | Used by |
|---|---|---|
| `RESEND_API_KEY` | staging + prod, edge fn env | `send-emails` → Resend |
| `RESEND_FROM` | `no-reply@thesensoriumapp.com` | `send-emails` sender |
| `SENSORIUM_EMAIL_SECRET` | shared, per environment | email DB cron header vs edge fn check |
| `SENSORIUM_PUSH_SECRET` | shared, per environment | push DB cron header vs edge fn check |
| `EXPO_ACCESS_TOKEN` | edge fn env | `send-push` → Expo Push (optional but recommended) |
| `SENSORIUM_CALL_SYNC_SECRET` | shared, per environment | call sync DB wake header vs `sync-call-rooms` check |
| `LIVEKIT_URL` | edge fn env | `create-call-token` (returned to the client as the room URL), `livekit-webhook` and `sync-call-rooms` (RoomService) |
| `LIVEKIT_API_KEY` | edge fn env | `create-call-token` signing, `livekit-webhook` verification, `sync-call-rooms` |
| `LIVEKIT_API_SECRET` | edge fn env | `create-call-token` signing, `livekit-webhook` verification, `sync-call-rooms` |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `APPLE_CLIENT_ID` | edge fn env, set by hand with `supabase secrets set` | `revoke-apple-token`: Sign in with Apple key (.p8 contents), its Key ID, the Apple Team ID, and the app bundle ID `online.thesensorium.app` |

The email workflow also seeds `email_settings.app_url` (cron CTA links) per environment (`https://preview.thesensorium.online` on staging, `https://www.thesensorium.online` on production).

## Local Development

The Supabase CLI starts the full stack in Docker (Postgres, API, Studio, Inbucket, Storage, Realtime) using `supabase/config.toml`. `npm run seed:demo` seeds demo users and a cluster. Run migrations from scratch with `supabase db reset`. See the [README](../README.md#getting-started) for the full local setup.

## CI and Deployment

### Git workflow

Sensorium uses a staging-driven Git workflow with two long-lived branches. `develop` is the shared preview branch; `main` is production.

```
feature/*
    ↓
develop
    ↓
main
```

- **`feature/*`** branches are cut from `develop` and get their own Vercel Preview deployment against the staging Supabase project. They never apply migrations directly.
- **`develop`** is the integration branch. External changes land via pull requests; core maintainers may commit directly. It deploys to the preview environment and applies pending migrations to the staging Supabase project on merge.
- **`main`** is production. Releases always go through a pull request from `develop` into `main`. Merging it deploys the production app and applies pending migrations to the production Supabase project.

### GitHub Actions

Eight workflows validate and deploy:

- **`ci.yml`** (web CI): runs on push and pull requests to `main` and `develop`, and on push to `feature/**`, `fix/**`, and `docs/**`. It skips changes that only touch markdown or `docs/**`. When it runs, it lints, checks legal content and the generated mobile copies, runs unit tests with the v8 coverage gate and the Edge Function tests, builds the web app (artifact uploaded), typechecks mobile, applies migrations to a throwaway local Supabase stack, runs the integration suite, and runs the blocking Playwright E2E suite.
- **`mobile.yml`** (mobile CI): runs when `mobile/**` changes; lints, typechecks, runs `expo-doctor`, and does a production `expo export` for Android.
- **`migration-order.yml`**: runs on every PR into `develop` or `main` and fails if a PR adds a migration numbered at or below the base branch's current maximum, or duplicates a number. It has no path filter so it can be a required check.
- **`migrate-staging.yml`**: applies pending migrations to the **staging** Supabase project on merge/push to `develop`, then deploys `send-emails` + `send-push` + `create-call-token` + `revoke-apple-token` + `delete-account-storage` + `livekit-webhook` + `sync-call-rooms` and sets their secrets (except the Apple ones, set by hand), points the DB crons and the call sync wake at the staging Edge Functions, and seeds `email_settings.app_url`.
- **`migrate-production.yml`**: applies the same migrations to the **production** Supabase project on merge/push to `main`, and does the same edge-function/secret/cron wiring for production.
- **`eas-build.yml`** (manual): builds the mobile app through EAS for a chosen profile/platform, including iOS; requires the `EXPO_TOKEN` secret.
- **`android-apk-build.yml`** (manual): builds an installable release APK in CI and uploads it as an artifact or to Firebase App Distribution; reads `EXPO_PUBLIC_*` values per environment from repository variables and restores `google-services.json` from a secret.
- **`android-aab-build.yml`** (manual): builds the signed release AAB for Google Play, takes an explicit `version-code`, and only produces the artifact; Play Console upload stays manual.

### Deployments

A **single Vercel project** serves the app. `main` deploys to the Production environment against the production Supabase project; `develop` and every `feature/*` branch deploy to Preview environments against the staging Supabase project. SPA rewrites and security headers are defined in `vercel.json`. The rewrite deliberately excludes `/assets/`: those files carry a one-year `immutable` cache header, so a missing one must not be answered with `index.html`. When a code file fails to download (a dropped connection, or a tab left open across a deploy), `src/lib/chunk-recovery.ts` handles Vite's `vite:preloadError` by reloading the page once per failing file while online, and the error screen's "Try again" reloads for these errors. The error is still reported to Sentry. The Content-Security-Policy is enforced. It allows Supabase (`*.supabase.co` over https and wss), LiveKit Cloud (`*.livekit.cloud` and `*.livekit.run` over https and wss), KLIPY, BigDataCloud, Cloudflare Turnstile, and Sentry ingest (`*.ingest.sentry.io` and `*.ingest.de.sentry.io`); images from any https origin plus `data:`/`blob:`; and voice notes from Supabase Storage or `blob:`. Pointing `VITE_SUPABASE_URL`, `VITE_KLIPY_ENDPOINT`, `VITE_GEOCODING_ENDPOINT`, or the `LIVEKIT_URL` edge function secret (returned to the browser by `create-call-token`) at another host means adding it to the policy first. The inline theme script in `index.html` is allowed by hash, and `src/csp-config.test.ts` fails if that script changes without updating the hash, or if an audited origin is dropped.

The order matters: migrations land on staging first, are tested there, and only reach production through a `main` release. Feature branches never apply migrations directly; migration SQL lands on staging only when merged into `develop`, and on production when `develop` merges into `main`.

### GitHub Secrets

The migration workflows are environment-aware and expect the following repository secrets. Add these in **Settings → Secrets and variables → Actions**. Staging and production use **separate Supabase access tokens** so a token leak in one environment cannot touch the other.

**Shared / both environments**

| Secret | Purpose |
|---|---|
| `SUPABASE_PROD_ACCESS_TOKEN` | Supabase personal access token for the production project |
| `SUPABASE_STAGING_ACCESS_TOKEN` | Supabase personal access token for the staging project |
| `SUPABASE_PROD_PROJECT_ID` | Production Supabase project reference |
| `SUPABASE_STAGING_PROJECT_ID` | Staging Supabase project reference |
| `SUPABASE_PROD_DB_PASSWORD` | Production database password for `db push` |
| `SUPABASE_STAGING_DB_PASSWORD` | Staging database password for `db push` |
| `RESEND_API_KEY` | Resend API key for the `send-emails` edge function |
| `SENSORIUM_EMAIL_SECRET` | shared secret between the email DB cron and the edge function |
| `SENSORIUM_PUSH_SECRET` | shared secret between the push DB cron and the edge function |
| `SENSORIUM_CALL_SYNC_SECRET` | shared secret between the call sync DB wake and `sync-call-rooms` |
| `LIVEKIT_URL` | LiveKit server URL for `create-call-token`, `livekit-webhook`, and `sync-call-rooms` |
| `LIVEKIT_API_KEY` | LiveKit API key for the call functions (and the key LiveKit signs webhooks with) |
| `LIVEKIT_API_SECRET` | LiveKit API secret for the call functions |

The LiveKit project also needs a webhook pointing at `https://<project-ref>.supabase.co/functions/v1/livekit-webhook` (LiveKit Cloud: Settings, Webhooks), signed with the same API key, once per environment.

**Mobile**

| Secret | Purpose |
|---|---|
| `EXPO_TOKEN` | Expo access token for `eas-build.yml` |
| `GOOGLE_SERVICES_JSON` | base64-encoded `google-services.json` restored for Android builds |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | optional; base64 service-account key for Firebase App Distribution uploads |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `ANDROID_STORE_PASSWORD` | EAS upload keystore; required for the APK build (which also checks the APK certificate against `public/.well-known/assetlinks.json`), optional for the AAB build (debug-signed with a warning without it) |
| `SENTRY_AUTH_TOKEN` | Sentry organization token for source-map upload in Android builds; the same value belongs in Vercel for web builds |

The APK/AAB workflows read `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_WEB_URL`, and the optional KLIPY/geocoding values from repository variables per environment.

`RESEND_FROM` (`no-reply@thesensoriumapp.com`) is set by the migration workflow, not stored as a secret.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | start the Vite dev server |
| `npm run build` | typecheck then build for production |
| `npm run preview` | preview the production build locally |
| `npm run lint` | run oxlint |
| `npm test` | run the Vitest suite |
| `npm run test:coverage` | run the unit suite and enforce the v8 coverage gate |
| `npm run test:functions` | run the Edge Function unit tests (Node) |
| `npm run test:integration` | run the integration suite against the local Supabase stack |
| `npm run test:watch` | run Vitest in watch mode |
| `npm run test:e2e` | run the Playwright suite |
| `npm run seed:demo` | seed the local database with demo data |
| `npm run seed:showcase` | demo data plus store-screenshot content (photos, chat, posts, notifications); opt-in, not for E2E. `seed:demo` does not remove it: `supabase db reset` then `seed:demo` to go back |
| `npm run seed:chat-history` | demo data plus 400 Aurora chat messages and 66 photos for long-chat scrolling and paging; opt-in, not for E2E |
| `npm run load:chat` | chat-burst load test (default 25 clusters x 8 users x 5 msgs) against local or staging |
| `npm run check:release` | dry-run the `develop` → `main` release merge (touches nothing) |
| `npm run sync:legal` | refresh the legal content pages |

Non-npm helpers live in `scripts/`:

- `scripts/push-local.ps1` - after `supabase db reset`, `push_settings` is re-seeded as inert (`edge_url=null`, `enabled=false`). This script re-points it at the locally served `send-push` Edge Function and starts that worker in the background so the cron pump can drain `push_outbox` again. Only needed when testing push locally. Run from the repo root: `powershell -ExecutionPolicy Bypass -File scripts/push-local.ps1`.
- `scripts/seed-demo.mjs`, `scripts/seed-showcase.mjs`, `scripts/seed-chat-history.mjs`, `scripts/sync-legal.mjs`, `scripts/check-release-merge.mjs` - the implementations behind the npm scripts above.

Mobile scripts live in `mobile/package.json` (`npm start`, `npm run android`, `npm run ios`, `npm test`, `npm run lint`, `npm run sync:db-types`, `npm run sync:db-types:check`). See [`../mobile/README.md`](../mobile/README.md).
