/**
 * `deltaByKey` directly: plain rows in, the delta out. Every arm of the
 * function is reached here, beside it, so its coverage never rests on a
 * far-away session test.
 *
 * | # | before → after                                   | delta |
 * |---|--------------------------------------------------|-------|
 * | 1 | no key declared                                  | `replaced`, not keyed |
 * | 2 | the key names no column of the new rows          | `replaced`, `keyAbsent` |
 * | 3 | one row each: kept, changed, gained a column, gone, new | added 1, updated 2, removed 1; the kept and changed keys are not removed |
 * | 4 | the same rows, column order shuffled             | nothing changed |
 * | 5 | a missing and a repeated key                     | counted as unkeyed, never guessed |
 * | 6 | more changes than the sample holds               | exact counts, samples cut at `DELTA_SAMPLE` |
 */
import { describe, expect, it } from 'vitest';
import { DELTA_SAMPLE, deltaByKey } from './delta.js';
import type { Row } from './types.js';

const rows = (...r: Record<string, unknown>[]): Row[] => r as Row[];

describe('deltaByKey', () => {
  it('row 1: no key declared: replaced, never a guessed upsert', () => {
    expect(deltaByKey(rows({ id: 'a' }), rows({ id: 'a' }, { id: 'b' }), undefined)).toEqual({ keyed: false, replaced: 2 });
  });

  it('row 2: the key names no column of the new rows: replaced, and it says which key', () => {
    expect(deltaByKey(rows({ id: 'a' }), rows({ other: 1 }), 'id')).toEqual({ keyed: false, replaced: 1, keyAbsent: 'id' });
  });

  it('row 3: kept, changed, gained a column, gone, new: each counted once, and a key still present is never removed', () => {
    const before = rows({ id: 'kept', v: 1 }, { id: 'changed', v: 2 }, { id: 'widened', v: 3 }, { id: 'gone', v: 4 });
    const after = rows({ id: 'kept', v: 1 }, { id: 'changed', v: 9 }, { id: 'widened', v: 3, extra: true }, { id: 'new', v: 5 });
    expect(deltaByKey(before, after, 'id')).toEqual({
      keyed: true,
      key: 'id',
      added: 1,
      updated: 2,
      removed: 1,
      sample: { added: ['new'], updated: ['changed', 'widened'], removed: ['gone'] },
      unkeyed: 0,
    });
  });

  it('row 4: the same rows with their columns in another order: nothing changed', () => {
    const d = deltaByKey(rows({ id: 'a', x: 1, y: 2 }), rows({ y: 2, x: 1, id: 'a' }), 'id');
    expect(d).toMatchObject({ keyed: true, added: 0, updated: 0, removed: 0 });
  });

  it('row 5: a row with no key and a repeated key are counted as unkeyed', () => {
    const d = deltaByKey(rows({ id: 'a' }), rows({ id: 'a' }, { id: 'a' }, { v: 1 }), 'id');
    expect(d.keyed && d.unkeyed).toBeGreaterThan(0);
  });

  it('row 6: the counts are exact and each sample stops at DELTA_SAMPLE', () => {
    const n = DELTA_SAMPLE + 5;
    const before = rows(...Array.from({ length: n }, (_, i) => ({ id: `old${i}` })));
    const after = rows(...Array.from({ length: n }, (_, i) => ({ id: `new${i}` })));
    const d = deltaByKey(before, after, 'id');
    expect(d.keyed && [d.added, d.removed, d.sample.added.length, d.sample.removed.length]).toEqual([n, n, DELTA_SAMPLE, DELTA_SAMPLE]);
  });
});
