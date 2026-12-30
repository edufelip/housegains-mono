import { Timestamp } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import {
  adminDb,
  choreInput,
  createHousehold,
  expectError,
  must,
  nextOpenInstance,
  withProfile,
  type TestUser,
} from './helpers';

interface TradeSetup {
  creator: TestUser;
  source: TestUser;
  target: TestUser;
  householdId: string;
  choreId: string;
  instanceId: string;
  inviteCode: string;
}

async function setupTrade(label: string, extraTargets = 0): Promise<TradeSetup & { extras: TestUser[] }> {
  const creator = await withProfile(`${label}-creator`, 'Creator');
  const { householdId, code } = await createHousehold(creator);
  const source = await withProfile(`${label}-source`, 'Source');
  const target = await withProfile(`${label}-target`, 'Target');
  await must('joinHousehold', source.token, { code });
  await must('joinHousehold', target.token, { code });
  const extras: TestUser[] = [];
  for (let index = 0; index < extraTargets; index += 1) {
    const extra = await withProfile(`${label}-extra-${index}`, `Extra ${index}`);
    await must('joinHousehold', extra.token, { code });
    extras.push(extra);
  }
  const { choreId } = await must('saveChore', creator.token, {
    householdId,
    chore: choreInput({ assigneeIds: [source.uid] }),
  });
  const instance = await nextOpenInstance(householdId, choreId);
  return { creator, source, target, householdId, choreId, instanceId: instance.id, inviteCode: code, extras };
}

const instanceRef = (householdId: string, instanceId: string) =>
  adminDb().doc(`households/${householdId}/instances/${instanceId}`);
const choreRef = (householdId: string, choreId: string) => adminDb().doc(`households/${householdId}/chores/${choreId}`);
const tradeCollection = (householdId: string) => adminDb().collection(`households/${householdId}/turnTrades`);

