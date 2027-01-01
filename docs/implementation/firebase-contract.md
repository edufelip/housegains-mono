# HouseGains Firebase contract (v1)

Status: authoritative for v1. Replaces the Bun/Elysia `apps/server` (removed) and the
local-only `HouseholdClient` adapter. Decided 2026-11-13.

## Projects

| Variant | Firebase project | iOS bundle | Android package |
| --- | --- | --- | --- |
| dev | HouseGains (`housegains`, `1096770967095`) | `com.housegains.app.dev` | `com.housegains.app.dev` |
| release | HouseGains (`housegains`, `1096770967095`) | `com.housegains.app` | `com.housegains.app` |

Both variants share Firebase Auth users, Firestore data, Cloud Functions, and
Remote Config. Each native build requires a registered app for its bundle ID or
package and matching native Firebase config from HouseGains. For QA on shared
Firebase, use dedicated test accounts and households. Use emulators for tests
that reset data or exercise destructive flows.

The CLI aliases `default`, `dev`, and `prod` all select the live project `housegains`. Always specify `--project prod` for an approved deployment.
Use `--project demo-housegains` for local emulators.

Emulator tests use `demo-housegains` by default and require Auth and Firestore
emulator hosts and a `demo-` project ID.

The mobile client routes Auth, Firestore, and regional Functions to the local
Emulator Suite before the React providers mount when the native Firebase project
is `demo-housegains`, including Metro sessions started without the flag. The demo
native files use a synthetic API key placeholder that passes the Firebase SDK's
format check. If a development bundle sets `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1`
with any other native project, JavaScript startup stops with instructions to
export the flag and rebuild the dev app. In emulator mode the JavaScript client uses bundled picker styles
without initializing or fetching Remote Config, skips messaging token operations
and subscriptions, and leaves the Crashlytics JavaScript SDK unloaded. Account sign-out still clears
the Firebase Auth session.

Region for Functions: `us-central1`. Firestore: `(default)` database, `nam5`.
The Hosting target `site` maps to the primary site ID `housegains` and uses
`apps/firebase/hosting/public`. The public domain is `https://housegains.web.app`.
See [the legal page checks](legal-pages.md) for local verification, preview deployment and live checks.

## Repository layout

```
apps/firebase/
  firebase.json            # firestore, functions, hosting, emulators
  .firebaserc              # default, dev, and prod resolve to housegains
  firestore.rules
  firestore.indexes.json
  functions/               # TypeScript, Node 22, firebase-functions v6 (2nd gen)
    src/index.ts           # exports every function below
    src/domain/*.ts        # pure logic (recurrence, instances, bonus, invites) + unit tests
    test/                  # rules + functions tests against the emulators
  hosting/public/          # static site (landing, /j/<code>, legal, .well-known)
```

## Auth

Firebase Auth providers: Apple, Google, Email/Password (Firebase sends the reset email).
Every callable requires `request.auth`. `uid` is the member id everywhere.

Google Sign-In uses the trimmed `EXPO_PUBLIC_GOOGLE_OAUTH_WEB_CLIENT_ID` when
set. When it is blank, `apps/mobile/app.config.ts` reads the type-3 web client
from the selected variant’s Android `google-services.json`, under that variant’s
package entry. Expo embeds the resolved value in `extra.googleAuth.webClientId`
for both iOS and Android. Config evaluation fails if a HouseGains variant cannot
resolve a web client. The dev emulator config leaves the web client empty and
hides Google Sign-In. CI and Android App Distribution pass the repository
variable `EXPO_PUBLIC_GOOGLE_OAUTH_WEB_CLIENT_ID` to the release-package preflight.

Run `python3 -B scripts/check_android_google_sign_in.py` from the repo root with
Bun on PATH. It checks the Firebase project ID and number and requires both
a type-3 web client and a type-1 Android client
under the `com.housegains.app` entry in the production `google-services.json`.
A configured web ID must match a type-3 client there. This strict check runs
in a separate CI job and blocks Android App Distribution before signing, even
for a dev APK. Its validation covers `com.housegains.app` only. Google Sign-In for
`com.housegains.app.dev` requires its own Android OAuth client for the signing
certificate in the shared project.

On iOS, the Xcode Firebase phase uses Python 3 to match the production
`REVERSED_CLIENT_ID` by scheme value. The derived Info.plist keeps
the production callback for `prod` with `com.housegains.app` and substitutes
the dev plist's callback for `dev` with `com.housegains.app.dev`. A mismatched
pair gets neither callback. The offline `python3 -B scripts/check_ios_google_sign_in.py` check
exercises the phase with fixtures and validates the native and Expo schemes.

