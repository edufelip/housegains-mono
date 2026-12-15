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
