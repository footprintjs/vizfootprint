/** THE FUNCTIONS AN APP MAKES A CALCULATION WITH (`readyMade.ts`). Each makes the very one the library makes from its own folder. */
import { describe, expect, it } from 'vitest';
import type { ProfileSchema, Row } from '../../data/index.js';
import { bringOverAnalysis } from '../bringOver/index.js';
import { clusteringAnalysis, correlationAnalysis, groupByAnalysis, regressionAnalysis } from '../statistics/index.js';
import { defineAnalysis } from './defineAnalysis.js';
import { flowChart } from '../engine/index.js';
import { formulaAnalysis } from '../formula/index.js';
import * as door from '../index.js';
import { layoutAnalysis } from '../layout/index.js';
import { rankAnalysis } from '../rank.js';
import type * as readyMade from './readyMade.js';
import type { AnalysisModule, RelatedRows } from '../../analysis/types.js';

type Name = Exclude<keyof typeof readyMade, 'traceOf'>; // which makes no calculation (`trace/trace.test.ts`)
type Make = (options: never) => AnalysisModule<never>;

const CORE: Record<Name, unknown> = {
  defineAnalysis, bringOverAnalysis, clusteringAnalysis, correlationAnalysis, formulaAnalysis, groupByAnalysis, layoutAnalysis, rankAnalysis, regressionAnalysis,
};

const ROWS: readonly Row[] = [{ id: 'a', x: 1, y: 2 }, { id: 'b', x: 2, y: 3 }, { id: 'c', x: 3, y: 5 }, { id: 'd', x: 4, y: 9 }];
const EDGES: readonly Row[] = [{ source: 'a', target: 'b' }, { source: 'b', target: 'c' }, { source: 'c', target: 'd' }];
const schema: ProfileSchema = {
  source: { id: 'synthetic:nodes', version: 'v1' }, table: 'nodes', grain: 'one node',
  columns: [{ name: 'id', type: 'string', role: 'identifier', meaning: 'node' }, { name: 'x', type: 'number', role: 'measure', unit: 'us', meaning: 'latency' }],
};

/** One call of each. A function that is added without one does not compile. */
const CALLS: Record<Name, { readonly options: object; readonly rows?: readonly Row[]; readonly related?: RelatedRows }> = {
  defineAnalysis: {
    options: {
      id: 'own', kind: 'transform', produces: 'scalar', inputs: [{ column: 'x' }],
      build: () => flowChart('count', () => {}, 'count').build(),
      toRunInput: () => ({}),
      precheck: () => undefined,
      readOutput: ({ input }: { input: readonly Row[] }) => ({ ok: true, output: { as: 'scalar', name: 'n', value: input.length } }),
    },
  },
  bringOverAnalysis: { options: { table: 'edges', from: 'nodes', columns: ['x'], joins: [{ column: 'source', key: 'id' }] }, rows: EDGES, related: { nodes: ROWS } },
  clusteringAnalysis: { options: { column: 'x', k: 2 } },
  correlationAnalysis: { options: { x: 'x', y: 'y', pValue: () => 0.25 } },
  formulaAnalysis: { options: { expression: 'x * y', name: 'area' } },
  groupByAnalysis: { options: { by: 'id', measure: 'x' } },
  layoutAnalysis: { options: { algo: 'layered', table: 'nodes', edges: 'edges' }, related: { edges: EDGES } },
  rankAnalysis: {
    options: {
      schema, operationId: 'operation:rank', resultRef: 'result:rank',
      plan: { kind: 'rank', version: 1, ops: 1, source: schema.source, selectionRef: 'selection:all', keys: ['id'], metric: 'x', direction: 'desc', limit: 2, missing: 'exclude', ties: 'keys-ascending' },
    },
  },
  regressionAnalysis: { options: { x: 'x', y: 'y', minPoints: 3 } },
};

/** What is left when a value is written down, without how long the work took. */
const written = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (key, part: unknown) => (key === 'elapsedMs' ? 'some time' : part)));

describe('a calculation made with a function of vizfootprint/calculations', () => {
  it.each(Object.keys(CALLS) as Name[])('%s makes what the core makes, and it answers the same', async (name) => {
    const { options, rows = ROWS, related } = CALLS[name];
    const made = (door[name] as unknown as Make)(options as never);
    const own = (CORE[name] as Make)(options as never);
    expect(written(made)).toEqual(written(own));
    expect(Object.keys(made.def)).toEqual(Object.keys(own.def)); // its functions too, which are not written down
    const run = async (module: AnalysisModule<never>) => {
      const { result, hypothesis } = await module.run(rows as never, related === undefined ? {} : { related });
      return { result, hypothesis };
    };
    const answer = await run(made);
    expect(answer).toMatchObject({ result: { ok: true } });
    expect(written(answer)).toEqual(written(await run(own)));
  });
});
