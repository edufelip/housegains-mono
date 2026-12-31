#!/usr/bin/env bash
# macOS only. Ashnazg owns a fresh simulator, including cleanup on EOF.
set -euo pipefail
umask 077
[[ "$(uname -s)" == Darwin && $# -eq 2 && "$1" = /* && "$2" = /* ]] || {
  echo 'Usage: run-ios.sh /absolute/HouseGains.app /absolute/ashnazg' >&2
  exit 2
}
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"
export CI=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 APP_VARIANT=dev
export EXPO_PUBLIC_ENV=dev EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1
python3 -B scripts/ashnazg/check_build.py "$1"
test -x "$2/target/debug/ashnazg"
test -f apps/firebase/functions/lib/index.js
for port in 4400 4500 5001 8080 8097 9099 9150; do
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null; then
    echo "Port $port is busy. Refusing to share a test service." >&2
    exit 1
  fi
done
mkdir -p "$root/.qa/firebase-emulators"
out="$(mktemp -d "$root/.qa/ios-ashnazg.XXXXXXXX")"
mkdir "$out/home"
echo "Evidence $out"
# RCTBundleURLProvider reads ip.txt from the app bundle. Keep the source
# artifact intact and never reuse another project's Metro on port 8081.
app="$out/HouseGains.app"
cp -cR "$1" "$app"
test ! -L "$app/ip.txt"
printf '127.0.0.1:8097\n' > "$app/ip.txt"
codesign --force --sign - --preserve-metadata=identifier,entitlements "$app"
codesign --verify "$app"
firebase="${FIREBASE_CLI:-$(npx --prefer-offline --yes --package=firebase-tools@14.27.0 which firebase)}"
(
  cd apps/mobile
  export HOUSEGAINS_ASHNAZG_IOS=1
  exec ./node_modules/.bin/expo start --no-dev --localhost --port 8097 --max-workers 2
) >"$out/metro.log" 2>&1 &
metro=$!
trap 'kill "$metro" 2>/dev/null || true; wait "$metro" 2>/dev/null || true' EXIT
curl -fs --retry-connrefused --retry 45 --retry-delay 1 --max-time 5 --retry-max-time 90 http://127.0.0.1:8097/status | grep -q packager-status:running
kill -0 "$metro"
cd apps/firebase
# Keep the developer's credentials away from Firebase. Only CoreSimulator needs the real home.
# shellcheck disable=SC2016
env -i PATH="$PATH" HOME="$out/home" SIM_HOME="$HOME" USER="$(id -un)" LOGNAME="$(id -un)" LANG=en_US.UTF-8 CI=1 FIREBASE_CLI_DISABLE_UPDATE_CHECK=true \
  FIREBASE_EMULATORS_PATH="$root/.qa/firebase-emulators" EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1 \
  IOS_APP="$app" ASHNAZG_ROOT="$2" IOS_OUT="$out" "$firebase" emulators:exec \
  --only auth,firestore,functions --project demo-housegains \
  'cd ../.. && HOME="$SIM_HOME" python3 -B -u scripts/ashnazg/ios.py "$IOS_APP" "$ASHNAZG_ROOT" "$IOS_OUT"' \
  >"$out/runner.log" 2>&1 || { echo "See $out/runner.log" >&2; exit 1; }
grep '^PASS iOS' "$out/runner.log"
