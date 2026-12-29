import assert from 'node:assert/strict';
import { it } from 'node:test';
import { planTurns, previousMonthActivity } from './plan';
it('rotates from the chosen member and only changes covered weeks', () => {
  const people = ['a', 'b', 'c'].map((id) => ({ id, name: 'Jo' }));
  const turns = planTurns(people, 'b', [1]);
  assert.deepEqual(
    turns.map((t) => t.owner.id),
    ['b', 'a', 'a', 'b'],
  );
  assert.equal(turns[1].scheduled.id, 'c');
  assert.deepEqual(planTurns(people.slice(0, 1), 'b', []), []);
});

it('counts last month by household date, ignoring bonuses and later reversals', () => {
  const row = {
    id: '1',
    instanceId: 'x',
    memberId: 'jo',
    source: 'subtask' as const,
    amount: 10,
    createdAt: '2027-01-01T02:59:00Z',
  };
  const result = previousMonthActivity(
    [
      row,
      { ...row, id: '2', memberId: 'alex' },
      { ...row, id: '3', source: 'bonus' },
      {
        ...row,
        id: '4',
        source: 'undo-subtask',
        reversesEntryId: '2',
        createdAt: '2027-01-01T03:01:00Z',
      },
      { ...row, id: '5', createdAt: '2027-01-01T03:00:00Z' },
    ],
    'America/Sao_Paulo',
    new Date('2027-01-12T00:00:00Z'),
  );
  assert.deepEqual(result, { start: new Date('2026-12-01T00:00:00Z'), steps: 1, contributors: 1 });
});
