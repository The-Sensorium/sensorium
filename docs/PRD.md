# Sensorium - Product Requirements Document

This document defines what Sensorium is, who it is for, and how it should behave. It is the product source of truth: before changing product behavior, read this first. For the technical architecture, see [`ARCHITECTURE.md`](ARCHITECTURE.md); for the visual design, see [`DESIGN.md`](DESIGN.md).

> **Reading this document.** Sensorium is past its original MVP; most core flows
> below are built and live in the app. Sections marked **Open question** are
> backlog questions that are *not* yet decided - they are recorded for context,
> not as current behavior. When the doc and the app disagree, the app and
> [`../README.md`](../README.md) describe what actually ships. Feature deep-dives
> live in [`archive/`](archive/README.md).

**Product Name:** Sensorium

**Tagline:** A new way to make friends.

## Naming Note

Sensorium is inspired by the show Sense8, and that inspiration is fine to reference openly in conversation, marketing, and community communication. What we should avoid is using the show's own coined terminology as actual product naming: feature names, screen labels, or branding. Those terms belong to the show and carry IP risk if baked into the product itself, especially if this grows beyond a volunteer project.

Terms to avoid using as product naming, since they were specifically coined for the show's fictional concept: Psycellium, Sensate, BPO (Biologic Preservation Organization), Whispers, and blockers (in the sense of suppressing the psychic connection).

Terms that are fine to keep using, since they're ordinary English words the show happens to use rather than something it invented: Cluster, visiting, sharing.

If anyone proposes a new feature or screen name going forward, check whether it's a term coined specifically by the show before it goes into the spec. When in doubt, prefer plain language over anything that sounds like it was pulled directly from Sense8's mythology.

---
## Vision

Sensorium is a social platform that helps people form meaningful long-term connections through small permanent groups called Clusters.

Unlike traditional social networks that focus on content, followers, and engagement, Sensorium focuses on conversation, emotional awareness, and shared experiences.

---
## Problem Statement

Existing platforms optimize for broadcasting.
- Instagram optimizes for attention.
- X optimizes for reach.
- Reddit optimizes for discussion.
- Discord optimizes for communities.

None are designed to help a small group of people build genuine long-term friendships.

Sensorium solves this by placing users into permanent clusters of exactly eight people and giving them the tools to build trust, connection, and shared history over time.

---
## Target Audience

Primary
Adults (18+) looking to connect with new people.

Examples:
- Remote workers
- Digital nomads
- People seeking friendships
- People with niche interests
- People feeling socially isolated

---
## Core Concepts

### Cluster

A permanent group of exactly 8 members. Clusters are the primary unit of interaction in Sensorium.

### Matching Modes

Cluster formation is modular across multiple matching modes, each forming its own independent cluster:

| Mode | Description |
|---|---|
| Exact Birthdate | Matched with people born on the same day, month, and year |
| Birth Year + Month | Matched with people born in the same month and year |
| Generation | Matched with people born within the same 5 years |
| Birth Year | Matched with people born in the same year, any month |
| Local Radius | Matched with people within a user selected radius of their location. Radius is one of 10, 50, or 100 km. The queue key uses the located country (from reverse geocode), not profile country, so travelers match locals where they are. Users may optionally set a mutual age range (Any age by default); clusters form only from mutually compatible sets of 8. No ages are displayed for Local Radius |
| Open Mix | First 8 people in line, no location filter (onboarding bridge). Users may optionally set a mutual age range (Any age by default, stored separately from Local prefs); clusters form only from mutually compatible sets of 8 |

A user can be active in multiple clusters at once, each formed via a different mode. For example, someone could be in a Birth Year cluster and a Local Radius cluster at the same time.

Local Radius mode constraint: a user may only have one active Local Radius cluster at a time (one radius), not multiple overlapping radii. They cannot run a tight 10km cluster and a broader 100km cluster simultaneously. Changing radius while queued migrates the queue entry to the new radius key. Age preferences (Any by default) narrow who they can form with and may slow formation; replacement candidates are filtered the same way.

Open question: total cluster cap. Whether there's a maximum number of simultaneous clusters a user can belong to across all modes, or whether it's unlimited, is not yet decided. This affects onboarding UI, server load, and how spread thin a user's attention gets across clusters.

