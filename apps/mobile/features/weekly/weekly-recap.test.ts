import assert from 'node:assert/strict';
import test from 'node:test';
import { SUPPORTED_LOCALES } from '@/localization/core';
import { WEEKLY_COPY, WEEKLY_COPY_KEYS, weeklyCopy, weeklyCountCopy } from './copy';
import { summarizeWeeklyHousehold } from './weekly-recap';

const week = {
  weekStart: '2026-12-21',
  weekEnd: '2026-12-27',
  topMember: { memberId: 'a', xp: 90, subtasks: 9 },
  wallOfShame: { memberId: 'b', missed: 4, assignedDue: 5 },
  members: {
    a: { xp: 90, subtasks: 9, assignedDue: 9, missed: 0 },
    b: { xp: 40, subtasks: 4, assignedDue: 8, missed: 4 },
    c: { xp: 0, subtasks: 0, assignedDue: 4, missed: 4 },
  },
};

void test('summarizes only confirmed contribution stats and never uses ranking or shame fields', () => {
  const summary = summarizeWeeklyHousehold(week, [
    { id: 'a', name: 'Ana' },
    { id: 'b', name: 'Bia' },
  ]);

  assert.deepEqual(summary, {
    weekStart: '2026-12-21',
    weekEnd: '2026-12-27',
    totalSubtasks: 13,
    totalXp: 130,
    contributors: [
      { memberId: 'a', subtasks: 9, xp: 90 },
      { memberId: 'b', subtasks: 4, xp: 40 },
    ],
    sharedBadgeEligible: true,
  });
});

void test('a member with no net completed steps does not qualify as a contributor', () => {
  const summary = summarizeWeeklyHousehold({ ...week, members: { c: week.members.c } });
  assert.equal(summary.contributors.length, 0);
  assert.equal(summary.sharedBadgeEligible, false);
  assert.equal(summary.totalSubtasks, 0);
});

void test('shared badge needs two contributors in the same snapshot', () => {
  const one = summarizeWeeklyHousehold({ ...week, members: { a: week.members.a } });
  const two = summarizeWeeklyHousehold({
    ...week,
    members: { a: week.members.a, b: week.members.b },
  });
  assert.equal(one.sharedBadgeEligible, false);
  assert.equal(two.sharedBadgeEligible, true);
});

void test('copy is complete and non-empty in all six supported locales', () => {
  assert.deepEqual(Object.keys(WEEKLY_COPY), [...SUPPORTED_LOCALES]);
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of WEEKLY_COPY_KEYS) {
      assert.ok(WEEKLY_COPY[locale][key].trim(), `${locale} ${key}`);
    }
    assert.equal(weeklyCopy(locale, 'planAction'), WEEKLY_COPY[locale].planAction);
    assert.match(weeklyCountCopy(locale, 'contributorsOne', 'contributorsOther', 2), /2|₂/);
  }
});
