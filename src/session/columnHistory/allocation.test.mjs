import { expect, it } from 'vitest';
import { canReserveCommits, canRestoreRecordIds } from './allocation.js';

it('refuses an invalid input allocator floor even for an empty restore', () => {
  for (const floor of [-1, Infinity, Number.MAX_SAFE_INTEGER]) {
    expect(canReserveCommits(floor, [])).toBe(false);
    expect(canRestoreRecordIds('b', floor, [])).toBe(false);
  }
});
