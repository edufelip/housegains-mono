#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root/apps/mobile/android"
export APP_VARIANT=dev EXPO_PUBLIC_ENV=dev EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1
export CI=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 NODE_ENV=development
./gradlew -I "$root/scripts/flow/emulator.gradle" :app:assembleDevDebug \
  -PreactNativeArchitectures=x86_64 -PreactNativeDevServerPort=8098 --no-daemon --max-workers=2
python3 "$root/scripts/ashnazg/check_build.py" app/build/outputs/apk/dev/debug/app-dev-debug.apk