For iOS App Distribution, native Apple sign-in requires initialized Firebase
Auth and the Apple provider enabled in the project targeted by the build.
After sign-in, the app reads the user's own `users/{uid}` document and calls
`ensureProfile` in `us-central1` if the document is missing. The iOS workflow
checks Auth initialization only. Apple provider enablement and deployment of
`ensureProfile` require separate verification.

## Data model (Firestore)

All timestamps are Firestore `Timestamp`. Ids are Firestore auto-ids unless stated.

`users/{uid}` — owner can read; owner may write only `displayName`, `locale`, `themeId`,
`fcmTokens` (array of strings, max 10), `remindersEnabled` (bool). Everything else is
function-only.
```
displayName: string (1..40)   initials: string (1..3)   color: string (#rrggbb)
householdId: string | null    locale: 'en-US'|'pt-BR'|'es-ES'|'fr-FR'|'de-DE'|'it-IT'
themeId: 'arcade'|'sticker'|'soft'   fcmTokens: string[]   remindersEnabled: bool
createdAt
```
`users/{uid}/inbox/{id}` — owner can read, nobody writes from the client (`ackCelebrations` marks rows seen).
Gamification celebrations queued while the app was away (`Celebration & { seen, createdAt }`, id = celebration id;
gamification contract C3).

`wallets/{uid}` — owner can read, client writes: none. The Ganhos wallet projection (gamification contract C3), and its
append-only `wallets/{uid}/ledger/{key}` rows (owner reads). Deleted with the account.

`gamification/**` — no client access: `gamification/config` (the published rule set pointer only: `activeVersion`, `previousVersion`; the program itself is always on, a missing doc means the built-in default rule set),
`gamification/ruleSets/items/{version}`, `gamification/alerts/items/{id}`, `gamification/audit/items/{id}`,
`gamification/adjustments/items/{id}`. See gamification contract C1/C2/C9.

`households/{hid}` — readable by members (`request.auth.uid in resource.data.memberUids`).
Client writes: none.
```
name (1..40)  icon  color  timeZone (IANA)  weeklyGoalXp: number|null
creatorUid  memberUids: string[] (max 12)  setupComplete: bool  createdAt  updatedAt
```

Subcollections of `households/{hid}` (readable by members unless noted, client writes: none):

- `members/{uid}` — `name, initials, color, role: 'creator'|'admin'|'member', xp, xpPeak, levelFloor, joinedAt`
  (`xpPeak` = max XP ever, written in the same transaction as `xp`; new members start at `xpPeak: 0, levelFloor: 1`).
  Exactly one `creator` (always an admin); "admin rights" means `role` is `creator` or
  `admin`. Existing creator-only callables stay creator-only; admin rights only add the
  moderation powers below. Creator succession (leave / remove / delete account) picks the
  longest-standing remaining admin, else the longest-standing member.
  A deleted account leaves a tombstone: `name: 'Former member'`, `initials: '?'`,
  `deleted: true`, and the uid is removed from `memberUids`.
- `chores/{choreId}` — the `Chore` shape in `apps/mobile/features/household/types.ts`
  plus `recurrenceAnchor` (YYYY-MM-DD), `generatedThrough` (YYYY-MM-DD) and the server-set
  `createdAt`, `updatedAt`, `createdBy` and `xpRaisedAt` (gamification engine inputs).
- `instances/{instanceId}` — the `Instance` shape (with `choreSnapshot`, embedded
  `completions[]` and `bonusAwards` map). `dueAt` is a Timestamp. Id is
  `${choreId}_${YYYY-MM-DD}` so generation is idempotent. Moderation adds
  `disputeStatus: 'open'|'resolved'|'expired'` (absent = never disputed) and
  `revocations[]`: `{ subtaskId, memberId, xp, actorUid, verdict: 'partial'|'not_done', at }`,
  appended when an admin revokes a completion. An instance that carries a `disputeStatus` or a
  non-empty `revocations[]` is a review record: chore edits (`saveChore`, `setAssignments`,
  `setChoreActive`, `deleteChore`) never rewrite or delete it, even when undo left it `open` with no completions.
  `retiredAt?: Timestamp` is set on such a record when it is still open in the future with no completions and its chore
  is deleted or paused: the record stays but is out of play (no reminders; `completeSubtask` fails with
  `failed-precondition`; not counted as assigned or missed in the week stats or the on-time counts). The overdue pass
  still closes it (`partial`); reactivating the chore clears `retiredAt` on the ones still in the future. Edits apply
  the new `assigneeIds` to a review record; its subtasks and due time stay as recorded. **Mobile type contract:** the
  instance type gains `retiredAt?: Date | null`, and clients hide an instance that has it.