Open question: should Interest based clusters remain as a mode? Beta interest form research showed a clear preference, around 71%, for birth based matching over interest based matching, with several respondents explicitly saying shared interests defeats the purpose of the concept. Worth deciding whether Interest stays in as an optional extra mode or is cut from v1 entirely.

### Thin Pool Handling

> **Not implemented today.** There is no wait/broaden prompt in the app yet. Users
> simply wait in whatever queues they joined and can add or leave modes from the
> Clusters page. The behavior below is the intended design.

If a selected matching mode doesn't have enough people to fill a cluster (for example, very few users share an exact birthdate), the user is presented a choice rather than the system deciding automatically:
- Keep waiting in the current mode's queue, or
- Broaden to a wider mode (Exact Birthdate to Birth Year + Month to Birth Year)

This preserves user intent. Some respondents in the beta form said they would rather wait a long time for a tighter match than be matched quickly with someone far from what they wanted.

### Signals

A way for a member to ask their cluster for help: advice, recommendations, feedback, accountability, or assistance with something specific. This is the closest the app gets to the show's core mechanic, where the cluster comes together and pools whatever skills or perspective each member has to help the one in need.

A member raises a Signal with a short prompt describing what they need, for example "need advice on a job offer" or "could use accountability on a deadline this week." Other cluster members can respond directly in a thread tied to that Signal, separate from general chat, so the request doesn't get lost in ongoing conversation.

A Signal has a simple state: open, in progress, or resolved. The member who raised it marks it resolved once they've gotten what they needed; it isn't auto-closed by time or by vote.

Open question: should Signals support a category tag (advice, recommendation, accountability, practical help) so members can scan what kind of support is being asked for, or should it stay freeform text only for v1?

Open question: should there be a notification specifically for new Signals, separate from regular message notifications, so a genuine ask for help doesn't get buried in chat activity?

---
## User Requirements

Users must:
- Be 18+
- Verify email address
- Choose a display name
- Select full date of birth
- Select a country
- Optionally share location, only if they want to use Local Radius mode

Date of birth cannot be changed after registration.

Open question: the original beta form only asked for birth year to keep signup friction low. Asking for full date of birth at signup is a bigger ask of new users and may affect signup conversion. Worth weighing against the matching flexibility it enables.

---
## User Profile

Required Fields
- Display Name
- Date of Birth (used for matching; birth year may be the only part shown publicly, see open question below)
- Country

Optional Fields
- Profile Photo
- Bio
- Pronouns
- Location (only required if using Local Radius mode)

Users may edit profile information at any time except date of birth.

Open question: should full date of birth be visible to other users, or only birth year, with month and day used internally for matching but not displayed? Beta respondents were comfortable sharing birth year, but full DOB visibility wasn't tested.

---
## Cluster Joining

Users may join any combination of available matching modes, each forming a separate cluster:
- Exact Birthdate
- Birth Year + Month
- Generation
- Birth Year
- Local Radius
- Open Mix (pre-selected in onboarding; single global queue `open`)

Each mode a user opts into puts them in a separate queue for that mode. A user is not required to join all modes. They can start with just one and add others later from the Discovery page.

---
## Queue System

Clusters are formed through queues, one per matching mode per user.

Example:
Birth Year + Month: 1996-March Queue
6 / 8 Members

Clusters are created only when exactly 8 users are available in that specific mode's queue.

No communication is allowed while waiting in queue.

Because users can be in multiple queues at once, the Home and Queue screens need to show queue status per mode, not just a single queue state.

---
## Onboarding Flow

Step 1
User completes profile (display name, full date of birth, country; optional photo, bio, location).

Step 2
User selects one or more matching modes to join.

Step 3
For each selected mode, user joins that mode's queue.

Step 4
Each queue independently reaches 8 members.

Step 5
Cluster is created per mode, independently. A user may have one cluster created while still waiting in another mode's queue.

Step 6
Cluster opens immediately with full access: profiles, chat, calls, Signals, posts, votes, meetups, and notifications.

Step 7
Each member may answer 5 introduction questions at any time (optional checklist; never blocks access and never removes members).

Steps 6 through 7 repeat independently per cluster, since a user may be in multiple clusters at once.

---
## Introduction Questions

Rules:
- Platform defined
- Same questions for all users
- Free text answers only
- All questions mandatory to complete the checklist
- No deadline; incomplete introductions never block access and never remove members

