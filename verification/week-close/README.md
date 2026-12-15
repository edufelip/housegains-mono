# Weekly rewards

Run `bash verification/week-close/check.sh` with Java 17+ and curl. The script checks
the TLC download against a pinned digest. Set `TLA_JAR` to use a local copy.

```mermaid
stateDiagram-v2
    [*] --> Closed: Standings available
    Closed --> Waiting: Older week pending
    Waiting --> Closed: Earlier rewards settled
    Closed --> Skipped: No creator
    Closed --> Credited: Award key committed
    Closed --> Closed: Retry after failure
    Credited --> Credited: Retry before marker
    Credited --> Settled: Week marked processed
    Skipped --> [*]
    Settled --> [*]
```

[Scheduled replay](../../apps/firebase/functions/src/scheduled.ts) and
[week close](../../apps/firebase/functions/src/gamification/week-close.ts) separate the
engine write from the processed marker. TLC checks order, terminal markers, at most
one credit per key, and eventual completion under fair retries. The abstraction
assumes two valid snapshots within the replay window, two workers, stable creator
availability for each week, and atomic keyed writes. It excludes notifications,
changes to input data and permanent outages. The emulator tests in
[gamification-review.test.ts](../../apps/firebase/functions/test/emulator/gamification-review.test.ts)
exercise the implementation. Removing the earlier-week condition in Start should
violate Ordered in three states.
