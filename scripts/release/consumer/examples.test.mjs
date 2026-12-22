import { expect, it } from 'vitest';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { shippedExamples } from './examples.mjs';

it('lists the shipped examples in the order the installed folder lists them, a name that begins another included', () => {
  const programs = ['profile.mjs', 'profile-data.mjs', 'nearby.mjs'];
  const folder = mkdtempSync(join(tmpdir(), 'viz-examples-'));
  try {
    for (const file of programs) writeFileSync(join(folder, file), '');
    expect(shippedExamples(['dist', 'examples/README.md', ...programs.map(file => 'examples/' + file)])).toEqual(readdirSync(folder).sort());
  } finally {
    rmSync(folder, { recursive: true });
  }
});