describe('one-day turn trades', () => {
  it('requires authentication and only an assigned source can request', async () => {
    const setup = await setupTrade('auth');
    await expectError(
      'requestTurnTrade',
      null,
      { householdId: setup.householdId, instanceId: setup.instanceId, toUid: setup.target.uid },
      'unauthenticated',
    );
    await expectError(
      'requestTurnTrade',
      setup.target.token,
      { householdId: setup.householdId, instanceId: setup.instanceId, toUid: setup.source.uid },
      'permission-denied',
    );
    const stranger = await withProfile('auth-stranger', 'Stranger');
    await expectError(
      'requestTurnTrade',
      stranger.token,
      { householdId: setup.householdId, instanceId: setup.instanceId, toUid: setup.target.uid },
      'permission-denied',
    );
    await expectError(
      'requestTurnTrade',
      setup.source.token,
      { householdId: setup.householdId, instanceId: setup.instanceId, toUid: setup.source.uid },
      'invalid-argument',
    );
  });

  it('accepts one generated instance and leaves the recurring chore and other days unchanged', async () => {
    const setup = await setupTrade('accept');
    const beforeChore = await choreRef(setup.householdId, setup.choreId).get();
    const beforeInstances = await adminDb()
      .collection(`households/${setup.householdId}/instances`)
      .where('choreId', '==', setup.choreId)
      .get();
    const beforeById = new Map(beforeInstances.docs.map((doc) => [doc.id, doc.get('assigneeIds')]));

    const request = await must('requestTurnTrade', setup.source.token, {
      householdId: setup.householdId,
      instanceId: setup.instanceId,
      toUid: setup.target.uid,
    });
    expect(request.status).toBe('pending');
    expect(request.created).toBe(true);
    expect(typeof request.tradeId).toBe('string');
    const trade = await tradeCollection(setup.householdId).doc(request.tradeId).get();
    expect(trade.get('fromUid')).toBe(setup.source.uid);
    expect(trade.get('toUid')).toBe(setup.target.uid);
    expect(trade.get('expectedAssigneeIds')).toEqual([setup.source.uid]);
    expect(trade.get('expiresAt')).toEqual(trade.get('expectedDueAt'));

    const accepted = await must('respondToTurnTrade', setup.target.token, {
      householdId: setup.householdId,
      tradeId: request.tradeId,
      decision: 'accept',
    });
    expect(accepted.status).toBe('accepted');
    expect((await instanceRef(setup.householdId, setup.instanceId).get()).get('assigneeIds')).toEqual([setup.target.uid]);
    expect((await choreRef(setup.householdId, setup.choreId).get()).get('assigneeIds')).toEqual(
      beforeChore.get('assigneeIds'),
    );

    const afterInstances = await adminDb()
      .collection(`households/${setup.householdId}/instances`)
      .where('choreId', '==', setup.choreId)
      .get();
    for (const doc of afterInstances.docs) {
      if (doc.id === setup.instanceId) continue;
      expect(doc.get('assigneeIds')).toEqual(beforeById.get(doc.id));
    }
    // A retry is idempotent and cannot apply a second replacement.
    const retry = await must('respondToTurnTrade', setup.target.token, {
      householdId: setup.householdId,
      tradeId: request.tradeId,
      decision: 'accept',
    });
    expect(retry.status).toBe('accepted');
  });

  it('records a decline without changing the instance and never reopens the terminal request', async () => {
    const setup = await setupTrade('decline');
    const request = await must('requestTurnTrade', setup.source.token, {
      householdId: setup.householdId,
      instanceId: setup.instanceId,
      toUid: setup.target.uid,
    });
    await must('respondToTurnTrade', setup.target.token, {
      householdId: setup.householdId,
      tradeId: request.tradeId,
      decision: 'decline',
    });
    expect((await instanceRef(setup.householdId, setup.instanceId).get()).get('assigneeIds')).toEqual([setup.source.uid]);
    expect((await tradeCollection(setup.householdId).doc(request.tradeId).get()).get('status')).toBe('declined');
    await expectError(
      'respondToTurnTrade',
      setup.target.token,
      { householdId: setup.householdId, tradeId: request.tradeId, decision: 'accept' },
      'failed-precondition',
    );
    await expectError(
      'requestTurnTrade',
      setup.source.token,
      { householdId: setup.householdId, instanceId: setup.instanceId, toUid: setup.target.uid },
      'already-exists',
    );
  });

  it('expires at the instance deadline and rejects an accept after the deadline', async () => {
    const setup = await setupTrade('expiry');
    const request = await must('requestTurnTrade', setup.source.token, {
      householdId: setup.householdId,
      instanceId: setup.instanceId,
      toUid: setup.target.uid,
    });
    await tradeCollection(setup.householdId).doc(request.tradeId).update({
      expiresAt: Timestamp.fromMillis(Date.now() - 1),
    });
    await expectError(
      'respondToTurnTrade',
      setup.target.token,
      { householdId: setup.householdId, tradeId: request.tradeId, decision: 'accept' },
      'failed-precondition',
    );
    expect((await instanceRef(setup.householdId, setup.instanceId).get()).get('assigneeIds')).toEqual([setup.source.uid]);
    expect((await tradeCollection(setup.householdId).doc(request.tradeId).get()).get('status')).toBe('expired');
    await expectError(
      'requestTurnTrade',
      setup.source.token,
      { householdId: setup.householdId, instanceId: setup.instanceId, toUid: setup.target.uid },
      'already-exists',
    );
  });

  it('invalidates consent after a creator reassigns the instance', async () => {
    const setup = await setupTrade('stale');
    const request = await must('requestTurnTrade', setup.source.token, {
      householdId: setup.householdId,
      instanceId: setup.instanceId,
      toUid: setup.target.uid,
    });
    await must('setAssignments', setup.creator.token, {
      householdId: setup.householdId,
      choreId: setup.choreId,
      assigneeIds: [],
    });
    await expectError(
      'respondToTurnTrade',
      setup.target.token,
      { householdId: setup.householdId, tradeId: request.tradeId, decision: 'accept' },
      'failed-precondition',
    );
    expect((await instanceRef(setup.householdId, setup.instanceId).get()).get('assigneeIds')).toEqual([]);
    expect((await tradeCollection(setup.householdId).doc(request.tradeId).get()).get('status')).toBe('expired');
  });

  it('invalidates consent after chore text/subtasks change or work starts', async () => {
    const edited = await setupTrade('stale-edit');
    const editedRequest = await must('requestTurnTrade', edited.source.token, {
      householdId: edited.householdId,
      instanceId: edited.instanceId,
      toUid: edited.target.uid,
    });
    await must('saveChore', edited.creator.token, {
      householdId: edited.householdId,
      chore: choreInput({
        id: edited.choreId,
        assigneeIds: [edited.source.uid],
        name: 'Kitchen reset (edited)',
      }),
    });
    await expectError(
      'respondToTurnTrade',
      edited.target.token,
      { householdId: edited.householdId, tradeId: editedRequest.tradeId, decision: 'accept' },
      'failed-precondition',
    );

    const started = await setupTrade('stale-start');
    const startedRequest = await must('requestTurnTrade', started.source.token, {
      householdId: started.householdId,
      instanceId: started.instanceId,
      toUid: started.target.uid,
    });
    await must('completeSubtask', started.source.token, {
      householdId: started.householdId,
      instanceId: started.instanceId,
      subtaskId: 'wash',
    });
    await expectError(
      'respondToTurnTrade',
      started.target.token,
      { householdId: started.householdId, tradeId: startedRequest.tradeId, decision: 'accept' },
      'failed-precondition',
    );
  });

  it('serializes competing consent so only one target receives the source turn', async () => {
    const setup = await setupTrade('race', 1);
    const secondTarget = setup.extras[0];
    const first = await must('requestTurnTrade', setup.source.token, {
      householdId: setup.householdId,
      instanceId: setup.instanceId,
      toUid: setup.target.uid,
    });
    const second = await must('requestTurnTrade', setup.source.token, {
      householdId: setup.householdId,
      instanceId: setup.instanceId,
      toUid: secondTarget.uid,
    });

    const responses = await Promise.all([
      must('respondToTurnTrade', setup.target.token, {
        householdId: setup.householdId,
        tradeId: first.tradeId,
        decision: 'accept',
      }).then(() => true, () => false),
      must('respondToTurnTrade', secondTarget.token, {
        householdId: setup.householdId,
        tradeId: second.tradeId,
        decision: 'accept',
      }).then(() => true, () => false),
    ]);
    expect(responses.filter(Boolean)).toHaveLength(1);
    const after = await instanceRef(setup.householdId, setup.instanceId).get();
    expect(after.get('assigneeIds')).toHaveLength(1);
    expect([setup.target.uid, secondTarget.uid]).toContain((after.get('assigneeIds') as string[])[0]);
    const statuses = await Promise.all([
      tradeCollection(setup.householdId).doc(first.tradeId).get(),
      tradeCollection(setup.householdId).doc(second.tradeId).get(),
    ]);
    expect(statuses.filter((doc) => doc.get('status') === 'accepted')).toHaveLength(1);
    expect(statuses.filter((doc) => doc.get('status') === 'expired')).toHaveLength(1);
  });

  it('removes trade documents when a participant leaves, including before a rejoin', async () => {
    const setup = await setupTrade('depart');
    const request = await must('requestTurnTrade', setup.source.token, {
      householdId: setup.householdId,
      instanceId: setup.instanceId,
      toUid: setup.target.uid,
    });
    await must('leaveHousehold', setup.source.token, { householdId: setup.householdId });
    expect((await tradeCollection(setup.householdId).doc(request.tradeId).get()).exists).toBe(false);
    await expectError(
      'respondToTurnTrade',
      setup.target.token,
      { householdId: setup.householdId, tradeId: request.tradeId, decision: 'accept' },
      'not-found',
    );
    await must('joinHousehold', setup.source.token, { code: setup.inviteCode });
    await expectError(
      'respondToTurnTrade',
      setup.target.token,
      { householdId: setup.householdId, tradeId: request.tradeId, decision: 'accept' },
      'not-found',
    );
    await must('setAssignments', setup.creator.token, { householdId: setup.householdId, choreId: setup.choreId, assigneeIds: [setup.source.uid] });
    const replacement = await nextOpenInstance(setup.householdId, setup.choreId);
    const retried = await must('requestTurnTrade', setup.source.token, {
      householdId: setup.householdId,
      instanceId: replacement.id,
      toUid: setup.target.uid,
    });
    expect(retried.created).toBe(true);
    expect(retried.tradeId).not.toBe(request.tradeId);
  });
});

