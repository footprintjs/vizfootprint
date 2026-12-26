/**
 * THE LIBRARY'S OWN TWELVE, HANDED IN AS IF A PAGE HAD WRITTEN THEM, act like the library's own: the same log, byte for byte, the
 * same rows, words and record. So the door for brought kinds (`../def/builtin/brought/README.md`) is wide enough for everything that
 * the library itself makes, and what it holds a kind to is true of each of them.
 */
import { describe, expect, it } from 'vitest';
import type { Cause } from '../cause/index.js';
import type { Row } from '../data/index.js';
import { buildBuiltinAnalysis } from '../def/builtinAnalyses.js';
import { BUILT_IN } from '../def/builtin/kinds/builtIn.js';
import { buildDashboard, type BuiltinAnalysisDecl, type CalculationKind, type DashboardDef } from '../def/index.js';
import { serializeLog } from '../log/index.js';
import { sessionRecord } from '../record/index.js';
import { commitWords, type InteractionSession } from './index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const NODES: readonly Row[] = [['p', 1, 'x', 5], ['q', 2, 'x', 3], ['r', 3, 'y', 4], ['s', 4, 'y', 1]].map(([id, size, kind, slot], at) => ({ id, size, kind, slot, state: at === 1 ? 'unknown' : 'present' }));
const EDGES: readonly Row[] = [['p', 'q', 5], ['q', 'r', 3], ['p', 'r', 1], ['r', 's', 4]].map(([source, target, weight], at) => ({ id: `e${at}`, source, target, weight }));
const DEF: DashboardDef = {
  data: { nodes: { rows: NODES, key: 'id', absence: { field: 'state', states: ['present', 'unknown'], governs: ['size'] } }, edges: { rows: EDGES, key: 'id' } },
  defaultTable: 'nodes',
  actors: { view: { actor: 'user', label: 'View' } },
  relations: [{ from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } }, { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' } }],
} as DashboardDef;
const schema = { source: { id: 'seed:data', version: 'basis1' }, table: 'nodes', grain: 'one row', columns: [{ name: 'id', type: 'string', role: 'identifier', meaning: 'which' }, { name: 'slot', type: 'number', role: 'measure', meaning: 'where' }] } as const;
const sum = (as: string, col: string) => ({ as, expr: { op: 'sum', args: [{ col }] } }) as const;

/** One act of every kind, in an order in which some read what others landed. Several leave out what the dashboard fills in. */
const ACTS: Record<BuiltinAnalysisDecl['builtin'], BuiltinAnalysisDecl> = {
  layout: { builtin: 'layout', algo: 'layered', table: 'nodes', edges: 'edges' },
  bringOver: { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x', 'size'] },
  rollup: { builtin: 'rollup', table: 'nodes', from: 'edges', by: 'target', measures: [sum('pull', 'weight')] },
  formula: { builtin: 'formula', expression: 'pull * 2', name: 'twice' },
  derive: { builtin: 'derive', name: 'next', column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: 'size' }, { col: 'slot' }] } } },
  clustering: { builtin: 'clustering', column: 'slot', k: 2 },
  keyedColumn: { builtin: 'keyedColumn', table: 'nodes', name: 'score', values: [['p', 0.5], ['q', 1]], receipt: { formula: 'zscore' } },
  aggregate: { builtin: 'aggregate', name: 'per_kind', ops: 1, groupBy: ['kind'], measures: [sum('total', 'size')] },
  groupBy: { builtin: 'groupBy', by: 'kind', measure: 'slot' },
  correlation: { builtin: 'correlation', x: 'slot', y: 'next' },
  regression: { builtin: 'regression', x: 'slot', y: 'size', minPoints: 2 },
  rank: { builtin: 'rank', schema, plan: { kind: 'rank', version: 1, ops: 1, source: schema.source, selectionRef: 'selection:current', keys: ['id'], metric: 'slot', direction: 'desc', limit: 2, missing: 'exclude', ties: 'keys-ascending' }, operationId: 'op:rank', resultRef: 'result:rank' },
};
const TWINS: readonly CalculationKind[] = Object.values(BUILT_IN).map((kind) => ({ ...kind, make: (record: BuiltinAnalysisDecl, context: object) => buildBuiltinAnalysis(record, context) }) as unknown as CalculationKind);

/** An answer without the time that its run took. */
const untimed = (answer: unknown): unknown => JSON.parse(JSON.stringify(answer, (name, value: unknown) => (name === 'elapsedMs' ? undefined : value)));
const everything = async (session: InteractionSession): Promise<unknown> => Promise.all(session.tablesAt().map(async (table) => [table, await session.viewQuery({ table, limit: 50 })]));

/** The acts of one session with these kinds, and everything that is said of them. */
async function walked(analyses: readonly CalculationKind[] | undefined) {
  const open = (): InteractionSession => buildDashboard(DEF, { analyses }).createSession();
  const session = open();
  const answers: unknown[] = [];
  for (const [id, def] of Object.entries(ACTS)) {
    const table = id === 'bringOver' ? 'edges' : 'nodes';
    const { result, materialized, gap } = await session.declareAnalysis(id, { def, table, cause });
    answers.push(untimed([id, result, materialized, gap]));
  }
  const log = serializeLog(session.log.records);
  const again = open();
  const { record, reads, unknown } = sessionRecord({ def: DEF, log, analyses });
  return {
    answers, log, tables: await everything(session), gaps: session.gaps(),
    again: [await again.replay(log), await everything(again), again.gaps()],
    record: [record, [...reads], [...unknown]],
    words: session.log.records.map((commit) => commitWords(commit, undefined, { analyses })),
  };
}

describe('the twelve kinds of the library, brought by a page', () => {
  it('do in every way what they do from the library', async () => {
    const [own, brought] = [await walked(undefined), await walked(TWINS)];
    expect(brought).toEqual(own);
    expect(brought.log).toBe(own.log);
    // …and each of them did act
    expect([own.words.length, own.gaps]).toEqual([12, []]);
  });
});
