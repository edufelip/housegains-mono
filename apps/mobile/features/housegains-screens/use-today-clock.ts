import { useEffect, useState } from 'react';
import type { Instance } from '@/features/household/types';

// Recompute immediately on snapshot changes, and also when the next deadline passes
// without any Firestore writes. Bound the delay for distant dates and clock adjustments.
export function useTodayClock(instances: readonly Instance[]) {
  const [tick, refresh] = useState(0);
  const now = Date.now();
  const deadline = instances.reduce((next, instance) => {
    const due = Date.parse(instance.dueAt);
    return due > now && due < next ? due : next;
  }, Infinity);
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    const delay = Math.min(3_600_000, Math.max(0, deadline - Date.now() + 1));
    const timer = setTimeout(() => refresh((value) => value + 1), delay);
    return () => clearTimeout(timer);
  }, [deadline, tick]);
  return now;
}
