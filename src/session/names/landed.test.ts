/**
 * What an act landed where it was made (`./landed.ts`), from its commit, its record and the definition alone. What a live
 * session lands is compared with it in `../runtime/replay/notMade.test.ts` and in the tests of `../../record/`.
 */
import { describe, expect, it } from 'vitest';
import type { BuiltinAnalysisDecl } from '../../def/builtinAnalyses.js';
import type { DashboardDef, RelationEdge } from '../../def/types.js';
import type { AnalysisAct } from '../namespaces.js';
import { landedWhereMade } from './landed.js';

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
