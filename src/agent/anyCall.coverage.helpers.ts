/**
 * ANY CALL A MODEL MIGHT MAKE THAT LANDS SOMETHING, good or wrong: every verb of `viz.dispatch`, an analysis of every
 * kind, a chart proposal, a path to adopt and a note, over names that are there and names that are not. For generated
 * tests. A test helper: no package door hands it out.
 */
import type { InteractionSession } from '../session/index.js';
import { buildDashboard } from './index.js';
import { allCalculations } from '../calculations/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { edgesLayer, makeNetworkDef, NETWORK_RELATIONS, nodesLayer } from '../def/network.fixture.js';

export type AnyCall = readonly [tool: string, args: Record<string, unknown>];
/** Every tool of {@link anyCall} is on this menu. */
export const MENU_OF_ANY_CALL = { gestures: ['step', 'clear_all', 'open'], notes: true, chartKinds: true } as const;

/** One dashboard, and the names a model may say about it: its own, and one of each that it has not. */
export interface AnyWorld {
  readonly fresh: () => InteractionSession;
  readonly views: readonly string[];
  readonly tables: readonly string[];
  readonly columns: readonly string[];
  readonly numbers: readonly string[];
  readonly values: readonly unknown[];
  readonly analyses: readonly string[];
}
export const WORLDS: Readonly<Record<string, AnyWorld>> = {
  'one table': {
    fresh: () => buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession(),
    views: ['scatter', 'bar', 'cluster', 'display', 'ghost'], tables: ['data', 'ghost'],
    columns: ['category', 'price', 'rating', 'id', 'nope'], numbers: ['price', 'rating', 'nope'],
    values: ['Casual', 'Formal', 'nope', 60, -1, true, null], analyses: ['correlation', 'clustering', 'groupby', 'ghost'],
  },
  'two tables, two layers': {
    fresh: () => buildDashboard(makeNetworkDef([nodesLayer, edgesLayer], { relations: [...NETWORK_RELATIONS], capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'interval', 'neighbourhood'] }] }), { analyses: allCalculations }).createSession(),
    views: ['net', 'net~nodes', 'net~edges', 'ghost'], tables: ['nodes', 'edges', 'ghost'],
    columns: ['id', 'size', 'group', 'source', 'target', 'weight', 'nope'], numbers: ['size', 'weight', 'nope'],
    values: ['flu', 'viral', 'nope', 5, true, null], analyses: ['ghost'],
  },
};

const CHANNELS = ['x', 'y', 'color', 'size', 'weight'];

