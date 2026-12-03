import { describe, expect, it } from 'vitest';
import { nearAt, type NearFold } from './nearFold.js';

// rows 0…5 under a clause; the engine may answer them in any order
const fold: NearFold = { values: ['k1', 'k2', 'k3'], rows: 6, byRow: { at: [4, 0, 2, 5, 1, 3], values: ['k3', 'k1', null, 'k3', 'k2', 'k1'] } };

describe('nearAt: a fold read over the rows one position names', () => {
  it('a position that names no extent (the head, or an older log) reads the whole fold, as asked', () => {
    expect(nearAt(fold, undefined)).toBe(fold);
  });

  it('a fold without row positions (a table no commit stamps) is read whole at every position', () => {
    const whole: NearFold = { values: ['k1'], rows: 2 };
    expect(nearAt(whole, 1)).toBe(whole);
  });

  it.each([
    [0, [], 0],
    [1, ['k1'], 1],
    [3, ['k1', 'k2'], 3], // row 2 holds null: counted, joins nothing
    [5, ['k3', 'k1', 'k2'], 5],
    [6, ['k3', 'k1', 'k2'], 6],
  ] as const)('extent %i keeps the rows before it in source order, judged by position, never by the answer order', (extent, values, rows) => {
    expect(nearAt(fold, extent)).toEqual({ values, rows });
  });
});
