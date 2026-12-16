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
  const input = readFileSync(0, 'utf8');
  let windows;
  try {
    windows = JSON.parse(input);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  const result = assess(windows?.before, windows?.after);
  console.log(result);
  process.exitCode = { stable: 0, investigate: 1, incomplete: 2 }[result];
}
