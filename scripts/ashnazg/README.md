# Ashnazg household regression

HouseGains uses the pinned Ashnazg CLI and Android instrumentation to drive a disposable API 35 emulator. Auth, Firestore and callable Functions run locally under `demo-housegains`. The APK has the separate package `com.housegains.app.flow`. The runner checks the compiled resources before installation, refuses occupied ports, opens the root app link and verifies focus. No shared phone, Google login, live notification or store account is needed.

## What a pass covers

1. Pick Sticker Pop, open password recovery and return. Request a reset for a local account and capture the validation screen after an invalid entry.
2. Register Sam, create a household, decline the reminder offer, browse the catalog and view the invitation. A separate emulated member Alex joins via the callable API.
3. Set up a two-step chore through the API. Alex finishes Wash. Sam finishes Wipe in the app. Check the +3 bonus, 18 weekly points, both ledger totals and both member balances. Undo in the app and verify 10 and 0 XP.
4. Alex requests a trade. Sam accepts on Android. Check the persisted assignment, block Alex with another request pending, verify expiration, and require a permission denial on a subsequent request.
5. Sign out, register Blair, enter the real temporary invite in Android and verify the second use and membership.

Screenshots are evidence for visual review. A pass does not assert that every label or layout is correct. See the [33-item exploratory report](audit.md). Keep signed-device testing for notifications, links from other apps, camera scanning and release signing.

## Candidate verification

1. On the intended commit, run **Actions → Android automated tests → Run workflow**. Select the candidate branch. The workflow builds the app and Ashnazg from source and runs the journey. The test requests no store credentials.
2. Require a successful job with the matching commit and the final PASS line after teardown. Inspect the PNG artifact, retained for seven days. A skipped run supplies no device evidence.
3. Run **Actions → iOS automated tests** separately. Enable **Exercise the simulator with disposable Firebase accounts** to run the household check and retain PNGs. This requires an Apple Silicon runner with the iOS 26.5 runtime. The default is an unsigned compilation and a package check only. Eligible owner runs on main also wait for the existing private signed-out navigation result. Track this result separately. The private service can be busy, and its legacy bundle failed the demo-project check during local preparation. Do not reuse that bundle for signed-in testing.
4. The manual store workflow calls the same Android regression on its own revision before signing a production candidate with Upload enabled, for either store. Failed or skipped regression blocks that path. Artifact-only and dev builds keep their original behavior. No workflow runs on push, PR or a hosted schedule.

## Local Linux runner

Use a separate archive of the intended commit, x86_64 Linux with KVM, Java 17, Node 24, Bun 1.3.14, Rust, Python 3.11+, Android SDK 35/36, build tools 36.0.0 and `system-images;android-35;google_apis;x86_64`. Put the Ashnazg revision from the Android workflow at `_ashnazg`. The Actions image uses the default API 35 system image with the pinned CI supervisor. The local supervisor creates a new AVD on port 5580 and removes only that temporary AVD when finished. A recently stopped AVD can leave port 5581 unavailable for about one minute.

From the isolated root, run the following commands. The first three prepare dependencies. The remaining commands hold the host locks during builds and tests.

```sh
bun install --frozen-lockfile
npm --prefix apps/firebase/functions ci
~/brain/bin/heavy-slot run -- npm --prefix apps/firebase/functions run build
~/.claude/bin/mobile-lock run -- ~/brain/bin/heavy-slot run -- scripts/ashnazg/build.sh
(cd _ashnazg && ~/.claude/bin/mobile-lock run -- ~/brain/bin/heavy-slot run -- cargo build --locked --bin ashnazg)
(cd _ashnazg && ~/.claude/bin/mobile-lock run -- ~/brain/bin/heavy-slot run -- python3 scripts/ci_gradle.py --workdir agent-android -- assembleDebug)
~/.claude/bin/mobile-lock run -- ~/brain/bin/heavy-slot run -- scripts/ashnazg/run.sh
```

Use `python3 -B -m unittest discover -s scripts/ashnazg` for offline runner checks. Run `bun test scripts/ci/workflows.test.js` for release wiring. Firebase CLI 14.27.0 runs with Java 17. Its private log can include local reset URLs. Share only the PNGs and sanitized test results.

## Local iOS simulator

Use a Mac with Xcode, XcodeGen, the iOS 26.5 runtime, the same Node and Firebase prerequisites, and the external-app Ashnazg client. The local run used Ashnazg source revision `09ab031715e2914296898947c8bd4d3246951583` with its debug binary at `target/debug/ashnazg`. The Android pin and iOS checkout are independent.

1. Install the locked JS dependencies, run `pod install --deployment` in `apps/mobile/ios` and prepare Functions as above.
2. Use an ad hoc simulator build for the household test. From the repo root, build the app as below. No Apple account or signing certificate is needed. Build Ashnazg with `cargo build --locked --bin ashnazg` in its own checkout under the same locks if you do not have the debug binary.

```sh
~/.claude/bin/mobile-lock run -- ~/brain/bin/heavy-slot run -- xcodebuild \
  -workspace apps/mobile/ios/HouseGains.xcworkspace -scheme HouseGains \
  -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$PWD/.qa/derived" ARCHS=arm64 ONLY_ACTIVE_ARCH=YES \
  CODE_SIGN_IDENTITY=- APP_VARIANT=dev EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1 build
```

3. From the root, run the command below. The runner clones the app on the same APFS volume, writes the Metro address to the copy and signs it locally. Ashnazg stages that copy with a pinned digest and creates a disposable iPhone 17 Pro. The test starts its own Metro on 8097. It serves non-development JavaScript for this iOS session to prevent the React Native warning window from intercepting XCTest. The native target is Debug. The Python runner checks the bundled demo project before launch independently of JavaScript.

```sh
~/.claude/bin/mobile-lock run -- ~/brain/bin/heavy-slot run -- scripts/ashnazg/run-ios.sh \
  "$PWD/.qa/derived/Build/Products/Debug-iphonesimulator/HouseGains.app" /absolute/ashnazg
```

The harness seeds two local members and one partial chore, then checks recovery, sign-in and completion through the simulator. Evidence is under `.qa/ios-ashnazg.*`. A screenshot of a screen alone does not prove the next action succeeded. Require the last PASS and process exit 0. This does not modify the separate private simulator service.

## Overnight runs

The Linux user timer uses the prepared snapshot at `~/.local/share/housegains/ashnazg`. It runs between 02:15 and 02:25 São Paulo time when the user manager is running. It does not wake the PC or catch up after downtime. It never fetches remote changes or submits builds. Before updating the snapshot, rebuild in a fresh archive and verify the source revision, tool pin and APK. A new candidate always needs its own run.

The service expects the source SHA in `.qa/revision`, the pinned CLI at `.qa/cli/node_modules/.bin/firebase` and verified checksums for the source, QA scripts, generated functions and APKs in `.qa/candidate.sha256`. A mismatch, unavailable memory, insufficient disk, port conflict or device failure prevents a success receipt. Logs and PNGs stay under `.qa/nightly-*`. Only a completed run writes `verified-revision`. Check available space periodically.

```sh
systemctl --user list-timers housegains-ashnazg.timer
systemctl --user show housegains-ashnazg.service -p Result -p ExecMainStatus
systemctl --user disable --now housegains-ashnazg.timer
```

The last command disables future runs. It leaves the artifacts and any active run intact.
