# AGENTS.md

Sensorium: React 19 SPA (Vite + TypeScript + Tailwind v4 + TanStack Query) with a fully Supabase backend (Postgres, Auth, Storage, Realtime, pg_cron). There is no separate backend service — security lives in the database (RLS + RPC functions). A member-only Expo/React Native app in `mobile/` shares the same backend; staff/admin surfaces stay web-only.

## Commands

- `npm run build` — typecheck (`tsc -b`) then `vite build`. There is no separate typecheck script; type errors fail the build.
- `npm run lint` — oxlint. No autofix script; keep it clean by hand.
- `npm test` — unit/component Vitest (jsdom), matches `src/**/*.{test,spec}.{ts,tsx}`. Run one file with `npm test <path>`.
- `npm run test:coverage` — unit suite + a **hard v8 coverage gate** in `vite.config.ts` (lines 34%, functions 33%, branches 20%). CI fails on regression; never lower the thresholds.
- `npm run test:integration` — uses `vitest.integration.config.ts` (Node env, sequential, 20s timeouts). Matches `tests/integration/**/*.test.ts` only. **Requires `supabase start`.** Runs RLS/RPC/`security definer` behavior against the live stack. Run against a fresh `supabase db reset` with no seed: `seed:demo` queues and staff roles break the matching and staff suites' assumptions.
- `npm run test:e2e` — Playwright under `e2e/`. Requires `supabase start` + `npm run seed:demo` + `npx playwright install chromium`, on a database that has never had `seed:showcase`. The config starts the Vite dev server itself; tests select by the `data-e2e` attribute.
- `npm run seed:showcase`: `seed:demo` plus store-screenshot content (stock photos in `scripts/seed-assets/`, chat, posts, notifications) for the demo login's Aurora and Drift clusters. Opt-in only: `seed:demo` never adds this content, and it never removes it either, so the only way back to the plain demo data is `supabase db reset` then `npm run seed:demo`. Rerunning `seed:showcase` replaces its own rows with fresh timestamps. Never run it before E2E, which asserts empty states (no notifications, no Signals in Aurora).
- `npm run seed:chat-history`: `seed:demo` plus 400 Aurora chat messages with 66 photos in mixed shapes (portrait, wide, square, 4:3) and some replies, for testing long-chat scrolling and "Load earlier messages" on a device. Opt-in only; rerunning replaces its own rows with fresh timestamps. Like `seed:showcase`, never run it before E2E, which reads Aurora's chat.
- `npm run seed:demo` — idempotent; writes `.env` automatically (URL + anon key from `supabase status`) and creates the demo account `diya@demo.example` / `sensor123` in cluster "Aurora".

Env is just `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (both public). The browser holds only the anon key.

## Mobile versioning

- App version lives in `mobile/app.json` (`expo.version`) and `mobile/package.json`; keep the two in sync.
- Follow semver: minor for backwards-compatible features, patch for fixes, major for breaking changes.
- With every version bump, set `android.versionCode` and `ios.buildNumber` in `mobile/app.json` to the next store values (current remote value + 1). Production EAS builds auto-increment store codes (`autoIncrement` in `mobile/eas.json`) and ignore these fields, but the CI APK workflow still reads them.
- With every version bump, move the `mobile/CHANGELOG.md` `Unreleased` entries into a new versioned section. Play Console release notes for the testing track are copied from that section (500 characters max, English).

## Local stack

- `supabase start` for the full Docker stack; `supabase db reset` rebuilds it from scratch; then rerun `npm run seed:demo`.
- After changing **realtime** migrations, run `supabase stop && supabase start` or realtime won't pick up the change.
- `supabase db lint --local` validates migrations.

## Migrations (strict rules)

- Lives in `supabase/migrations/`, **order-dependent**, numbered `NNNN_description.sql`. **Never edit an applied migration — add a new one.**
- Remote DBs are only migrated on merge (staging when a PR lands on `develop`, production when `develop` merges to `main`). Feature branches never apply migrations directly.
- Every table must have RLS enabled; frontend writes only via RPC functions or RLS-permitted inserts; privileged ops live in `security definer` functions guarded by grants.
- Storage is private buckets + short-lived signed URLs; persist bare storage paths, never the URL.
- `src/lib/database.types.ts` is generated from the schema and must be kept in sync after migration changes (no codegen script in `package.json`).
- The mobile app copies that file plus a set of shared `src/lib` / `src/features` modules with `cd mobile && npm run sync:db-types`. Do not hand-edit the generated mobile copies; `mobile/src/features/realtime.ts` is pinned and reconciled by hand. See `mobile/README.md`.

## Git workflow

- Staging-driven: branch from `develop` (`feature/...`, `fix/...`, `docs/...`), target `develop` in PRs. **Never branch from or PR into `main`**; main is release-only via a `develop` → `main` PR.
- **Releases (`develop` → `main`) merge with "Create a merge commit" — never squash.** Squash on `main` severs the shared history and re-freezes the merge-base, so every later release re-merges everything and conflicts. Run `npm run check:release` (dry-runs the merge, touches nothing) before opening the release PR — it must pass. Feature PRs into `develop` stay squash.
- Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- Pre-push: `npm run lint`, `npm run test:coverage`, `npm run build`. Skip `test:coverage` when no new functionality is added (docs, comments, copy, styles, themes); `lint` + affected tests + `build` are enough. Docs-only changes skip the build gate too, since CI skips markdown/docs-only changes. If user-facing behavior changed, also add a `mobile/CHANGELOG.md` entry under `Unreleased` (no version bump until release). If migrations changed, also `supabase db reset` + `npm run test:integration`. If a synced web file changed (anything copied by `mobile/scripts/sync-db-types.mjs`), also run `node mobile/scripts/sync-db-types.mjs --check` and commit the regenerated mobile copies.

## Conventions

- All server reads go through feature modules in `src/features/` (`cluster.ts`, `signals.ts`, etc.) that wrap TanStack Query. Components never talk to Supabase directly.
- `@/` aliases `src/`. Strict TypeScript. No comments unless they carry meaning.
- Never use em dashes or en dashes anywhere in the app (UI copy, code strings, comments, docs); use hyphens, commas, or colons instead.
- Tailwind utilities restricted to tokens in `docs/DESIGN.md` — no new colors, typefaces, or radii.
- Tests are colocated with source (`foo.ts` + `foo.test.ts(x)`).

## Fix quality (no hacks by default)

- Fix root causes, never symptoms. Do not ship timing workarounds (`setTimeout` delays, polling loops), position save-and-restore, forced remounts, or any behavior tuned by trial on one device.
- Before fixing a library-driven bug (gestures, keyboard, lists, navigation, realtime), check the library's official docs and guides first and follow its recommended pattern. Search online for the documented approach when unsure.
- If the only known fix is a workaround, say so explicitly and propose the proper rewrite instead of shipping the hack.

## Docs are source of truth

`docs/` is canonical and kept current; README and CONTRIBUTING point to it. Read order: `docs/ARCHITECTURE.md` → `docs/DESIGN.md` → `docs/TECHNICAL.md`. `docs/archive/` holds design records for shipped features (not required reading). The mobile app is documented in `mobile/README.md`. CI skips markdown/docs-only changes (`paths-ignore` in `.github/workflows/ci.yml`).