Introduction answers remain permanently visible on user profiles, per cluster.

---
## Identity Model

Members see each other fully from formation:

Visible:
- Display Name
- Country
- Birth Year (or relevant matching detail depending on mode; for example, Local Radius cluster members might see general location instead)
- Profile Photo
- Bio
- Introduction Answers (as each member completes them)

Real names are not required.

---
## Communication

### Cluster Chat

Supported:
- Text Messages
- Message Replies (threaded, Instagram-style)
- @-Mentions (per-member plus `@everyone`, which notifies all other active members)
- Images
- GIFs
- Emoji Reactions
- Voice Notes (up to 2 minutes, recorded in the room with preview before send, played back with a simple player showing elapsed and total time)
- Audio / Video Calls (cluster-scoped, started from the room, powered by LiveKit). Starting a call rings other members in the mobile app wherever they are, with a push notification when the app is in the background.

Not Supported:
- Direct Messages

Open question: with a user potentially in multiple clusters, should there be a unified inbox view across clusters, or fully separate spaces?

---
## Message Features

Users can:
- Send messages
- Edit messages
- Delete messages
- React to messages
- See who has read their messages (read receipts)

Deleted messages are removed for all users.
Edited messages display an "edited" indicator.

### Read receipts

Receipts are sender-only and revealed on demand: the author opens the `⋯` menu
on one of their messages, taps **Info**, and sees a dialog listing who has seen
it ("Seen by") and who hasn't ("Not seen yet").

Each member carries a **read watermark** (`cluster_members.last_read_message_at`)
that advances as they catch up in the room - the same position that clears their
unread chat badge. The first time that watermark passes a message, an immutable
`(message_id, user_id, read_at)` row is written to `message_reads`. So "seen"
means "was caught up to at least this point in the chat", not "opened this exact
message". A member who joined *after* the message was sent is listed under "Not
seen yet" for it permanently - they were never present to read it. The dialog
updates live while open as members read, and each read time stays frozen at first
read.

---
## Cluster Meetups

A way for the cluster to get together in real time, over a call or in person.
Any member proposes 2 to 5 times for the coming week, and each member votes for
one time, changeable until voting closes. The first time to reach 3 votes on the
same slot becomes the meetup, and everyone is notified.

Join opens 10 minutes before the start, with reminders at 24 hours, 15 minutes,
and at start time. Joining checks the member in. During the call the meetup
reads as live with its end time; after the scheduled end it reads as finished.
Proposing the next meetup unlocks once expiry completes the old row.

The proposer can withdraw the proposal while voting is still open. A proposal
that never reaches quorum expires, and the cluster can propose again. Only one
meetup is active per cluster at a time.

---
## Status System

Live presence (online dots, "here" counts, typing indicators) and the manual
status picker (Online, Away, Busy, Invisible) were removed. The room keeps a
plain member strip with no status indicators. Members can still share a
freeform status message (for example working, studying, or traveling).

---
## Cluster Governance

Clusters are community governed.

---
## Replacement Votes

Any cluster member may initiate a replacement vote.

Reasons may include:
- Inactivity
- Toxic behavior
- Poor participation

Voting remains hidden until completed.
Results are revealed after voting closes.
A vote with a decisive majority closes right away instead of waiting for the timer; undecided votes wait for the timer.

