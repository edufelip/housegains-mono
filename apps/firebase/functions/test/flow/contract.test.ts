import { expect, it } from 'vitest';
import { mapWeekStandings } from '../../../../mobile/features/household/household-mapping';
import { memberWeekStats } from '../../src/domain/standings';
import { dateKeyInTimeZone, localDateTimeToInstant } from '../../src/domain/time';
import { daytimeZone } from '../emulator/helpers';

it('decodes a Monday reversal of a Sunday completion without dropping the household standings', () => {
  const members = memberWeekStats({
    memberIds: ['sam'],
    instances: [],
    weekStart: new Date('2026-11-16T00:00Z'),
    weekEnd: new Date('2026-11-23T00:00Z'),
    rows: [
      { memberId: 'sam', source: 'subtask', amount: 5, createdAt: new Date('2026-11-15T23:58Z') },
      { memberId: 'sam', source: 'undo-subtask', amount: -5, createdAt: new Date('2026-11-16T00:01Z') },
    ],
  });
  const week = mapWeekStandings({ weekStart: '2026-11-16', members });
  expect(week?.members.sam).toEqual({ xp: -5, subtasks: -1, assignedDue: 0, missed: 0 });
});

it('keeps the fixture due today with enough time to finish even at 23:59 UTC', () => {
  for (let hour = 0; hour < 24; hour++) {
    const now = new Date(Date.UTC(2026, 11, 31, hour, 59, 59));
    const zone = daytimeZone(now);
    const today = dateKeyInTimeZone(now, zone);
    const due = localDateTimeToInstant(today, '23:59', zone);
    expect(due.getTime() - now.getTime()).toBeGreaterThan(420_000);
  }
});
