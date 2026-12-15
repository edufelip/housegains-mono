------------------------------ MODULE WeekClose ------------------------------
EXTENDS Integers
\* Two valid, already closed weeks in scheduled.ts's replay window. A worker
\* can fail before the engine runs or after the award but before processedAt.
Weeks == 1..2
Workers == {"a", "b"}
VARIABLES worker, credits, processed, skipped
vars == <<worker, credits, processed, skipped>>

Init == /\ worker = [p \in Workers |-> 0]
        /\ credits = [w \in Weeks |-> 0]
        /\ processed = {}
        /\ skipped \in SUBSET Weeks  \* fixed no-creator outcomes

Start(p,w) ==
  /\ worker[p] = 0 /\ w \notin processed
  /\ \A earlier \in 1..(w-1) : earlier \in processed
  /\ worker' = [worker EXCEPT ![p] = w]
  /\ UNCHANGED <<credits, processed, skipped>>

Award(p,w) ==
  /\ worker[p] = w /\ w \notin skipped
  /\ credits[w] = 0  \* deterministic ledger key
  /\ credits' = [credits EXCEPT ![w] = @ + 1]
  /\ UNCHANGED <<worker, processed, skipped>>

Finish(p,w) ==
  /\ worker[p] = w /\ (credits[w] = 1 \/ w \in skipped)
  /\ processed' = processed \cup {w}
  /\ worker' = [worker EXCEPT ![p] = 0]
  /\ UNCHANGED <<credits, skipped>>

Crash(p) ==
  /\ worker[p] # 0
  /\ worker' = [worker EXCEPT ![p] = 0]
  /\ UNCHANGED <<credits, processed, skipped>>

Progress == \E p \in Workers, w \in Weeks : Start(p,w) \/ Award(p,w) \/ Finish(p,w)
Next == Progress \/ (\E p \in Workers : Crash(p)) \/ (processed = Weeks /\ UNCHANGED vars)
\* A transient failure cannot permanently starve an enabled attempt.
Spec == Init /\ [][Next]_vars
        /\ \A p \in Workers, w \in Weeks :
             /\ SF_vars(Start(p,w))
             /\ SF_vars(Award(p,w))
             /\ SF_vars(Finish(p,w))

Ordered == (credits[2] > 0 \/ 2 \in processed) => 1 \in processed
Once == \A w \in Weeks : credits[w] \in 0..1
Sound == /\ \A w \in processed \ skipped : credits[w] = 1
         /\ \A w \in skipped : credits[w] = 0
Drains == <>(processed = Weeks)
==============================================================================