Resolved: per-user **mute** shipped as the personal safeguard alongside the vote system (see [Muting and blocking](#muting-and-blocking)). Individual blocking/removal still does not exist; a harassed member can mute the offender immediately while the cluster decides on replacement.

---
## Replacement Process

If a vacancy opens (a member leaves or a replacement vote succeeds):
1. Platform selects the longest-waiting eligible candidate deterministically (same-queue match first, then top-up from the mode).
2. The selected candidate receives an invitation (no cluster voting on candidates).
3. Candidate accepts or declines (72 hours to respond).
4. On decline or expiry, the next eligible candidate is invited automatically.
   A candidate who declines is not invited to that cluster again; expiry stays
   re-invitable.
5. Cycles repeat sequentially until the cluster is back to 8 members.

If accepted:
- Joins cluster
- Receives access to full cluster history
- Existing members get an "X joined the cluster" notification that opens the new member's profile (the joiner is not notified about themselves)

---
## Cluster Leaving

Users may leave at any time.

Upon leaving:
- Cluster vacancy is created
- Replacement process begins

User messages remain in cluster history.

---
## Cooldown Rules

Leaving a cluster triggers a cooldown before joining another cluster of the same mode.

| Mode | Cooldown |
|---|---|
| Open Mix | 3 days |
| Local Radius | 3 days |
| All date modes | 7 days |

Example:
Leaving a Birth Year + Month cluster triggers a 7 day cooldown for that specific mode only. It does not affect other modes the user is in.

Open question: beta research flagged fear of being "stuck" as a top concern. The cooldown is now 7 days for date modes and 3 days for local and open_mix, down from 30 and 7.

---
## Cluster Naming

Clusters may vote to change their name.

Example:
1996 Cluster becomes The Night Owls

Name changes require a cluster vote.

---
## Moderation

### Reporting

Users may report other members and can attach a specific message to a report.

Reasons:
- Harassment
- Hate Speech
- Spam
- Inappropriate Content
- Other

Only one open report may target the same member at a time. Reports are reviewed by platform moderators.

---
### Moderation Queue

Reports enter a shared queue reviewed by moderators and admins.

- An open (unclaimed) report can be claimed by any moderator or admin; claiming locks the case to that assignee.
- A claimed report can be released back to the queue.
- Open views list the soonest SLA deadline first, so overdue and urgent reports lead; staff can switch to newest or oldest first. Closed reports default to newest first.
- Report statuses: `pending` (open, unclaimed), `reviewing` (claimed), `actioned` (resolved with an enforcement action), and `dismissed` (reviewed and closed without action).

---
### Enforcement Actions

Reviewing a report, a moderator can:

- Dismiss it when no action is warranted.
- Hide or restore the reported message. Hiding is reversible; content is never permanently deleted by moderation in this release.
- Issue a warning to the member.
- Suspend the member's account temporarily, up to 7 days; the member is restricted until the suspension expires.
- Administrators can also permanently ban an account. A ban revokes all platform roles, removes the member from active clusters (starting the normal replacement process), and restricts the account permanently.

The case page keeps every decision in one Decision panel beside the evidence: claim the case, then pick one outcome (no action, warning, suspension, or, for admins, permanent ban). The outcome opens a dialog for the message the member will see, the suspension length, and an optional internal note, and the dialog confirms the decision. Once the case closes, the panel offers the next unclaimed report due soonest. The header shows the case facts (severity, deadline, reviewer, escalation); staff who can triage click severity or escalation, and admins click the reviewer, to change it in a small dialog that asks for its own reason. Reassignment picks from a dropdown of active staff.

Moderators cannot take enforcement action against other moderators or admins, and an admin cannot ban or de-role the last remaining active admin.

---
### Account Restrictions

- Suspended and banned accounts can sign in only to a restricted-account screen, where they can see their status and any suspension expiry, sign out, delete their account, or contact support to appeal.
- A suspended account keeps its cluster memberships so the member returns automatically when the suspension expires.
- A permanent ban has no expiry.

---
### Notification to Affected Users

- Members receive an in-app moderation notice when their message is hidden or their account is warned or suspended.
- Banned accounts cannot use the app, so no in-app notice is sent; the restriction is shown on the restricted-account screen.
- Reporters receive an email confirmation when their report is submitted and a generic outcome when it is resolved (dismissed or actioned). The outcome email never contains internal notes, staff identity, or enforcement detail.
- Enforcement actions are also emailed to the affected member (warning, suspension, ban, lift, hidden message). Reporters get a "My Reports" screen (`/settings/reports`) showing their own reports' status and a generic final outcome - never staff identity, internal notes, or enforcement detail.

---
### Email Notifications

- All product email is outbound-only and sent from a single sender: `no-reply@thesensoriumapp.com`. Human support lives at `support@thesensoriumapp.com` (privacy contact, deletion requests, Play listing contact).
- The catalog covers moderation and appeal lifecycles (report confirmation, report resolution, warning issued, message hidden, account suspended, account banned, restriction lifted, appeal received, appeal resolved) plus a cluster formation notice sent to every member when a cluster becomes usable.
- Cluster formation emails are always sent alongside the in-app notice and push. There is no opt-out: the event is rare and follows an action the member already took (joining a queue or accepting an invitation).
- Emails are queued in the database and delivered by a scheduled Edge Function; the app never sends email from the browser.
- Restricted accounts can reach the appeal page from the emails they receive and from the restricted-account screen.

---
### Appeals

- A suspended or banned account may submit an in-app appeal (`/appeal`) explaining why a decision should be reconsidered. Only one appeal may be open at a time per user, and repeat filings are rate-limited (a 4th appeal within 24 hours is blocked); a user whose appeal is resolved may file again later. An active account cannot appeal; a lapsed suspension counts as active, so it cannot.
- Appeals are reviewed and decided by administrators only. Granting an appeal lifts the restriction and restores the account; rejecting keeps it.
- The appellant receives the admin's response by email; the origin of the restriction (moderator identity or internal notes) is never shared.

---
### Audit Log

Every claim, release, dismissal, enforcement action, and platform role change is recorded. The audit log is readable by administrators.

---
### Retention

Reports, internal notes, evidence metadata, and audit actions are retained for 24 months. When a user deletes their account, personal identifiers are detached from these moderation records rather than the audit trail being destroyed.

---
### NSFW Policy

NSFW content is prohibited.

Includes:
- Pornographic content
- Sexually explicit images
- Explicit sexual content

Violations may result in suspension or removal.

---
### Muting and blocking

Individual **mute** is shipped: a member can mute another member, which hides that
person's content (chat messages, posts, comments, signals) for the muter only and
suppresses new notification traffic from them (no inbox rows, no push, no email
for mentions, reactions, post comments/replies, post likes, and plain-chat pushes;
rows created before the mute stay visible). It
is a personal safeguard; it does not remove anyone, change the 8-member
governance model, or affect votes, replacement, or moderation. Muted content is
collapsed rather than vanished, with an inline "Show" reveal. Muted users appear
in Settings, where they can be unmuted.

Blocking (removing or hiding a member from the cluster) is still not supported.
Users may:
- Report
- Mute
- Leave cluster
- Start replacement vote

See the open question under Replacement Votes above; this is the same tension flagged there.

---
## Notifications

User configurable, per type and **per cluster**. The web app has an in-app
notification center (unread badge + `/notifications`); the Android app adds
OS-level push notifications.

Types include:
- All Messages
- Mentions
- Reactions
- Posts, post comments/replies, and post likes
- Votes
- Cluster Invitations
- New Signals
- Cluster formation (a cluster becoming usable; also emailed, with no preference toggle)
- Moderation notices (member-facing) and reports/appeals (staff)

Preferences are stored per cluster, so a member can quiet one cluster without
muting the rest. This resolves the earlier open question about per-cluster
settings.

Notifications are kept for 3 days. Older rows are pruned automatically, so the
center (newest 100) and the unread badge only reflect the last 3 days. Clear
all removes everything immediately.

---
## Discovery

The directory lives on the **Clusters** page (`/clusters`; the old `/discovery`
path redirects there). Users browse available matching modes as tiles, one per
mode. Selecting a mode opens its page (`/discovery/{mode}`) with the queue/join
flow for that mode and a directory of the mode's active clusters. There is no
standalone tabbed `/discovery` page; `/discovery` redirects to `/clusters`.

Discovery tiles show:
- Matching Mode (Exact Birthdate, Birth Year + Month, Generation, Birth Year, Local Radius, Open Mix)
- Number of active clusters currently in that mode

A mode page shows:
- Queue Count for the relevant pool. For Local Radius, the radius they've selected. For birth based modes, their relevant date grouping. For Open Mix, the single global pool.
- Active clusters in that mode: cluster name, status, member count, and formation date only.

Example:
Birth Year + Month: 1996-March
6 / 8 Waiting

Users cannot see queue members, and neither the tiles nor the directory expose cluster
introductions, messages, or membership - only name, status, member count, and formation date.

---
## Success Metrics

Measured on the admin-only `/admin/metrics` dashboard (nightly Postgres rollups; see `TECHNICAL.md` telemetry). Retained means still active with at least 6 members and a message in the last 30 days.

Primary
- Cluster Retention Rate (90 Days) - measured, with 7-day and 30-day interim cohorts until 90 days of history exist.

Secondary
- Messages per Cluster - measured (trailing 30 days, mean overall and per mode).
- Daily Active Clusters - measured live (message or call in the last 24 hours).
- Cluster Replacement Rate - not yet measured.
- Introduction Completion Rate - not yet measured.
- Average number of active clusters per user. Helps gauge whether multi mode matching adds engagement or spreads users too thin. - measured.
- Mode popularity breakdown. Which matching modes actually get used, to validate which to invest further design effort in. - measured (formed, joins, depth, longest wait per mode).


## Screens and user flow

### 1. Application Sitemap

```text
Landing Page
|-- Login
|-- Sign Up
|-- Privacy Policy
`-- Terms

Authenticated Area
|-- Home
|-- Posts (cluster feed + post detail)
|-- Clusters / Discovery (matching modes + mode directory)
|-- Queue Waiting (per mode, can have multiple active)
|-- Cluster
|   |-- Chat (+ audio/video call)
|   |-- Members
|   |-- Signals
|   |-- Votes
|   `-- Settings
|-- Profile
|-- Notifications
|-- Account Settings (+ My Reports, muted members, delete account; theme lives in the app shell header)
|-- Entry / Select-role (staff session role picker)
|-- Restricted account (suspended/banned)
|   `-- Appeal
|-- Moderator workspace (moderator only)
|   `-- Reports queue, case detail
`-- Admin workspace (admin only)
    |-- Reports queue
    |-- Appeals queue
    |-- Platform roles and accounts
    |-- Audit log
    `-- Metrics dashboard
```

---

### 2. Landing Page

Route:

```text
/
```

Purpose:

* Explain Sensorium
* Convert visitors into users

Sections:

#### Hero

```text
Sensorium

A new way to make friends.

Build meaningful friendships through small permanent groups.
```

Buttons:

```text
Join Sensorium
Sign In
```

---

#### How It Works

Card 1

```text
Choose How You Want to Match
```

Card 2

```text
Join a Cluster
```

Card 3

```text
Complete Introductions
```

---

#### Cluster Types

```text
Exact Birthdate
```

```text
Birth Year + Month
```

```text
Generation
```

```text
Birth Year
```

```text
Local Radius
```

```text
Open Mix
```

---

#### FAQ

Questions:

```text
What is a Cluster?
Why exactly 8 people?
How does matching work, and can I choose how I'm matched?
Can I be in more than one cluster at once?
Can I leave a cluster?
```

---

### 3. Sign Up Page

Route

```text
/auth/signup
```

Fields

```text
Email
Password
Confirm Password
```

Buttons

```text
Create Account
Continue With Google
```

Success

```text
Verify your email address.
```

Redirect:

```text
/auth/verify-email
```

---

### 4. Login Page

Route

```text
/auth/login
```

Fields

```text
Email
Password
```

Actions

```text
Login
Forgot Password
Google Login
```

---

### 5. First-Time Onboarding

Route

```text
/onboarding
```

Only shown once.

---

#### Step 1

Profile Setup

Fields

```text
Display Name
Date of Birth
Country
Pronouns (optional)
```

Validation

```text
18+
Date of Birth immutable
```

---

#### Step 2

Profile Customization

Optional

```text
Photo
Bio
```

---

#### Step 3

Matching Mode Selection

Section:

```text
How would you like to be matched?
Select one or more.
```

Toggles (multi-select)

```text
Exact Birthdate
Birth Year + Month
Generation
Birth Year
Local Radius
Open Mix (pre-selected)
```

Validation:

```text
Must select at least one.
```

---

#### Step 4

Local Radius Setup

Only if Local Radius mode selected.

Fields

```text
Share Location
Select Radius (e.g. 10km / 50km / 100km)
```

---

#### Step 5

Review

Summary

```text
Display Name
Date of Birth
Country
Selected Matching Modes
```

Button

```text
Join Queue(s)
```

---

### 6. Home Page

Route

```text
/home
```

Purpose:
Overview across all active clusters and queues.

Layout

Top

```text
Sensorium
Notifications
Profile
```

Body

```text
Your Clusters
```

Cards

Example

```text
1996-March Cluster (Birth Year + Month)

8 Members
23 Unread Messages
```

Example

```text
Local Radius Cluster, 25km (San Francisco)

6 Members
5 Unread Messages
```

Example

```text
Birth Year Cluster, 1996

Queued: 5/8
```

Bottom

```text
Explore More Matching Modes
```

---

### 7. Discovery Page

Canonical route is `/clusters` (tile directory). `/discovery` redirects to
`/clusters`; per-mode pages live at `/discovery/{mode}`.

Mode tiles

```text
Exact Birthdate
Birth Year + Month
Generation
Birth Year
Local Radius
Open Mix
```

---

#### Exact Birthdate

Card

```text
March 14, 1996

Waiting: 3/8
```

---

#### Birth Year + Month

Card

```text
1996-March

Waiting: 6/8
```

---

#### Birth Year

Card

```text
1996

Waiting: 5/8
```

---

#### Local Radius

Card

```text
Within 25km of San Francisco

Waiting: 6/8
```

Setup if not already configured:

```text
Set Your Radius
```

Actions

```text
Join
```

---

### 8. Queue Page

Route

```text
/queue/{queueId}
```

Purpose

Waiting room. A user may have multiple of these active simultaneously, one per mode joined.

Content

```text
Birth Year + Month Cluster (1996-March)

Waiting For Members

6 / 8
```

Progress bar

```text
[######--]
```

Note

```text
What happens next
- We'll notify you once 8 are in and your cluster forms.
- Jump straight into the conversation once your cluster forms.
- Answer the 5 intro questions when you're ready.

You can browse or join other matching modes while you wait.
```

Actions

```text
Leave Queue
```

Realtime updates

```text
6/8
7/8
8/8
```

---

### 9. Cluster Created Page

Route

```text
/cluster-created
```

Content

```text
Your Cluster Is Ready
```

Members list

```text
CodeNomad
TokyoReader
MountainFox
...
```

Button

```text
Open your cluster (primary, goes to the room)
Or answer the intro questions first (secondary link)
```

---

### 10. Introduction Page

Route

```text
/cluster/{id}/introductions
```

No countdown and no deadline; introductions are an optional in-cluster
checklist that never blocks access. Saving returns to the room; there is no
waiting screen.

Questions

Q1

```text
What do you do?
```

Q2

```text
What are your hobbies?
```

Q3

```text
What are you working toward right now?
```

Q4

```text
What is something people often misunderstand about you?
```

Q5

```text
What are you hoping to get from this cluster?
```

Button

```text
Submit Introductions
```

---

### 11. Waiting For Others Page (retired)

Route `/cluster/{id}/waiting` is a compatibility redirect to the room. Clusters
open at formation with full access; there is no 5/8 waiting gate.

---

### 12. Cluster Page

Route

```text
/cluster/{id}
```

Default Tab

```text
Chat
```

Tabs

```text
Chat (default)
Members
Signals
Votes
Settings
```

---

### 13. Chat Tab

Content

Messages

```text
User
Timestamp
Message
Reactions
Reply thread
```

Composer

```text
Message Box
Reply
Upload Image
GIF Picker
Send
```

Features

```text
Edit
Delete
React
Reply
@-mentions (including `@everyone`)
Audio / Video Call (start or join from the room; mobile members are alerted app-wide)
Read receipts (Info on your own message)
```

Presence

```text
Online members
Typing indicator
Live call banner (join)
```

---

### 14. Members Tab

Shows all 8 members.

Card

```text
Photo
Display Name
Country

Status
Availability
```

Actions

```text
View Profile
```

---

### 15. Member Profile Page

Route

```text
/profile/{userId}
```

Sections

Header

```text
Photo
Display Name
Country
Bio
```

Introduction Answers

```text
Q1 Answer
Q2 Answer
...
```

---

### 16. Signals Tab

Route

```text
Cluster > Signals
```

Content

```text
Signals
```

Active Signals list

```text
"Need advice on a job offer" - CodeNomad
Open

"Could use accountability this week" - TokyoReader
In Progress
```

Resolved Signals (collapsed by default)

```text
"Recommend a good therapist" - MountainFox
Resolved
```

New Signal

```text
Raise a Signal
What do you need help with?
```

Signal Detail Page

Route

```text
/cluster/{id}/signals/{signalId}
```

Content

```text
Signal Prompt
Raised By
Status: Open / In Progress / Resolved
```

Thread

```text
Replies from cluster members
```

Actions

```text
Reply
Mark Resolved (raiser only)
```

---

### 17. Votes Tab

Route

```text
Cluster > Votes
```

Sections

Active Votes

Past Votes

---

Vote Card

```text
Replace Member?

Ends In:
48 Hours
```

Buttons

```text
Yes
No
```

---

Candidate voting (`select_candidate`) is retired: the UI hides legacy
`select_candidate` votes instead of rendering a ballot. Replacement invites the
longest-waiting eligible candidate deterministically with no cluster vote on
candidates.

---

### 18. Cluster Settings

Route

```text
Cluster > Settings
```

Actions

```text
View Cluster Details
Start Vote
Leave Cluster
```

Name Change

```text
Suggest Cluster Name
```

Triggers vote.

---

### 19. Posts

Route

```text
/posts
/posts/{postId}
```

A cluster-scoped feed reached from the top nav, separate from the cluster room. A
member picks one of their clusters at a time and sees its posts; a post is visible
only to that cluster's active members.

Content

```text
Post (optional title, text, optional image or GIF)
Heart likes
Comments and replies (one threaded level; a reply to a reply is prefixed @name; @-mentions of members and @everyone, with suggestions as you type)
```

Composer

```text
Title (optional)
Text
Upload Image or GIF
Post
```

Actions

```text
Like
Comment
Reply
Edit (author; an edited comment shows an "edited" marker)
Delete (author)
Report (member)
Hide / Restore (moderator)
```

---

### 20. Notifications Page

Route

```text
/notifications
```

Items (stored types also include replacement, queue updates, unlocks, and staff `report_new` / `appeal_new` notices)

```text
Vote Started
Reaction Received
Post Comment / Reply
Post Like
Cluster Formed
Invitation Received
Moderation Notice
```

Actions

```text
Mark Read
Mark All Read
```

---

### 21. Account Settings

Route

```text
/settings
```

Sections

Profile

```text
Photo
Display Name
Bio
Pronouns
```

Matching Modes

```text
Manage Active Matching Modes
Add a New Mode
Leave a Mode
```

Status

```text
Current Status
```

Availability

```text
Available
Busy
Do Not Disturb
```

Appearance

Theme (Light / System / Dark) is a segmented control in `/settings`, and also
in the app shell header and on public pages.

Notification Preferences (per cluster; post activity is two separate toggles)

```text
Messages
Mentions
Reactions
Posts, post comments/replies (`post_comment`)
Post likes (`post_like`)
Votes
Invitations
New Signals
```

Safety

```text
Muted members (own page, unmute)
Blocked members (own page, unblock)
My Reports (status of reports you filed)
```

Account

```text
Logout
Delete Account
```

---

## End-to-End User Flow

```text
Landing
down
Signup (email/password or Google)
down
Verify Email
down
Onboarding (profile + select one or more matching modes)
down
Join Queue(s), one per mode selected
down
[Per mode, independently:]
Wait For 8 Members
down
Cluster Created (opens immediately with full access)
down
Answer the 5 intro questions at any time (optional checklist, never a gate)
down
Chat, Calls, Posts, Signals
down
Build Relationships
down
Votes
down
Cluster Evolves
down
Years Of Shared History

[User may add or remove matching modes at any time from the Clusters/Discovery page and Settings, repeating the per-mode flow above independently for each]

[Staff only: users holding a moderator or admin platform role can switch to a
staff workspace (Reports, and for admins Appeals/Roles/Audit) from the session
role picker.]
```

---

## Open Decisions for the Team

This section pulls together every open question flagged above, in one place, for the product and strategy channel to work through:

1. Total cap on simultaneous clusters per user. Capped or unlimited? **Open.**
2. Should Interest based clusters remain as a mode, given research showed a preference against them? **Open.**
3. Full date of birth at signup vs. birth year only. Is the added matching flexibility worth the extra friction? **Open.**
4. Should full date of birth be visible to other members, or kept private and only used internally for matching? **Open.**
5. Unified inbox across multiple clusters, or fully separate per cluster spaces? **Open** - clusters are still fully separate spaces.
6. Should individual blocking or muting exist alongside the vote to remove system, given safety was the top user concern? **Resolved** - per-user mute shipped; blocking (removal) still does not exist.
7. Is the 30 day leave cooldown still the right length now that users likely have other active clusters to fall back on? **Open.**
8. Should Signals support category tags, or stay freeform text only? **Open** - Signals are freeform text today.
9. Should new Signals trigger a distinct notification, separate from regular chat activity? **Resolved** - Signals participate in the notification center and per-cluster preferences.
