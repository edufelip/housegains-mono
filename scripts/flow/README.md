# Chore completion and undo

| Report | Entry point | Evidence |
|---|---|---|
| Wrong celebration after another member acts | [Completion navigation](../../apps/mobile/tests/component/housegains-app-flow.test.tsx) | Four local/committed status combinations |
| Wrong split or undo | [Firebase flow](../../apps/firebase/functions/test/flow/chore-completion.test.ts) | Mobile navigation results and decoded XP ledger |
| Dispute after replacement | [Emulator property](../../apps/firebase/functions/test/emulator/credits.property.test.ts) | Seed and shrunk path on failure |

## Reproduce

After [setup](../../README.md), use Node 22, Java 17+ and the pinned Bun.
The driver starts local Auth, Firestore and Functions with `demo-housegains`.

```sh
bun run verify:flow chore-completion --platform firebase
```

The four component cases force both race directions independently of network timing.
The emulator then submits real callable writes and reads the resulting documents
through the mobile decoders. Check `navigation.json` and `receipt.json` in the
printed directory. Alex earns 10, Sam earns 15, and the five-point bonus splits
2/3. Undo leaves Alex with 10 and Sam with 0. This verifies routing and
persistence separately. It does not establish native rendering or input behavior.

## Record the Android flow

Use an Android emulator matching the host CPU, the Android SDK and a bound
agent-device executable. Set `AGENT_DEVICE` to its absolute path from the Device
panel. The Android run reinstalls the disposable `com.housegains.app.flow` sandbox,
starts Metro on port 8098 and selects Sticker Pop with the normal picker. It
signs in through the existing form using a disposable Auth emulator account.
The recording includes the demo sign-in. Use a dedicated emulator.

```sh
bun run verify:flow chore-completion --platform android
```

Alex completes Wash through the callable while Sam views the chore. Sam
completes Wipe, returns to Today using the celebration button, verifies 18
weekly XP, reopens the chore and undoes Wipe. Compare `flow.mp4` and the six screenshots
(`theme`, `sign-in`, `celebration`, `today`, `before-undo`, `undo`) with
`receipt.json`. Only a successful exit counts.

## Close the report

Attach the failing case and the passing receipt to the proposed fix. After an
approved release, compare equal windows for the affected build and its baseline.
Feed aggregate counts only to `node scripts/flow/signals.mjs < windows.json`.
Each of `before` and `after` has the following fields.

| Field | Source |
|---|---|
| completions | Successful completeSubtask calls |
| crashes | Chore-flow crashes in Crashlytics |
| engineErrors | Functions logs matching “runGamification failed” for completion events |
| replayErrors | Functions logs matching “replayGamiLedgerRow failed” |

A higher count per completion returns `investigate` (1). Missing counts or no
traffic return `incomplete` (2). Otherwise the result is `stable` (0).
This is a triage signal, not a statistical test or release approval. A repeated
report should add its failing ordering or minimized seed to the relevant test
above and remove the code path that permitted the failure.
