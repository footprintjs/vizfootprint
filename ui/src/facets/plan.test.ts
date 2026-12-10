import { expect, it } from 'vitest';
import { type Row } from 'vizfootprint/data';
import { MAX_FACETS, type FacetDecl, type ViewEncodingDecl } from 'vizfootprint/def';
import type { ViewQueryResult } from 'vizfootprint/session';
import { planGrid, type GridPlan } from './plan.js';
import type { RenderEncodings } from '../contract/types.js';

const enc = { x: 'x', y: 'y', facet: 'g' };
type Window = Extract<ViewQueryResult, { ok: true }>;
function windowOf(rows: readonly Row[], extra: Partial<Window> = {}): Window {
  return {
    ok: true,
    cursor: 's',
    version: 'v',
    columns: ['g', 'x', 'y'],
    rows,
    start: 0,
    count: rows.length,
    rowIds: rows.map((_, i) => String(i)),
    positional: true,
    clauses: [],
    ...extra,
  };
}
const point = (g: unknown, x = 1, y = 2) => ({ g, x, y });
const full = windowOf([point('B', 8, 10), point('A', 2, 4), point('A', 3, 6), point('B', 7, 20)]);
const plan = (
  rows: ViewQueryResult,
  universe?: ViewQueryResult,
  scales?: FacetDecl['scales'],
  bindings: RenderEncodings = enc,
  frame?: ViewEncodingDecl['frame'],
) => planGrid({ field: 'g', scales }, bindings, frame, 's', 'v', rows, universe);
function cells(result: GridPlan) {
  if ('message' in result) throw Error(result.message);
  return result.cells;
}
it('preserves typed identities and orders values using the existing group order', () => {
  const date = new Date(0);
  const groups = cells(
    plan(windowOf([point('1'), point(true), point(1), point(date), point(1), point('1 (number)')])),
  );
  expect(groups.map((g) => [g.id, g.rows.length])).toEqual([
    ['n:1', 2],
    ['d:0', 1],
    ['b:true', 1],
    ['s:1', 1],
    ['s:1 (number)', 1],
  ]);
  expect(groups.map((g) => g.label)).toEqual([
    '1 (number)',
    expect.any(String),
    'true (boolean)',
    '1 (string)',
    '1 (number) (string)',
  ]);
});
it.each([{}, { x: 'independent' }, { y: 'independent' }, { x: 'independent', y: 'independent' }] as const)(
  'resolves axes from the selected population %j',
  (scales) => {
    const [a] = cells(plan(full, undefined, scales));
    expect(a!.frame.x).toMatchObject({ domain: [2, 'x' in scales ? 3 : 8] });
    expect(a!.frame.y).toMatchObject({ domain: [4, 'y' in scales ? 6 : 20] });
  },
);
it('only draws empty groups known from complete permitted membership at this cut', () => {
  const visible = windowOf([point('A')]);
  expect(cells(plan(visible)).map((g) => g.label)).toEqual(['A']);
  const groups = cells(plan(visible, full, { x: 'independent', y: 'independent' }));
  expect(groups.map((g) => [g.label, g.rows.length])).toEqual([
    ['A', 1],
    ['B', 0],
  ]);
  expect(groups[1]!.frame.x).toBeUndefined();
  expect(plan(windowOf([]))).toEqual({ message: expect.stringContaining('membership is incomplete') });
  expect(plan(windowOf([]), windowOf([]))).toEqual({ message: 'No facet groups in the permitted rows.' });
  for (const universe of [windowOf([point('C')]), windowOf([point(null)])]) {
    expect(plan(visible, universe)).toHaveProperty('message');
  }
});
it('refuses incomplete pages, absent columns, unmet axes and stale evidence', () => {
  const refused = { ok: false, reason: 'unknown-table', rejected: 't' } as const;
  for (const read of [
    refused,
    ...[
      { start: 1 },
      { count: 999 },
      { cursor: 'old' },
      { version: 'old' },
      { columns: ['g'] },
      { notJudged: [{ table: 't', reason: 'version-unknown' }] },
    ].map((extra) => windowOf(full.rows, extra as Partial<Window>)),
  ]) {
    expect(plan(read)).toHaveProperty('message');
  }
  expect(plan(full, windowOf(full.rows, { columns: ['x'] }))).toHaveProperty('message');
  expect(plan(full, refused)).toHaveProperty('message');
  expect(plan(windowOf([point('A', Infinity)]))).toHaveProperty('message');
  expect(cells(plan(windowOf([point('A', NaN)])))).toHaveLength(1);
  for (const bindings of [{}, { facet: 'g' }, { facet: 'g', x: 'x' }] as RenderEncodings[])
    expect(plan(full, undefined, undefined, bindings)).toHaveProperty('message');
  for (const resolution of [{ mode: 'independent' }, { mode: 'shared', basis: 'table' }] as const) {
    expect(plan(full, undefined, undefined, enc, { x: resolution })).toHaveProperty('message');
  }
  expect(cells(plan(full, undefined, undefined, enc, { x: { mode: 'shared', basis: 'rows' } }))).toHaveLength(2);
  const large = windowOf(Array.from({ length: 100001 }, () => point('A')));
  expect(plan(large)).toHaveProperty('message');
});
it('refuses an ungroupable visible value in either input and counts all distinct groups over the inclusive limit', () => {
  expect(plan(windowOf([point(null)]), full)).toHaveProperty('message');
  const points = Array.from({ length: MAX_FACETS + 1 }, (_, i) => point(i));
  expect(cells(plan(windowOf(points.slice(1))))).toHaveLength(MAX_FACETS);
  expect(plan(windowOf(points))).toEqual({ message: expect.stringContaining('17 facet groups') });
});
