# Contributing to Sensorium

Thanks for wanting to contribute. Sensorium is a small, carefully scoped project, so before you write code, please read this guide and the docs. It will save both you and the maintainers time.

## Table of Contents

- [Before you start](#before-you-start)
- [Project overview](#project-overview)
- [Setting up a development environment](#setting-up-a-development-environment)
- [Finding something to work on](#finding-something-to-work-on)
- [Development workflow](#development-workflow)
- [Preview environment](#preview-environment)
- [Release process](#release-process)
- [Branch protection](#branch-protection)
- [Code style and conventions](#code-style-and-conventions)
- [Database and migrations](#database-and-migrations)
- [Testing](#testing)
- [Pull requests](#pull-requests)
- [Code of Conduct](#code-of-conduct)

## Before you start

Read these before opening an issue or a pull request. The recommended order is in the [README](README.md#documentation) and the [docs index](docs/README.md):

1. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) - the high-level architecture. Read this first for a mental map of how the system fits together.
2. [`docs/DESIGN.md`](docs/DESIGN.md) - the visual design system. Do not introduce new palettes, typefaces, or radii outside the documented tokens.
3. [`docs/TECHNICAL.md`](docs/TECHNICAL.md) - the technical reference: schema, and how migrations, RLS, realtime, and storage fit together.

Design records for shipped features live in [`docs/archive/`](docs/archive/README.md). They are not required reading - reach for one only when you want the *why* behind a specific feature.

## Project overview

Sensorium places each user into a lasting cluster. Queue matching forms a group of exactly eight, and members can also create a cluster from people they have already met (three confirmed members to activate, up to eight). Clusters get realtime chat (including voice notes), a posts feed, calls, meetups, an optional introduction checklist, Signals (requests for help), and community governance through votes. The web frontend is a React 19 SPA (Vite + TypeScript + Tailwind v4); the Android and iOS app is an Expo/React Native companion (`mobile/`). Both are backed by Supabase (Postgres, Auth, Storage, Realtime). See the [README](README.md) for the full feature list and quick start.

## Setting up a development environment

Follow the [Getting Started](README.md#getting-started) section of the README to install dependencies, start the local Supabase stack, and run the app.

If the database changes under you, rebuild it from scratch and reseed:

```bash
supabase db reset
npm run seed:demo
```

> **Realtime note:** if chat or presence does not flow after changing realtime migrations, run `supabase stop && supabase start` so the realtime server reconnects.

## Finding something to work on

- Check the [issues](https://github.com/The-Sensorium/sensorium/issues) tab for `good first issue` and `help wanted` labels.
- If you have a feature in mind that isn't already an issue, [open an issue](#opening-an-issue) to discuss it first.

## Development workflow

This project uses a **staging-driven** Git workflow. All work starts from `develop`; `main` is reserved for production releases.

```
feature/*
    ↓
develop
    ↓
main
```

**External contributors** create a feature branch from `develop` and open a pull request into `develop`. **Core maintainers** may commit directly to `develop` when collaborating. Production releases always go through a pull request from `develop` into `main`; direct pushes to `main` are prohibited.

1. **Open an issue first.** Discuss the change before opening a pull request, especially anything that touches the schema, RLS, or realtime contracts. This is a small project; the maintainers want to keep the surface area intentional.
2. **Create a branch from `develop`.** Never branch from `main`:

   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feature/my-feature   # or fix/..., docs/...
   ```

   Use a short, descriptive branch name, e.g. `feat/signal-reactions`, `fix/avatar-upload`, `docs/contributing`.
3. **Make your changes.** Keep them focused on the issue. Try to keep the diff reviewable.
4. **Add tests.** Changes to logic should come with unit tests; changes that cross the database boundary should come with integration tests where feasible.
5. **Commit and push your branch**, then open a pull request that targets `develop`:

   ```bash
   git push -u origin feature/my-feature
   ```

   ```
   feature/my-feature
             ↓
   develop
   ```

6. **Run the checks below locally** before pushing.

Never open a pull request directly into `main`, and never push directly to `main`.

### Opening an issue

Use the issue templates when they exist. Include enough context to reproduce the problem or to understand the proposed change: steps, expected vs. actual behavior, and relevant screenshots or error output.

### Commit style

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add signal reactions
fix: correct avatar upload rotation
docs: update migration numbering
test: cover vote cooldown edge case
chore: bump dependencies
```

A scope is welcome for larger areas, e.g. `feat(cluster): ...`. Keep each commit focused on a single logical change.

### Pre-push checks

```bash
npm run lint
npm run test:coverage
npm run test:functions
npm run build
```

Skip `test:coverage` only when no new functionality is added (docs, comments, copy, styles, themes); `lint`, the affected tests, and `build` are enough. Docs-only changes also skip `build`, since CI skips markdown/docs-only changes.

If you changed migrations, also run:

```bash
supabase db reset          # confirm a clean, lint-free database build
npm run test:integration   # integration suite against the fresh stack
```

If you changed a web file that `mobile/scripts/sync-db-types.mjs` copies, also run:

```bash
node mobile/scripts/sync-db-types.mjs --check
```

Commit the regenerated mobile copies if the check fails.

If you changed mobile code, also run from `mobile/`:

```bash
npm run lint
npx tsc --noEmit
npm test
```

> **Mobile gotcha:** `npm run sync:db-types` generates many `mobile/src/lib` and `mobile/src/features` files from the web `src/`; do not hand-edit those, or they will be overwritten. `mobile/src/features/realtime.ts` is pinned and reconciled by hand. See [`mobile/README.md`](mobile/README.md).

E2E changes are validated in CI; you can run them locally with `npm run test:e2e` after `supabase start` and `npm run seed:demo` on a database that has not had `npm run seed:showcase` or `npm run seed:chat-history` (reset with `supabase db reset` if it has; it runs two Playwright projects: desktop chromium and a mobile viewport).

## Preview environment

The shared preview environment lives at **https://preview.thesensorium.online** and reflects the latest state of `develop` against the staging Supabase database and its seeded data. Every `feature/*` branch also gets its own Vercel Preview (against the same staging Supabase database). Test your feature branch's preview before merging into `develop`, then use the shared preview URL for team/QA checks after the merge.

## Release process

Releases are the only time work moves into `main`. Only maintainers merge into `main`.

Once the changes on `develop` have passed team/QA testing, run `npm run check:release` (it dry-runs the merge and touches nothing), then open a pull request from `develop` into `main` and have it reviewed. Merge releases with **Create a merge commit**, never squash: squashing on `main` severs the shared history and makes every later release re-merge everything. Merging deploys the production app and applies pending migrations to the production Supabase project.

```
develop
    ↓
main
```

Migrations are applied to staging when a PR merges into `develop`, and to production when `develop` is merged into `main`.

## Branch protection

- **`main`** is protected - production. Only maintainers merge into it, always via a pull request from `develop` with green CI. Direct pushes are prohibited.
- **`develop`** is the shared preview branch. Core maintainers may commit directly; external changes land via pull requests into `develop`. It automatically deploys to https://preview.thesensorium.online, so keep it green.
- The **Migration order** check runs on every PR into `develop` or `main`. Every migration file a PR adds must be numbered above the target branch's current maximum, and duplicate numbers fail the check. Rebase and renumber before merging if another PR landed migrations first.

## Code style and conventions

- **Linting:** oxlint via `npm run lint`. There are no fix-up scripts; keep the linter clean by hand.
- **Type safety:** strict TypeScript. `npm run build` runs `tsc -b`, so type errors fail the build.
- **No comments unless they carry meaning.** Prefer expressive code over explanatory comments.
- **Styling:** Tailwind utility classes, restricted to the tokens in `docs/DESIGN.md`. No new colors, typefaces, or radii.
- **Imports:** use the `@/` alias for `src/` paths, e.g. `import { modes } from '@/lib/modes'`.
- **React:** follow the patterns already in the codebase - TanStack Query for server state, feature modules in `src/features/`, colocated tests next to the code they cover.

## Database and migrations

Migrations live in `supabase/migrations/` and are **order-dependent**. This is important:

- Name files by sequence, e.g. `0035_short_description.sql`. Never edit an applied migration - add a new one.
- Apply new migrations locally with `supabase db reset` and verify they build cleanly with `supabase db lint --local`.
- Every table must have **Row Level Security enabled**. The frontend should never write tables directly except through RPC functions or RLS-permitted inserts.
- Keep privileged operations in `security definer` functions and restrict them with grants, not by trusting the caller.
- Verify your migration against the integration suite in `tests/integration/`, which exercises RLS and RPC behavior with per-user clients.

Migration SQL is committed inside your PR but is **not** applied to any remote database from a feature branch. It is applied to the **staging** Supabase project only once the PR merges into `develop`, and to **production** when `develop` merges into `main`. This keeps multiple in-flight feature branches from clobbering the shared staging schema while a PR is still under review.

Because migrations are order-dependent and applied on merge, coordinate migration filenames/sequencing with other in-flight branches. If two branches add migrations and merge into `develop` in an order that differs from local timestamps, the remote apply may sequence them differently than your local stack - surface this early by rebasing and re-running `supabase db reset` before merging.

## Testing

The project has five layers (web unit/component, Edge Functions, integration, E2E, and mobile lint/typecheck):

| Layer | Command | Requires |
|---|---|---|
| Unit and component (web) | `npm test` / `npm run test:coverage` | Nothing |
| Edge Functions | `npm run test:functions` | Nothing |
| Integration | `npm run test:integration` | `supabase start` |
| E2E | `npm run test:e2e` | `supabase start` + `npm run seed:demo` + `npx playwright install chromium` |
| Mobile lint/typecheck/test | `cd mobile && npm run lint` + `npx tsc --noEmit` + `npm test` | Nothing (small mobile suite) |

The coverage gate in `vite.config.ts` is an enforced floor - CI fails if it regresses. Treat it as a minimum, not a target.

## Pull requests

1. Push your feature branch and open a PR **targeting `develop`**. Use the pull request template and fill it out.
2. The CI workflows run on every PR: lint, legal and mobile sync checks, coverage, Edge Function tests, build, migration order, migration apply, integration suite, and the blocking E2E suite. All must pass.
3. Request review from a maintainer. Respond to feedback; it's part of the process.
4. Once approved and green, a maintainer merges your branch into `develop`. This updates the shared preview environment - keep it green.
5. Core maintainers may also commit to `develop` directly instead of going through a PR.
6. Releases happen separately when a maintainer merges `develop` into `main` (see [Release process](#release-process)).

## Code of Conduct

By participating in this project you agree to abide by the [Code of Conduct](CODE_OF_CONDUCT.md).
