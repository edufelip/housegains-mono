# HouseGains transition map

This map covers the mobile app in Arcade, Soft and Sticker. The four persistent tabs travel in dock order. Add opens the chore manager as a child page. The dock stays put on tab changes. Navigation pushes from the trailing side in 270 ms and returns from the leading side in 220 ms. In-place changes use a 170 ms opacity fade. A press must respond immediately, including a second tap on the active tab.

The [route policy](../../features/housegains-screens/transitions.ts) covers every signed-in destination. [RouteFrame](../../features/housegains-screens/route-frame.tsx) distinguishes a change of page from a different view of the same page. [Motion primitives](../../components/housegains/transition.tsx) also handle live Reduce Motion changes. Reduced motion shows the final state directly. The OS controls native alerts, authentication prompts, permissions, share sheets, email, legal links and store review UI.

## Navigation

Each row includes the reverse path where one exists. Returning to another tab from a detail page moves back as a stack, regardless of tab order.

| From | Action | Result |
| --- | --- | --- |
| Launch or session change | Hydrate appearance, account, language and household | Loading, retry and resolved content fade. No private screen stays mounted behind sign-out. |
| Theme picker | Swipe or tap an arrow, choose a theme, open or close language | Native horizontal pager, then sign-in or the signed-in destination. Language is a sliding sheet. |
| Sign-in | Create account, reset password, back to sign-in | Fade the form mode in place. Signing in resolves the household or held invite. |
| Create household | Back, create or continue, join, delete account | Back to theme, forward to setup catalog, Join or deletion. |
| Setup catalog | Back, open template, build custom, next | Back to Create, push template or builder, continue to Invite. |
| Invite | Back or skip | During setup return to catalog or advance to assignments. From Today or Settings return to the launching page. |
| Assignments | Back or finish | Back to Invite or advance to Today. |
| Join | Open scanner, cancel, valid scan | Slide the camera page in or out. Return the scanned value to the editable field. Join is always explicit. |
| Join | Back or accepted membership | Return to Create, unfinished setup or Today as applicable. A new invite delivery can replace a code in place. |
| Invite URL | Short or long path, cold, warm or repeated | Native stack handles URL entry. A delivery within the current app opens Join. Edits do not retrigger a link. |
| Today, Feed, Ranks, Settings | Press a different main tab | Slide content left toward later tabs and right toward earlier ones. Reselecting gives press feedback without replacing content. |
| All docks and Today empty state | Add | Push the chore list. Back returns to Today. |
| Today | Next, quick help or chore row | Push the same detail page. Back returns to Today. |
| Today | Starter, invite, wallet chip | Push a prefilled builder, Invite or Wallet. |
| Chore detail | Finish, late receipt, peer undo, timeout | Fade through pending, celebration or detail with a notice. These are states of one chore. |
| Celebration | Post, Back or pending Back | Posting opens Feed. Back returns to Today. An undo must invalidate a late completion. |
| Wallet | Open streak from empty or populated wallet | Push streak. Back to wallet, then Today. |
| Ranks | Adjust next week | Push the chore list. Back returns to Today. |
| Settings | Edit household, invite, manage chores, reports, delete account | Push the selected page. Save, Back or Cancel returns to Settings. Leaving the household fades to Create. |
| Chore list | Add from catalog, build custom, edit | Push management catalog or builder. Return preserves the manager's origin. |
| Management catalog | Back, done, template details, build | Return to the originating main page or list, or push details or builder. |
| Template details | Customize, use as is, Back | Customize pushes a builder. Save or Back returns to catalog during setup or the chore list during management. |
| Builder | Save, cancel, close | Return to setup catalog or chore list. Failed saves remain in place. |
| Reports, household safety and completion | Confirm, report, review a subset, cancel | Slide the sheet on presentation and dismissal. Fade selections, sending, errors and confirmation inside it. |
| Missing data, unavailable feature or lost access | Retry or return | Fade replacement content. The fallback's return control navigates to its defined destination. |

## Local state and controls

| Area | Fade trigger |
| --- | --- |
| Shared actions | Busy or disabled labels, retry, validation, empty, unavailable, storage and sync panels. Keep focus and draft identity. |
| Appearance, language and authentication | Picker errors, language selection and retry, form switch, sign-in error and reset confirmation. |
| Household | Icon and color preview, save errors, invite availability, copy, regenerate, assignment selection and confirmation, scanner errors and code validity. |
| Today | New or changed step, helper, next action, invite suggestion, finished check, bonus status, incoming trade count, expanded trade cards, answer, expiry, block or error, rating prompt. |
| Feed and ranks | Empty and populated content, posts, weekly totals, recap visibility, badge preference, retry and failed preference save. |
| Manager and catalog | Active, paused, added, deleted or reassigned rows, selected category, selected templates, pending writes and failures. |
| Builder | Icon, category, recurrence kind, weekday, interval validation, add, remove, reorder, assignees, XP total, save and validation results. |
| Chore | Completion, undo, busy row, expiry, conflict, moderation, revocation, bonus and post feedback. No replay on each countdown tick. |
| Account and safety | Sign-out, delete error, reminders, links, roles, roster, block state, reasons, selected steps and report results. |
| Previews | Expand, collapse, sample, first member, absences, stickers and simulated rewards. |
| Rewards | Wallet and pending balance, away weeks and save results. Earned moments retain the separate [reward motion rules](motion-and-haptics.md). |

Text entry, selection cursors, countdown ticks, drag tracking and scrolling follow input directly. Only derived changes such as validity and XP summaries animate. The development crash trigger deliberately terminates the app and has no transition.

## Acceptance checks

1. In each theme, traverse the dock both ways, rapidly reverse direction, tap the selected item twice, and open Add. Check the bottom bar stays aligned and the next tap reaches the intended control.
2. Edit a builder, switch recurrence, use an XP stepper, correct validation, and cancel. Check input, scroll and focus remain stable until navigation.
3. Exercise initial loading, empty data, retry, late completion and peer undo. Check state text updates immediately and no outgoing control remains interactive.
4. Deliver an invite twice with an edit and Back between deliveries. Check scanner cancellation and denied camera permission.
5. On completion, check that the full percentage stays on one line at display size in each theme. With larger system text, the badge should grow with the number and leave the translated word and bonus readable.
6. Repeat with Reduce Motion, long translations and large text. Check that actions, labels and final state are identical with no travel.
