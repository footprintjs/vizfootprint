/**
 * The columns of a record, without a run (`./columns.ts`), against what its analysis declares and what a run of it does. A
 * replay leaves out an act that reads what is not here, and an act over rows without a column that it does not read says
 * nothing of it (`../../session/runtime/`). Both go by what stands here, so what stands here has to be all of it.
 */
import { describe, expect, it } from 'vitest';
import type { DataRow } from '../../calculations/index.js';
import type { Row } from '../../data/index.js';
import type { RelationEdge } from '../types.js';
import { fromRecord } from '../register.js';
import { broughtFrom } from './calculations.js';
import type { BuiltinAnalysisContext } from './context.js';
import { allCalculations } from '../../calculations/all.js';
import { buildBuiltinAnalysis } from '../../calculations/build.js';
import { columnsLandedBy } from './columns.js';
import { kindOf } from './kinds/index.js';
import type { BuiltinAnalysisDecl } from './names.js';

const TIES: readonly RelationEdge[] = [
  { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' }, end: 'source' },
  { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' }, end: 'target' },
].map((one) => ({ kind: 'many-to-one', ...one }) as RelationEdge);
const ONE_TIE = TIES.slice(0, 1).map(({ end: _, ...one }) => one as RelationEdge);

const NODES: readonly Row[] = [['p', 1, 'x', 1, 5], ['q', 2, 'x', 2, 3], ['r', 3, 'y', 1, 4], ['s', 4, 'y', 3, 1]].map(([id, size, kind, shelf, slot], at) => ({ id, size, kind, shelf, slot, state: at === 1 ? 'unknown' : 'present' }));
const EDGES: readonly Row[] = [['p', 'q', 5], ['q', 'r', 3], ['p', 'r', 1], ['r', 's', 4]].map(([source, target, weight], at) => ({ id: `e${at}`, source, target, weight, from: source, to: target, big: Number(weight) > 2, known: at === 0 ? 'unknown' : 'present' }));
/** Each table says in a column of its own whether its number was reported. */
const ABSENCE: BuiltinAnalysisContext['absence'] = {
  nodes: { field: 'state', states: ['present', 'unknown'], governs: ['size'] },
  edges: { field: 'known', states: ['present', 'unknown'], governs: ['weight'] },
};
const schema = { source: { id: 'seed:data', version: 'basis1' }, table: 'nodes', grain: 'one row', columns: [{ name: 'id', type: 'string', role: 'identifier', meaning: 'which' }, { name: 'size', type: 'number', role: 'measure', meaning: 'how big' }] } as const;
const pull = (as: string, col: string) => ({ as, expr: { op: 'sum', args: [{ col }] } }) as const;

/** Records of every kind: with the names a record may leave to its kind, and with names of its own. */
const RECORDS: Record<BuiltinAnalysisDecl['builtin'], readonly (readonly [record: BuiltinAnalysisDecl, relations?: readonly RelationEdge[], absence?: BuiltinAnalysisContext['absence']])[]> = {
  groupBy: [[{ builtin: 'groupBy', by: 'kind', measure: 'size' }]],
  correlation: [[{ builtin: 'correlation', x: 'size', y: 'slot' }]],
  regression: [[{ builtin: 'regression', x: 'size', y: 'slot', minPoints: 2 }]],
  rank: [[{ builtin: 'rank', schema, plan: { kind: 'rank', version: 1, ops: 1, source: schema.source, selectionRef: 'selection:current', keys: ['id'], metric: 'size', direction: 'desc', limit: 2, missing: 'exclude', ties: 'keys-ascending' }, operationId: 'op:rank', resultRef: 'result:rank' }]],
  aggregate: [
    [{ builtin: 'aggregate', name: 'per_kind', ops: 1, groupBy: ['kind'], measures: [pull('total', 'size')] }],
    [{ builtin: 'aggregate', table: 'nodes', name: 'per_kind', ops: 1, groupBy: ['kind'], measures: [pull('total', 'size'), pull('slots', 'slot')] }, [], ABSENCE],
  ],
  formula: [[{ builtin: 'formula', expression: 'size * 2', name: 'twice' }]],
  derive: [[{ builtin: 'derive', name: 'next', column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: 'size' }, { lit: 1 }] } } }], [{ builtin: 'derive', table: 'nodes', name: 'next', column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: 'size' }, { col: 'slot' }] } } }, [], ABSENCE]],
  keyedColumn: [[{ builtin: 'keyedColumn', table: 'nodes', name: 'score', values: [['p', 1]] }]],
  clustering: [[{ builtin: 'clustering', column: 'size', k: 2 }], [{ builtin: 'clustering', column: 'size', k: 2, outColumn: 'group' }]],
  layout: [
    [{ builtin: 'layout', algo: 'layered' }, TIES],
    [{ builtin: 'layout', algo: 'layered' }],
    [{ builtin: 'layout', algo: 'layered', from: 'source', to: 'target', xColumn: 'across', yColumn: 'down' }, TIES],
    [{ builtin: 'layout', algo: 'stress', xColumn: 'shelf', yColumn: 'slot' }, TIES],
    [{ builtin: 'layout', algo: 'grid', row: 'shelf', column: 'slot' }, TIES],
  ],
  bringOver: [
    [{ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['size'] }, TIES],
    [{ builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['size', 'kind'] }, ONE_TIE],
  ],
  rollup: [
    [{ builtin: 'rollup', table: 'nodes', from: 'edges', measures: [pull('pull', 'weight')] }, ONE_TIE],
    [{ builtin: 'rollup', table: 'nodes', from: 'edges', by: 'target', where: { op: 'eq', args: [{ col: 'big' }, { lit: true }] }, measures: [pull('pull', 'weight'), { as: 'many', expr: { op: 'count', args: [{ col: 'to' }] } }] }, TIES],
    [{ builtin: 'rollup', table: 'nodes', from: 'edges', measures: [pull('pull', 'weight')] }, ONE_TIE, ABSENCE],
  ],
};
const CASES = Object.values(RECORDS).flat().map(([record, relations = [], absence]) => {
  const context: BuiltinAnalysisContext = { relations, keys: { nodes: 'id', edges: 'id' }, ...(absence === undefined ? {} : { absence }) };
  return [`${JSON.stringify(record).slice(0, 100)}${absence === undefined ? '' : ', of a number that not every row vouches for'}`, record, context] as const;
});

