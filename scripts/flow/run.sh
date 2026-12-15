#!/usr/bin/env bash
set -euo pipefail
if [[ $# != 3 || $1 != chore-completion || $2 != --platform || ( $3 != firebase && $3 != android ) ]]; then
  echo "Usage: bun run verify:flow chore-completion --platform firebase|android" >&2
  exit 2
fi
root=$(git rev-parse --show-toplevel)
mkdir -p "$root/.qa"
FLOW_OUT=$(mktemp -d "$root/.qa/chore-completion.XXXXXX")
export FLOW_OUT CI=1 FLOW_PLATFORM="$3"
echo "Evidence $FLOW_OUT"
cd "$root/apps/mobile"
bun run test:component --runInBand housegains-app-flow -t 'completion navigation follows the committed status' --json --outputFile="$FLOW_OUT/navigation.json"
node -e "const run = require(process.env.FLOW_OUT + '/navigation.json'); if (!run.success || run.numPassedTests !== 4) throw Error('Expected four completion cases')"
if [[ "$FLOW_PLATFORM" == android ]]; then
  cd "$root"
  export EXPO_PUBLIC_CHORE_FLOW=1
  : "${AGENT_DEVICE:?Set AGENT_DEVICE to the agent-device executable bound to your Android emulator}"
  [[ -x "$AGENT_DEVICE" && "$AGENT_DEVICE" == /* ]] || { echo "Expected absolute AGENT_DEVICE executable" >&2; exit 2; }
  export APP_VARIANT=dev EXPO_PUBLIC_ENV=dev EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1
  export CI=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 NODE_ENV=development
  case "$(uname -m)" in arm64|aarch64) abi=arm64-v8a ;; x86_64) abi=x86_64 ;; *) exit 2 ;; esac
  (
    cd apps/mobile/android
    ./gradlew -I "$root/scripts/flow/emulator.gradle" :app:assembleDevDebug \
      -PreactNativeArchitectures="$abi" -PreactNativeDevServerPort=8098 --max-workers=4
    grep -q 'name="project_id".*>demo-housegains<' app/build/generated/res/processDevDebugGoogleServices/values/values.xml
    grep -q '"applicationId": "com.housegains.app.flow"' app/build/outputs/apk/dev/debug/output-metadata.json
  )
  export FLOW_APK="$root/apps/mobile/android/app/build/outputs/apk/dev/debug/app-dev-debug.apk"
fi
cd "$root/apps/firebase"
npm --prefix functions run build
export FIREBASE_EMULATORS_PATH="$root/.qa/firebase-emulators"
npx --prefer-offline -y firebase-tools@14 emulators:exec --only auth,firestore,functions --project demo-housegains \
  "cd functions && ./node_modules/.bin/vitest run test/flow/chore-completion.test.ts --testTimeout=420000"
test -s "$FLOW_OUT/receipt.json"
if [[ "$FLOW_PLATFORM" == android ]]; then
  for artifact in celebration.png before-undo.png undo.png flow.mp4; do
    test -s "$FLOW_OUT/$artifact"
  done
fi
