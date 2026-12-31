# Sensorium Mobile (Expo, member-only)

The **Android and iOS** companion app for Sensorium, built with Expo / React Native
and `expo-router`. It ships the member experience - auth and onboarding, matching,
clusters, realtime chat (including voice notes), audio/video calls, posts, signals,
votes, meetups, notifications, profile/settings, reporting, blocking, and appeals.
The **moderator and admin workspaces are web-only** and have no mobile equivalent.

It shares the web app's Supabase backend and accounts 1:1: the same project, the
same schema/RLS/RPC functions, and the same private storage buckets. There is no
separate backend, and it is not served by Vercel - it is distributed through EAS
and the Android APK/AAB CI workflows, with iOS builds going through EAS and
TestFlight.

- Design record (why it is built this way): [`../docs/archive/MOBILE_APP_PLAN.md`](../docs/archive/MOBILE_APP_PLAN.md)
- Deep backend reference: [`../docs/TECHNICAL.md`](../docs/TECHNICAL.md)

## Tech stack

| Layer | Choice |
|---|---|
| Runtime | Expo SDK 58, React Native 0.88, React 19 |
| Routing | `expo-router` (file-based, typed routes) |
| Server state | TanStack Query 5 + Supabase Realtime |
| Backend | Supabase (Postgres, Auth, Storage, Realtime) - shared with web |
| Auth | Supabase Auth: email/password, Google OAuth (via `expo-web-browser` + a deep-link callback), and native Sign in with Apple on iOS (`expo-apple-authentication` + `signInWithIdToken`, in `src/lib/apple-auth.ts`). Deleting an Apple account first revokes it through the `revoke-apple-token` Edge Function |
| Calls | LiveKit (`@livekit/react-native` + `@livekit/react-native-webrtc`); WebRTC globals registered in `src/lib/livekit.ts`; tokens minted by the `create-call-token` Edge Function |
| Push | `expo-notifications` → Expo Push → FCM on Android and APNs on iOS |
| GIFs | KLIPY (`EXPO_PUBLIC_KLIPY_*`) |
| Media & location | `expo-image-picker` / `expo-image-manipulator`, `expo-camera`, `expo-location`, `expo-audio` (voice notes) |
| Styling | React Native `StyleSheet` with tokens from `src/lib/theme-tokens.ts` (ported from [`../docs/DESIGN.md`](../docs/DESIGN.md)) |
| Builds | EAS (`eas.json`: `development`, `preview`, `production`) and the Android APK/AAB CI workflows; iOS through EAS and TestFlight |

### Firebase / FCM

Firebase is **not** a direct dependency - there is no Firebase JS SDK in this app.
On Android, `expo-notifications` obtains an Expo push token that is delivered
through FCM, so Expo needs a Firebase project. `mobile/google-services.json` is
**gitignored and must never be committed**; it has to be present for any build with
push enabled. CI restores it from the base64 `GOOGLE_SERVICES_JSON` secret.

Delivery is server-side: the web repo's `send-push` Edge Function drains the
`push_outbox` and calls the Expo Push API. See [`../docs/TECHNICAL.md`](../docs/TECHNICAL.md).

## Project structure

```
mobile/
├─ app/                    # expo-router routes (file-based)
│  ├─ (auth)/              # login, signup, verify-email, forgot/reset password
│  ├─ (onboarding)/        # single index.tsx, 5 steps: profile, customization, modes, local, review
│  ├─ (app)/               # member shell: native Stack above the tabs
│  │  ├─ (tabs)/           # home, posts, notifications, clusters, settings
│  │  ├─ cluster-created.tsx, crop.tsx, mode/, posts/, profile/, queue/, report.tsx, settings/
│  │  └─ cluster/[clusterId]/   # room, members, meetups (+ meetups/new), signals (+ signals/[signalId]), votes (+ votes/new), settings, call, introductions, waiting
│  ├─ appeal.tsx           # restricted-account appeal
│  ├─ restricted.tsx       # suspended/banned landing
│  ├─ index.tsx, privacy-policy.tsx, terms.tsx
│  └─ auth/callback.tsx    # OAuth / recovery deep-link landing (cold-start backstop, replays handleAuthCallback; warm links handled in _layout)
├─ src/
│  ├─ components/          # shared + feature UI (room/, call/, posts, onboarding)
│  ├─ features/            # data hooks (TanStack Query) - mirrors web modules
│  ├─ lib/                 # supabase client, auth, push, livekit, theme, geo, utils
│  └─ legal/               # privacy policy / terms content
├─ assets/                 # icons, splash, notification icon
├─ scripts/                # sync-db-types, local android build helper
├─ app.json                # Expo config: permissions, plugins, deep-link scheme
└─ eas.json                # EAS build profiles
```

