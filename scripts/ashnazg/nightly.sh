#!/usr/bin/env bash
# The systemd service holds both machine locks. Run only the prepared snapshot.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
[[ "$(awk '/MemAvailable:/ {print $2}' /proc/meminfo)" -gt 8000000 ]] || {
  echo "Need 8 GB of available memory for a disposable device" >&2
  exit 1
}
[[ "$(df -Pk . | awk 'NR==2 {print $4}')" -gt 8000000 ]] || exit 1
sha256sum -c --quiet .qa/candidate.sha256
export ASHNAZG_OUT
ASHNAZG_OUT="$PWD/.qa/nightly-$(date -u +%Y%m%dT%H%M%SZ)"
export FIREBASE_CLI="$PWD/.qa/cli/node_modules/.bin/firebase"
echo "HouseGains $(cat .qa/revision) — $ASHNAZG_OUT"
# Firebase logs can contain local password-reset URLs. Keep them out of the journal.
scripts/ashnazg/run.sh >"$ASHNAZG_OUT.log" 2>&1
cp .qa/revision "$ASHNAZG_OUT/verified-revision"