type Change = (rows: readonly Row[]) => readonly Row[];
/** The table a record is about, and the one it reads beside that. */
const tableOf = (record: BuiltinAnalysisDecl): readonly Row[] => ('table' in record && record.table === 'edges' ? EDGES : NODES);
const besideOf = (record: BuiltinAnalysisDecl): readonly Row[] => (tableOf(record) === EDGES ? NODES : EDGES);

/** The answer of a record over the two tables, or over what `own` and `beside` make of them. */
async function answer(record: BuiltinAnalysisDecl, context: BuiltinAnalysisContext, { own = (rows) => rows, beside = (rows) => rows }: { readonly own?: Change; readonly beside?: Change } = {}) {
  const module = buildBuiltinAnalysis(record, context);
  const copy = (rows: readonly Row[]) => rows.map((row) => ({ ...row })) as unknown as DataRow[];
  const { result, snapshot } = await module.run(copy(own(tableOf(record))), { related: Object.fromEntries((module.def.reads ?? []).map((table) => [table, copy(beside(besideOf(record)))])) });
  const names = result.ok && result.output.as === 'columns' ? Object.keys(result.output.columns) : [];
  return { ok: result.ok, inputs: module.def.inputs.map(({ column }) => column), reads: module.def.reads ?? [], names, values: JSON.stringify(result.ok ? (names.length > 0 ? names.map((name) => snapshot!.sharedState[name]) : result.output.as === 'table' ? result.output.rows : result.output) : result) };
}

/** What a layout looks at and its places do not go by here: a grid goes by its cells whatever its links are, and a node that has a place keeps it. */
const lookedAt = (record: BuiltinAnalysisDecl): readonly string[] => (record.builtin === 'layout' ? ({ layered: [], grid: ['source', 'target'], stress: ['id', 'source', 'target'] })[record.algo] : []);

