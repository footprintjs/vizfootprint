/**
 * WHICH REFS OF THESE WORDS CITE WHAT IS LIT NOW (`./litRefs.ts`), against an
 * oracle written apart: plain set arithmetic over the rows each selection
 * holds and the rows the hover holds, with no call into the hover owner.
 *
 * Generated: every hover over a small universe of rows on two tables — each
 * with every choice of its rows hovered only IN PART (`TableHover.partly`) —
 * against
 * refs of every kind (commit, bookmark, saved held, saved refused, saved not
 * read yet), with and without a relation carrying a selection's rows to the
 * other table. The oracle's rule, from the README's law ("Marked by the one
 * rule"): a ref is lit when it cites a saved selection whose rows were read,
 * and the hover holds any of them ON THE HOVER'S TABLE — its own rows when the
 * hover is on its table, else the rows a relation carried there; `all` when
 * every one of them is held WHOLLY (none of them only in part), else `some`. A
 * commit or bookmark ref is never lit.
 */
import { describe, expect, it } from 'vitest';
import type { SavedRowsResult } from 'vizfootprint/session';
import type { HoverState } from '../charts/hover/index.js';
import { litRefs } from './litRefs.js';

interface Ref {
  readonly span: readonly [number, number];
  readonly commit?: string;
  readonly bookmark?: string;
  readonly saved?: string;
}

const answer = (savedId: string, table: string, rowIds: readonly string[], related: readonly { readonly table: string; readonly rowIds: readonly string[] }[] = []): SavedRowsResult => ({
  ok: true,
  savedId,
  name: savedId,
  table,
  rowIds,
  related: related.map((r) => ({ ...r, via: { near: 'id', far: 'ref' } })),
  views: [{ viewId: 'v', table, reach: 'rows', held: rowIds.length, drawn: rowIds.length }],
});

/** The rows each selection holds, per table — what the oracle reads. */
const HOLDS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  p1: { books: ['1', '2'] },
  p2: { books: ['2', '3', '4'], loans: ['1'] }, // a relation carries p2's rows to loans: loan 1
  p3: { loans: ['3'] },
};
const ANSWERS: Readonly<Record<string, SavedRowsResult | undefined>> = {
  p1: answer('p1', 'books', ['1', '2']),
  p2: answer('p2', 'books', ['2', '3', '4'], [{ table: 'loans', rowIds: ['1'] }]),
  p3: answer('p3', 'loans', ['3']),
  refused: { ok: false, savedId: 'refused', reason: 'not-held', rejected: 'no saved selection "refused" is held' },
  unread: undefined,
};
const REFS: readonly Ref[] = [
  { span: [0, 1], commit: 's1' },
  { span: [1, 2], saved: 'p1' },
  { span: [2, 3], bookmark: 'b1' },
  { span: [3, 4], saved: 'p2' },
  { span: [4, 5], saved: 'refused' },
  { span: [5, 6], saved: 'unread' },
  { span: [6, 7], saved: 'p3' },
  { span: [7, 8], saved: 'p1' },
];

/** The oracle: set arithmetic, written from the law, no hover-owner call. */
function oracle(refs: readonly Ref[], hover: HoverState): { index: number; lit: 'all' | 'some'; hovered: number; rows: number }[] {
  if (hover === null) return [];
  const lit = new Set(hover.ids);
  const inPart = new Set(hover.partly);
  const out: { index: number; lit: 'all' | 'some'; hovered: number; rows: number }[] = [];
  refs.forEach((ref, index) => {
    const there = ref.saved === undefined ? undefined : HOLDS[ref.saved]?.[hover.table];
    if (there === undefined || there.length === 0) return;
    const hit = there.filter((id) => lit.has(id)).length;
    const partly = there.filter((id) => inPart.has(id)).length;
    if (hit > 0) out.push({ index, lit: hit === there.length && partly === 0 ? 'all' : 'some', hovered: hit, rows: there.length });
  });
  return out;
}

/** Every subset of a list, in a fixed order. */
const subsets = <T>(xs: readonly T[]): T[][] => xs.reduce<T[][]>((all, x) => [...all, ...all.map((s) => [...s, x])], [[]]);

/** Every hover: each non-empty set of rows on each table, with each subset of those rows hovered only in part (`partly` ⊆ `ids`, as `TableHover` says). */
const HOVERS: HoverState[] = [
  null,
  ...subsets(['1', '2', '3', '4', '5'])
    .filter((s) => s.length > 0)
    .flatMap((ids) => subsets(ids).flatMap((partly) => ['books', 'loans'].map((table) => ({ table, ids, ...(partly.length > 0 ? { partly } : {}) })))),
];

describe('litRefs, against the set-arithmetic oracle', () => {
  it(`every hover over two tables (${String(HOVERS.length)} hovers) × ${String(REFS.length)} refs of every kind`, () => {
    let litSome = 0;
    let someOnlyInPart = 0;
    for (const hover of HOVERS) {
      const got = litRefs(REFS, { hover, rowsOf: (id) => ANSWERS[id] }).map(({ ref, ...rest }) => {
        expect(ref).toBe(REFS[rest.index]);
        return rest;
      });
      expect(got).toEqual(oracle(REFS, hover));
      litSome += got.length;
      someOnlyInPart += got.filter((r) => r.lit === 'some' && r.hovered === r.rows).length;
    }
    expect(litSome).toBeGreaterThan(0); // the table is not vacuous
    expect(someOnlyInPart).toBeGreaterThan(0); // and it reaches the case `partly` decides: every row reached, one only in part — `some`, never `all`
  });

  it('a page that reads no rows lights nothing, and so does no hover', () => {
    expect(litRefs(REFS, { hover: { table: 'books', ids: ['1'] }, rowsOf: undefined })).toEqual([]);
    expect(litRefs(REFS, { hover: null, rowsOf: (id) => ANSWERS[id] })).toEqual([]);
  });

  it('a ref of a story (any object with `saved`) is asked the same way', () => {
    const story = [{ slot: 'caption', span: [0, 4] as const, saved: 'p1', label: 'east' }];
    expect(litRefs(story, { hover: { table: 'books', ids: ['1', '2'] }, rowsOf: (id) => ANSWERS[id] })).toEqual([{ ref: story[0], index: 0, lit: 'all', hovered: 2, rows: 2 }]);
  });
});
