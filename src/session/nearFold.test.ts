import { describe, expect, it } from 'vitest';
import type { CommitRecord } from '../log/index.js';
import { extentsInForce, foldGrown, growStep, nearAt, type NearFold, type NearScan, type SelectionStep } from './nearFold.js';

// the rows under one clause, by source position: k3 k1 null k3 k2 k1 — an engine may answer them in any order
const ROWS: readonly (readonly [at: number, value: unknown])[] = [[4, 'k2'], [0, 'k3'], [2, null], [5, 'k1'], [1, 'k1'], [3, 'k3']];
const scanBelow = (to: number): NearScan => {
  const kept = ROWS.filter(([at]) => at < to);
  return { at: kept.map(([at]) => at), values: kept.map(([, v]) => v) };
};

describe('foldGrown: a fold of a stamped table keeps first positions and counts, never rows', () => {
  it('per distinct value only its FIRST position: a later row repeating a value adds nothing but the count', () => {
    const fold = foldGrown(undefined, scanBelow(6), 6, []);
    expect(fold).toEqual({ values: ['k3', 'k1', 'k2'], rows: 6, grown: { scanned: 6, firsts: [0, 1, 4], counts: [[6, 6]] } });
  });

  it('the counts at two extents after an extension equal a fold from zero at each', () => {
    const extended = foldGrown(foldGrown(undefined, scanBelow(3), 3, [2]), scanBelow(6), 6, [5]);
    const fromZero = foldGrown(undefined, scanBelow(6), 6, [2, 3, 5]);
    expect(extended).toEqual(fromZero);
    for (const extent of [2, 3, 5, 6]) expect(nearAt(extended, extent)).toEqual(nearAt(fromZero, extent));
  });

  it('ONE SCAN: every count it keeps is taken again from the scan its values come from, never kept from an earlier one', () => {
    const before = foldGrown(undefined, scanBelow(4), 4, [2]); // counts 2 at 2, 4 at 4
    const changed: NearScan = { at: [5], values: ['k9'] }; // a refresh changed what the clause selects: one row now, at 5
    expect(foldGrown(before, changed, 6, [])).toEqual({ values: ['k9'], rows: 1, grown: { scanned: 6, firsts: [5], counts: [[2, 0], [4, 0], [6, 1]] } });
  });

  it('a mark past the rows scanned is not counted (it would be a guess)', () => {
    expect(foldGrown(undefined, scanBelow(3), 3, [5]).grown!.counts).toEqual([[3, 3]]);
  });
});

describe('nearAt: a fold read over the rows one position names', () => {
  const fold = foldGrown(undefined, scanBelow(6), 6, [1, 2, 4, 5]);

  it('no extent (the head, or an older log), or one at or past how far it reaches, reads the whole fold', () => {
    expect(nearAt(fold, undefined)).toBe(fold);
    expect(nearAt(fold, 6)).toBe(fold);
    expect(nearAt(fold, 9)).toBe(fold); // a position no door has read yet: the window
  });

  it('a plain fold (a table no commit stamps) is read whole at every position', () => {
    const plain: NearFold = { values: ['k1'], rows: 2 };
    expect(nearAt(plain, 1)).toBe(plain);
  });

  it.each([
    [1, ['k3'], 1], // exactly one past a first position: in
    [2, ['k3', 'k1'], 2],
    [4, ['k3', 'k1'], 4], // exactly AT k2's first position: out
    [5, ['k3', 'k1', 'k2'], 5],
  ] as const)('extent %i keeps the values first seen below it, and the count kept there', (extent, values, rows) => {
    expect(nearAt(fold, extent)).toEqual({ values, rows });
  });

  it('at an extent it was never folded at, the fold cut at the nearest kept extent below: values and count from one cut (the window), never a mix', () => {
    const sparse = foldGrown(undefined, scanBelow(6), 6, [1]);
    expect(nearAt(sparse, 5)).toEqual({ values: ['k3'], rows: 1 }); // not k3 k1 k2 (below 5) with the count at 1
    expect(nearAt(sparse, 5)).toEqual(nearAt(sparse, 1));
    expect(nearAt(foldGrown(undefined, scanBelow(6), 6, [2]), 0)).toEqual({ values: [], rows: 0 }); // below every kept extent: nothing
  });
});

