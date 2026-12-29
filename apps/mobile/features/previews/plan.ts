import { dateKeyInTimeZone } from '@/features/household/household-rules';
import type { Member, XpLedgerEntry } from '@/features/household/types';

export type Participant = Pick<Member, 'id' | 'name'>;

// This is a proposal only. A cover applies to one week, without shifting later turns.
export function planTurns(people: Participant[], firstId: string, awayWeeks: readonly number[]) {
  if (people.length < 2) return [];
  const start = Math.max(
    0,
    people.findIndex((person) => person.id === firstId),
  );
  return Array.from({ length: 4 }, (_, week) => {
    const index = (start + week) % people.length;
    const scheduled = people[index];
    const cover = people[(index + 1) % people.length];
    return { scheduled, owner: awayWeeks.includes(week) ? cover : scheduled };
  });
}

// The existing ledger covers 70 days, including the complete previous calendar month.
export function previousMonthActivity(
  entries: readonly XpLedgerEntry[],
  timeZone: string,
  now = new Date(),
) {
  const [year, month] = dateKeyInTimeZone(now, timeZone).split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 2, 1));
  const prefix = start.toISOString().slice(0, 7);
  const reversed = new Set(entries.map((row) => row.reversesEntryId).filter(Boolean));
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  });
  const active = entries.filter((row) => {
    if (
      row.source !== 'subtask' ||
      reversed.has(row.id) ||
      !Number.isFinite(Date.parse(row.createdAt))
    )
      return false;
    const parts = formatter.formatToParts(new Date(row.createdAt));
    return (
      parts.find((part) => part.type === 'year')?.value === prefix.slice(0, 4) &&
      parts.find((part) => part.type === 'month')?.value === prefix.slice(5)
    );
  });
  return {
    start,
    steps: active.length,
    contributors: new Set(active.map((row) => row.memberId)).size,
  };
}