export function anyCall(random: () => number, session: InteractionSession, world: AnyWorld): AnyCall {
  const one = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!;
  const view = () => one(world.views), column = () => one(world.columns), amount = () => one(world.numbers), table = () => one(world.tables), value = () => one(world.values);
  const number = () => Math.floor(random() * 5);
  const maybe = <T extends object>(some: T): Partial<T> => (random() < 0.3 ? some : {});
  /** Mostly nothing; now and then the position the model read, or one it read before. */
  const asOf = () => (random() < 0.8 ? {} : { asOf: one([`o-${session.cursor() ?? 'root'}`, 'o-root', 'o-s1']) });
  const dispatch = (args: Record<string, unknown>): AnyCall => ['viz.dispatch', { ...args, ...asOf() }];
  const encoding = (): Record<string, unknown> => ({ x: { field: column() }, ...(random() < 0.7 ? { y: { field: column() } } : {}) });
  /** A name for what an analysis lands: a new one, or one that a table has already. */
  const name = () => one([`a${number()}`, `b${number()}`, column()]);
  const sum = () => ({ as: one(['total', column()]), expr: { op: one(['sum', 'count', 'odd']), args: [{ col: amount() }] } });
  const analysis = (): Record<string, unknown> => one<() => Record<string, unknown>>([
    () => ({ builtin: 'formula', ...maybe({ table: table() }), name: name(), expression: one([`${amount()} + 1`, `${amount()} +`]) }),
    () => ({ builtin: 'derive', table: table(), name: name(), column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: amount() }, { lit: 1 }] } } }),
    () => ({ builtin: 'aggregate', table: table(), name: one([`cut${number()}`, table()]), ops: 1, groupBy: [column()], measures: [sum()] }),
    () => ({ builtin: 'layout', table: table(), edges: table(), algo: one(['layered', 'force', 'odd']), ...maybe({ xColumn: name() }), ...maybe({ yColumn: name() }) }),
    () => ({ builtin: 'clustering', table: table(), column: amount(), k: one([1, 2, 'two']), ...maybe({ outColumn: name() }) }),
    () => ({ builtin: 'keyedColumn', table: table(), name: name(), values: [[value(), 'yes']] }),
    () => ({ builtin: 'bringOver', table: table(), from: table(), columns: [column()] }),
    () => ({ builtin: 'rollup', table: table(), from: table(), by: column(), measures: [sum()] }),
    () => ({ builtin: one(['correlation', 'regression', 'groupBy', 'odd']), x: amount(), y: amount(), by: column(), measure: amount() }),
  ])();
  return one<() => AnyCall>([
    () => dispatch({ verb: 'select', viewId: view(), field: column(), value: value() }),
    () => dispatch({ verb: 'select', viewId: view(), field: column(), values: one([[value()], [value(), value()], [], null]), ...maybe({ exclude: true }) }),
    () => dispatch({ verb: 'select', viewId: view(), fields: [column(), column()], values: one([[value(), [2, 100]], [[2, 100], value()], [60, 1], null]) }),
    () => dispatch({ verb: 'select', viewId: view(), field: column(), seed: value(), ...maybe({ walk: { derivation: one(['ego', 'path']), hops: one([1, 3]) } }) }),
    () => dispatch({ verb: 'filter', viewId: view(), field: column(), range: one<unknown>([[2, 100], [100, 2], ['2026-01-01', '2026-02-01'], [null, 90], [{ exclusive: 2 }, 80], null]) }),
    () => dispatch({ verb: 'reencode', viewId: view(), channel: one(CHANNELS), field: column() }),
    () => dispatch({ verb: 'reencode', viewId: view(), bindings: { x: column(), color: column() } }),
    () => dispatch({ verb: 'annotate', target: one([...world.views, 's1', 's9']), note: `note ${number()}` }),
    () => dispatch({ verb: 'navigate', viewId: view(), field: one(['front', 'order', 'odd']), value: view() }),
    () => dispatch({ verb: 'navigate', viewId: one(['layout:dashboard', 'layout:board', view()]), field: one(['front', 'odd']), value: view() }),
    () => dispatch({ verb: 'navigate', viewId: view(), sort: one<unknown>([{ field: column(), dir: 'desc' }, [{ field: column() }], null, 'up']) }),
    () => dispatch({ verb: 'navigate', viewId: view(), window: one<unknown>([{ x: [2, 90] }, { x: [90, 2] }, { y: [1, 2] }, null, 'all']) }),
    () => dispatch({ verb: 'describe', viewId: view(), slot: one(['title', 'caption', 'odd']), record: one<unknown>([
      { text: `Words ${number()}`, author: { kind: 'agent', requestedBy: 'agent' } }, { text: 'No author' }, { text: '', author: { kind: 'odd' } }, null,
    ]), ...maybe({ proposal: true }) }),
    () => dispatch({ verb: 'link', source: view(), kind: one(['point', 'interval', 'encoding']), target: view(), response: one(['filter', 'highlight', 'none', 'follow', null]) }),
    () => dispatch({ verb: 'analyze', analysisId: one(world.analyses) }),
    () => ['viz.declare_analysis', { analysisId: one([...world.analyses, 'made1']), ...maybe({ table: table() }) }],
    () => ['viz.declare_analysis', { analysisId: `made${number()}`, def: analysis(), ...maybe({ table: table() }) }],
    () => ['viz.declare_analysis', { analysisId: `made${number()}`, def: analysis(), ...maybe({ table: table() }) }],
    () => ['viz.propose_chart', { id: one([`c${number()}`, view(), '']), spec: { mark: one(['point', 'bar', 'odd']), encoding: encoding() } }],
    () => ['viz.paths', { action: 'adopt', name: one([...session.paths({ includeArchived: true }).map((path) => path.name), 'ghost']) }],
    () => ['viz.note', { text: one([`Prices fell ${number()} times.`, '']), ...maybe({ id: one(['n1', 'n9']) }) }],
  ])();
}

/** Something a person did on the page, between two calls: another path to adopt, and a selection in force. */
export async function anyMove(random: () => number, session: InteractionSession, world: AnyWorld): Promise<void> {
  const one = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!;
  const commits = session.commits('anywhere');
  const cause = { requestedBy: 'user', computedBy: 'user' } as const;
  const [does, any] = [random(), commits.length > 0];
  if (any && does < 0.3) session.newPathAt(one(commits).id, `side${commits.length}`, 'user');
  else if (any && does < 0.6) session.switchPath(one(session.paths()).name, 'user');
  else await session.dispatch({ verb: 'select', viewId: one(world.views), field: one(world.columns), value: one(world.values), cause }, { as: 'user' });
}