- `turnTrades/{tradeId}` — one participant-only, consent-based request for one generated instance:
  `{instanceId, choreId, dateKey, fromUid, toUid, status: 'pending'|'accepted'|'declined'|'expired',
  expectedAssigneeIds, expectedDueAt, expectedInstanceUpdateTime, fromMemberJoinedAt, toMemberJoinedAt,
  expiresAt, createdAt, updatedAt, respondedAt?, respondedBy?, acceptedAt?, expiredAt?, expiredReason?}`.
  `tradeId` is a deterministic hash of household, instance, source, target and both members' current
  `joinedAt` timestamps,
  making retries idempotent. A request never changes `chores/{choreId}` or another instance. Acceptance replaces
  only `fromUid` with `toUid` in the recorded instance, after rechecking membership, active chore, future untouched
  status, the expected assignee set, deadline, instance `updateTime`, and both member identities in one
  transaction. Any instance edit (including an edit and revert) invalidates the request. Decline is target-only
  and leaves the instance unchanged. `expiresAt` is the instance's `dueAt`; responses after it fail and mark the
  request expired. Terminal deterministic ids are never reopened. Firestore reads are limited to `fromUid` and
  `toUid`; clients should query with one of those fields rather than reading the whole collection.
- `ledger/{entryId}` — the `XpLedgerEntry` shape (`memberId` = uid). Sources are
  `subtask | bonus | undo-subtask | undo-bonus | revoke-subtask | revoke-bonus`; undo and
  revoke rows are signed reversals with `reversesEntryId`, and revoke rows also carry
  `moderation: { actorUid, disputeId | null, verdict }`.
- `disputes/{instanceId}` — one dispute per instance (doc id = instanceId), readable by
  members:
  `instanceId, choreName, status: 'open'|'resolved'|'expired', subtaskIds (union of every
  report), completerIds, completionIds? (the ids of the reported completions, union over reports; absent on
  older disputes), reports: { uid, subtaskIds, reason (0..280), createdAt }[],
  verdict?, revokedSubtaskIds?, resolverUid?, createdAt, resolvedAt?, expiresAt`
  (`expiresAt` = earliest disputed completion + 72 h). The hourly `closeWeeks` job
  (moderation contract Part B) marks open disputes past `expiresAt` as `expired` and sets
  `instances.disputeStatus = 'expired'`, one transaction per dispute that re-checks it is still open; a resolve
  refuses a past-window dispute in the meantime.
- `weeks/{weekStart}` — closed-week snapshot written only by the hourly `closeWeeks` job
  (moderation contract Part B); readable by members, never rewritten by later moderation.
  `weekStart` is the Monday's `YYYY-MM-DD`, `weekEnd` the Sunday's:
  `weekStart, weekEnd, timeZone, closedAt,
  members: { [uid]: { xp, subtasks, assignedDue, missed } },
  topMember: { memberId, xp, subtasks } | null,
  wallOfShame: { memberId, missed, assignedDue } | null,
  gamification?: { onTimeRate, dueInstances, doneOnTime, goalReached, weeklyGoalXp, processedAt, skipped? }` (the Part C
  aggregates, a snapshot a replay reuses, written by the same close on every close;
  `processedAt` is written only once the engine run for the week committed, and its absence is what makes `closeWeeks`
  replay the week, oldest first, within the last 8 weeks. A week of a household without a creator carries
  only `{ processedAt, skipped: 'no-creator' }` and is never replayed; there is no eligibility flag and no `'off'`/`'cohort'`
  marker any more, though old docs may still carry one, terminal).
- `feed/{postId}` — `instanceId, memberId, createdAt`. Id `${instanceId}_${uid}`
  (one post per member per instance).
- `meta/invite` — `code, expiresAt, uses, maxUses, revoked` (the current invite).
- Gamification (gamification contract C3, server-written, members read): `organizer/{creatorUid}` (Zelo projection),
  `organizerLedger/{key}` (Zelo ledger), `events/{id}` (server events), `gamiProcessed/{ledgerRowId}` (XP rows an engine
  run covered) and `gamiReminders/{weekStart}:{member|creator}` (reminder claims).

`inviteCodes/{code}` — no client access. `householdId, expiresAt, uses, maxUses, revoked`.
Codes: 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, TTL 7 days, max 8 uses.

`reports/{id}` — no client access. `reporterUid, householdId, kind: 'member'|'household'|'chore',
targetId, reason (0..500), createdAt`.

