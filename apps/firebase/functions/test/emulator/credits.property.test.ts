import fc from 'fast-check';
import { expect, it } from 'vitest';
import { adminDb, choreInput, createHousehold, daytimeZone, must, nextOpenInstance, withProfile } from './helpers';

// Replay with FC_SEED and the shrunk FC_PATH printed by fast-check.
it('keeps the actual ledger and member counters consistent through reversals and a disputed redo', async () => {
  const sequence = fc.record({
    bonusXp: fc.integer({ min: 1, max: 50 }),
    xp: fc.integer({ min: 5, max: 100 }),
    first: fc.boolean(),
    actions: fc.array(fc.constantFrom('undo', 'revoke'), { maxLength: 3 }),
  });
  await fc.assert(fc.asyncProperty(sequence, async ({ bonusXp, xp, first, actions }) => {
    const owner = await withProfile('owner', 'Alex');
    const member = await withProfile('member', 'Sam');
    const reporter = await withProfile('reporter', 'Jo');
    const { householdId, code } = await createHousehold(owner, daytimeZone());
    for (const user of [member, reporter]) await must('joinHousehold', user.token, { code });
    const chore = choreInput({ bonusXp, subtasks: [
      { id: 'a', name: 'Wash', xp, position: 0 }, { id: 'b', name: 'Dry', xp, position: 1 },
    ] });
    const { choreId } = await must('saveChore', owner.token, { householdId, chore });
    const instance = await nextOpenInstance(householdId, choreId);
    const input = { householdId, instanceId: instance.id };
    const home = adminDb().doc('households/' + householdId);
    const peaks = new Map<string, number>();
    async function check(done: boolean) {
      const rows = (await home.collection('ledger').where('instanceId', '==', instance.id).get()).docs;
      const reversed = new Set<string>();
      for (const row of rows.filter(r => /^(undo|revoke)-/.test(r.get('source')))) {
        const id = row.get('reversesEntryId');
        expect(reversed.has(id)).toBe(false);
        reversed.add(id);
        const credit = rows.find(r => r.id === id);
        expect(credit?.get('memberId')).toBe(row.get('memberId'));
        expect(credit?.get('amount')).toBe(-row.get('amount'));
      }
      const total = (uid?: string) => rows.reduce((sum, r) =>
        sum + (!uid || uid === r.get('memberId') ? r.get('amount') : 0), 0);
      expect(total()).toBe(done ? xp * 2 + bonusXp : xp);
      for (const { uid } of [owner, member, reporter]) {
        const person = await home.collection('members').doc(uid).get();
        expect(person.get('xp')).toBe(total(uid));
        peaks.set(uid, Math.max(peaks.get(uid) ?? 0, total(uid)));
        expect(person.get('xpPeak')).toBe(peaks.get(uid));
      }
    }
    const step = { ...input, subtaskId: 'b' };
    await must('completeSubtask', first ? owner.token : member.token, { ...input, subtaskId: 'a' });
    await must('completeSubtask', member.token, step);
    await check(true);
    await must('reportCompletion', reporter.token, { ...input, subtaskIds: ['b'] });
    await must('undoSubtask', member.token, step);
    await check(false);
    await must('completeSubtask', reporter.token, step);
    await check(true);
    const verdict = await must('resolveDispute', owner.token, {
      householdId, disputeId: instance.id, verdict: 'not_done',
    });
    expect(verdict.revokedSubtaskIds).toEqual([]);
    await check(true);
    for (const action of [...actions, 'revoke']) {
      if (action === 'undo') await must('undoSubtask', reporter.token, step);
      else await must('moderateInstance', owner.token, { ...input, verdict: 'partial', subtaskIds: ['b'] });
      await check(false);
      await must('completeSubtask', reporter.token, step);
      await check(true);
    }
  }), { seed: Number(process.env.FC_SEED ?? 542), path: process.env.FC_PATH, numRuns: 3 });
}, 120_000);
