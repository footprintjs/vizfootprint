import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('keeps production modules small across the core and all three adapters', () => {
  const tooLarge = [];
  for (const root of ['src', 'ui/src', 'studio/src', 'bridges/vega-lite/src']) {
    const files = readdirSync(root, { recursive: true });
    for (const file of files) {
      if (!/\.tsx?$/.test(file) || /\.(?:test|fixture|helpers)\./.test(file)) continue;
      const path = join(root, file);
      const source = readFileSync(path, 'utf8');
      const lines = source.replace(/\n$/, '').split('\n').length;
      if (lines > 400) tooLarge.push({ path, lines });
    }
  }
  expect(tooLarge).toEqual([]);
});
