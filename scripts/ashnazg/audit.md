# Build 27 Android follow-up · 31 December 2026

Source f9ed5c9, devDebug on a fresh API 35 Google APIs x86_64 Pixel 6 AVD at 1080 × 2400, 420 dpi (about 411 dp). Ashnazg controlled one Android client. Two disposable households used local Auth, Firestore and Functions. A second participant made callable requests. One user entered an actual invitation in the app and joined. These are exploratory observations. The automated suite covers a smaller set of journeys. No signed binary, iOS, delivery of real notifications or hosted page was qualified by these runs.

The numbers match the Bloodwright triage. “Confirmed” means the native symptom occurred, sometimes with different names, counts or amounts. “Partial” distinguishes a narrower observation from the full finding. Screenshots are local QA evidence and are excluded from Git.

| HG | Outcome | Android observation |
| --- | --- | --- |
| 01 | Confirmed | Save without edits converted `FREQ=WEEKLY;INTERVAL=1;BYDAY=SU,WE` to `FREQ=DAILY;INTERVAL=1` in Firestore. |
| 02 | Web | The language switch belongs to the hosted invitation page. No native equivalent. |
| 03 | Confirmed | After the peer undid Dry0 the instance became partial. The finisher went from celebration to Loading… with Back to Today. Back recovered. |
| 04 | Confirmed | The wallet called the same 50 Gains available and pending until Jan 1. Lifetime total was 50. |
| 05 | Confirmed | Adding one 20 XP chore every 365 days raised weekly XP from 840 to 860. |
| 06 | Confirmed | Select Sam on unassigned Kitchen reset. The assignment panel still read No one assigned. |
| 07 | Confirmed | Starter cards said Custom schedule even for After-Dinner Cleanup. Its details said Daily. |
| 08 | Confirmed | After-Dinner Cleanup showed “Suggested XP: {xp}”. |
| 09 | Partial | Custom interval 2 showed “Repeat every {days} days”. Code caps the interval at 365 but its error mentions only the minimum. The error was not triggered on Android. |
| 10 | Partial | The editor accepted a 61-character chore name then showed a generic retry error. The second message and step-name boundary were not verified. |
| 11 | Confirmed | Untouched Plant Care, due at 00:01, showed 0/2 complete and closed as partially complete. |
| 12 | Confirmed | Demoting the active admin left Done and confirmation visible. The backend denied the verdict and the dispute stayed open. |
| 13 | Confirmed | A saved 2 XP step and 75 XP bonus were rejected on unchanged save. The editor demanded 5–100 and 0–50. |
| 14 | Web | German hosted legal headings have no corresponding native view. |
| 15 | Web | The finding concerns CSS and horizontal overflow on public pages. |
| 16 | Not seen | French “À faire aujourd’hui” fit on one line at the tested width. Narrower widths remain open. |
| 17 | Not seen | The editor bonus text wrapped normally beside the controls. Narrower widths remain open. |
| 18 | Confirmed | A near-simultaneous completion showed the other member won and advised checking the connection. Ledger credited the winner 25 and the loser 0. |
| 19 | Confirmed | The receipt labelled both Avery’s +2 and the finisher’s +3 “Your bonus share”. |
| 20 | Confirmed | Entering NC3-234 in one native edit yielded NC323. The invalid code was never submitted. |
| 21 | Web | Hosted URL parser behavior is outside the native form. |
| 22 | Confirmed | Email signup as Sam, then Settings → Account showed a dash for Name. Today greeted Sam. |
| 23 | Confirmed | Manage chores → Browse chore catalog → After-Dinner Cleanup → Back returned to Manage chores. |
| 24 | Confirmed | A zero-point tie with Alex said “Earn 1 more points”. |
| 25 | Web | Short landscape browser viewport. The native app uses portrait orientation. |
| 26 | Confirmed | All three reported steps were checked initially. Deselecting Dry2 sent only Dry0 and Dry1. UX decision, no mismatch in storage. |
| 27 | Confirmed | Request a local reset then submit invalid email. Both success and error remained visible. |
| 28 | Confirmed | A synthetic password entered at sign-in persisted into Create. Registration succeeded without typing it again. UX decision. |
| 29 | Confirmed | Earn 45, add 150, undo 150. Wallet claimed 105 to level 3 at both 45 and 150 current XP with peak 195. Level 3 appeared at 300. |
| 30 | Partial | Level 1 and 2 were both Rookie. The level-up component always prefixes the title with “New title” in English. The moment was not captured on Android. |
| 31 | Confirmed | One-step Annual showed “Finish all 1 before due”. |
| 32 | Not seen | Local callable concurrency only. 15 groups of three accepts succeeded, all assignments were correct and 15 subsequent retries succeeded. Prior intermittent failures remain open. |
| 33 | Not seen | Italian Arcade, Bernardo Ferreira, zero streak. Name used two lines and level used three at this width. Narrower widths remain open. |

Prioritize schedule loss, peer undo recovery, and the wallet calculation. Keep the hosted invite language regression in the web suite. Treat the checks for blocking, stale admin controls and reporting as distinct. A server-side denial does not validate what the app offers.
