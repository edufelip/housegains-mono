import fc from 'fast-check';
import { expect, it } from 'vitest';
import { calculateBonusAwards } from './bonus';
import { completionIdsOf, disputedSubtaskIds } from './moderation';
import type { Completion } from './instances';

const options = { seed: 543, numRuns: 500 };

it('conserves the full bonus, including repeated contributors and small remainders', () => {
  fc.assert(fc.property(
    fc.array(fc.integer({ min: 1, max: 12 }), { minLength: 1, maxLength: 12 }),
    fc.integer({ min: 0, max: 200 }),
    (ids, bonus) => {
      const contributors = ids.map(String);
      const final = contributors[contributors.length - 1];
      const awards = calculateBonusAwards(bonus, contributors, final);
      const unique = new Set(contributors);
      expect(Object.values(awards).reduce((a, b) => a + b, 0)).toBe(bonus);
      for (const id of unique) {
        const remainder = id === final ? bonus % unique.size : 0;
        expect(awards[id] ?? 0).toBe(Math.floor(bonus / unique.size) + remainder);
      }
    },
  ), options);
});

it('only still-standing receipts from the report can be revoked after arbitrary replacements', () => {
  fc.assert(fc.property(
    fc.array(fc.constantFrom('keep', 'undo', 'replace'), { minLength: 1, maxLength: 12 }),
    (edits) => {
      const original: Completion[] = edits.map((_, i) => ({
        id: 'c' + i, subtaskId: String(i), memberId: 'sam', instanceId: 'i', xp: 5,
        completedAt: new Date(0), isAssist: false,
      }));
      const subtaskIds = original.map(c => c.subtaskId);
      const dispute = { subtaskIds, completionIds: completionIdsOf(original, subtaskIds) };
      const standing = original.flatMap((c, i) => edits[i] === 'undo' ? []
        : [edits[i] === 'replace' ? { ...c, id: 'new' + i } : c]);
      expect(disputedSubtaskIds(dispute, standing)).toEqual(subtaskIds.filter((_, i) => edits[i] === 'keep'));
    },
  ), options);
});
