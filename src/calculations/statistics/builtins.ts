/**
 * L3 — the four built-in analyses, one per AnalysisOutput channel, promoted
 * from the C3 mini-spike (`spikes/l3-channels/analysis.ts`) into `defineAnalysis`
 * form. Each executes as a footprintjs flowchart (computedBy:'system' by
 * construction) and re-enters the data space through an EXISTING rail (R11).
 *
 * Flowchart pattern (the x3 kernel — `spikes/x3-why-join/kernel.ts:60-108`):
 * `flowChart(name, loadFn, 'load').addFunction(name, fn, id).build()`; stages
 * read tracked keys via `$getValue` and write named outputs via `$setValue`
 * (`node_modules/footprintjs/dist/esm/lib/reactive/types.d.ts:38-44`).
 *
 * Committed keys are DELIBERATELY distinct from the input arg names — footprintjs
 * guards input keys as readonly and THROWS on a colliding write
 * (`node_modules/footprintjs/dist/esm/lib/scope/protection/readonlyInput.js:23`).
 */

import { asNumber, foldOnce, numbers } from '../../data/fold.js';
import { cellOf } from '../../data/rowRecord.js';
import type { FlowChart } from 'footprintjs';
import { flowChart } from '../engine/index.js';
import { defineAnalysis } from '../making/index.js';
import { CLUSTER_COLUMN } from '../../analysis/landedNames.js';
import { readRecordedScalar } from '../scalarProvenance/index.js';
import { ols, pearson } from '../../analysis/stats.js';
import { asCell } from '../../derive/walk.js';
import { binsOf, numberPairs } from './present.js';
import { correlationPValue } from './tdist.js';
import type { ColumnsOutput, GeometryOutput, ScalarOutput, TableOutput } from '../../analysis/types.js';
import type { DefinedAnalysis } from '../making/index.js';

/** A generic data-space row: named columns of numbers or strings. */
export type DataRow = Record<string, number | string>;

// ─────────────────────────────────────────────────────────────────────────────
// Channel 1 — COLUMN: deterministic quantile-bin clustering → a new int column.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The bins are committed under the COLUMN'S name, which is the key the column's
 * values are read back off. The one input key is derived from that name, so no
 * column name collides with it (`../formula/analysis.ts` does the same).
 */
function clusteringChart(outColumn: string, arg: string): FlowChart {
  return flowChart<Record<string, unknown>>(
    'load values',
    (scope) => {
      const { values, k } = scope.$getArgs<Record<string, { values: number[]; k: number }>>()[arg]!;
      scope.$setValue('amountVals', values);
      scope.$setValue('binCount', k);
    },
    'load',
  )
    .addFunction(
      'assign quantile bins',
      (scope) => {
        const values = scope.$getValue('amountVals') as number[];
        const k = scope.$getValue('binCount') as number;
        scope.$setValue(outColumn, binsOf(values, k));
      },
      'cluster',
    )
    .build();
}