Composite indexes: `instances` by `dueAt` asc; `ledger` by `createdAt` asc and desc (the `ledger.createdAt` field
override lists both: an override replaces the automatic single-field indexes, and the week close, the reminders and
the admin lookup need both orders; `functions/src/firestore-indexes.test.ts` pins this); `feed` by `createdAt` desc. Collection-group `instances` by `status, dueAt` for reminders;
`disputes` by `status, expiresAt`; `ledger` by `memberId, source, createdAt` (the gamification velocity window);
collection-group `ledger` by `source, createdAt` (the admin simulator reads the last N days of `households/*/ledger`).

Security rules (`firestore.rules`): members read the household subcollections; the owner reads `users/{uid}`,
`users/{uid}/inbox/*`, `wallets/{uid}` and `wallets/{uid}/ledger/*`; nothing but the whitelisted profile fields is
writable from the client; `inviteCodes`, `reports`, `gamification/**` and anything unlisted are closed.

## Callable functions (`onCall`, 2nd gen)

Inputs are validated; errors use `HttpsError` codes below. Every household-scoped
call takes `householdId` and fails `permission-denied` unless the caller is in `memberUids`.

| Name | Input | Effect / rules |
| --- | --- | --- |
| `ensureProfile` | `{displayName, locale, themeId}` | Create `users/{uid}` if missing (initials + color derived). Idempotent. Returns the profile. |
| `createHousehold` | `{name, icon, color, timeZone}` | `failed-precondition` if user already has a household. Creates household, creator member, invite (`meta/invite` + `inviteCodes`). Sets `users.householdId`. Returns `{householdId}`. |
| `updateHousehold` | `{householdId, name, icon, color, weeklyGoalXp?}` | Creator only. |
| `joinHousehold` | `{code}` | Uppercase/trim. `not-found` bad code; `failed-precondition` expired/revoked/full/already in a household; `resource-exhausted` if 12 members. Transaction increments `uses`. Returns `{householdId}`. New member docs start at `xpPeak: 0, levelFloor: 1`. |
| `rotateInvite` | `{householdId}` | Creator only. Revokes the old code and issues a new one. If the metadata cannot identify the old code, rotation finds and revokes active codes belonging to this household. |
| `saveChore` | `{householdId, chore}` | Creator only (v1). Create or update; validates subtasks (1..12, xp 1..100), bonusXp 0..200, assigneeIds ⊆ members. Regenerates future open instances (keeps instances with completions). Returns `{choreId}`. |
| `setAssignments` | `{householdId, choreId, assigneeIds}` | Creator only. Updates chore + future open instances. |
| `setChoreActive` | `{householdId, choreId, isActive}` | Creator only. Pausing deletes future untouched instances. |
| `deleteChore` | `{householdId, choreId}` | Creator only. Deletes chore and future untouched instances; keeps history. |
| `requestTurnTrade` | `{householdId, instanceId, toUid}` | The caller must be an assignee of an untouched future instance; `toUid` must be a different current household member who is not already assigned. Creates an idempotent pending request expiring at that instance's `dueAt`; never updates the recurring chore or another instance. |
| `respondToTurnTrade` | `{householdId, tradeId, decision: 'accept'|'decline'}` | Only `toUid` may respond. Decline records consent without changing the instance. Acceptance transactionally rechecks the active household, chore, future/open untouched instance, expected assignment/deadline, instance `updateTime` and both members' `joinedAt`, then replaces only `fromUid` with `toUid`. A stale, missing, edited (even reverted), completed, reassigned, retired or expired instance is rejected and the request expires. |
| `completeSubtask` | `{householdId, instanceId, subtaskId}` | Any member. Transaction: `already-exists` if that subtask is done; append completion (`isAssist` = caller not in assignees), ledger `subtask` credit. When all subtasks are done: status `done`, compute `bonusAwards` with the existing `calculateBonusAwards` rule and write `bonus` ledger rows. Else status `partial`. Writes `xp` and `xpPeak` (never decreasing) in the same transaction, then runs the gamification engine (always on). Returns `{instanceId, subtaskId, status, completionId, celebrations}`: `celebrations` is the caller's `Celebration[]` (`[]` when the run earned the caller nothing). |
| `undoSubtask` | `{householdId, instanceId, subtaskId}` | Only the completer, within 5 minutes. Reverses subtask credit and, if the instance was `done`, every still-active bonus row (`undo-*` rows with negative amounts and `reversesEntryId`). A revoked (already reversed) row is never reversed again. The engine claws back exactly what the rows paid. `xpPeak` is not lowered. |
| `setMemberRole` | `{householdId, memberId, role: 'admin'\|'member'}` | Creator only (`permission-denied`). `invalid-argument` if `memberId` is the caller; `not-found` if not in `memberUids`. Idempotent. Returns `{memberId, role}`. |
| `reportCompletion` | `{householdId, instanceId, subtaskIds?, reason?}` | Any member **without** admin rights; admins get `permission-denied`. `subtaskIds` defaults to every completed subtask the caller did not complete; each id must be completed (`failed-precondition`) and not the caller's own (`invalid-argument`). `failed-precondition` for an instance without completions, an empty target list, completions older than 72 h, or a resolved/expired dispute. Creates or appends to `households/{hid}/disputes/{instanceId}` (`already-exists` if the caller already reported), sets `instances.disputeStatus = 'open'`, pushes FCM to every admin-rights member. Returns `{disputeId}`. |
| `resolveDispute` | `{householdId, disputeId, verdict: 'done'\|'partial'\|'not_done', subtaskIds?}` | Admin rights required. `not-found` / `failed-precondition` for a missing / not-open (or past-window) dispute. Conflict of interest: `permission-denied` if any disputed completion was made by the caller, unless they are the only admin. A verdict only touches the completions a report named (`completionIds`): a subtask the reported member undid and somebody else then completed stands, and is not part of the conflict check or the notifications. Disputes without `completionIds` match by subtask id. `done` keeps everything; `not_done` revokes every disputed subtask; `partial` needs a strict subset of the disputed subtasks (`invalid-argument`, also when only one subtask is disputed). If the dispute's instance no longer exists the dispute resolves without revocations (nothing is left to revoke). Revocation per contract A3; notifies the completers and reporters who are still members via FCM only (no inbox row). Returns `{disputeId, verdict, revokedSubtaskIds}`. |
| `moderateInstance` | `{householdId, instanceId, verdict: 'partial'\|'not_done', subtaskIds?}` | Admins mark a logged completion directly. `not_done` targets every completed subtask (or `subtaskIds`); `partial` needs a strict subset of the completed subtasks. Same 72 h window and conflict-of-interest rule as `resolveDispute`; when an open dispute exists the rule covers the targets and the completions the dispute covers (the call closes that dispute). Resolves an open dispute for the instance with this verdict and stamps its id in `moderation.disputeId` of the revoke rows. Returns `{instanceId, verdict, revokedSubtaskIds}`. |
| `finishSetup` | `{householdId}` | Creator only. `setupComplete = true`. Pays the one-off Zelo setup award (engine, once per household). |
| `postCompletion` | `{householdId, instanceId}` | Member who completed at least one subtask of a `done` instance. Idempotent by id. Returns `{postId, created, celebrations}` (the 2-Ganhos share earn, once per day). |
| `ackCelebrations` | `{ids: string[]}` | Marks the caller's `users/{uid}/inbox/{id}` rows seen. 1..50 ids (`invalid-argument`); unknown ids and other users' rows are ignored. Returns `{ok, acknowledged}`. |
| `setAwayWeeks` | `{householdId?, weekStarts: string[]}` | Away mode (gamification C7): future Mondays in the household time zone, at most 3 per calendar year (past away weeks count). Replaces the future list; stores `wallets/{uid}.streak.awayWeeks`. `invalid-argument` (format, not a Monday), `failed-precondition` (not in the future, yearly limit, no household), `permission-denied` (not a member). Returns `{weekStarts}`. |
| `leaveHousehold` | `{householdId}` | Removes caller from `memberUids`, tombstones member doc, removes caller from chore and open-instance assignees, clears `users.householdId`. If the caller is the creator, ownership moves to the longest-standing remaining admin or, if there is none, the longest-standing remaining member. If nobody remains, the household and all subcollections and its invite codes are deleted. |
| `removeMember` | `{householdId, uid}` | Creator only, not self. Same cleanup as leave for that uid. Also revokes the current invite and issues a replacement. |
| `reportContent` | `{householdId, kind, targetId, reason}` | Any member. Writes `reports/{id}`. |
| `deleteAccount` | `{}` | Runs `leaveHousehold` logic if in a household, deletes `wallets/{uid}` with its ledger and `users/{uid}/inbox` (Zelo rows stay), deletes `users/{uid}`, then deletes the Auth user. Ledger and completion rows keep the uid; the tombstone gives them the name "Former member". |

