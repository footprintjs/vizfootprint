// @vitest-environment jsdom
/**
 * OUR OWN ADAPTERS PASS THE CHECK WE SHIP: the library's five kinds and the
 * notes layer, each drawn through the frame on its own cases, and the four
 * hover kinds again on rows from the real path (`buildDashboard` → store →
 * the session's row door → `frameFor`), typed and untyped.
 *
 * | adapter   | cases                                           | before (no check)    | after                         |
 * |-----------|-------------------------------------------------|----------------------|-------------------------------|
 * | line      | a run, hovered; a zero on a logarithmic y       | its own tests only   | every step holds; the zero is said |
 * | bar       | two bars, one hovered in part                   | its own tests only   | every step holds              |
 * | point     | two points, one hovered                         | its own tests only   | every step holds              |
 * | histogram | two bins, one hovered in part                   | its own tests only   | every step holds              |
 * | boxplot   | two boxes                                       | its own tests only   | every step holds; hover not judged (it uses no hover owner yet) |
 * | notes     | a text note on a shared run                     | its own tests only   | every step holds              |
 * | point, line, bar, histogram on the real path, typed and untyped | session rows, frame fold, row ids | — | every step holds |
 */
import { describe, expect, it } from 'vitest';
import { openDashboard, stackState, viewRows } from '../../hover.coverage.helpers.js';
import { defaultLayerAdapters, type LayerAdapter } from '../index.js';
import { notesLayer } from '../notes/adapter.js';
import type { RenderLayer, ResolvedChannel } from '../../types.js';
import { checkLayerAdapter } from './index.js';
import type { LayerConformanceCase } from './types.js';

const shared = (scale: 'quantitative' | 'categorical', domain: unknown): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale, domain }) as ResolvedChannel;
const RUN = { x: shared('quantitative', [0, 10]), y: shared('quantitative', [0, 5]) };
const adapter = (kind: string): LayerAdapter => defaultLayerAdapters.find((one) => one.kind === kind)!;

const CASES: readonly { readonly adapter: LayerAdapter; readonly cases: readonly LayerConformanceCase[] }[] = [
  {
    adapter: adapter('line'),
    cases: [
      { name: 'run', spec: { kind: 'line' }, rows: [{ x: 0, y: 1, id: 'a' }, { x: 5, y: 3, id: 'b' }, { x: 10, y: 2, id: 'c' }], encodings: { x: 'x', y: 'y' }, frame: RUN, words: ['3 rows'], hover: { keys: ['a'], all: 1, some: 1 } },
      { name: 'log zero', spec: { kind: 'line' }, rows: [{ x: 0, y: 0 }, { x: 5, y: 3 }], encodings: { x: 'x', y: 'y' }, frame: { ...RUN, y: { ...RUN.y, transform: 'log' } as ResolvedChannel }, cannotDraw: true },
    ],
  },
  {
    adapter: adapter('bar'),
    cases: [{ name: 'bars', spec: { kind: 'bar' }, rows: [{ category: 'E', count: 3, rowIds: ['r1', 'r2', 'r3'] }, { category: 'W', count: 1, rowIds: ['r4'] }], encodings: { category: 'category', y: 'count' }, hover: { keys: ['r1', 'r4'], all: 1, some: 1 } }],
  },
  {
    adapter: adapter('point'),
    cases: [{ name: 'points', spec: { kind: 'point' }, rows: [{ x: 1, y: 2, id: 'a' }, { x: 3, y: 4, id: 'b' }], encodings: { x: 'x', y: 'y' }, frame: RUN, hover: { keys: ['a'], all: 1, some: 0 } }],
  },
  {
    adapter: adapter('histogram'),
    cases: [{ name: 'bins', spec: { kind: 'histogram' }, rows: [{ x0: 0, x1: 5, count: 3, rowIds: ['a', 'b', 'c'] }, { x0: 5, x1: 10, count: 1, rowIds: ['d'] }], encodings: { x: 'v' }, hover: { keys: ['a'], all: 0, some: 1 } }],
  },
  {
    adapter: adapter('boxplot'),
    cases: [{ name: 'boxes', spec: { kind: 'boxplot' }, rows: [{ category: 'E', min: 1, q1: 2, median: 3, q3: 4, max: 5 }, { category: 'W', min: 1, q1: 2, median: 3, q3: 4, max: 6 }], encodings: { x: 'category', y: 'v' } }],
  },
  {
    adapter: notesLayer as LayerAdapter,
    cases: [
      { name: 'placed', spec: { kind: 'notes', notes: [{ kind: 'text', at: { x: 2, y: 3 }, text: 'peak' }] } as never, rows: [], encodings: { x: 'x', y: 'y' }, frame: RUN, words: ['peak'] },
    ],
  },
];

describe('our own adapters keep the port’s laws', () => {
  it.each(CASES)('$adapter.kind', async ({ adapter: one, cases }) => {
    const report = await checkLayerAdapter(one, cases);
    expect(report.steps.filter((step) => !step.ok)).toEqual([]);
    expect(report.ok).toBe(true);
  });
});

describe('on rows from the real path', () => {
  it.each([{ typed: true }, { typed: false }])('typed $typed: the point and line layers on the frame’s fold, the bars and bins with their row ids', async ({ typed }) => {
    const { session, store } = await openDashboard(typed);
    const { layers, frame } = await stackState(session, store);
    const rows = await viewRows(session);
    const layer = (id: string): RenderLayer => layers.find((one) => one.layerId === id)!;
    const checks = [
      { adapter: adapter('point'), cases: [{ name: 'pts', spec: { kind: 'point' }, rows: layer('pts').rows, encodings: layer('pts').encodings, frame, hover: { keys: ['r1', 'r4'], all: 2, some: 0 } }] },
      { adapter: adapter('line'), cases: [{ name: 'trend', spec: { kind: 'line' }, rows: layer('trend').rows, encodings: layer('trend').encodings, frame, hover: { keys: ['r1'], all: 0, some: 2 } }] },
      { adapter: adapter('bar'), cases: [{ name: 'bars', spec: { kind: 'bar' }, rows: rows.bars, encodings: { category: 'region', y: 'count' }, hover: { keys: ['r1', 'r6'], all: 1, some: 1 } }] },
      { adapter: adapter('histogram'), cases: [{ name: 'hist', spec: { kind: 'histogram' }, rows: rows.hist, encodings: { x: 't' }, hover: { keys: ['r1', 'r3'], all: 0, some: 2 } }] },
    ];
    for (const { adapter: one, cases } of checks) {
      const report = await checkLayerAdapter(one, cases);
      expect([one.kind, report.steps.filter((step) => !step.ok)]).toEqual([one.kind, []]);
    }
  });
});