export function clusteringAnalysis(opts: {
  column: string;
  k: number;
  id?: string;
  table?: string;
  outColumn?: string;
}): DefinedAnalysis<readonly DataRow[], ColumnsOutput> {
  const outColumn = opts.outColumn ?? CLUSTER_COLUMN;
  const table = opts.table ?? 'data';
  const arg = `${outColumn} input`;
  // the name stays: a definition's revision reads a function by its name (`../../def/revision.ts`),
  // so a session saved on a dashboard that holds this module would not be restored under another
  function buildClusteringChart(): FlowChart {
    return clusteringChart(outColumn, arg);
  }
  return defineAnalysis<readonly DataRow[], ColumnsOutput>({
    id: opts.id ?? `cluster:${opts.column}:k${opts.k}`,
    kind: 'transform',
    produces: 'columns',
    inputs: [{ column: opts.column, role: 'value' }],
    build: buildClusteringChart,
    toRunInput: (rows) => ({ [arg]: { values: foldOnce(rows, { v: numbers(opts.column) }).v.values, k: opts.k } }),
    readOutput: () => ({
      ok: true,
      output: { as: 'columns', table, columns: { [outColumn]: { type: 'int' } } },
    }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Channel 2 — SCALAR: Pearson correlation → {r} + a caller-supplied p-value.
// ─────────────────────────────────────────────────────────────────────────────

function buildCorrelationChart(): FlowChart {
  return flowChart<Record<string, unknown>>(
    'load pairs',
    (scope) => {
      const args = scope.$getArgs<{ xs: number[]; ys: number[]; unread: number }>();
      scope.$setValue('xv', args.xs);
      scope.$setValue('yv', args.ys);
      scope.$setValue('leftOut', args.unread);
    },
    'load',
  )
    .addFunction(
      'compute pearson r',
      (scope) => {
        const xs = scope.$getValue('xv') as number[];
        const ys = scope.$getValue('yv') as number[];
        const { r, n } = pearson(xs, ys);
        scope.$setValue('r', r);
        scope.$setValue('n', n);
      },
      'correlate',
    )
    .build();
}

export function correlationAnalysis(opts: {
  x: string;
  y: string;
  id?: string;
  /**
   * The p-value judge (SPEC §5: the caller may supply it). Default: the exact
   * two-sided t test on n − 2 degrees of freedom (`correlationPValue`), valid
   * from 3 rows. A judge answers `undefined` when no p exists; the pair is then
   * NOT TESTED — the run returns the degenerate result with its n, and no
   * hypothesis is emitted, so the false-discovery procedure neither counts it
   * nor rejects it. A judge must be pure: it is asked once per run.
   */
  pValue?: (r: number, n: number) => number | undefined;
  branchId?: string;
}): DefinedAnalysis<readonly DataRow[], ScalarOutput> {
  const judge = opts.pValue ?? correlationPValue;
  // The judge is asked ONCE, where the answer can still refuse the run
  // (`readOutput`: no p ⇒ not tested), and its p is handed to `test.pValue`
  // for the same snapshot — so a "no p" can never reach the record as a number.
  const judged = new WeakMap<object, number>();
  return defineAnalysis<readonly DataRow[], ScalarOutput>({
    id: opts.id ?? `corr:${opts.x}:${opts.y}`,
    kind: 'test',
    produces: 'scalar',
    inputs: [
      { column: opts.x, role: 'x' },
      { column: opts.y, role: 'y' },
    ],
    build: buildCorrelationChart,
    toRunInput: (rows) => {
      const { xs, ys, leftOut } = numberPairs(rows, opts.x, opts.y);
      return { xs, ys, unread: leftOut };
    },
    readOutput: ({ snapshot }) => {
      const n = snapshot.sharedState.n as number;
      const output = readRecordedScalar(snapshot, 'r', `corr_${opts.x}_${opts.y}`);
      // no finite r: no fit came of the rows; an r the judge gives no p for: the pair is not tested
      if (output === undefined || !Number.isFinite(output.value)) return { ok: false, reason: 'degenerate-fit', n, fitDegenerate: true, missing: 'fit' };
      const p = judge(snapshot.sharedState.r as number, n);
      if (p === undefined) return { ok: false, reason: 'degenerate-fit', n, fitDegenerate: true, missing: 'p-value' };
      judged.set(snapshot, p);
      return { ok: true, output };
    },
    test: {
      statistic: 'pearson-r',
      // A snapshot this module's own `readOutput` never accepted has no p:
      // NaN is not a p-value, and `defineAnalysis` refuses it by name.
      pValue: ({ snapshot }) => judged.get(snapshot) ?? Number.NaN,
      ...(opts.branchId !== undefined ? { branchId: opts.branchId } : {}),
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Channel 3 — GEOMETRY: OLS regression line. Selects NO rows. R14 honesty floor.
// ─────────────────────────────────────────────────────────────────────────────

/** The default honesty floor: a linear fit through fewer points than this is not trusted. A row without both numbers is no point. */
export const REGRESSION_MIN_POINTS = 10;

function buildRegressionChart(): FlowChart {
  return flowChart<Record<string, unknown>>(
    'load pairs',
    (scope) => {
      const args = scope.$getArgs<{ xs: number[]; ys: number[]; unread: number }>();
      scope.$setValue('xv', args.xs);
      scope.$setValue('yv', args.ys);
      scope.$setValue('leftOut', args.unread);
    },
    'load',
  )
    .addFunction(
      'fit OLS line',
      (scope) => {
        const xs = scope.$getValue('xv') as number[];
        const ys = scope.$getValue('yv') as number[];
        const { slope, intercept, domain } = ols(xs, ys);
        scope.$setValue('slope', slope);
        scope.$setValue('intercept', intercept);
        scope.$setValue('domain', [domain[0], domain[1]]);
      },
      'fit',
    )
    .build();
}

export function regressionAnalysis(opts: {
  x: string;
  y: string;
  layer?: string;
  id?: string;
  minPoints?: number;
}): DefinedAnalysis<readonly DataRow[], GeometryOutput> {
  const minPoints = opts.minPoints ?? REGRESSION_MIN_POINTS;
  const layer = opts.layer ?? `reg_${opts.x}_${opts.y}`;
  return defineAnalysis<readonly DataRow[], GeometryOutput>({
    id: opts.id ?? `reg:${opts.x}:${opts.y}`,
    kind: 'transform',
    produces: 'geometry',
    inputs: [
      { column: opts.x, role: 'x' },
      { column: opts.y, role: 'y' },
    ],
    honesty: { minPoints, notes: 'linear fit + p-value untrusted below the floor' },
    // R14 pre-run gate: never even fits a line on too few points, and a row without both numbers is no point.
    precheck: (rows) => {
      const n = numberPairs(rows, opts.x, opts.y).xs.length;
      return n < minPoints ? { ok: false, reason: 'degenerate-fit', n, fitDegenerate: true } : undefined;
    },
    build: buildRegressionChart,
    toRunInput: (rows) => {
      const { xs, ys, leftOut } = numberPairs(rows, opts.x, opts.y);
      return { xs, ys, unread: leftOut };
    },
    readOutput: ({ snapshot }) => {
      const { slope, intercept, domain, xv } = snapshot.sharedState as { slope: number; intercept: number; domain: [number, number]; xv: number[] };
      // every point at one x: no line runs through them
      if (!Number.isFinite(slope)) return { ok: false, reason: 'degenerate-fit', n: xv.length, fitDegenerate: true, missing: 'fit' };
      return { ok: true, output: { as: 'geometry', layer, features: { slope, intercept, domain } } };
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Channel 4 — TABLE: groupby summary as a new queryable table.
// ─────────────────────────────────────────────────────────────────────────────

function buildGroupByChart(): FlowChart {
  return flowChart<Record<string, unknown>>(
    'load rows',
    (scope) => {
      const args = scope.$getArgs<{ rows: DataRow[]; by: string; measure: string }>();
      scope.$setValue('src', args.rows);
      scope.$setValue('groupField', args.by);
      scope.$setValue('measureField', args.measure);
    },
    'load',
  )
    .addFunction(
      'group + aggregate',
      (scope) => {
        const rows = scope.$getValue('src') as Array<Record<string, unknown>>;
        const by = scope.$getValue('groupField') as string;
        const measure = scope.$getValue('measureField') as string;
        const groups = new Map<string, { count: number; measured: number; sum: number }>();
        let leftOut = 0;
        for (const row of rows) {
          const named = cellOf(row, by);
          if (asCell(named) === null) { leftOut += 1; continue; } // a row whose group is empty is in no group, by the rule of the groups
          const key = String(named);
          const g = groups.get(key) ?? { count: 0, measured: 0, sum: 0 };
          const value = asNumber(cellOf(row, measure));
          g.count += 1;
          if (Number.isFinite(value)) { g.measured += 1; g.sum += value; } // …and the mean is of the numbers that are there
          groups.set(key, g);
        }
        /* v8 ignore next -- the `: 0` (equal-keys) arm is structurally unreachable: a/b are entries
         * of the SAME Map, so a[0] !== b[0] always holds; kept as a textbook-correct comparator
         * rather than a bare `a[0]<b[0]?-1:1` that silently leans on that invariant. */
        const compareByKey = (a: readonly [string, unknown], b: readonly [string, unknown]): number =>
          a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
        const summary = [...groups.entries()]
          .sort(compareByKey)
          .map(([key, g]) => ({ [by]: key, count: g.count, [`${measure}_mean`]: g.measured === 0 ? null : g.sum / g.measured }));
        scope.$setValue('summary', summary);
        scope.$setValue('leftOut', leftOut);
      },
      'groupby',
    )
    .build();
}

export function groupByAnalysis(opts: {
  by: string;
  measure: string;
  name?: string;
  id?: string;
}): DefinedAnalysis<readonly DataRow[], TableOutput> {
  const name = opts.name ?? `by_${opts.by}`;
  return defineAnalysis<readonly DataRow[], TableOutput>({
    id: opts.id ?? `groupby:${opts.by}:${opts.measure}`,
    kind: 'transform',
    produces: 'table',
    inputs: [
      { column: opts.by, role: 'group' },
      { column: opts.measure, role: 'measure' },
    ],
    build: buildGroupByChart,
    toRunInput: (rows) => ({ rows: [...rows], by: opts.by, measure: opts.measure }),
    readOutput: ({ snapshot }) => ({
      ok: true,
      output: {
        as: 'table',
        name,
        schema: { [opts.by]: 'string', count: 'int', [`${opts.measure}_mean`]: 'float' },
        rows: snapshot.sharedState.summary as Array<Record<string, unknown>>,
      },
    }),
  });
}

// The default p-value judge: the exact t test.
export { correlationPValue } from './tdist.js';
