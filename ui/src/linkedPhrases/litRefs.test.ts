/**
 * WHICH REFS OF THESE WORDS CITE WHAT IS LIT NOW (`./litRefs.ts`), against an
 * oracle written apart: plain set arithmetic over the rows each selection
 * holds and the rows the hover holds, with no call into the hover owner.
 *
 * Generated: every hover over a small universe of rows on two tables — each
 * with every choice of its rows hovered only IN PART (`TableHover.partly`) —
 * against
 * refs of every kind (commit, bookmark, saved held, saved refused, saved not
 * read yet, a step refused, a step not read yet), with and without a relation
 * carrying a selection's rows to the other table. The oracle's rule, from the
 * README's law ("Marked by the one rule"): a ref is lit when it cites a saved
 * selection, a commit or a bookmark whose rows were read (a step's are the
 * rows the selection in force at its moment picks), and the hover holds any of
 * them ON THE HOVER'S TABLE — its own rows when the hover is on its table, else
 * the rows a relation carried there; `all` when every one of them is held
 * WHOLLY (none of them only in part), else `some`. A page that reads no
 * moments lights no commit or bookmark ref.
 */
import { describe, expect, it } from 'vitest';
import type { MomentRowsResult, SavedRowsResult } from 'vizfootprint/session';
import type { MomentRows } from './momentRows.js';
import type { HoverState } from '../charts/hover/index.js';
import { litRefs } from './litRefs.js';
import type { CitedTarget } from './citedLinkProps.js';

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

/** The rows each selection holds, and each step's selection in force picks, per table — what the oracle reads. */
const HOLDS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  p1: { books: ['1', '2'] },
  p2: { books: ['2', '3', '4'], loans: ['1'] }, // a relation carries p2's rows to loans: loan 1
  p3: { loans: ['3'] },
  s1: { books: ['4', '5'] },
  s2: { books: ['1'], loans: ['2', '3'] }, // bookmark b1 names step s2
};
const STEP = (commitId: string, table: string, rowIds: readonly string[], related: readonly { readonly table: string; readonly rowIds: readonly string[] }[] = []): MomentRowsResult => {
  const { ok: _ok, savedId: _id, name: _name, ...rows } = answer(commitId, table, rowIds, related) as Extract<SavedRowsResult, { ok: true }>;
  return { ok: true, commitId, ...rows };
};
const MOMENTS: Readonly<Record<string, MomentRows | undefined>> = {
  s1: STEP('s1', 'books', ['4', '5']),
  b1: STEP('s2', 'books', ['1'], [{ table: 'loans', rowIds: ['2', '3'] }]),
  s9: { ok: false, commitId: 's9', reason: 'no-selection', rejected: 'no selection was in force at this step' },
  s8: undefined,
};
const momentRowsOf = (ref: { readonly commit?: string; readonly bookmark?: string }): MomentRows | undefined => MOMENTS[ref.commit ?? ref.bookmark!];
/** The moment each step ref stands for, for the oracle. */
const AT: Readonly<Record<string, string>> = { s1: 's1', b1: 's2' };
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
  { span: [8, 9], commit: 's9' },
  { span: [9, 10], commit: 's8' },
];

/** The oracle: set arithmetic, written from the law, no hover-owner call. */
function oracle(refs: readonly Ref[], hover: HoverState): { index: number; lit: 'all' | 'some'; hovered: number; rows: number }[] {
  if (hover === null) return [];
  const lit = new Set(hover.ids);
  const inPart = new Set(hover.partly);
  const out: { index: number; lit: 'all' | 'some'; hovered: number; rows: number }[] = [];
  refs.forEach((ref, index) => {
    const target = ref.saved ?? AT[ref.commit ?? ref.bookmark ?? ''];
    const there = target === undefined ? undefined : HOLDS[target]?.[hover.table];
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
      const got = litRefs(REFS, { hover, rowsOf: (id) => ANSWERS[id], momentRowsOf }).map(({ ref, ...rest }) => {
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

  it('a page that reads no rows lights nothing, and so does no hover; a page that reads no moments lights no step', () => {
    expect(litRefs(REFS, { hover: { table: 'books', ids: ['1'] }, rowsOf: undefined })).toEqual([]);
    expect(litRefs(REFS, { hover: null, rowsOf: (id) => ANSWERS[id], momentRowsOf })).toEqual([]);
    // the bookmark's step holds book 1, as p1 does: only p1's refs are lit without the moments
    expect(litRefs(REFS, { hover: { table: 'books', ids: ['1'] }, rowsOf: (id) => ANSWERS[id] }).map((r) => r.index)).toEqual([1, 7]);
    expect(litRefs(REFS, { hover: { table: 'books', ids: ['1'] }, rowsOf: undefined, momentRowsOf }).map((r) => r.index)).toEqual([2]);
  });

  it('a ref that cites nothing is never lit, and asks no reader', () => {
    const asked: string[] = [];
    const nothing: CitedTarget = {};
    const lit = litRefs([nothing], {
      hover: { table: 'books', ids: ['1'] },
      rowsOf: (id) => (asked.push(id), ANSWERS[id]),
      momentRowsOf: (ref) => (asked.push(ref.commit ?? ref.bookmark ?? '?'), momentRowsOf(ref)),
    });
    expect(lit).toEqual([]);
    expect(asked).toEqual([]);
  });

  it('a ref of a story (any object with `saved`) is asked the same way', () => {
    const story = [{ slot: 'caption', span: [0, 4] as const, saved: 'p1', label: 'east' }];
    expect(litRefs(story, { hover: { table: 'books', ids: ['1', '2'] }, rowsOf: (id) => ANSWERS[id] })).toEqual([{ ref: story[0], index: 0, lit: 'all', hovered: 2, rows: 2 }]);
  });
});
