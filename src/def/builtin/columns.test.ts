/**
 * The columns of a record, without a run (`./columns.ts`), against what a run of that record does.
 */
import { describe, expect, it } from 'vitest';
import type { DataRow } from '../../analysis/index.js';
import type { Row } from '../../data/index.js';
import type { RelationEdge } from '../types.js';
import { buildBuiltinAnalysis } from './factory.js';
import { columnsLandedBy, columnsReadBeside } from './columns.js';
import type { BuiltinAnalysisDecl } from './names.js';

const TIES: readonly RelationEdge[] = [
  { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' }, end: 'source' },
  { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' }, end: 'target' },
].map((one) => ({ kind: 'many-to-one', ...one }) as RelationEdge);
const ONE_TIE = TIES.slice(0, 1).map(({ end: _, ...one }) => one as RelationEdge);

const NODES: readonly Row[] = ['p', 'q', 'r', 's'].map((id, at) => ({ id, size: at + 1, kind: at < 2 ? 'x' : 'y' }));
const EDGES: readonly Row[] = [['p', 'q', 5], ['q', 'r', 3], ['p', 'r', 1], ['r', 's', 4]].map(([source, target, weight], at) => ({ id: `e${at}`, source, target, weight, from: source, to: target, big: Number(weight) > 2 }));
const schema = { source: { id: 'seed:data', version: 'basis1' }, table: 'nodes', grain: 'one row', columns: [{ name: 'id', type: 'string', role: 'identifier', meaning: 'which' }, { name: 'size', type: 'number', role: 'measure', meaning: 'how big' }] } as const;
const pull = (as: string, col: string) => ({ as, expr: { op: 'sum', args: [{ col }] } }) as const;

/** Records of every kind: with the names a record may leave to its kind, and with names of its own. */
const RECORDS: Record<BuiltinAnalysisDecl['builtin'], readonly (readonly [record: BuiltinAnalysisDecl, relations?: readonly RelationEdge[]])[]> = {
  groupBy: [[{ builtin: 'groupBy', by: 'kind', measure: 'size' }]],
  correlation: [[{ builtin: 'correlation', x: 'size', y: 'size' }]],
  regression: [[{ builtin: 'regression', x: 'size', y: 'size' }]],
  rank: [[{ builtin: 'rank', schema, plan: { kind: 'rank', version: 1, ops: 1, source: schema.source, selectionRef: 'selection:current', keys: ['id'], metric: 'size', direction: 'desc', limit: 2, missing: 'exclude', ties: 'keys-ascending' }, operationId: 'op:rank', resultRef: 'result:rank' }]],
  aggregate: [[{ builtin: 'aggregate', name: 'per_kind', ops: 1, groupBy: ['kind'], measures: [pull('total', 'size')] }]],
  formula: [[{ builtin: 'formula', expression: 'size * 2', name: 'twice' }]],
  derive: [[{ builtin: 'derive', name: 'next', column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: 'size' }, { lit: 1 }] } } }]],
  keyedColumn: [[{ builtin: 'keyedColumn', table: 'nodes', name: 'score', values: [['p', 1]] }]],
  clustering: [[{ builtin: 'clustering', column: 'size', k: 2 }], [{ builtin: 'clustering', column: 'size', k: 2, outColumn: 'group' }]],
  layout: [
    [{ builtin: 'layout', algo: 'layered' }, TIES],
    [{ builtin: 'layout', algo: 'layered' }],
    [{ builtin: 'layout', algo: 'layered', from: 'source', to: 'target', xColumn: 'across', yColumn: 'down' }, TIES],
  ],
  bringOver: [
    [{ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['size'] }, TIES],
    [{ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['size', 'kind'] }, ONE_TIE],
  ],
  rollup: [
    [{ builtin: 'rollup', table: 'nodes', from: 'edges', measures: [pull('pull', 'weight')] }, ONE_TIE],
    [{ builtin: 'rollup', table: 'nodes', from: 'edges', by: 'target', where: { op: 'eq', args: [{ col: 'big' }, { lit: true }] }, measures: [pull('pull', 'weight'), { as: 'many', expr: { op: 'count', args: [{ col: 'to' }] } }] }, TIES],
  ],
};
const CASES = Object.values(RECORDS).flat().map(([record, relations = []]) => [JSON.stringify(record).slice(0, 90), record, relations] as const);

/** The answer of a record over the two tables, `beside` standing for the rows of the one it reads beside its own. */
async function answer(record: BuiltinAnalysisDecl, relations: readonly RelationEdge[], beside: (rows: readonly Row[]) => readonly Row[] = (rows) => rows) {
  const module = buildBuiltinAnalysis(record, { relations, keys: { nodes: 'id', edges: 'id' } });
  const copy = (rows: readonly Row[]) => rows.map((row) => ({ ...row })) as unknown as DataRow[];
  const own = 'table' in record && record.table === 'edges' ? EDGES : NODES;
  const { result, snapshot } = await module.run(copy(own), { related: Object.fromEntries((module.def.reads ?? []).map((table) => [table, copy(beside(table === 'edges' ? EDGES : NODES))])) });
  const names = result.ok && result.output.as === 'columns' ? Object.keys(result.output.columns) : [];
  return { reads: module.def.reads ?? [], names, values: JSON.stringify(result.ok ? names.map((name) => snapshot!.sharedState[name]) : result) };
}

describe('the columns of a record, without a run', () => {
  it.each(CASES)('lands: %s', async (_, record, relations) => {
    expect(columnsLandedBy(record, relations)).toEqual((await answer(record, relations)).names);
  });

  it.each(CASES)('reads beside its own table: %s', async (_, record, relations) => {
    const plain = await answer(record, relations);
    const said = columnsReadBeside(record, relations);
    if (plain.reads.length === 0) return expect(said).toEqual([]);
    const beside = plain.reads[0] === 'edges' ? EDGES : NODES;
    // the oracle: a column that is read is one the answer changes with, when its cells change places or are gone
    const read: string[] = [];
    for (const column of Object.keys(beside[0]!)) {
      const turned = await answer(record, relations, (rows) => rows.map((row, at) => ({ ...row, [column]: rows[(at + 1) % rows.length]![column] })));
      const empty = await answer(record, relations, (rows) => rows.map((row, at) => ({ ...row, [column]: at === 0 ? null : row[column] })));
      if (turned.values !== plain.values || empty.values !== plain.values) read.push(column);
    }
    expect([...said].sort()).toEqual(read.sort());
  });

  it('a rollup that no one relation is settled for reads its measures alone: it has no column that ties', () => {
    const record = { builtin: 'rollup', table: 'nodes', from: 'edges', measures: [pull('pull', 'weight')] } as const;
    expect([TIES, []].map((relations) => columnsReadBeside(record, relations))).toEqual([['weight'], ['weight']]);
  });
});
