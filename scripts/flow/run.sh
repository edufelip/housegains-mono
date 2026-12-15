#!/usr/bin/env bash
set -euo pipefail
if [[ $# != 3 || $1 != chore-completion || $2 != --platform || $3 != firebase ]]; then
  echo "Usage: bun run verify:flow chore-completion --platform firebase" >&2
  exit 2
fi
root=$(git rev-parse --show-toplevel)
mkdir -p "$root/.qa"
FLOW_OUT=$(mktemp -d "$root/.qa/chore-completion.XXXXXX")
export FLOW_OUT CI=1
echo "Evidence $FLOW_OUT"
cd "$root/apps/mobile"
bun run test:component --runInBand housegains-app-flow -t 'completion navigation follows the committed status' --json --outputFile="$FLOW_OUT/navigation.json"
node -e "const run = require(process.env.FLOW_OUT + '/navigation.json'); if (!run.success || run.numPassedTests !== 4) throw Error('Expected four completion cases')"
cd "$root/apps/firebase"
npm --prefix functions run build
export FIREBASE_EMULATORS_PATH="$root/.qa/firebase-emulators"
npx --prefer-offline -y firebase-tools@14 emulators:exec --only auth,firestore,functions --project demo-housegains \
  "cd functions && ./node_modules/.bin/vitest run test/flow/chore-completion.test.ts --testTimeout=90000"
test -s "$FLOW_OUT/receipt.json"