describe('extentsInForce: how far each landing is read', () => {
  let n = 0;
  const rec = (parent: string | null, view: string, kind: SelectionStep['kind'] | 'other', extent?: number): CommitRecord =>
    ({ id: `c${++n}`, parent, viewId: view, kind, extents: extent === undefined ? undefined : { sales: extent } }) as unknown as CommitRecord;
  const stepOf = (r: CommitRecord): SelectionStep | undefined => (r.kind === ('other' as string) ? undefined : { view: r.viewId, kind: r.kind as unknown as SelectionStep['kind'] });
  const read = (records: readonly CommitRecord[]) => new Map([...extentsInForce(records, stepOf, () => 'sales')].map(([id, e]) => [id, { extents: [...e.extents].sort((a, b) => a - b), unstamped: e.unstamped }]));

  it('a replaced landing is not read past the position that replaced it; the one that replaced it is', () => {
    const a = rec(null, 'A', 'land', 4);
    const other = rec(a.id, 'B', 'land', 5); // another view: A's landing stays in force
    const b = rec(other.id, 'A', 'land', 6); // replaces it
    const later = rec(b.id, 'X', 'other', 8);
    expect(read([a, other, b, later]).get(a.id)).toEqual({ extents: [4, 5], unstamped: false });
    expect(read([a, other, b, later]).get(b.id)).toEqual({ extents: [6, 8], unstamped: false });
  });

  it('a clear remembers what it cleared (an edge may `leave` it in force); a quiet clear remembers nothing new', () => {
    const a = rec(null, 'A', 'land', 1);
    const cleared = rec(a.id, 'A', 'clear', 2);
    const again = rec(cleared.id, 'A', 'clear', 3); // nothing live: the remembered one stays
    const b = rec(again.id, 'A', 'land', 4);
    const quiet = rec(b.id, 'A', 'quiet', 5); // an undo takes b back without remembering it
    const out = read([a, cleared, again, b, quiet]);
    expect(out.get(a.id)).toEqual({ extents: [1, 2, 3], unstamped: false });
    expect(out.get(b.id)).toEqual({ extents: [4], unstamped: false });
  });

  it('each branch reads its own lineage, and a record stamped with none is said', () => {
    const a = rec(null, 'A', 'land', 2);
    const left = rec(a.id, 'X', 'other', 3);
    const right = rec(a.id, 'A', 'land', 7);
    const old = rec(left.id, 'X', 'other'); // an older log's commit, no extent
    const out = read([a, left, right, old]);
    expect(out.get(a.id)).toEqual({ extents: [2, 3], unstamped: true });
    expect(out.get(right.id)).toEqual({ extents: [7], unstamped: false });
  });
});

describe('growStep: what a door does with a live landing on a stamped table', () => {
  const folded = foldGrown(undefined, scanBelow(4), 4, [2]); // reaches 4, counts at 2 and 4
  const at = { sales: 'v1', regions: 'v1' };
  const rec = (near: NearFold | { rejected: string }, versions = at) => ({ near: new Map([['k', near]]), at: versions });

  it('no record yet: fold it, from zero, to the position', () => {
    expect(growStep(undefined, at, 4)).toEqual({ kind: 'refold', to: 4, marks: [] });
  });

  it('no version moved, it reaches the position and counts there: nothing to do', () => {
    expect(growStep(rec(folded), at, 4)).toEqual({ kind: 'skip' });
    expect(growStep(rec(folded), at, 2)).toEqual({ kind: 'skip' });
  });

  it('the position is past it, or below it and never counted: one scan as far as both, counting at the position', () => {
    expect(growStep(rec(folded), at, 6)).toEqual({ kind: 'extend', to: 6, marks: [6] });
    expect(growStep(rec(folded), at, 3)).toEqual({ kind: 'extend', to: 4, marks: [3] });
  });

  it('a version moved — the source itself (a refresh may change what the clause selects) or another table: scanned again, as far as before', () => {
    expect(growStep(rec(folded), { ...at, sales: 'v2' }, 2)).toEqual({ kind: 'extend', to: 4, marks: [2] });
    expect(growStep(rec(folded), { ...at, regions: 'v2' }, 4)).toEqual({ kind: 'extend', to: 4, marks: [4] });
  });

  it('a refusal or a plain fold is folded again only once the rows moved, as on any table', () => {
    for (const near of [{ rejected: 'the engine went away' }, { values: ['k1'], rows: 1 }]) {
      expect(growStep(rec(near), at, 4)).toEqual({ kind: 'skip' });
      expect(growStep(rec(near), { ...at, sales: 'v2' }, 6)).toEqual({ kind: 'refold', to: 6, marks: [] });
    }
  });
});