For an Apple-linked account, the mobile client confirms the linked Apple identity,
reauthenticates the same Firebase user and awaits Apple token revocation before
calling `deleteAccount`. The callable still receives `{}`. Apple credentials must
never be sent in its payload or recorded in logs. This is a client-side sequence.
The callable cannot attest to revocation by older clients.

### Admin callables (gamification back office, contract C10)

Code in `functions/src/admin-gamification/`. Every one requires `request.auth.token.admin === true`
(`unauthenticated` without sign-in, `permission-denied` without the claim; grant it with
`functions/scripts/set-admin-claim.mjs`). The request/response shapes are `apps/admin/src/api-types.ts`
(`functions/src/admin-gamification/api-types.ts` is a checked copy). Dates are ISO strings. Every mutation writes
`gamification/audit/items/{id}` — `{action, actorUid, at, before, after}` — in the same transaction as the change.
Paths: `gamification/config` (the rule-set pointer, written by publish/rollback only), `gamification/ruleSets/items/{version}`, `gamification/alerts/items/{id}`,
`gamification/audit/items/{id}`, `gamification/adjustments/items/{id}`.

| Name | Input | Effect / rules |
| --- | --- | --- |
| `adminListRuleSets` | `{}` | Every rule set, newest version first, rules inlined. |
| `adminSaveDraft` | `{version?, notes, rules}` | `rules` goes through `validateRuleSet`; failures are `invalid-argument` with every error in the message. No `version`: creates the next integer as a `draft`. With `version`: overwrites that draft (`not-found`; `failed-precondition` if it is not a draft). Audit `ruleSet.createDraft` / `ruleSet.updateDraft`. |
| `adminPublish` | `{version}` | One transaction: draft (re-validated) → `published`, the previously active set → `archived`, `activeVersion` = version, `previousVersion` = the old active. `not-found`; `failed-precondition` if not a draft. The config cache of the serving instance is dropped; other instances pick it up within 60 s. Audit `ruleSet.publish`. |
| `adminRollback` | `{}` | Swaps `activeVersion` and `previousVersion` (statuses follow). `failed-precondition` without a previous version. Audit `ruleSet.rollback`. |
| `adminSimulate` | `{rules, days: 1..28}` | Validates `rules`, replays the last N days of `households/*/ledger` XP rows (events rebuilt by the trigger's `buildReplayEvents`) in time order through the published rule set (or `DEFAULT_RULE_SET`) and the draft, against fresh in-memory projections. **No writes.** Returns per-side Ganhos/Zelo totals, members affected, cap hits (an award the caps trimmed or blocked), average per member, and a per-rule table (a side that does not define a rule is `null`). `failed-precondition` above 20 000 rows. |
| `adminLookupUser` | `{uid}` | The wallet summary (`null` without a wallet), up to 500 wallet ledger rows newest first each with an `explanation`, and the pending adjustments for that uid. |
| `adminAdjust` | `{uid, amount, reasonCode, note}` | Integer, non-zero `amount`; `reasonCode` ∈ correction/abuse/support-goodwill; non-empty `note` ≤ 500. `not-found` without a wallet. \|amount\| ≤ 500: applied at once (`{id: null, status: 'applied'}`); otherwise a `pending` adjustment (`{id, status: 'pending'}`). Applying = ledger row `admin.adjust` (key `admin.adjust:{adjustmentId}:{uid}`, signed amount, `reason` = note) plus the projection, in one transaction; `failed-precondition` if the balance would go below 0. Audit `adjust.apply` / `adjust.request`. |
| `adminApproveAdjustment` | `{id}` | The requester gets `permission-denied`; an adjustment that is not pending gets `failed-precondition` (so a double approval applies once); `not-found`. Applies as above, marks it `applied` with `approvedBy`/`appliedAt`. Audit `adjust.approve`. |
| `adminListAlerts` | `{}` | The 200 newest alerts (C9). |
| `adminRebuildWallet` | `{uid}` | Replays `wallets/{uid}/ledger` into balance, lifetimeEarned, pendingBalance, nextSpendableAt and level; keeps streak, achievements, stats and caps; `xpPeak` never decreases; `projectionVersion` + 1. One transaction. Returns `{uid, rows, balance}`; `not-found` without wallet and ledger. Audit `wallet.rebuild`. |
| `adminBackfillLevelFloors` | `{}` | Every `households/*/members/*` without `levelFloor` gets `levelFloor = floor(xp/100)+1` and `xpPeak = max(xpPeak, xp, 0)`; chunks of 200 in transactions. Returns `{updatedMembers}`. Audit `members.backfillLevelFloors`. |

## Scheduled functions

- `generateInstances` — daily 03:00 UTC: for each active chore, create instances up to
  14 days ahead in the household time zone (same rules as the current local client:
  `parseRecurrence`, `isRecurrenceDueOnDate`, due time, catch-up capped at 365 days).
- `sendReminders` — every 30 minutes: for instances due within the next 60 minutes,
  status `open`/`partial`, and no reminder sent (`reminderSentAt` missing), send FCM to
  each assignee with `remindersEnabled !== false`, localized to the user's `locale`
  (title: chore name; body: "Your turn: {chore} is due at {time}" in 6 languages).
  Set `reminderSentAt`. Remove tokens FCM reports as unregistered.
- `closeWeeks` — every 60 minutes, for every household: close the finished week
  (moderation contract Part B) once local time passes Monday 03:00 of the following week
  — write `households/{hid}/weeks/{weekStart}` with `create()` (idempotent), then push
  localized FCM only on the run that created the doc. The top member notification is sent when
  `topMember` is present. The anonymous household chore summary is sent when `wallOfShame`
  is present and reports the totals of `missed` and `assignedDue` across the closed week's
  `members`. Shared chores count once per assignee recorded in that week. Every run also expires open
  disputes past `expiresAt` (`status: 'expired'`, `instances.disputeStatus = 'expired'`,
  completions stand; a dispute whose instance is gone only has its own doc expired) whether or not a week closed that
  hour. It also tidies pending turn trades past their instance `expiresAt`; response transactions enforce that deadline
  immediately. The week close, the notifications, the hooks and the expiry steps are isolated: one failing is logged
  and never skips the others. Per-household errors are logged and never stop the other households. Pure logic lives in
  `functions/src/domain/standings.ts`; the gamification engine (contract Part C) hooks
  into the exported `afterWeekClosed(context)` after a fresh close: `scheduled.ts` registers the
  `gamiWeekClosedHook`, which runs `household.week_closed` through the engine (goal, streak, Zelo, achievements,
  localized FCM for the week's earnings) and writes `weeks/{weekStart}.gamification`, with `processedAt`
  once the engine run committed. A pass that finds closed week docs of the last 8 weeks without `processedAt` runs the
  hook again, oldest first, from each stored week doc (same `closedAt`, same member stats, same stored aggregates); the
  engine's keys make that idempotent, and weeks with a doc are never replayed as gap weeks. A week of a household
  without a creator gets a terminal `skipped: 'no-creator'` marker; every other week is always processed (the program has
  no switch). A week doc from before the eligibility flag existed (closed while the program was off) and still without a
  marker would be replayed and paid; stamp such docs with `gamification.processedAt` before deploying if that is not wanted.
- `gamificationReminders` — every 60 minutes: streak-at-risk push on Sunday 18:00 local and house-running-late push on
  Saturday 10:00 local, every household, once per household per week and kind (the claim doc
  `gamiReminders/{weekStart}:{kind}` is created first), localized in 6 languages, `remindersEnabled` respected, then a
  `gami_reminder_sent` server event (gamification contract C7).

## Firestore triggers

- `replayGamiLedgerRowTrigger` — `onDocumentCreated('households/{hid}/ledger/{entryId}')`, the gamification safety net
  (contract C8). Skips rows the callable already marked in `gamiProcessed/{rowId}`; otherwise waits 3 s, re-checks, and
  re-runs the engine for the row. Ledger keys are deterministic and created with `create()` in the engine's
  transaction, so the callable and the trigger never double-pay.

## Hosting

- `/.well-known/apple-app-site-association` — `Content-Type: application/json`,
  appIDs `L4N9Z3Z82V.com.housegains.app` and `L4N9Z3Z82V.com.housegains.app.dev`, paths `/j/*`, `/join/*`.
- `/.well-known/assetlinks.json` — packages `com.housegains.app` and `.dev`; SHA-256
  fingerprints are placeholders until the Play App Signing key exists (tracked).
- `/j/**` and `/join/**` rewrite to `/j/index.html`: shows the code and App Store / Play links.
- `/privacy`, `/terms`, `/support`, `/delete-account` in 6 languages (`/pt-BR/privacy` …),
  English at the root path.

### Admin site (target `admin`)

The gamification admin app uses a separate Firebase Hosting target (contract Part C10).
`firebase.json` maps hosting target `admin` to `apps/firebase/hosting/admin`, where the
admin app's Vite build writes (Hosting only serves folders inside the Firebase project; a Vite + React +
TypeScript SPA; every route rewrites to `/index.html`). The `admin` target is
unbound in `.firebaserc`. Before an approved admin deployment, verify the admin
site ID in the `housegains` project, create the site if needed, and bind that
site ID to `admin`. Scope approved main-site deployments to `hosting:site`
while the admin target is unbound.

The app signs in with Firebase Auth (Google) and
only ID tokens carrying the `admin: true` custom claim may call the `admin*` callables.

## Remote Config

The appearance picker's pages come from one Firebase Remote Config parameter, `style_picker_config`.

- **Value:** a JSON string in contract v1: `{ "schemaVersion": 1, "styles": [...] }`. Each style sets `id`, `enabled`, `order`, `composition`, `nameTreatment`, `headingFont`, `copy` (`name` and `description`, each `{ key }` or `{ text }`) and `tokens`. Types: `apps/mobile/features/appearance/picker-config-types.ts`. Validator: `picker-config.ts`.
- **Bundled fallback:** the config bundled in the app is used whenever the parameter is missing, unparseable, or fails rules R1 and R3.
- **Activation:** the provider reads the already-activated value once at start. A background `fetchAndActivate` stores the newer value, which takes effect at the next cold start, never mid-screen.
- **Client package:** `@react-native-firebase/remote-config` 23.8.8.
- **Validation rules:**
  - R1: not an object, `schemaVersion !== 1`, or `styles` not an array; the whole config is ignored.
  - R2: a style failing a check is dropped with one error line and other styles are kept; unknown fields are ignored. R2a: `id` matches `STYLE_ID_PATTERN` and is unique. R2b: `composition`, `nameTreatment` and `headingFont` are in their allowed sets, `order` is a finite number, `enabled` is boolean or absent. R2c: every color token is `#RRGGBB`, `radius` is 0–32, `borderWidth` is 0–4.
  - R3: fewer than 2 valid enabled styles; the whole config is ignored.
  - R4: contrast of text/canvas, text/surface, muted/canvas and onPrimary/primary below 3:1 drops the style; below 4.5:1 keeps it with a warning.
  - R5: `copy.name` and `copy.description` are either a `{ key }` present in all six locale bundles, or a non-empty `{ text }` for each of en-US, pt-BR, es-ES, fr-FR, de-DE and it-IT.
  - R6: a saved style that is hidden or missing still resolves: the full `styles` list first, then the bundled style with that id, then the bundled style with the saved composition, then the first bundled visible style.
  - R7: new ids are allowed; they reuse a shipped composition.
  - R8: the value is read once at start; the background fetch applies at the next cold start.
  - R9: a style's tokens apply app-wide while that style is active.
  - R10: a bundled id whose canvas, primary or accent differs from the bundled value but whose description is still the bundled key gets the warning "description may no longer match".
- **Visible pages:** styles with `enabled !== false`, sorted by `order`, then `id`. Page order comes from this config: Sticker Pop, Arcade, Soft Home.

## Mobile client

`apps/mobile/features/household/firebase-household-client.ts` implements the same
`HouseholdViewModel` surface used by the screens, backed by Firestore listeners (reads)
and the callables above (writes). `loadDemo` and `dataMode: 'local-demo'` are removed.
Derived values (`weeklyTotals`, `streak`) are computed client-side from `ledger` with the
existing pure functions.

## Private member blocks and abuse reports

`setMemberBlocked({householdId, targetUid, blocked})` uses the signed-in UID as owner.
A block requires two different current members of the same home. Unblocking only removes
the caller's own entry and still works after a departure. The owner's
`users/{uid}/private/blocks` document contains a `uids` array and is deleted with their account.
Only that owner can read it. Clients cannot write it. No public member field or notification
identifies who blocked whom.

Both trade callables check both private lists transactionally before creating or acting on
pending consent. Blocking atomically expires pending requests in both directions. Participant
history keeps its existing read rules and terminal IDs stay closed. An acceptance committed
before a block stands. Shared assignments, chores, standings, completion disputes and
`reportContent` remain available. The other person's picker does not disclose incoming blocks.

### Moderator procedure

Use the authenticated Functions SDK in us-central1 with a separately authorized
`contentModerator: true` custom claim. Household roles and the gamification admin claim confer
no access. Direct Firestore reads and writes stay closed. No role is granted by these functions.

1. Call `listContentReports({})`. Review kind, household, target, reason and creation time.
   Follow `listContentReports({after: next})` until next is null, even on an empty page.
   Each page scans up to 50 records including pre-feature reports. Treat free text as sensitive.
2. Investigate under the approved moderation process. The API does not sanction accounts.
3. Call `resolveContentReport({reportId, version, outcome})` with the returned opaque reference
   and version. Use `dismissed` or `action_taken` after action is complete. Refresh on stale data.
   A new submission reopens review. Server-only resolution history under
   `reports/{id}/resolutions` retains the moderator UID, timestamp, reviewed version and outcome.

### Release prerequisites

After separate approval, roll out rules and Functions before the mobile client. Verify the
authorized operator workflow with fresh credentials, then check blocking with two accounts
on the actual release candidate, including offline recovery, all themes and large text.
Only for that verified candidate, revisit the IARC user-interaction question and mark
individual blocking available if confirmed. Leave existing store answers untouched until then.