/** The columns that an answer goes by: it is another one when the cells of such a column change places, or when one of them is gone. */
async function wentBy(record: BuiltinAnalysisDecl, context: BuiltinAnalysisContext, side: 'own' | 'beside', rows: readonly Row[]): Promise<string[]> {
  const plain = await answer(record, context);
  const columns: string[] = [];
  for (const column of Object.keys(rows[0]!)) {
    const turned: Change = (all) => all.map((row, at) => ({ ...row, [column]: all[(at + 1) % all.length]![column] }));
    const emptied: Change = (all) => all.map((row, at) => ({ ...row, [column]: at === 0 ? null : row[column] }));
    const others = await Promise.all([turned, emptied].map((change) => answer(record, context, { [side]: change }).then(({ values }) => values, () => 'it throws')));
    if (others.some((values) => values !== plain.values)) columns.push(column);
  }
  return columns.sort();
}

describe('the columns of a record, without a run', () => {
  it.each(CASES)('lands: %s', async (_, record, context) => {
    const { ok, names } = await answer(record, context);
    expect([ok, columnsLandedBy(record, context.relations!)]).toEqual([true, names]);
  });

  it.each(CASES)('reads on its own table: %s', async (_, record, context) => {
    const plain = await answer(record, context);
    expect(kindOf(record).reads(record, context).own).toEqual(plain.inputs);
    expect(plain.inputs.filter((name) => !lookedAt(record).includes(name)).sort()).toEqual(await wentBy(record, context, 'own', tableOf(record)));
    // …and no list of the columns there: rows with those alone, or with one more, give the same answer
    const alone: Change = (rows) => rows.map((row) => Object.fromEntries(plain.inputs.map((name) => [name, row[name]])));
    const more: Change = (rows) => rows.map((row, at) => ({ first: at, ...row, last: 'z' }));
    for (const own of [alone, more]) expect((await answer(record, context, { own })).values).toBe(plain.values);
  });

  it.each(CASES)('reads beside its own table: %s', async (_, record, context) => {
    const { reads, values } = await answer(record, context);
    const { beside } = kindOf(record).reads(record, context);
    expect(beside === undefined ? [] : [beside.table]).toEqual(reads);
    if (beside === undefined) return;
    const said = beside.columns;
    expect(said.filter((name) => !lookedAt(record).includes(name)).sort()).toEqual(await wentBy(record, context, 'beside', besideOf(record)));
    const alone: Change = (rows) => rows.map((row) => Object.fromEntries(said.map((name) => [name, row[name]])));
    expect((await answer(record, context, { beside: alone })).values).toBe(values);
  });

  it('a rollup that no one relation is settled for reads its measures alone: it has no column that ties', () => {
    const record = { builtin: 'rollup', table: 'nodes', from: 'edges', measures: [pull('pull', 'weight')] } as const;
    expect([TIES, []].map((relations) => kindOf(record).reads(record, { relations })).map(({ own, beside }) => [own, beside!.columns])).toEqual([[[], ['weight']], [[], ['weight']]]);
  });

  it('reads nothing on its own table where nothing says what: values for a table without a key, a formula that is none', () => {
    const [keyed, formula] = [RECORDS.keyedColumn[0]![0], { builtin: 'formula', expression: 'size *', name: 'twice' } as const];
    expect([{}, { keys: { edges: 'id' } }].map((context) => [kindOf(keyed).reads(keyed, context).own, buildBuiltinAnalysis(keyed, context).def.inputs])).toEqual([[[], []], [[], []]]);
    expect(kindOf(formula).reads(formula, {}).own).toEqual([]);
  });
});

describe('a record whose calculation the page did not bring', () => {
  it.each(CASES)('says of itself what it says where the page did, and does not run: %s', async (_, record, context) => {
    const without = fromRecord('it', record, context);
    const { id, kind, def, record: kept } = fromRecord('it', record, { ...context, calculations: broughtFrom(allCalculations) });
    expect({ ...without, run: undefined, notBrought: undefined }).toEqual({
      id, kind, record: kept, def: { id: def.id, inputs: def.inputs.map(({ column }) => ({ column })), ...(def.reads === undefined ? {} : { reads: def.reads }), produces: def.produces },
    });
    await expect(without.run([])).rejects.toMatchObject({ name: 'CalculationNotBrought', message: without.notBrought });
  });
});
