/**
 * `why` NAMES THE PICKS AN ANSWER WAS COMPUTED UNDER, and no other pick in force (`runtime/analysis/rows.ts`): not one on
 * another table, not one on a column this table has not, and none over rows of the app that the table does not hold.
 */
import { describe, expect, it } from 'vitest';
import type { Cause } from '../cause/index.js';
import { buildDashboard, layerAddress, type BuiltinAnalysisDecl, type DashboardDef } from '../def/index.js';
import type { DeclareAnalysisOptions } from './types.js';
import { allCalculations } from '../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const nodes = [['a', 1, 3], ['b', 2, 5], ['c', 3, 4], ['d', 4, 9], ['e', 5, 8]].map(([id, size, mass]) => ({ id, size, mass }));
const edges = [['a', 'b', 5], ['b', 'c', 5], ['c', 'd', 2], ['d', 'e', 5], ['e', 'a', 1]].map(([source, target, weight]) => ({ source, target, weight }));

const trend: BuiltinAnalysisDecl = { builtin: 'correlation', x: 'size', y: 'mass' };
/** A network with a layer on each table, and a bar chart over the nodes that names no table: its picks reach every table that has the column. */
const definition: DashboardDef = {
  data: { nodes: { rows: nodes, key: 'id' }, edges: { rows: edges } },
  defaultTable: 'nodes',
  actors: { net: { actor: 'user', label: 'Net' }, bar: { actor: 'user', label: 'Bar' } },
  encodings: [{
    viewId: 'net', chartKind: 'network', channels: ['x', 'y'],
    layers: [{ layerId: 'nodes', table: 'nodes', chartKind: 'point', channels: ['x'] }, { layerId: 'edges', table: 'edges', chartKind: 'line', channels: ['x'] }],
  }, { viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'size' } }],
  relations: [{ from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } }],
  analyses: {
    trend,
    pull: { builtin: 'rollup', table: 'nodes', from: 'edges', by: 'source', measures: [{ as: 'pull', expr: { op: 'sum', args: [{ col: 'weight' }] } }] },
    perWeight: { builtin: 'aggregate', table: 'edges', name: 'weights', ops: 1, groupBy: ['weight'], measures: [{ as: 'n', expr: { op: 'count', args: [{ col: 'weight' }] } }] },
  },
};
const newSession = () => buildDashboard(definition, { analyses: allCalculations }).createSession();
type Session = ReturnType<typeof newSession>;

const ON = {
  nodes: { verb: 'filter', viewId: layerAddress('net', 'nodes'), field: 'size', range: [2, 9] },
  edges: { verb: 'select', viewId: layerAddress('net', 'edges'), field: 'weight', value: 5 },
  bar: { verb: 'filter', viewId: 'bar', field: 'size', range: [1, 4] },
} as const;
type Pick = keyof typeof ON;

/** Makes the picks, one after the other, and answers what each one's commit is called. */
async function pick(session: Session, picks: readonly Pick[]): Promise<Record<string, Pick>> {
  const made: Record<string, Pick> = {};
  for (const name of picks) {
    const step = await session.dispatch({ ...ON[name], cause });
    if (!step.ok || step.commit === undefined) throw new Error(`no pick was made: ${name}`);
    made[step.commit.id] = name;
  }
  return made;
}

/** The picks that `why` names for a column, or for the answer of an analysis that made none. */
function named(session: Session, analysisId: string, made: Record<string, Pick>): (Pick | undefined)[] {
  const why = session.why(analysisId === 'pull' ? { kind: 'column', column: 'pull' } : { kind: 'hypothesis', analysisId });
  if (!why.ok) throw new Error(why.missing);
  return why.commits.filter(({ kind }) => kind === 'input-selection').map(({ id }) => made[id]);
}

describe('the picks that why names', () => {
  it.each<readonly [string, readonly Pick[], string, DeclareAnalysisOptions, readonly Pick[]]>([
    ['are the ones on the table it read', ['nodes'], 'trend', {}, ['nodes']],
    ['are every one that its table was read under', ['bar', 'nodes'], 'trend', {}, ['bar', 'nodes']],
    ['are not the ones on another table', ['edges', 'nodes'], 'trend', {}, ['nodes']],
    ['are not the ones on a column that its table has not', ['bar', 'edges'], 'perWeight', { table: 'edges' }, ['edges']],
    ['are the ones on a table read beside a table that is read whole', ['nodes', 'edges'], 'pull', {}, ['edges']],
    ['are none where the app handed in rows that give another answer than the table', ['nodes'], 'trend', { input: nodes }, []],
    ['are the table\'s where the app handed in the rows that they leave', ['nodes', 'edges'], 'trend', { input: nodes.slice(1).map((row) => ({ ...row })) }, ['nodes']],
    ['…or those rows without a column', ['nodes', 'edges'], 'trend', { input: nodes.slice(1).map(({ size, mass }) => ({ size, mass })) }, ['nodes']],
    ['are the table\'s where it gives the same answer', ['nodes', 'edges'], 'trend', { input: nodes.slice(1).reverse() }, ['nodes']],
  ])('%s', async (_what, picks, id, options, expected) => {
    const session = newSession();
    const made = await pick(session, picks);
    expect((await session.declareAnalysis(id, { ...options, cause })).result).toMatchObject({ ok: true });
    expect(named(session, id, made)).toEqual(expected);
  });

  it.each<[string, DeclareAnalysisOptions]>([['', {}], [', also where the app handed in the rows of the table', { input: nodes.map((row) => ({ ...row })) }]])('are the same once the session was saved and opened again%s', async (_, options) => {
    const session = newSession();
    const made = await pick(session, ['nodes', 'edges']);
    await session.declareAnalysis('pull', { ...options, cause });
    expect(named(session, 'pull', made)).toEqual(['edges']);
    const again = newSession();
    expect(await again.replay(JSON.stringify(session.log.records))).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(named(again, 'pull', made)).toEqual(['edges']);
  });
});
