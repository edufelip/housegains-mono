import { describe, expect, expectTypeOf, it } from 'vitest';
import { structuralDiff } from './diff';
import { sampleRulesV1, sampleRulesV2 } from './test/api-mock';

import { EVENT_KINDS, type EventKind } from './engine-types';

describe('engine rules', () => {
  it('offers every event kind exactly once', () => {
    expectTypeOf<(typeof EVENT_KINDS)[number]>().toEqualTypeOf<EventKind>();
    expect(new Set(EVENT_KINDS).size).toBe(EVENT_KINDS.length);
  });

  it('renders a real published/draft rule pair as a diff (sanity)', () => {
    const entries = structuralDiff(sampleRulesV1(), sampleRulesV2());
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.some((e) => e.path === 'earnRules[1].award.amount')).toBe(true);
  });
});
