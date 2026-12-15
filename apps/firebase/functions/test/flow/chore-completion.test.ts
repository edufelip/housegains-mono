import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import {
  completionReceipt,
  mapChore,
  mapHouseholdDoc,
  mapInstance,
  mapLedgerEntry,
  mapMember,
  mapInvite,
  mapProfile,
} from '../../../../mobile/features/household/household-mapping';
import { expect, it } from 'vitest';
import {
  adminAuth,
  adminDb,
  choreInput,
  createHousehold,
  daytimeZone,
  must,
  nextOpenInstance,
  PROJECT_ID,
  withProfile,
} from '../emulator/helpers';

import { openChore } from './android';

const out = process.env.FLOW_OUT;
if (!out) throw new Error('Missing FLOW_OUT. Run bun run verify:flow chore-completion --platform firebase.');

it('shows the committed two-member bonus and reverses it on undo', async () => {
  expect(PROJECT_ID).toBe('demo-housegains');
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:8080');
  expect(process.env.FIREBASE_AUTH_EMULATOR_HOST).toBe('127.0.0.1:9099');
  expect(process.env.FUNCTIONS_EMULATOR_HOST ?? '127.0.0.1:5001').toBe('127.0.0.1:5001');
  const peer = await withProfile('peer', 'Alex');
  const actor = await withProfile('actor', 'Sam');
  const { householdId, code } = await createHousehold(peer, daytimeZone());
  await must('joinHousehold', actor.token, { code });
  const chore = choreInput();
  chore.subtasks = chore.subtasks.slice(0, 2);
  const { choreId } = await must('saveChore', peer.token, {
    householdId,
    chore,
  });
  await must('finishSetup', peer.token, { householdId });
  const instance = await nextOpenInstance(householdId, choreId);
  const home = adminDb().doc('households/' + householdId);
  const profile = await adminDb()
    .doc('users/' + actor.uid)
    .get();
  expect(mapProfile(profile.data()).householdId).toBe(householdId);
  expect(mapHouseholdDoc((await home.get()).data()).setupComplete).toBe(true);
  expect(mapInvite((await home.collection('meta').doc('invite').get()).data()).uses).toBe(1);
  expect(mapChore(choreId, (await home.collection('chores').doc(choreId).get()).data()).bonusXp).toBe(5);

  async function readState() {
    const entries = await home.collection('ledger').where('instanceId', '==', instance.id).get();
    const rows = entries.docs.map((doc) => mapLedgerEntry(doc.id, doc.data()));
    const state = mapInstance(instance.id, (await instance.ref.get()).data());
    const xp = await Promise.all(
      [peer, actor].map(async ({ uid }) => {
        const member = await home.collection('members').doc(uid).get();
        const value = mapMember(uid, member.data()).xp;
        expect(value).toBe(
          rows.filter((row) => row.memberId === uid).reduce((sum, row) => sum + row.amount, 0),
        );
        return value;
      }),
    );
    return {
      status: state.status,
      xp,
      ledger: rows
        .map((row) => ({
          member: row.memberId === actor.uid ? 'Sam' : 'Alex',
          amount: row.amount,
          source: row.source,
          reverses: rows.find((original) => original.id === row.reversesEntryId)?.source,
        }))
        .sort((a, b) => a.source.localeCompare(b.source) || a.amount - b.amount),
    };
  }

  const input = { householdId, instanceId: instance.id };
  const wipe = { ...input, subtaskId: 'wipe' };
  const device =
    process.env.FLOW_PLATFORM === 'android'
      ? await openChore((await adminAuth().getUser(actor.uid)).email!, instance.id)
      : undefined;
  const receipt = await (async () => {
    const before = await readState();
    expect(before).toEqual({ status: 'open', xp: [0, 0], ledger: [] });
    const first = await must('completeSubtask', peer.token, {
      ...input,
      subtaskId: 'wash',
    });
    expect(completionReceipt.parse(first).status).toBe('partial');
    const partial = await readState();
    expect(partial.status).toBe('partial');
    expect(partial.xp).toEqual([10, 0]);
    if (device) device.complete();
    else {
      const final = await must('completeSubtask', actor.token, wipe);
      expect(completionReceipt.parse(final).status).toBe('done');
    }
    const done = await readState();
    expect(done.status).toBe('done');
    expect(done.xp).toEqual([12, 18]);
    if (device) device.undo();
    else await must('undoSubtask', actor.token, wipe);
    const undone = await readState();
    expect(undone.status).toBe('partial');
    expect(undone.xp).toEqual([10, 0]);
    expect(
      undone.ledger
        .filter((row) => row.reverses)
        .map((row) => row.reverses)
        .sort(),
    ).toEqual(['bonus', 'bonus', 'subtask']);
    return {
      revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      platform: device ? 'android' : 'firebase',
      project: PROJECT_ID,
      members: ['Alex', 'Sam'],
      before,
      partial,
      done,
      undone,
    };
  })().finally(() => device?.stop());
  writeFileSync(out + '/receipt.json', JSON.stringify(receipt, null, 2) + '\n');
});
