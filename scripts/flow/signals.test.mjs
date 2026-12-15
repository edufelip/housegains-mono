import assert from 'node:assert/strict';
import test from 'node:test';
import { assess } from './signals.mjs';

const sample = { completions: 100, crashes: 1, engineErrors: 2, replayErrors: 0 };
test('normalizes signals for rollout volume', () => {
  assert.equal(assess(sample, { ...sample, completions: 200, crashes: 2 }), 'stable');
  for (const key of ['crashes', 'engineErrors', 'replayErrors']) {
    assert.equal(assess(sample, { ...sample, [key]: sample[key] + 1 }), 'investigate');
  }
});
test('missing or invalid release evidence cannot pass', () => {
  for (const invalid of [null, {}, { ...sample, completions: 0 }, { ...sample, crashes: -1 }]) {
    assert.equal(assess(invalid, sample), 'incomplete');
    assert.equal(assess(sample, invalid), 'incomplete');
  }
});
