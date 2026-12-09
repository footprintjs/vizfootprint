import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { runDeclarationRuns } from './declaration-runs.twins.mjs';

// What the build before the name rule answered, recorded from that build with the same twins.
const before = JSON.parse(readFileSync(new URL('./declaration-runs.before.json', import.meta.url), 'utf8'));

it('runs of declarations no agent made answer and commit exactly as the build before the name rule did', async () => {
  expect(JSON.parse(JSON.stringify(await runDeclarationRuns(buildDashboard)))).toEqual(before);
});
