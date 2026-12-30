# HouseGains

HouseGains is a household chores app with gym-style XP. Members create chores, share subtasks, and earn XP that is shown openly, so everyone can see who did what. It runs on iOS and Android (Expo / React Native) and uses Firebase for data, sign-in and server logic.

## Layout

- `apps/mobile`: the Expo SDK 54 / React Native app (Expo Router). See [apps/mobile/README.md](apps/mobile/README.md).
- `apps/admin`: the gamification admin web app (Vite + React + TypeScript). See [apps/admin/README.md](apps/admin/README.md).
- `apps/firebase`: Firestore rules and indexes, Cloud Functions (TypeScript, Node 22), and the hosting site in `hosting/public`.
- `docs`: product requirements, implementation contracts, store listing assets, and plans.

## Setup

You need Bun 1.3.14 (pinned in `.bun-version`), Node 22 and, for the emulators, Java 11 or newer.

1. Install the pinned Bun, if you do not already have it:

   ```bash
   bash scripts/install-pinned-bun.sh
   ```

2. Install all dependencies (root and `apps/mobile` with Bun, `apps/firebase/functions` with npm):

   ```bash
   bun run setup
   ```

## Run the mobile app

```bash
cp apps/mobile/.env.example apps/mobile/.env   # optional; fill in only what you need
bun run mobile:start
```

Open the app in Expo Go (SDK 54) or in a development build. For a native build, use `bun run mobile:ios` or `bun run mobile:android`. These need Xcode or the Android SDK.

## Run the Firebase emulators

```bash
bun run firebase:emulators
```

This starts Auth (port 9099), Firestore (8080) and Functions (5001). From
`apps/mobile`, export `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1` before rebuilding
with `bun run android:dev` or `bun run ios:dev`. Use the same flag when starting
Metro separately. A flagged development bundle requires a native build configured
for `demo-housegains`. See the [mobile emulator setup](apps/mobile/README.md#run-a-native-build-against-the-firebase-emulators).

## Verify a chore completion

[Replay a two-member chore](scripts/flow/README.md) with demo Firebase
and compare the bonus and undo ledger, or record the Android flow on a disposable demo install. [Check ordered weekly retries](verification/week-close/README.md)
with TLC.

## Run the tests

Mobile:

```bash
cd apps/mobile
bun x tsc --noEmit
bun run test:unit
bun run test:component
```

Firebase functions (unit tests and build):

```bash
cd apps/firebase/functions
npm ci
npm run build
npm test
```

Firebase emulator tests (needs Java):

```bash
cd apps/firebase
npx --yes firebase-tools@15.36.0 emulators:exec --only auth,firestore,functions --project demo-housegains "cd functions && npm run test:emulator"
```

## Manual GitHub Actions

Open **Actions**, choose a workflow and select **Run workflow** on the desired branch.
Pull requests and pushes do not start any of these jobs.

| Workflow | What it runs |
| --- | --- |
| [All tests except native UI](.github/workflows/ci.yml) | Mobile unit and component tests, typechecks, lint, Firebase unit and emulator tests, chore completion, weekly retry verification, admin tests and build, legal pages, configuration and offline tooling checks. |
| [Android automated tests](.github/workflows/ashnazg-android.yml) | Builds a dev APK and runs the signed-out navigation smoke test on a disposable API 35 emulator. |
| [iOS automated tests](.github/workflows/ashnazg-ios.yml) | Builds the unsigned simulator app. The private simulator also tests signed-out navigation when `edufelip` dispatches and reruns on the current `main` tip. Other runs are labeled **build only**. |
| [Firebase App Distribution](.github/workflows/firebase-app-distribution.yml) | Distributes dev builds for Android, iOS or both. Choose `android-build-only` to save an APK without distributing it. |
| [Release to Play Store and TestFlight](.github/workflows/production-candidate.yml) | Builds signed artifacts for Android, iOS or both. Choose `prod` on `main` or `dev`, then enter an unused build number. |

Store uploads are off by default. With **upload** enabled, iOS goes to TestFlight.
Android defaults to an internal draft. Choose **internal** for the internal testing
track or **production** to request a full Google Play release of the production app.
See the [store release instructions](docs/implementation/testflight-setup.md#manual-store-releases).

Run `bun test scripts/ci/workflows.test.js` locally to check the manual triggers and store release settings.

## Admin app

`apps/admin` is the gamification rules engine admin (contract Part C10): rule-set drafts with a JSON diff, an earn-rule editor with a live toast preview, a
simulator, wallet ledger lookup with signed adjustments, alerts and maintenance. It is a
Vite + React + TypeScript workspace; sign-in is Firebase Auth (Google) and every write
goes through the `admin*` callables.

```bash
cp apps/admin/.env.example apps/admin/.env   # fill in the Firebase web config
cd apps/admin
bun run dev      # Vite dev server
bun run test     # Vitest
bun run build    # typecheck + production build
```

Firebase Hosting serves the built `dist/` on the second site, target `admin`
(`apps/firebase/firebase.json`; site links in `apps/firebase/.firebaserc`).

## Contributing

The native `ios/` and `android/` folders in `apps/mobile` are maintained by hand. Do not run `expo prebuild`.
