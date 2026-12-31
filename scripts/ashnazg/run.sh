#!/usr/bin/env bash
# Start only isolated services and always let emulators:exec tear them down.
set -euo pipefail
umask 077
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"
export APP_VARIANT=dev EXPO_PUBLIC_ENV=dev EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1
export CI=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 PYTHONDONTWRITEBYTECODE=1
export ASHNAZG_APK="$root/apps/mobile/android/app/build/outputs/apk/dev/debug/app-dev-debug.apk"
export ASHNAZG_OUT="${ASHNAZG_OUT:-$root/.qa/ashnazg-$(date -u +%Y%m%dT%H%M%SZ)}"
[[ "$ASHNAZG_OUT" = /* ]] || exit 2
mkdir -p "$(dirname "$ASHNAZG_OUT")" "$root/.qa/firebase-emulators"
mkdir "$ASHNAZG_OUT"
echo "Evidence $ASHNAZG_OUT"
python3 scripts/ashnazg/check_build.py "$ASHNAZG_APK"
python3 - <<'PY'
import socket
for port in (4400, 4500, 5001, 7777, 8080, 8098, 9099, 9150):
    with socket.socket() as probe:
        if probe.connect_ex(("127.0.0.1", port)) == 0:
            raise SystemExit(f"Port {port} is busy. Refusing to share a test service.")
PY
firebase="${FIREBASE_CLI:-$(npx --prefer-offline --yes --package=firebase-tools@14.27.0 which firebase)}"
test -x "$firebase"
# The Firebase CLI can otherwise pass the developer's credentials to local functions.
fresh_home="$(mktemp -d "$root/.qa/firebase-home.XXXXXXXX")"
(
  cd apps/mobile
  exec ./node_modules/.bin/expo start --localhost --port 8098 --max-workers 2
) >"$fresh_home/metro.log" 2>&1 &
metro=$!
trap 'kill "$metro" 2>/dev/null || true; wait "$metro" 2>/dev/null || true' EXIT
curl -fs --retry-connrefused --retry 45 --retry-delay 1 --max-time 5 --retry-max-time 90 http://127.0.0.1:8098/status | grep -q packager-status:running
kill -0 "$metro"
cd apps/firebase
# Retain the Android SDK and isolated build tools, never a Firebase login or ADC.
# Expand the APK path inside the emulators:exec child.
# shellcheck disable=SC2016
env -i PATH="$PATH" HOME="$fresh_home" CI=1 FIREBASE_CLI_DISABLE_UPDATE_CHECK=true \
  FIREBASE_EMULATORS_PATH="$root/.qa/firebase-emulators" ANDROID_HOME="$ANDROID_HOME" \
  ASHNAZG_APK="$ASHNAZG_APK" ASHNAZG_OUT="$ASHNAZG_OUT" \
  GITHUB_ACTIONS="${GITHUB_ACTIONS:-}" EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1 \
  PYTHONDONTWRITEBYTECODE=1 "$firebase" emulators:exec --only auth,firestore,functions \
  --project demo-housegains 'cd ../.. && python3 scripts/ashnazg/smoke.py "$ASHNAZG_APK"'
