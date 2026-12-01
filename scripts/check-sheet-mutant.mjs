// Hosted entry point for the capped-Sheet browser negative control.
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSheetMutant } from './sheet-mutant.mjs';

assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(process.env.GITHUB_REPOSITORY, 'footprintjs/vizfootprint');
assert(process.env.RUNNER_TEMP, 'hosted proof directory required');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
console.log(JSON.stringify(checkSheetMutant(root, process.env.RUNNER_TEMP)));