Every non-tab route under `(app)/` is a stack push above the tab group. The
native stack supplies the iOS edge-swipe back and the Android back pop, and
pushed detail screens unmount on back. Both layouts anchor their deep-link
state (`(app)` to `(tabs)`, `(tabs)` to `home`), so a push tap or deep link to a
detail still has Home underneath it.

## Setup

Prerequisites: Node.js 20.19+ or 22.12+ and npm. Expo Go is enough for most UI work, but
**calls and push notifications require a development build or a real device**.
Native Android builds need the Android SDK/emulator (or `eas build`); native iOS
builds need Xcode and a Mac (or `eas build`).

Expo Go only supports the current SDK, and iOS clients cannot be downgraded, so
keep `expo` in step with the store build (`npx expo-doctor` warns on drift). The
project is on SDK 58, which matches the SDK 58 Expo Go.

`react-native-keyboard-controller` is pinned ahead of Expo's SDK 58 version
(1.24.0 instead of 1.22.7) because 1.22.8+ fixes `KeyboardGestureArea` losing
input focus after an iOS swipe-back and not cleaning up its registry on Fabric.
The package is listed in `expo.install.exclude` so the intentional drift does
not fail dependency validation.

1. `cd mobile && cp .env.example .env` - use the staging `EXPO_PUBLIC_SUPABASE_URL` + publishable key first.
2. `npm install`
3. `npm run sync:db-types` - refresh `database.types.ts` and the generated helpers (see [Generated vs hand-written code](#generated-vs-hand-written-code)).
4. `npx expo start` - scan with Expo Go, or `npm run android` to run on a device/emulator.

For a build with push enabled, place a Firebase `google-services.json` at
`mobile/google-services.json` (gitignored) and see [`app.json`](app.json) for the
declared permissions and plugins.

## Environment variables

Set these in `mobile/.env` (see [`.env.example`](.env.example)). Only public values
belong here - the anon/publishable key is the only credential the app holds.

| Variable | Required | Description |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | yes | Supabase project URL (shared with web) |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | Supabase publishable (anon) key |
| `EXPO_PUBLIC_KLIPY_APP_KEY` | no | KLIPY app key; enables the GIF picker |
| `EXPO_PUBLIC_KLIPY_ENDPOINT` | no | KLIPY API base URL (defaults to `https://api.klipy.com/api/v1`) |
| `EXPO_PUBLIC_GEOCODING_ENDPOINT` | no | Optional geocoding override used by local mode |
| `EXPO_PUBLIC_WEB_URL` | yes for device builds | Web app origin hosting `/auth/mobile-challenge` (`https://preview.thesensorium.online` staging, `https://www.thesensorium.online` production). Powers the in-app human-verification sheet for auth; empty means verification is skipped (local dev only) |
| `EXPO_PUBLIC_SENTRY_DSN` | no | Sentry DSN for mobile error reporting. Empty disables reporting, which is the default for local dev and CI bundle checks |
| `EXPO_PUBLIC_SENTRY_ENVIRONMENT` | no | Override the Sentry environment label (`development`, `staging`, `production`). Defaults to `development` in dev and `production` otherwise |

## Error reporting

Mobile builds report uncaught JS errors and native crashes to Sentry when
`EXPO_PUBLIC_SENTRY_DSN` is set. `src/lib/sentry.ts` initializes the SDK at the
top of `app/_layout.tsx`, the router `ErrorBoundary` and a global error boundary
show `AppErrorScreen`, and `src/lib/sentry-scrub.ts` removes emails, bearer
tokens, JWTs, deep-link codes and signed-URL tokens before an event leaves the
device. Tracing, profiling and replay are intentionally off.

Expo Go reports JavaScript errors to Sentry, but native crash reporting, offline
caching, and source-map symbolication need a development or release build.

Set the DSN and source-map credentials where builds run, never in git:

- **EAS**: add `EXPO_PUBLIC_SENTRY_DSN` for each environment, plus `SENTRY_ORG`,
  `SENTRY_PROJECT` and a sensitive `SENTRY_AUTH_TOKEN`. Set
  `EXPO_PUBLIC_SENTRY_ENVIRONMENT` to `staging` and `production` so the two
  environments never mix. Without the token the build still succeeds, but stack
  traces stay minified.
- **GitHub APK/AAB workflows**: set repository variables
  `EXPO_PUBLIC_SENTRY_DSN_staging` and `EXPO_PUBLIC_SENTRY_DSN_production`,
  `SENTRY_ORG`, `SENTRY_PROJECT`, and the `SENTRY_AUTH_TOKEN` secret. The
  workflows set the environment label from the selected environment.
- **Local builds**: put the DSN in `mobile/.env`. Leave `SENTRY_AUTH_TOKEN` out
  of `.env`; source maps upload only in EAS or CI.

```bash
eas env:set --name EXPO_PUBLIC_SENTRY_DSN --value <dsn> --environment production --environment preview
eas env:set --name EXPO_PUBLIC_SENTRY_ENVIRONMENT --value staging --environment preview
eas env:set --name EXPO_PUBLIC_SENTRY_ENVIRONMENT --value production --environment production
eas env:set --name SENTRY_ORG --value <org> --environment production --environment preview
eas env:set --name SENTRY_PROJECT --value <project> --environment production --environment preview
eas env:set --name SENTRY_AUTH_TOKEN --value <token> --environment production --environment preview --visibility sensitive
```

Do not add user context or relax `sendDefaultPii`: the scrubber in
`src/lib/sentry-scrub.ts` is the single place that decides what leaves the
device.

## Scripts

| Command | Purpose |
|---|---|
| `npm start` | start the Expo dev server |
| `npm run android` / `npm run ios` | build and run on a device/emulator (`expo run:*`) |
| `npm run lint` | run oxlint |
| `npm test` | run the mobile Vitest suite |
| `npm run sync:db-types` | regenerate synced db types + helpers from the web build |
| `npm run sync:db-types:check` | verify the synced copies are up to date (CI) |

There is also a local APK helper at [`scripts/android-build.ps1`](scripts/android-build.ps1)
for building an installable APK without EAS.

## Auth and deep links

- **Email/password** and **Google OAuth** through Supabase Auth.
- Sessions persist encrypted (see `src/lib/secure-session-storage.ts`,
  following Supabase's Expo SecureStore pattern): a random AES-256 key lives
  in `expo-secure-store` (keychain, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`), and
  the AES-GCM sealed session lives in `expo-sqlite/localStorage` under an
  `enc:` key. A plaintext session from an earlier build is never read: it
  is deleted on every access, so updating signs the user out once. A session
  that cannot be decrypted (keychain reset, restored backup) is dropped,
  which signs the user out. Deleting a SQLite row does not securely erase
  it: old plaintext bytes can remain in free pages, the WAL, or an iOS device
  backup taken before the update. Non-secret flags
  (signup email, theme choice, intro dismissals, last push token) stay in
  AsyncStorage.
- Email/password and resend flows carry a Turnstile `captchaToken` when the project enforces bot protection: the app opens a `CaptchaSheet` WebView on the web `/auth/mobile-challenge` page (`EXPO_PUBLIC_WEB_URL`) and submits the posted token. Empty URL means verification is skipped (local dev only); release builds fail closed with an explicit error.
- The Supabase client uses the PKCE flow. Google OAuth comes back to the exact
  custom-scheme redirect `sensorium://auth/callback` with a one-time `code`,
  which is useless without this device's code verifier, so another app that
  claims the scheme cannot take the session. It is completed in `app/_layout.tsx`
  (`useAuthDeepLinks` + `Linking` listener) and `app/auth/callback.tsx`
  (cold-start backstop). URL handling lives in
  [`src/lib/deep-links.ts`](src/lib/deep-links.ts), which also dedupes
  single-use codes and token hashes.
- Email confirmation and password reset links are verified https links,
  `{{ .SiteURL }}/auth/confirm?token_hash=...&type=email` (or `type=recovery`),
  from the templates in `supabase/templates/`. With the app installed, Android
  App Links and iOS Universal Links open `app/auth/confirm.tsx`, which calls
  `verifyOtp`; otherwise the web `/auth/confirm` page handles the link. The app
  claims only `/auth/confirm` on `www.thesensorium.online` and
  `preview.thesensorium.online` (`associatedDomains` and `intentFilters` in
  [`app.json`](app.json)); the web serves `/.well-known/assetlinks.json` and
  `/.well-known/apple-app-site-association` from `public/`. Changing these needs
  a new native build, not an OTA update.
- Implicit hash links (`access_token`) and PKCE codes on the old
  `sensorium://verify-email` and `sensorium://reset-password` redirects are
  still accepted for emails sent before the switch; that path is due for removal.
- The URL scheme (`sensorium`) and app id (`online.thesensorium.app`) are declared
  in [`app.json`](app.json). Each hosted Supabase project's Site URL must be the
  web host the app claims, and its redirect allowlist holds exact entries only
  (no `sensorium://**` or `exp://` wildcards outside local dev), because Supabase
  checks the `redirectTo` / `emailRedirectTo` the clients send even though the
  templates use `{{ .SiteURL }}`:
  - mobile: `sensorium://auth/callback`, plus `sensorium://verify-email` and
    `sensorium://reset-password` until the legacy email redirects are removed
  - web, on the project's own host: `/entry` (Google OAuth),
    `/auth/verify-email` (sign-up and resend), `/auth/reset-password` (forgot
    password)
- A device build claims both `www` and `preview` links but only talks to its
  own Supabase project. Test `preview` email links with a staging build; a
  production build opening a staging link fails with an expired-link error.

## Cluster calls

Calls are LiveKit rooms scoped to a cluster, started from the room.

- [`src/lib/livekit.ts`](src/lib/livekit.ts) registers the LiveKit/WebRTC globals
  once at startup (called from `src/app-providers.tsx`).
- Call state and mutations live in [`src/features/cluster-calls.ts`](src/features/cluster-calls.ts);
  the token comes from the `create-call-token` Edge Function.
- The screen is `app/(app)/cluster/[clusterId]/call.tsx`, with pre-join and
  permissions in `src/components/room/call/`.
- `src/components/IncomingCallOverlay.tsx` rings app-wide for a `ringing` call
  via `useRingingCall` and `assets/incoming-call.wav`. It is mounted above the
  app stack; Join seats the user with `join_call` before opening the call
  screen.
- `start_call` writes an `incoming_call` push for the other members. The OS
  push handles the background case; a tap joins and routes to the call screen.

## Push notifications

- `expo-notifications` obtains an **Expo push token** (FCM-backed on Android,
  APNs-backed on iOS) and registers it via the `register_push_token` /
  `unregister_push_token` RPCs on sign-in; it is refreshed on foreground and
  removed on sign-out ([`src/lib/push.ts`](src/lib/push.ts)).
- Android channels: `messages`, `messages-quiet`, `mentions`, `invites`,
  `governance`, `calls`. `messages` and `mentions` use private lockscreen
  visibility; `invites` and `governance` stay public. Plain-chat pushes use
  `messages-quiet` and are bundled per cluster; per-cluster mute suppresses
  them without touching the in-app center or unread badge.
- Cold-start taps are routed via `getLaunchPushData()` in
  [`src/lib/push.ts`](src/lib/push.ts); warm taps via a response
  listener. Push-to-route mapping lives in
  [`src/lib/notification-routing.ts`](src/lib/notification-routing.ts).
  A `replacement` push carrying `newMemberId` (new-member-joined) opens the
  joiner's profile; other governance pushes open the votes screen. Meetup
  pushes (invite, confirmation, reminders) ride the `governance` channel and
  open the meetups screen.
- Push is a no-op in Expo Go and on web (Expo Go is detected by
  `Constants.executionEnvironment` plus the absence of the dev launcher module).
- Server delivery, preferences, and the outbox worker are documented in
  [`../docs/TECHNICAL.md`](../docs/TECHNICAL.md).

## Generated vs hand-written code

`npm run sync:db-types` does **more than types** - it copies and adapts a set of
files from the web `src/` so the two apps stay behavior-identical. **Do not
hand-edit generated files**; they are overwritten on the next sync (and CI checks
the input assumptions).

Generated from web:

- `src/lib/`: `database.types.ts`, `countries.ts`, `constants.ts`, `error.ts`, `utils.ts`, `query-retry.ts`, `timezones.ts`, `links.ts`, `room-timeline.ts`, `profile-missing.ts`, `audio-format.ts`, `audio-waveform.ts`, `mode-availability.ts`, `sentry-scrub.ts`, `modes.ts` (icon import adapted), `geo.ts` (geolocation adapted to `expo-location`)
- `src/features/`: `matching.ts`, `discovery.ts`, `introductions.ts`, `votes.ts`, `signals.ts`, `moderation.ts`, `mentions.ts`, `access.ts`, `appeals.ts`, `created-clusters.ts`, `meetups.ts`, `notifications.ts`, `gifs.ts`, `cluster.ts`, `posts.ts`. Image-upload calls in `cluster.ts` / `posts.ts` are rewritten to use React Native upload helpers.

Everything else is hand-written for mobile. Notable exceptions to keep an eye on:

- `src/features/realtime.ts` is **pinned** (the mobile copy uses a ref-counted
  `useClusterChannel` for screens that stay mounted while unfocused: tabs and
  stack screens with another screen pushed above them). If the web copy
  changes, reconcile it by hand.
- `src/features/voice-notes.ts` is a mobile-maintained fork (the send hook takes
  a file uri; Blob is unusable with Supabase Storage on React Native) and
  `scripts/sync-db-types.mjs` swaps the web Blob-based `uploadVoiceNote` for
  the ArrayBuffer path (`src/lib/upload-audio.ts`) in the generated
  `src/features/cluster.ts`. Everything else syncs verbatim.
- Voice notes play through the `expo-audio` player, with seeking on the
  waveform and one playback speed shared by all notes until the app closes.
  Recorder and sent notes draw the same waveform (`VoiceWaveform.tsx`, plain
  views). No third-party waveform library is used: the RN options are either
  unmaintained or native modules that would break Expo Go. Notes sent from
  mobile 1.5.1 and earlier hold flat placeholder peaks, so
  `waveformForMessage` rejects those and the bubble draws a plain line.
- The recorder turns metering on itself, because the `expo-audio` presets leave
  it off. It enters the recording audio mode only while recording, and finishes
  into review when the room loses focus, so a call never competes with it for
  the microphone or the audio session. While a message is being edited it stays
  mounted but hidden and paused, so the recording survives. Bar heights are
  relative to each recording's own background noise (`src/lib/voice-capture.ts`).
- `src/features/cluster-calls.ts` and `src/features/avatars.ts` are
  mobile-maintained forks: the web app has diverged copies at the same paths
  that are intentionally not synced. `admin-moderation.ts`, `admin-accounts.ts`,
  and `metrics.ts` are web-only with no mobile copy.

## Conventions

- Same as root [`AGENTS.md`](../AGENTS.md): strict TS, `@/` → `src/`, and only design tokens from `src/lib/theme-tokens.ts` (ported from [`../docs/DESIGN.md`](../docs/DESIGN.md)). No new colors, typefaces, or radii.
- Reads/writes should go through `src/features/` hooks wrapping TanStack Query, mirroring the web feature modules; components should not touch Supabase directly.
- Never edit `src/lib/database.types.ts` by hand - rerun `sync:db-types` after migrations.
- Member-only: do not port staff/admin surfaces into the app.
- Destructive confirmations (delete post/comment/message, leave cluster/queue, clear notifications, remove photo, delete account, decline a meetup, withdraw a proposal) use `src/components/ConfirmDialog.tsx`: a centered card with a centered title and body, then stacked full-width confirm and cancel rows. `Modal` stays for forms and non-destructive dialogs. Non-destructive confirmations can stay on `ConfirmSheet`.

## Testing

`npm test` runs the small mobile Vitest suite (for example
[`src/components/room/format.test.ts`](src/components/room/format.test.ts)).
Behavior is primarily covered by the web unit suite and the repo's integration and
E2E suites, so keep the shared modules behavior-identical. Before pushing:

```bash
cd mobile
npm run lint
npx tsc --noEmit
npm test
```

## Building and release

- **EAS** ([`eas.json`](eas.json)): `development` (dev client), `preview` (internal
  APK distribution) and `production` (store build, no `distribution` field).
  iOS production builds go through EAS and TestFlight. Requires the `EXPO_TOKEN`
  secret in CI.
- **Android APK CI workflow**: builds a release APK artifact on a Linux runner,
  reading `EXPO_PUBLIC_*` values per environment from repo variables and restoring
  `google-services.json` from the `GOOGLE_SERVICES_JSON` secret. It signs with
  the EAS upload keystore from the `ANDROID_KEYSTORE_*` secrets
  ([`scripts/configure-release-signing.py`](scripts/configure-release-signing.py)),
  fails when they are missing, and checks the APK certificate against the EAS key
  in `public/.well-known/assetlinks.json`. The template's fallback is the public
  React Native debug key: anyone can sign an "update" with it, and it must never
  go in `assetlinks.json`, so App Links do not verify for debug-signed builds
  (including `scripts/android-build.ps1` output).
- **Getting the keystore into the secrets** (one time): in `mobile/`, run
  `npx eas-cli credentials -p android`, pick a profile, then
  credentials.json > Download, which writes `credentials.json` (passwords, alias)
  and the keystore file. Store the keystore base64-encoded as
  `ANDROID_KEYSTORE_BASE64` and the three values as `ANDROID_STORE_PASSWORD`,
  `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, then delete both local files.
  Never commit them.
- **Android AAB CI workflow** (`android-aab-build.yml`): same approach but runs
  `bundleRelease` for Google Play, with R8 minify/shrink from
  `expo-build-properties`. Takes an explicit `version-code` (must exceed the
  last Play upload) and signs with the same upload keystore when the
  `ANDROID_KEYSTORE_*` secrets exist (debug-signed with a warning otherwise,
  for DEX measurement only). It only produces the AAB artifact; Play Console upload
  is always manual. This is the default path for Play releases so the
  limited EAS quota is spared.
- **R8 and WebRTC**: `app.json` adds `-dontwarn livekit.org.jni_zero.**`
  through `expo-build-properties`. WebRTC 150 ships the prefixed `jni_zero`
  bridge but not the generated `*Jni` registration classes, so R8 stops the
  release minify on a dangling reference that nothing calls. This is the same
  rule LiveKit is adding to the library's own consumer rules
  (`livekit/react-native-webrtc#116`); drop it from `app.json` once a release
  with that change is installed.
- The app points at the **staging** Supabase project for preview builds and the
  **production** project for release builds, matching the web environments.

### Release notes (Play closed testing)

- Tester-facing notes live in [`CHANGELOG.md`](CHANGELOG.md), one section per
  version (`Added` / `Fixed` / `Changed`). Add entries under `Unreleased`
  with each user-visible change; keep them short and jargon-free.
- Release ritual: bump `expo.version` in `app.json` plus `package.json`
  (semver), set `versionCode`/`buildNumber` to the next remote values for the
  CI APK, move the `Unreleased` entries into the new versioned section, then
  copy that section into the Play Console testing-track release notes
  (500 characters max, English). No backfill for already-shipped versions
  beyond the baseline stub.

### Beta testing via Firebase App Distribution

- Build a **staging** APK: run the `Android APK (CI build)` workflow with
  `environment: staging`, or `npx eas-cli build --profile preview --platform android`.
- One-time console setup: open the Firebase console → App Distribution, select
  the `online.thesensorium.app` app, click **Get started**, and create a tester
  group (e.g. `beta`) with your testers' emails.
- Manual upload: drag the APK onto the Releases page, pick the tester group,
  add release notes, click Distribute. Or from your machine with the Firebase CLI:
  `firebase login`, then `firebase appdistribution:distribute <apk> --app <app-id> --groups beta`
  (the App ID is on the Firebase console General Settings page).
- Automated upload: rerun the CI workflow with `distribute: true` and a
  `tester-group`. It needs the `FIREBASE_SERVICE_ACCOUNT_JSON` secret -
  a base64-encoded service-account key with the Firebase App Distribution Admin role.
- Testers open the invite email on their phone, sign in, and download the APK
  (the App Tester app is optional). Builds expire after 150 days.
