import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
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

  function ledgerState(rows: ReturnType<typeof mapLedgerEntry>[]) {
    return rows
      .map((row) => ({
        member: row.memberId === actor.uid ? 'Sam' : 'Alex',
        amount: row.amount,
        source: row.source,
        reverses: rows.find((original) => original.id === row.reversesEntryId)?.source,
      }))
      .sort((a, b) => a.source.localeCompare(b.source) || a.amount - b.amount);
  }

  async function readState() {
    const entries = await home.collection('ledger').where('instanceId', '==', instance.id).get();
    const rows = entries.docs.map((doc) => mapLedgerEntry(doc.id, doc.data()));
    for (const row of rows.filter((entry) => entry.source.startsWith('undo-'))) {
      const original = rows.find((entry) => entry.id === row.reversesEntryId);
      expect(original).toMatchObject({
        memberId: row.memberId,
        amount: -row.amount,
        source: row.source.slice('undo-'.length),
      });
    }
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
    return { status: state.status, xp, ledger: ledgerState(rows) };
  }

  const input = { householdId, instanceId: instance.id };
  const wipe = { ...input, subtaskId: 'wipe' };
  const device =
    process.env.FLOW_PLATFORM === 'android'
      ? await openChore((await adminAuth().getUser(actor.uid)).email!, instance.id)
      : undefined;
  const receipt = await (async () => {
    const listeners = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: { host: '127.0.0.1', port: 8080 },
    });
    const unsubscribe: (() => void)[] = [];
    try {
      const clients = [peer, actor].map(({ uid }) => {
        const db = listeners.authenticatedContext(uid).firestore();
        const members = collection(db, home.path, 'members');
        const entries = query(
          collection(db, home.path, 'ledger'),
          where('instanceId', '==', instance.id),
        );
        const state: Partial<Awaited<ReturnType<typeof readState>>> = {};
        let detail: ReturnType<typeof mapInstance> | undefined;
        const xpByMember = new Map<string, number | undefined>();
        let listenerError: Error | undefined;
        const onError = (error: Error) => {
          listenerError = error;
        };
        // Metadata changes deliver server confirmation even when cached data was already identical.
        const options = { includeMetadataChanges: true };
        const serverConfirmed = (metadata: { fromCache: boolean; hasPendingWrites: boolean }) =>
          !metadata.fromCache && !metadata.hasPendingWrites;

        for (const member of [peer, actor]) {
          unsubscribe.push(
            onSnapshot(doc(members, member.uid), options, (snapshot) => {
              if (!serverConfirmed(snapshot.metadata)) return;
              xpByMember.set(member.uid, mapMember(member.uid, snapshot.data()).xp);
              state.xp = [xpByMember.get(peer.uid), xpByMember.get(actor.uid)];
            }, onError),
          );
        }
        unsubscribe.push(
          onSnapshot(doc(db, instance.ref.path), options, (snapshot) => {
            if (serverConfirmed(snapshot.metadata)) {
              detail = mapInstance(instance.id, snapshot.data());
              state.status = detail.status;
            }
          }, onError),
        );
        unsubscribe.push(
          onSnapshot(entries, options, (snapshot) => {
            if (serverConfirmed(snapshot.metadata)) {
              state.ledger = ledgerState(snapshot.docs.map((row) => mapLedgerEntry(row.id, row.data())));
            }
          }, onError),
        );

        return {
          uid,
          state,
          get instance() {
            return detail;
          },
          get error() {
            return listenerError;
          },
        };
      });

      async function expectObserved(phase: string, expected: Awaited<ReturnType<typeof readState>>) {
        const completed = expected.status === 'done';
        const steps = expected.status === 'open' ? [] : [['wash', peer.uid, 10]];
        if (completed) steps.push(['wipe', actor.uid, 15]);
        const awards = completed ? { [peer.uid]: 2, [actor.uid]: 3 } : {};
        await Promise.all(
          clients.map((client) =>
            expect.poll(() => ({
              error: client.error,
              state: client.state,
              steps: client.instance?.completions
                .map(({ subtaskId, memberId, xp }) => [subtaskId, memberId, xp])
                .sort(),
              awards: client.instance?.bonusAwards,
            }), {
              message: `Firestore listener for ${client.uid} at ${phase}`,
              timeout: 5000,
            }).toEqual({ error: undefined, state: expected, steps, awards }),
          ),
        );
      }

      const before = await readState();
      expect(before).toEqual({ status: 'open', xp: [0, 0], ledger: [] });
      await expectObserved('before completion', before);
      const first = await must('completeSubtask', peer.token, {
        ...input,
        subtaskId: 'wash',
      });
      expect(completionReceipt.parse(first).status).toBe('partial');
      const partial = await readState();
      expect(partial.status).toBe('partial');
      expect(partial.xp).toEqual([10, 0]);
      await expectObserved('partial completion', partial);
      if (device) device.complete();
      else {
        const final = await must('completeSubtask', actor.token, wipe);
        expect(completionReceipt.parse(final).status).toBe('done');
      }
      const done = await readState();
      expect(done.status).toBe('done');
      expect(done.xp).toEqual([12, 18]);
      expect(done.ledger).toEqual([
        { member: 'Alex', amount: 2, source: 'bonus' },
        { member: 'Sam', amount: 3, source: 'bonus' },
        { member: 'Alex', amount: 10, source: 'subtask' },
        { member: 'Sam', amount: 15, source: 'subtask' },
      ]);
      await expectObserved('completed', done);
      if (device) device.undo();
      else await must('undoSubtask', actor.token, wipe);
      const undone = await readState();
      expect(undone.status).toBe('partial');
      expect(undone.xp).toEqual([10, 0]);
      expect(undone.ledger).toEqual([
        ...done.ledger,
        { member: 'Sam', amount: -3, source: 'undo-bonus', reverses: 'bonus' },
        { member: 'Alex', amount: -2, source: 'undo-bonus', reverses: 'bonus' },
        { member: 'Sam', amount: -15, source: 'undo-subtask', reverses: 'subtask' },
      ]);
      await expectObserved('undone', undone);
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
    } finally {
      unsubscribe.forEach((stop) => stop());
      await listeners.cleanup();
    }
  })().finally(() => device?.stop());
  writeFileSync(out + '/receipt.json', JSON.stringify(receipt, null, 2) + '\n');
});
