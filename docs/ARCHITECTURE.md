# Sensorium Architecture

This document gives a high-level overview of how Sensorium is organized. It is written for new contributors: reading it should take 10-15 minutes and leave you with a mental map you can use before diving into the code.

For the deeper implementation detail (exact libraries, config, schema internals, migration mechanics, and deployment), see [`TECHNICAL.md`](TECHNICAL.md). The recommended reading order is in the [README](../README.md#documentation) and the [docs index](README.md).

## 1. Architecture Overview

Sensorium is a React single-page application that talks to Supabase for everything server-side. The browser renders the UI and calls Supabase directly; there is no custom backend application server in between. A member-only Expo/React Native app for Android and iOS (`mobile/`) sits alongside the SPA and talks to the same Supabase backend with the same accounts; only the frontend differs.

```mermaid
flowchart TB
    User([User]) --> SPA["React SPA"]
    SPA --> Router["React Router"]
    Router --> Query["TanStack Query"]
    Query --> Supabase["Supabase"]
    subgraph Supabase
        Auth["Auth"]
        DB["Postgres"]
        RT["Realtime"]
        Store["Storage"]
    end
```

Each layer has a single, clear responsibility:

| Layer | Responsibility |
|---|---|
| **React SPA** | Renders the UI. Owns component tree, state, and styling. |
| **React Router** | Maps URLs to pages and enforces access via route guards (guest, authenticated, onboarded, active-account, restriction, and staff capability). |
| **TanStack Query** | Fetches and caches server state; keeps the UI in sync with Supabase without manual bookkeeping. |
| **Supabase Auth** | Email/password, Google OAuth, and (on iOS) Sign in with Apple. Staff can enroll TOTP MFA. The SPA holds only the public anon key; everything privileged runs server-side. |
| **Supabase Postgres** | The source of truth. All data lives here and is guarded by Row Level Security (RLS). |
| **Supabase Realtime** | Pushes live database changes (chat messages, notifications) to subscribed clients. |
| **Supabase Storage** | Private file buckets for chat images, voice notes, avatars, and post images, served via short-lived signed URLs. |

## 2. Repository Structure

The repository is organized so the frontend and backend live side by side, with docs and tests close to what they describe.

| Path | Purpose |
|---|---|
| `src/` | All frontend source code. |
| `src/app/` | The app skeleton: router, providers, auth context, access guards, and page layouts. |
| `src/pages/` | One component per route/page, composed from shared and feature components. |
| `src/components/` | Reusable UI: avatars, modals, cards, pickers, navigation chrome. |
| `src/features/` | Domain logic: matching, cluster, cluster-calls, created-clusters, introductions, signals, votes, meetups, notifications, moderation (including blocking), admin-moderation, admin-accounts, metrics, appeals, posts, posts-badge, discovery, access, avatars, mentions, gifs, voice-notes, staff-mfa, realtime. One module per domain, with its hooks and tests. |
| `src/lib/` | Shared utilities: the typed Supabase client, modes, theme, geo/country data, image helpers, audio, links, time zones, date/time helpers, device, error handling, query retry, Turnstile, document-title/online hooks, and constants. |
| `mobile/` | The Expo/React Native Android and iOS app. Its own router (`app/`) and mirrors of the shared feature modules (`src/features/`). Member-only; staff surfaces stay web-only. |
| `supabase/migrations/` | The entire database schema as ordered SQL files (the single source of truth for the backend). |
| `supabase/functions/` | Edge Functions: `send-emails` (Resend), `send-push` (Expo), `create-call-token`, `livekit-webhook`, and `sync-call-rooms` (LiveKit), `revoke-apple-token` (Apple token revoke), and `delete-account-storage` (account media cleanup), plus shared helpers and email templates. |
| `docs/` | Product, design, and technical documentation; `docs/archive/` holds design records for shipped features. |
| `public/` | Static assets served as-is (favicons, logo). |
| `tests/integration/` | Backend integration suite that exercises RLS and RPC behavior against a local Supabase stack. |
| `e2e/` | End-to-end Playwright specs that drive the app through real browser flows. |
| `scripts/` | Development/ops helpers: the demo/showcase/chat-history seeders, the chat load test, the release-merge dry run, and legal-content sync. |

Don't memorize the tree; this is just a map. Files live where their concern lives, and you can find most things by name.

## 3. Application Flow

The product is a journey. A user lands, authenticates, gets matched, and lands in a permanent cluster. Following one user end to end shows how the pieces connect:

```mermaid
flowchart TD
    A[Landing Page] --> B[Authentication]
    B --> C[Onboarding]
    C --> D[Matching Queue]
    D --> E[Cluster Formation]
    D --> C2[Create a Cluster]
    E --> F[Open Cluster]
    C2 --> F
    F --> G[Chat, Calls, Signals, Posts, Notifications, Governance, Meetups, Settings]
    F --> H[Introductions Checklist]
```

- **Landing Page**: public marketing page with no auth required.
- **Authentication**: signup, login, email verification, and password reset.
- **Onboarding**: profile setup before the user can enter queues.
- **Matching Queue**: the user opts into up to five visible matching modes (Local Radius remains in the backend but is hidden from the UI); each queues them separately.
- **Cluster Formation**: when a queue mode reaches eight ready people, a cluster is formed - and opens immediately.
- **Create a Cluster**: a member can also bring people they have already shared a cluster with into a new cluster. The creator plus invitees activate at three confirmed members and grow to eight.
- **Open Cluster**: members get chat (including voice notes), audio/video calls, Signals, posts, votes, meetups, blocking, and notifications from formation. No locks, no deadlines, no removal for unfinished intros.
- **Introductions Checklist**: a shared five-question intro stays answerable at any time as an optional in-cluster checklist (progress nudge, never a gate).
- **Restriction & Appeal**: a moderated suspension/ban shows on the restricted-account screen, where the member may open one in-app appeal (`/appeal`). Admins review the queue (`/admin/appeals`) and decide; the outcome emails the appellant and lifts the restriction when accepted.

The routing guards in `src/app/` enforce this order: guests can't reach onboarding, un-onboarded users can't reach the app, and cluster features require membership. Restricted accounts reach only the appeal page until restored.

## 4. Frontend Architecture

The frontend is a feature-first React app built on a small set of opinionated tools.

- **React 19**: components and hooks. State is kept local and small; server state is pushed to TanStack Query.
- **React Router**: declarative routes in `src/app/router.tsx`, with layout components (`AppShell`, `PublicLayout`, `ClusterLayout`, `ModeratorLayout`, `AdminLayout`) and guard components (`RequireAuth`, `RequireGuest`, `RequireOnboarded`, `RequireActiveAccount`, `RequireCapability`, `RequireRestricted`, `RequireSessionRole`, `RequireMemberShell`) that redirect based on auth, onboarding, restriction, and staff capability state. `SessionRoleEntry` and the staff MFA gate keep staff in the right shell and send staff with an enrolled authenticator through `/mfa-verify`.
- **TanStack Query**: every server read goes through a feature module in `src/features/`, which exposes hooks that wrap TanStack Query. Components call hooks; they never talk to Supabase directly.
- **Supabase client**: a single typed client instance in `src/lib/supabase.ts`, with a generated TypeScript type for the database.

Responsibilities are separated by layering:

- **Pages** compose features and components. They contain routing-specific logic only.
- **Feature modules** own one domain (e.g. matching). Each exposes data hooks, realtime subscriptions, and mutations. This is where business-facing frontend logic lives.
- **Components** are reusable and mostly presentational, driven by props and the hooks they're given.
- **Lib** holds pure utilities and cross-cutting concerns (theme, modes, utils) with no page awareness.

This keeps components small and focused, prevents duplicated logic, and makes a feature findable by name.

## 5. Backend Architecture

There is no application server. Supabase provides every backend service, and the frontend talks to it directly using only the public anon key.

- **Authentication**: email/password and Google OAuth on web, plus native Sign in with Apple on iOS. The anon key can initiate auth flows but nothing privileged. Staff can enroll TOTP MFA, and staff asserts require an AAL2 session once a verified factor exists.
- **PostgreSQL**: the database is the single source of truth. All tables, functions, policies, and scheduled jobs are defined in `supabase/migrations/`.
- **Row Level Security**: every table has RLS enabled. Users only ever see rows they're allowed to; the frontend never bypasses this.
- **RPC Functions**: privileged operations are exposed as Postgres functions (often `security definer`) and called via `.rpc()`. This is how the frontend performs actions it isn't allowed to do with direct row writes.
- **Storage**: private buckets for chat images, voice notes, post images, and avatars. Files are served through short-lived signed URLs, never through public object URLs.
- **Realtime**: the SPA subscribes to database changes (chat, notifications) and reacts live.
- **Scheduled Jobs**: pg_cron runs database functions on a schedule (e.g. closing expired votes, expiring invitations and meetups, rebalancing membership, pumping the email and push outboxes, and pruning retention tables).
- **Edge Functions**: stateless workers around the DB. `send-emails` and `send-push` are invoked by their cron-driven outbox pumps - and only by them, guarded by a shared secret - claim queued rows under the service-role key, and forward to Resend and Expo respectively. `create-call-token` mints short-lived LiveKit tokens for cluster calls, verifying membership before it does. `livekit-webhook` receives LiveKit's signed webhooks and releases the seat of anyone who dropped out of a call; `sync-call-rooms` is woken by the DB, like `send-push`, to close LiveKit rooms and remove participants when the DB ends a call or releases a seat. `revoke-apple-token` revokes the Apple token when an Apple account is deleted, and `delete-account-storage` deletes the caller's stored media under the service-role key before account deletion. The DB is the source of truth; the functions hold no state.

The important mental model: **security lives in the database, not in the client**. The browser is untrusted; RLS and RPC functions are the enforcement point.

## 6. Database Philosophy

The database is designed deliberately and treated as part of the product, not an afterthought.

- **Database-first design**: schema, permissions, and behavior are defined in SQL and versioned with the app.
- **Every change is a migration**: the schema evolves only through new ordered files in `supabase/migrations/`.
- **Never edit an applied migration**: once a migration has run, it's immutable; changes come as new migrations on top.
- **RLS on every table**: there is no unprotected table. Access is granted by policy, per row.
- **Business logic lives in SQL/RPC where appropriate**: operations that cross trust boundaries (matching, votes, replacement, account deletion) are implemented as database functions guarded by grants, rather than trusting client-side checks.

This philosophy is why backend changes tend to be migration + integration-test shaped: the integration suite exercises RLS and RPC behavior directly.

## 7. Development Workflow

Sensorium uses a staging-driven Git workflow with two long-lived branches.

```mermaid
flowchart LR
    Feature["feature/*"] --> Develop["develop"]
    Develop --> Preview["preview.thesensorium.online"]
    Develop --> Main["main"]
    Main --> Production["www.thesensorium.online"]
```

- **`feature/*`**: short-lived branches cut from `develop`, one per unit of work. Each gets its own Vercel Preview deployment against the staging Supabase project.
- **`develop`**: the shared staging branch. External contributors land work via pull requests; core maintainers may commit directly. It auto-deploys to **preview.thesensorium.online**.
- **`main`**: production. Releases are always a pull request from `develop` into `main`. Direct pushes are prohibited; it deploys to **www.thesensorium.online**.

Contributors never branch from `main`, never open PRs directly into `main`, and never push directly to `main`. See [`CONTRIBUTING.md`](../CONTRIBUTING.md) for the full contributor workflow and [`TECHNICAL.md`](TECHNICAL.md#ci-and-deployment) for the pipelines in detail.

## 8. Deployment Architecture

A single Vercel project serves the app with two environments, backed by two Supabase projects (one per environment, fully isolated).

| Environment | Branch | Vercel | Supabase |
|---|---|---|---|
| Production | `main` | Production deployment | Production project |
| Preview | `develop` | Preview deployment | Staging project |
| Feature previews | `feature/*` | Individual Preview deployments | Staging project |

Production and staging are always isolated: different Vercel environments, different Supabase projects, separate credentials. Feature branches share the staging Supabase project but get their own frontend preview. The mobile app is not served by Vercel: Android builds come from EAS and the APK/AAB CI workflows, and iOS builds come from EAS and TestFlight. Both point at the same production/staging Supabase projects as the web app.

## 9. CI/CD Overview

The pipelines validate every branch and release changes in a controlled order. GitHub Actions handles it; for the exact steps and secrets, see [`TECHNICAL.md`](TECHNICAL.md#ci-and-deployment).

- **Web CI (`ci.yml`)**: runs on push/PR to `main` and `develop`, and on push to `feature/*`, `fix/*`, and `docs/*`. It skips changes that only touch markdown or `docs/**`. When it runs, it lints, checks legal content and the generated mobile copies, runs unit tests with a coverage gate and the Edge Function tests, builds the web app, typechecks mobile, applies migrations to a throwaway local Supabase stack, runs the integration suite, and runs the blocking Playwright E2E suite.
- **Mobile CI (`mobile.yml`)**: runs when `mobile/**` changes; lints, typechecks, runs `expo-doctor`, and does a production `expo export` for Android.
- **Migration order (`migration-order.yml`)**: runs on every PR into `develop` or `main`; fails when a PR adds a migration numbered at or below the base branch's current maximum, or duplicates a number.
- **Staging migration (`migrate-staging.yml`)**: on merge/push to `develop`, applies pending migrations to the staging Supabase project. Feature branches never apply migrations directly; migration SQL is applied only once the PR lands on `develop`.
- **Production migration (`migrate-production.yml`)**: on merge/push to `main`, applies the same pending migrations to the production Supabase project.
- **Mobile builds (`eas-build.yml`, `android-apk-build.yml`, `android-aab-build.yml`)**: manual workflows that build the mobile app through EAS, produce a CI-built APK artifact for side-loading or Firebase App Distribution, or build the release AAB for Google Play.

The order matters: migrations land on staging first, are tested there, and only reach production through a `main` release.

## 10. Design Principles

These are the principles that shape every part of the codebase. If you're unsure how to build something, let these guide you.

- **Feature-based organization**: code lives near the feature it belongs to (`src/features/`), so a domain is findable and self-contained.
- **Type safety**: strict TypeScript end to end, including a typed database client.
- **Small, focused components**: components do one thing and are composed rather than grown.
- **No duplicated logic**: shared behavior lives in lib or feature modules and is reused, not copied.
- **Composition over inheritance**: React components and hooks are composed.
- **Single source of truth for business logic**: product behavior lives in one authoritative place, whether that's a feature module or a database function.
- **Security through Row Level Security**: the database is the enforcement point; the client is never trusted.
- **Production and staging are always isolated**: separate environments and databases, so staging changes never leak into production.
- **Documentation is part of the product**: the docs (`DESIGN.md`, `TECHNICAL.md`, this file) are kept current as the single source of truth alongside the code.