it('expires pending consent, preserves shared work and reporting, and respects independent blocks', async () => {
  const { source, target, creator, householdId, instanceId } = await setupTrade('blocks');
  const request = { householdId, instanceId, toUid: target.uid };
  const { tradeId } = await must('requestTurnTrade', source.token, request);
  const block = (a: TestUser, b: TestUser, blocked: boolean) =>
    must('setMemberBlocked', a.token, { householdId, targetUid: b.uid, blocked });
  await expectError('setMemberBlocked', source.token, { householdId, targetUid: source.uid, blocked: true }, 'invalid-argument');
  await expectError('setMemberBlocked', source.token, { householdId, targetUid: 'outsider', blocked: true }, 'permission-denied');
  await block(target, source, true);
  expect((await tradeCollection(householdId).doc(tradeId).get()).get('status')).toBe('expired');
  await expectError('requestTurnTrade', source.token, request, 'permission-denied');
  await must('reportContent', target.token, { householdId, kind: 'member', targetId: source.uid, reason: 'spam' });
  await block(source, target, true);
  await block(target, source, false);
  await expectError('requestTurnTrade', source.token, request, 'permission-denied');
  await block(source, target, false);
  await expectError('respondToTurnTrade', target.token, { householdId, tradeId, decision: 'accept' }, 'failed-precondition');
  expect((await instanceRef(householdId, instanceId).get()).get('assigneeIds')).toEqual([source.uid]);
  await must('requestTurnTrade', source.token, { ...request, toUid: creator.uid });
});
