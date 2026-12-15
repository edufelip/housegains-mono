import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const signals = ['crashes', 'engineErrors', 'replayErrors'];
export function assess(before, after) {
  for (const window of [before, after]) {
    if (!Number.isSafeInteger(window?.completions) || window.completions <= 0 ||
        signals.some(key => !Number.isSafeInteger(window[key]) || window[key] < 0)) {
      return 'incomplete';
    }
  }
  return signals.some(key => after[key] / after.completions > before[key] / before.completions)
    ? 'investigate' : 'stable';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { before, after } = JSON.parse(readFileSync(0, 'utf8'));
  const result = assess(before, after);
  console.log(result);
  process.exitCode = { stable: 0, investigate: 1, incomplete: 2 }[result];
}
