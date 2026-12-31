/**
 * What an act landed where it was made (`./landed.ts`), from its commit, its record and the definition alone. What a live
 * session lands is compared with it in `../runtime/replay/notMade.test.ts` and in the tests of `../../record/`.
 */
import { describe, expect, it } from 'vitest';
import type { BuiltinAnalysisDecl } from '../../def/builtinAnalyses.js';
import type { DashboardDef, RelationEdge } from '../../def/types.js';
import type { AnalysisAct } from '../namespaces.js';
import { columnsToName, heldWhereMade, landedWhereMade } from './landed.js';

const def = { data: { data: { rows: [] }, nodes: { rows: [] }, edges: { filledBy: 'build', columns: { id: {} } } }, actors: {} } as unknown as DashboardDef;
const relations = [{ kind: 'many-to-one', from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } }] as RelationEdge[];
const dashboard = { def, tables: Object.keys(def.data), relations };
const act = (said: Partial<AnalysisAct>): AnalysisAct => ({ id: 'a', table: 'data', ...said });
const measures = [{ as: 'total', expr: { op: 'sum', args: [{ col: 'size' }] } }] as const;

describe('what an act landed where it was made', () => {
  it.each<[string, BuiltinAnalysisDecl | undefined, AnalysisAct | undefined, readonly string[]]>([
    ['code: the columns that its commit names, on the table it ran over', undefined, act({ lands: ['risk', 'grade'] }), ['column risk on data', 'column grade on data']],
    ['…or on the table that it lands them on', undefined, act({ lands: ['x'], landsOn: 'nodes' }), ['column x on nodes']],
    ['code that landed no column', undefined, act({ lands: [] }), []],
    ['…where this session has a record under its id by now, which is not what ran there', { builtin: 'formula', expression: 'size * 2', name: 'twice' }, act({ lands: [] }), []],
    ['code of a commit that does not say: nobody can tell', undefined, act({}), []],
    ['a record: the names that it gives, on the table that it is about', { builtin: 'layout', algo: 'layered', xColumn: 'across' }, act({}), ['column across on nodes', 'column y on nodes']],
    ['…which its commit need not repeat', { builtin: 'formula', expression: 'size * 2', name: 'twice' }, undefined, ['column twice on data']],
    ['…and those of the ties it follows', { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['size'] }, act({ table: 'edges' }), ['column source_size on edges']],
    ['…or those that its commit names, whatever the ties are here', { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['size'] }, act({ table: 'edges', lands: ['target_size'] }), ['column target_size on edges']],
    ['a table that it cuts', { builtin: 'aggregate', name: 'per_kind', ops: 1, groupBy: ['kind'], measures }, act({}), ['table per_kind on per_kind']],
    ['…unless the dashboard has come to declare it', { builtin: 'aggregate', name: 'nodes', ops: 1, groupBy: ['kind'], measures }, act({}), []],
    ['a record whose answer is all it has', { builtin: 'correlation', x: 'size', y: 'slot' }, act({}), []],
  ])('%s', (_, record, said, landed) => {
    expect(landedWhereMade(dashboard, 'a', record, said).map(({ kind, name, table }) => `${kind} ${name} on ${table}`)).toEqual(landed);
  });

  it('the table that the definition says this analysis fills', () => {
    const built = [{ kind: 'table', name: 'edges', table: 'edges' }];
    expect([undefined, act({ lands: [] })].map((said) => landedWhereMade(dashboard, 'build', undefined, said))).toEqual([built, built]);
    expect(landedWhereMade(dashboard, 'build', { builtin: 'groupBy', by: 'kind', measure: 'size' }, act({}))).toEqual(built);
  });
});

describe('the columns that a commit names', () => {
  it.each<[string, BuiltinAnalysisDecl | undefined, readonly string[], readonly string[] | undefined]>([
    ['those of code, none among them', undefined, [], []],
    ['those of a record that follows relations', { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['size'] }, ['source_size'], ['source_size']],
    ['those of a record that lands only some of its own', { builtin: 'layout', algo: 'layered', xColumn: 'across' }, ['y'], ['y']],
    ['not those that a record says itself, in whatever order, its default names among them', { builtin: 'layout', algo: 'layered', xColumn: 'across' }, ['y', 'across'], undefined],
    ['nothing for a record that lands no column', { builtin: 'correlation', x: 'size', y: 'slot' }, [], undefined],
  ])('%s', (_, record, landing, lands) => {
    expect(columnsToName(record, landing)).toEqual(lands === undefined ? {} : { lands });
  });
});

describe('the names that an act holds', () => {
  const cuts: BuiltinAnalysisDecl = { builtin: 'aggregate', name: 'nodes', ops: 1, groupBy: ['kind'], measures };
  const columns = ['kind', 'total'].map((name) => ({ kind: 'column', name, table: 'nodes' }));
  it('are the ones it landed, and the columns of the table that it cut, also where the dashboard declares that table by now', () => {
    const table = { kind: 'table', name: 'nodes', table: 'nodes' } as const;
    expect(heldWhereMade([table], cuts, act({}))).toEqual([table, ...columns]);
    expect(heldWhereMade(landedWhereMade(dashboard, 'a', cuts, act({})), cuts, undefined)).toEqual(columns);
  });
  it('are the ones it landed for code, also where this session has a record that cuts a table under its id by now', () => {
    const landed = [{ kind: 'column', name: 'risk', table: 'data' }] as const;
    expect([heldWhereMade(landed, undefined, act({})), heldWhereMade(landed, cuts, act({ lands: ['risk'] }))]).toEqual([landed, landed]);
  });
});
