# Archive

This folder holds the per-feature **implementation plans and deep-dives** that were
written while building out shipped features. They are kept for design history and
rationale, not as onboarding material.

**If you are new, you do not need to read these.** The current, canonical behavior
lives in the core docs and in the code:

- [`../ARCHITECTURE.md`](../ARCHITECTURE.md) - how the system fits together
- [`../DESIGN.md`](../DESIGN.md) - the visual system and tokens
- [`../TECHNICAL.md`](../TECHNICAL.md) - the deep technical reference
- [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md) - how to contribute

Reach for an archived doc when you want the *why* and the *trade-offs* behind a
specific feature, or the migration/RPC sequence it introduced. Prefer the code and
the core docs if an archived plan disagrees with reality.

## Contents

Status reflects the feature in the live app, not the doc's original framing.

| Document | Feature | Status |
|---|---|---|
| [`MOBILE_APP_PLAN.md`](MOBILE_APP_PLAN.md) | Member-only Expo/React Native companion app | Shipped |
| [`MOBILE_CALLS_PLAN.md`](MOBILE_CALLS_PLAN.md) | Cluster audio/video calls on mobile | Shipped |
| [`MOBILE_NAV_KEYBOARD_FIX_PLAN.md`](MOBILE_NAV_KEYBOARD_FIX_PLAN.md) | Mobile navigation and keyboard hardening | Partially shipped; the full rewrite is deferred |
| [`MOBILE_STACK_NAVIGATION_PLAN.md`](MOBILE_STACK_NAVIGATION_PLAN.md) | Native stack navigation above the tabs | Shipped |
| [`MOBILE_UI_2026_PLAN.md`](MOBILE_UI_2026_PLAN.md) | Mobile UI refresh | Shipped |
| [`MOBILE_UX_IMPLEMENTATION_PLAN.md`](MOBILE_UX_IMPLEMENTATION_PLAN.md) | Mobile UX gaps (pull-to-refresh, virtualization, haptics, touch targets) | Shipped |
| [`ui-polish-plan.md`](ui-polish-plan.md) | Mobile UI consistency and token polish | Shipped |
| [`CLUSTER_CALLS_PLAN.md`](CLUSTER_CALLS_PLAN.md) | Cluster audio/video calls (web + mobile, LiveKit) | Shipped |
| [`INCOMING_CALL_ALERTS_PLAN.md`](INCOMING_CALL_ALERTS_PLAN.md) | App-wide incoming call ringing and push on mobile | Shipped |
| [`CLUSTER_BACK_NAVIGATION_PLAN.md`](CLUSTER_BACK_NAVIGATION_PLAN.md) | Cluster back navigation on mobile | Shipped |
| [`CLUSTER_LIFECYCLE_SIMPLIFICATION_PLAN.md`](CLUSTER_LIFECYCLE_SIMPLIFICATION_PLAN.md) | Clusters open at formation; introductions become an optional checklist | Shipped (0142-0143) |
| [`CLUSTER_UNREAD_BADGE_PLAN.md`](CLUSTER_UNREAD_BADGE_PLAN.md) | Per-cluster unread chat badges | Shipped (0156) |
| [`CREATED_CLUSTER_PLAN.md`](CREATED_CLUSTER_PLAN.md) | User-created clusters from existing co-members | Shipped (0168) |
| [`CLUSTER_MEETUP_PLAN.md`](CLUSTER_MEETUP_PLAN.md) | Cluster meetups: propose/vote/confirm flow, join, reminders, feedback | Shipped |
| [`CLUSTER_FORMATION_EMAIL_PLAN.md`](CLUSTER_FORMATION_EMAIL_PLAN.md) | Cluster formation emails, one per member, wired to the `cluster_formed` notification | Shipped (0210-0211) |
| [`POSTS_FEATURE_PLAN.md`](POSTS_FEATURE_PLAN.md) | Cluster-scoped posts feed, comments/replies, likes, moderation | Shipped |
| [`POST_COMMENT_MENTIONS_PLAN.md`](POST_COMMENT_MENTIONS_PLAN.md) | Post comment `@`-mentions (composer autocomplete, rendering, `mention` notifications) | Shipped (0207) |
| [`MENTION_EVERYONE_PLAN.md`](MENTION_EVERYONE_PLAN.md) | `@everyone` broadcast mention (inbox + push + email via the `mention` pipeline) | Shipped (0155) |
| [`VOICE_NOTES_PLAN.md`](VOICE_NOTES_PLAN.md) | Cluster-chat voice notes (web + mobile, timer-only players) | Shipped (0200) |
| [`CHAT_PUSH_BUNDLING_PLAN.md`](CHAT_PUSH_BUNDLING_PLAN.md) | One quiet updating notification per cluster | Shipped (0202-0206) |
| [`MUTE_AND_MY_REPORTS_PLAN.md`](MUTE_AND_MY_REPORTS_PLAN.md) | Per-user mute and "My Reports" self-status view | Shipped |
| [`MUTED_AUTHOR_NOTIFICATIONS_PLAN.md`](MUTED_AUTHOR_NOTIFICATIONS_PLAN.md) | Muted-author notification suppression | Shipped (0163) |
| [`BLOCKING_PLAN.md`](BLOCKING_PLAN.md) | Mutual, silent blocking enforced in the database | Shipped (0214-0216) |
| [`STAFF_NOTIFICATIONS_PLAN.md`](STAFF_NOTIFICATIONS_PLAN.md) | Moderator/admin unread badges for reports and appeals | Shipped |
| [`ADMIN_MODERATION_PRODUCTION_PLAN.md`](ADMIN_MODERATION_PRODUCTION_PLAN.md) | Admin and moderation workspace v2 | Shipped (0117-0127) |
| [`ADMIN_MODERATION_EOL_FIX_PLAN.md`](ADMIN_MODERATION_EOL_FIX_PLAN.md) | Restore/reopen and audit policy fixes | Shipped (0128) |
| [`ADMIN_MODERATION_EOL_TEST_PLAN.md`](ADMIN_MODERATION_EOL_TEST_PLAN.md) | Manual browser pass for admin/moderation | Reference |
| [`STAFF_MFA_PLAN.md`](STAFF_MFA_PLAN.md) | Staff TOTP MFA | Shipped (0157, 0170) |
| [`EMAIL_NOTIFICATIONS_APPEALS_PLAN.md`](EMAIL_NOTIFICATIONS_APPEALS_PLAN.md) | Transactional email outbox + in-app appeals | Shipped |
| [`PUSH_NOTIFICATIONS_PLAN.md`](PUSH_NOTIFICATIONS_PLAN.md) | Expo OS-level push notifications + `push_outbox` | Shipped |
| [`NOTIFICATION_DEEP_LINK_PLAN.md`](NOTIFICATION_DEEP_LINK_PLAN.md) | Notification deep links to the target message or comment | Shipped (0162) |
| [`NOTIFICATIONS_SEEN_VS_CLEAR_PLAN.md`](NOTIFICATIONS_SEEN_VS_CLEAR_PLAN.md) | Seen-vs-clear notification center | Shipped (0116, 0133, 0169) |
| [`OPEN_MIX_CLUSTER_PLAN.md`](OPEN_MIX_CLUSTER_PLAN.md) | Open Mix matching mode | Shipped (0131-0132) |
| [`OPEN_MIX_AGE_FILTER_PLAN.md`](OPEN_MIX_AGE_FILTER_PLAN.md) | Optional mutual age filter for Open Mix | Shipped (0191) |
| [`LOCAL_AGE_FILTER_PLAN.md`](LOCAL_AGE_FILTER_PLAN.md) | Optional mutual age filter for Local Radius | Shipped (0190); Local Radius is hidden from the member UI |
| [`LOCAL_RADIUS_IMPROVEMENT_PLAN.md`](LOCAL_RADIUS_IMPROVEMENT_PLAN.md) | Local Radius picker and location flow | Shipped (0164); Local Radius is hidden from the member UI |
| [`GENERATION_CLUSTER_PLAN.md`](GENERATION_CLUSTER_PLAN.md) | Generation 5-year cohort matching mode | Shipped (0146-0147) |
| [`VOTE_COUNT_AND_EARLY_CLOSE_PLAN.md`](VOTE_COUNT_AND_EARLY_CLOSE_PLAN.md) | Vote counts and early close | Shipped (0159) |
| [`IMAGE_OPTIMIZATION_PLAN.md`](IMAGE_OPTIMIZATION_PLAN.md) | Avatar downscaling, thumbnails, and lazy loading | Shipped (0196) |
| [`AVATAR_UPGRADE_PLAN.md`](AVATAR_UPGRADE_PLAN.md) | Dual avatar variants plus crop and quality fixes | Shipped |
| [`MEMBER_PROFILE_DETAIL_UPDATE_PLAN.md`](MEMBER_PROFILE_DETAIL_UPDATE_PLAN.md) | Member profile detail update | Shipped |
| [`MEMBERS_FLAGS_LOCALTIME_PLAN.md`](MEMBERS_FLAGS_LOCALTIME_PLAN.md) | Member flags and local time | Shipped |
| [`EDITABLE_INTRODUCTIONS_PLAN.md`](EDITABLE_INTRODUCTIONS_PLAN.md) | Editable introduction answers | Shipped |
| [`METRICS_TELEMETRY_PLAN.md`](METRICS_TELEMETRY_PLAN.md) | Aggregate success-metrics telemetry and admin dashboard | Shipped (0148-0152) |
| [`SCALABILITY_IMPLEMENTATION_PLAN.md`](SCALABILITY_IMPLEMENTATION_PLAN.md) | Pre-launch performance and scalability review | Partially shipped; see `TECHNICAL.md` for the live hardening |
| [`DARK_MODE_INDIGO_PLAN.md`](DARK_MODE_INDIGO_PLAN.md) | Dark mode and indigo accent | Shipped |
| [`POLISH_PLAN.md`](POLISH_PLAN.md) | Optimistic reactions, password visibility, and related polish | Shipped |
| [`TURNSTILE_BOT_PROTECTION_PLAN.md`](TURNSTILE_BOT_PROTECTION_PLAN.md) | Cloudflare Turnstile bot protection for Supabase Auth | Shipped |
| [`GO_LIVE_FIX_PLAN.md`](GO_LIVE_FIX_PLAN.md) | Pre-launch security and performance fixes | Partially shipped |
| [`ONLINE_STATUS_FIX_PLAN.md`](ONLINE_STATUS_FIX_PLAN.md) | Ephemeral online status fixes | Superseded; live presence was later removed |
| [`WHATS_NEXT_FLOW_PLAN.md`](WHATS_NEXT_FLOW_PLAN.md) | Queue and introduction expectation flow | Superseded; clusters now open at formation with no introduction deadline |

Older plans may contain stale "Status" lines written before the work landed; the
table above is the source of truth for what is live.

## Note on stale paths in migration comments

Migrations are immutable once applied, so comments inside them are never rewritten.
A few therefore point at paths that have since moved or were never standalone:

- Some early migrations reference `docs/ROLE_BASED_ACCESS_PLAN.md`, which was folded
  into the moderation/platform-roles section of [`../TECHNICAL.md`](../TECHNICAL.md)
  and never kept as a standalone file.
- Some migrations (e.g. `0100_push_outbox.sql`) reference plans at their old
  pre-archive paths such as `docs/PUSH_NOTIFICATIONS_PLAN.md`; the files now live
  in this folder.

Those comments are historical; treat the code and the core docs as current.
