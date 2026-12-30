/**
 * RANDOM SESSIONS for the checks of a record (`./sessionRecord.property.test.ts`): two tables that a network ties, a third
 * one that code fills, charts with and without layers, and steps of every kind on several paths. So a step finds picks,
 * columns and tables that steps before it made, and a calculation reads beside them.
 *
 * A step that is refused leaves no commit, and that is a fine answer here.
 */
import { flowChart } from 'footprintjs';
import { allCalculations, defineAnalysis } from '../calculations/index.js';
import type { Cause } from '../cause/index.js';
import { memoryProvider, type DataProvider, type IntervalBounds, type PredicateClause, type Row } from '../data/index.js';
import { buildDashboard, type AnalysisSlot, type BuiltinAnalysisDecl, type DashboardDef, type DataSourceDef } from '../def/index.js';
import { splitLayerAddress } from '../def/layerAddress.js';
import type { LinkDecl } from '../links/index.js';
import { serializeLog, type CommitRecord } from '../log/index.js';
import { isNoteSubject } from '../prose/index.js';
import type { DeclareAnalysisOptions, SessionOptions } from '../session/index.js';
import { effectiveColumnsOf } from '../session/runtime/read/columns.js';
import { tableFor } from '../session/runtime/read/views.js';
import type { LiveSession } from '../session/runtime/state.js';
import { axesOf, isHere } from './shown.coverage.helpers.js';

export type Session = ReturnType<ReturnType<typeof buildDashboard>['createSession']>;

/** What the definition says of the columns of its tables: it holds the rows, or the page has its own engine and the definition names every column, or some of them. */
export type Told = 'rows' | 'columns' | 'some';

/** How a random session is made, beside its seed and its steps. */
export interface RandomOptions {
  readonly told?: Told;
  /** After so many steps it is saved and opened as a new session, and goes on there. */
  readonly openedAt?: number;
  /** …and the saved log holds picks and clears that no session counts. No door of this version lands one, but a log may hold them. Only with `openedAt`. */
  readonly uncounted?: boolean;
}

/** The conditions that an engine was asked with when one calculation or walk read, table by table. Names are those of the engine: `k1@s3` is the column `k1` that step `s3` made. */
export type Heard = readonly { readonly table: string; readonly clauses: readonly PredicateClause[]; readonly noRows: boolean }[];

export interface RandomSession {
  readonly def: DashboardDef;
  readonly session: Session;
  /** What the engines heard, by the commit of the calculation or of the walk. Only for one that was asked for here, over the rows of its table. */
  readonly heard: ReadonlyMap<string, Heard>;
  /** The commits of the calculations that were handed rows here. */
  readonly handed: ReadonlySet<string>;
  /** The commits that no session counts ({@link RandomOptions.uncounted}). */
  readonly uncounted: ReadonlySet<string>;
  /** A new session of the same dashboard. */
  readonly again: () => Session;
}

export interface Random {
  chance(share: number): boolean;
  int(below: number): number;
  pick<T>(from: readonly T[]): T;
}

/** A small seeded generator (mulberry32), so a seed that fails can be asked again. */
export function randomFrom(seed: number): Random {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const int = (below: number): number => Math.floor(next() * below);
  return { chance: (share) => next() < share, int, pick: (from) => from[int(from.length)]! };
}

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a random step' };
const agent: Cause = { requestedBy: 'agent', computedBy: 'agent', intent: 'a random step' };

const ROWS: Readonly<Record<'nodes' | 'edges', readonly Row[]>> = {
  nodes: ([['p', 1, 'x', 1, 5], ['q', 2, 'x', 2, 3], ['r', 7, 'y', 1, 4], ['s', 4, 'y', 3, 1], ['t', 5, 'z', 2, 2], ['u', 9, 'z', 3, 6]] as const).map(([id, size, kind, shelf, slot], at) => ({ id, size, kind, shelf, slot, state: at === 1 ? 'unknown' : 'present' })),
  edges: ([['p', 'q', 5], ['q', 'r', 3], ['p', 'r', 1], ['r', 's', 4], ['s', 't', 8], ['t', 'u', 2]] as const).map(([source, target, weight], at) => ({ id: `e${at}`, source, target, weight, load: (at * 7) % 5, known: at === 0 ? 'unknown' : 'present' })),
};
const MADE = ['k1', 'k2', 'k3'] as const;
/** The number columns that a table has from the start, in every row. */
const FULL: Readonly<Record<string, readonly string[]>> = { nodes: ['size', 'slot', 'shelf'], edges: ['weight', 'load'] };
const NUMBERS: Readonly<Record<string, readonly string[]>> = {
  nodes: ['size', 'slot', 'shelf', ...MADE, 'x', 'y', 'id_total'],
  edges: ['weight', 'load', ...MADE, 'source_size', 'source_k1', 'target_k1'],
  made: ['total'],
};
/** Where a pick can land, and on which table: a plain chart, or one table of a chart that draws several, those that steps make among them. */
const PLACES = [
  ['sheet', 'nodes'], ['map', 'nodes'], ['sheet', 'edges'],
  ['net~edges', 'edges'], ['list~edges', 'edges'], ['net~nodes', 'nodes'], ['list~nodes', 'nodes'],
  ['net~made', 'made'], ['list~cut', 'cutA'], ['net~cut', 'cutA'],
] as const;
/** The columns that a pick may ask for: those that steps make, and those of the table's own. */
const PICKED: Readonly<Record<(typeof PLACES)[number][1], readonly [made: readonly string[], own: readonly string[]]>> = {
  nodes: [[...MADE, 'x', 'id_total'], ['size', 'kind', 'slot', 'shelf', 'id']],
  edges: [[...MADE, 'source_size'], ['weight', 'load', 'id']],
  made: [[...MADE, 'total'], ['total', 'id']],
  cutA: [[...MADE, 'total'], ['total', 'kind', 'source']],
};

// ── the page's own code ───────────────────────────────────────────────────────

const LOOKS: Readonly<Record<string, (name: string) => (rows: readonly Row[], beside: Readonly<Record<string, readonly Row[]>>) => unknown[]>> = {
  cell: (name) => (rows) => rows.map((row) => row[name] ?? null),
  sum: (name) => (rows) => rows.map(() => rows.reduce((sum, row) => sum + (Number(row[name]) || 0), 0)),
  state: (name) => (rows) => rows.map((row) => (Number(row[name]) > 3 ? 'present' : 'unknown')),
  beside: (name) => (rows, { edges }) => rows.map((row) => edges!.filter((edge) => edge['source'] === row['id']).reduce((sum, edge) => sum + (Number(edge[name]) || 0), 0)),
};

/** Code that makes a column of `nodes`, or that tests something and makes one too. */
function columnCode(id: string, out: string, look: string, name: string, test = false): AnalysisSlot {
  return defineAnalysis({
    id, kind: test ? 'test' : 'transform', produces: 'columns', inputs: [], ...(look === 'beside' ? { reads: ['edges'] } : {}),
    ...(test ? { test: { statistic: 'x', pValue: () => 0.04 } } : {}),
    build: () => flowChart('answer', (scope) => scope.$setValue(out, scope.$getArgs<{ given: unknown[] }>().given), 'answer').build(),
    toRunInput: (rows, related) => ({ given: LOOKS[look]!(name)(rows, related) }),
    readOutput: () => ({ ok: true, output: { as: 'columns', table: 'nodes', columns: { [out]: { type: look === 'state' ? 'string' : 'float' } } } }),
  }) as AnalysisSlot;
}

/** Code that fills the declared table `made`. */
function fillingCode(name: string, beside: boolean): AnalysisSlot {
  let filled: Row[] = [];
  return defineAnalysis({
    id: 'fill', kind: 'transform', produces: 'table', inputs: [], ...(beside ? { reads: ['edges'] } : {}),
    build: () => flowChart('answer', (scope) => scope.$setValue('done', true), 'answer').build(),
    toRunInput: (rows: readonly Row[], { edges }) => {
      filled = rows.map((row) => ({ id: row['id'], total: beside ? edges!.filter((edge) => edge['target'] === row['id']).length : Number(row[name]) || 0 }));
      return {};
    },
    readOutput: () => ({ ok: true, output: { as: 'table', name: 'made', schema: { id: 'string', total: 'float' }, rows: filled } }),
  }) as AnalysisSlot;
}

/** Code that answers with a number and makes nothing, or that tests something so. */
function plainCode(name: string, test: boolean): AnalysisSlot {
  return defineAnalysis({
    id: 'plain', kind: test ? 'test' : 'transform', produces: 'scalar', inputs: [], ...(test ? { test: { statistic: 'x', pValue: () => 0.04 } } : {}),
    build: () => flowChart('answer', (scope) => scope.$setValue('sum', scope.$getArgs<{ given: number }>().given), 'answer').build(),
    toRunInput: (rows: readonly Row[]) => ({ given: rows.reduce((sum, row) => sum + (Number(row[name]) || 0), 0) }),
    readOutput: ({ snapshot }) => ({ ok: true, output: { as: 'scalar', name: 'sum', value: snapshot.sharedState['sum'] as number } }),
  }) as AnalysisSlot;
}

// ── a dashboard ───────────────────────────────────────────────────────────────

/** The charts whose axes a link can tie, each with its channels. */
const AXES = { sheet: ['x', 'y'], map: ['x', 'y'], dots: ['x', 'size'] } as const;
/** A link by which a chart takes the column on the axis of another one: on every channel that both have, or from one channel to another. */
function followLink({ pick, chance }: Random, [source, target]: readonly [keyof typeof AXES, keyof typeof AXES]): Pick<LinkDecl, 'source' | 'kind' | 'target' | 'channels'> {
  return { source, kind: 'encoding', target, ...(chance(0.5) ? { channels: [{ from: pick<string>(AXES[source]), to: pick<string>(AXES[target]) }] } : {}) };
}
const FOLLOWERS = [['sheet', 'map'], ['map', 'sheet'], ['dots', 'map'], ['dots', 'sheet'], ['sheet', 'dots']] as const;

function definitionOf(random: Random, told: Told): DashboardDef {
  const { pick, chance } = random;
  /** Which cells of a number hold a value: said by no column, by one of the table, or by one that a step makes. */
  const absence = (governs: string, field: string | undefined): Partial<DataSourceDef> => (field === undefined || told === 'some' ? {} : { absence: { field, states: ['present', 'unknown'], governs: [governs] } });
  const source = (table: 'nodes' | 'edges'): DataSourceDef => {
    if (told === 'rows') return { rows: ROWS[table].map((row) => ({ ...row })), key: 'id' };
    const names = told === 'columns' ? Object.keys(ROWS[table][0]!) : table === 'nodes' ? ['id', 'size'] : ['id', 'source', 'target'];
    return { rows: [], columns: Object.fromEntries(names.map((name) => [name, {}])), key: 'id' };
  };
  const layers = [
    { layerId: 'edges', table: 'edges', chartKind: 'line', channels: ['x'], initial: { x: 'weight' } },
    { layerId: 'nodes', table: 'nodes', chartKind: 'bar', channels: ['x'], initial: {} },
    { layerId: 'made', table: 'made', chartKind: 'bar', channels: ['x'], initial: {} },
    { layerId: 'cut', table: 'cutA', chartKind: 'bar', channels: ['x'], initial: {} },
  ] as const;
  return {
    data: {
      nodes: { ...source('nodes'), ...absence('size', pick([undefined, undefined, 'state', 'k1'])) },
      edges: { ...source('edges'), ...absence('weight', pick([undefined, undefined, 'known', 'k2'])) },
      made: { columns: { id: {}, total: {} }, key: 'id', filledBy: 'fill' },
    },
    defaultTable: 'nodes',
    relations: [
      { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' }, end: 'source' },
      { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' }, end: 'target' },
      { from: { table: 'nodes', column: 'id' }, to: { table: 'made', column: 'id' } },
    ],
    actors: Object.fromEntries(['sheet', 'map', 'dots', 'net', 'list'].map((id) => [id, { actor: 'user', label: id }])),
    encodings: [
      { viewId: 'sheet', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'kind', y: 'size' } },
      { viewId: 'map', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'shelf' } },
      { viewId: 'dots', chartKind: 'point', channels: ['x', 'size'], initial: { size: 'slot' } },
      ...['net', 'list'].map((viewId) => ({ viewId, chartKind: 'network', channels: ['x'], layers })),
    ],
    capabilities: [
      ...['net', 'list'].map((viewId) => ({ viewId, canProbe: true, encodings: ['point', 'interval', 'neighbourhood'] as const })),
      ...['map', 'sheet'].map((viewId) => ({ viewId, canProbe: true, encodings: ['point', 'interval', 'match', 'cell'] as const })),
    ],
    links: [
      { source: 'sheet', kind: 'interval', target: 'map', response: 'highlight' },
      ...pick<readonly (typeof FOLLOWERS)[number][]>([[], [['sheet', 'map']], [['map', 'sheet']], [['dots', 'map'], ['sheet', 'map']]]).map((charts) => ({ ...followLink(random, charts), response: 'follow' as const })),
    ],
    prose: [{ viewId: 'sheet', slots: { title: { text: 'Sizes', author: { kind: 'human', by: 'Kim' } } } }],
    analyses: {
      column: columnCode('column', pick(MADE), pick(Object.keys(LOOKS)), pick(['size', 'slot', ...MADE])),
      states: columnCode('states', 'k1', 'state', pick(['size', 'slot'])),
      // a test stays a step also where its column cannot land, because the table has that name itself
      tested: columnCode('tested', pick([...MADE, 'size', 'slot']), pick(['cell', 'sum']), pick(['size', ...MADE]), true),
      fill: fillingCode(pick(['size', 'slot', ...MADE]), chance(0.4)),
      plain: plainCode(pick(['size', 'k1']), chance(0.5)),
      // the definition has it, so that a chart may draw the table that it cuts
      cutting: { builtin: 'aggregate', table: 'nodes', name: 'cutA', ops: 1, groupBy: ['kind'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'size' }] } }] },
    },
  };
}

const schemaOf = (metric: string) => ({
  source: { id: 'seed:nodes', version: 'one' }, table: 'nodes', grain: 'one row',
  columns: [{ name: 'id', type: 'string', role: 'identifier', meaning: 'which' }, { name: metric, type: 'number', role: 'measure', meaning: 'how much' }],
}) as const;

/** A record of any of the twelve kinds, with the table it is asked over. */
function recordOf({ pick, int, chance }: Random): readonly [table: string, record: BuiltinAnalysisDecl] {
  const table = pick(['nodes', 'nodes', 'edges']);
  const [a, b, name] = [pick(NUMBERS[table]!), pick(NUMBERS[table]!), pick(MADE)];
  const sum = (as: string, col: string) => ({ as, expr: { op: 'sum', args: [{ col }] } }) as const;
  const kind = pick(['formula', 'formula', 'derive', 'keyedColumn', 'clustering', 'layout', 'bringOver', 'bringOver', 'rollup', 'rollup', 'aggregate', 'aggregate', 'groupBy', 'correlation', 'correlation', 'regression', 'rank'] as const);
  switch (kind) {
    case 'formula': return [table, { builtin: 'formula', table, name, expression: `${a} * ${1 + int(3)} + 1` }];
    case 'derive': return [table, { builtin: 'derive', table, name, column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: a }, chance(0.5) ? { lit: 2 } : { col: b }] } } }];
    case 'keyedColumn': return [table, { builtin: 'keyedColumn', table, name, values: [0, 1, 2, 3].map((at) => [table === 'nodes' ? 'pqrs'[at]! : `e${at}`, at * 2 + 1]) }];
    case 'clustering': return [table, { builtin: 'clustering', table, column: a, k: 2, outColumn: name }];
    case 'layout': return ['nodes', { builtin: 'layout', table: 'nodes', edges: 'edges', ...pick([{ algo: 'layered' }, { algo: 'grid' }, { algo: 'grid', row: 'shelf', column: pick(['slot', 'k1']) }, { algo: 'stress', iterations: 5 }] as const) }];
    case 'bringOver': return chance(0.7) ? ['edges', { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: [pick(['size', 'k1'])] }] : ['nodes', { builtin: 'bringOver', table: 'nodes', from: 'made', columns: ['total'] }];
    case 'rollup': return ['nodes', { builtin: 'rollup', table: 'nodes', from: 'edges', by: pick(['source', 'target']), ...(chance(0.4) ? { where: { op: 'gt', args: [{ col: pick(['load', 'k2']) }, { lit: 2 }] } } : {}), measures: [sum(name, pick(['weight', 'load', 'k1', 'k2', 'source_size']))] }];
    case 'aggregate': return [table, { builtin: 'aggregate', table, name: pick(['cutA', 'cutB']), ops: 1, groupBy: [table === 'nodes' ? pick(['kind', 'k1']) : 'source'], measures: [sum('total', a)] }];
    case 'groupBy': return [table, { builtin: 'groupBy', by: table === 'nodes' ? 'kind' : 'source', measure: a }];
    case 'correlation': return [table, { builtin: 'correlation', x: a, y: b }];
    // mostly over full columns: a line through empty cells is refused, and leaves no step
    case 'regression': return [table, { builtin: 'regression', x: chance(0.7) ? pick(FULL[table]!) : a, y: chance(0.7) ? pick(FULL[table]!) : b, minPoints: 2 }];
    case 'rank': {
      const metric = pick(['size', 'slot', 'k1']);
      return ['nodes', { builtin: 'rank', schema: schemaOf(metric), plan: { kind: 'rank', version: 1, ops: 1, source: schemaOf(metric).source, selectionRef: 'selection:current', keys: ['id'], metric, direction: 'desc', limit: 2, missing: 'exclude', ties: 'keys-ascending' }, operationId: 'op:rank', resultRef: 'result:rank' }];
    }
  }
}

/** A calculation over a table that a step cut, or that code filled. */
function recordOverMade({ pick }: Random): readonly [table: string, record: BuiltinAnalysisDecl] {
  const table = pick(['cutA', 'cutB', 'made']);
  return [table, pick<BuiltinAnalysisDecl>([
    { builtin: 'formula', table, name: pick(MADE), expression: 'total * 2' },
    { builtin: 'correlation', x: 'total', y: pick(['total', 'k1']) },
    { builtin: 'aggregate', table, name: 'cutB', ops: 1, groupBy: [pick(['total', 'k1'])], measures: [{ as: 'total', expr: { op: 'count', args: [{ col: 'total' }] } }] },
  ])];
}

// ── a walk ────────────────────────────────────────────────────────────────────

/** Whose rows a call hands in: none, those of its table, or others. */
function handedRows({ chance, pick }: Random, table: string): { readonly input?: Row[] } {
  const rows = ROWS[table as 'nodes'];
  if (rows === undefined || !chance(0.15)) return {};
  const own = rows.map((row) => ({ ...row }));
  return { input: pick([() => own, () => own.reverse(), () => own.slice(1), () => own.map((row) => Object.fromEntries(Object.entries(row).map(([name, value]) => [name, typeof value === 'number' ? value * 3 + 1 : value])))])() };
}

/** Listens to every engine of a dashboard: what each table was asked with, whenever its rows were read. */
function listenTo(session: Session): { take(): Heard } {
  let heard: Heard[number][] = [];
  const runtime = (session as unknown as LiveSession).runtime as { providerFor(table: string): DataProvider | undefined };
  const handOut = runtime.providerFor;
  const wrapped = new WeakMap<DataProvider, DataProvider>();
  runtime.providerFor = (asked) => {
    const engine = handOut(asked);
    if (engine === undefined) return undefined;
    const known = wrapped.get(engine) ?? {
      ...engine,
      evaluate: async (table, clause, options) => {
        const whole = await engine.evaluate(table, null, { mode: 'count' });
        if (options?.mode === 'rows') heard.push({ table, clauses: clause === null ? [] : [clause].flat() as PredicateClause[], noRows: 'count' in whole && whole.count === 0 });
        return engine.evaluate(table, clause, options);
      },
    };
    wrapped.set(engine, known);
    return known;
  };
  return { take: () => { const all = heard; heard = []; return all; } };
}

/**
 * A saved log with picks and clears put between its steps that no session counts: on a chart that the definition lacks, or on a name
 * that a session keeps for itself. What came after a step now comes after the one put in behind it.
 */
function withUncounted(log: readonly CommitRecord[], { chance, pick }: Random): { readonly saved: readonly CommitRecord[]; readonly uncounted: readonly string[] } {
  const behind = new Map<string | null, string>();
  const saved = log.flatMap((commit) => {
    const its = { ...commit, parent: behind.get(commit.parent) ?? commit.parent };
    if (!chance(0.4)) return [its];
    const [viewId, field] = pick([['pie', 'size'], ['sheet', 'pValue'], ['map', 'pValue'], ['net~edges', 'pValue'], ['list~nodes', 'pValue']] as const);
    const id = `x${behind.size + 1}`;
    behind.set(commit.id, id);
    return [its, { id, parent: commit.id, viewId, field, kind: 'point', value: pick([null, 'x', 1]), actorMeta: { actor: 'user', label: splitLayerAddress(viewId).layerId ?? viewId }, clientViewIds: [viewId], predicateSQL: '', cause, ts: commit.ts } satisfies CommitRecord];
  });
  return { saved, uncounted: [...behind.values()] };
}

/** A random session: `steps` steps, some of them refused. */
export async function randomSession(seed: number, steps: number, { told = 'rows', openedAt, uncounted: withThem = false }: RandomOptions = {}): Promise<RandomSession> {
  if (withThem && openedAt === undefined) throw new Error('steps that no session counts come with a saved log: say after how many steps it is opened');
  const random = randomFrom(seed);
  const { pick, chance, int } = random;
  const def = definitionOf(random, told);
  // some pages ask for more on the commit of a note: at which step a bookmark stood
  const again = opener(def, told, { recordNoteGroups: chance(0.5) });
  let session = again();
  let listener = listenTo(session);
  const heard = new Map<string, Heard>();
  const [handed, uncounted] = [new Set<string>(), new Set<string>()];

  const asked = async (act: () => Promise<object>): Promise<string | undefined> => {
    listener.take();
    const { commit } = (await act()) as { readonly commit?: CommitRecord };
    if (commit !== undefined) heard.set(commit.id, listener.take());
    return commit?.id;
  };
  const analyze = async (id: string, options: DeclareAnalysisOptions): Promise<void> => {
    const commitId = await asked(() => session.declareAnalysis(id, { cause, ...options }));
    if (commitId === undefined || options.input === undefined) return;
    heard.delete(commitId);
    handed.add(commitId);
  };
  const cellOf = async (table: string, field: string): Promise<unknown> => {
    const read = await session.viewQuery({ table, limit: 100 });
    return read.ok && read.rows.length > 0 ? pick(read.rows)[field] ?? undefined : undefined;
  };
  /** What was picked whenever somebody wrote words: later ones may state it, as they may state an axis that has changed since. */
  const pickedThen: object[] = [];
  /** The columns that words say they saw on the axes of a chart: those that it shows, its own where a link brings another one, or one that is not there. */
  const axesStated = async (viewId: string): Promise<object> => {
    const { own, shown } = await axesOf(session, viewId);
    return pick([shown, shown, own, { ...shown, [pick(['x', 'y'])]: pick(['size', 'slot', 'kind', 'k1']) }]);
  };
  /** A column of the table that words are about, more often one that a step made than one of its own. */
  const columnOf = async (viewId: string): Promise<string> => {
    const live = session as unknown as LiveSession;
    const columns = await effectiveColumnsOf(live, tableFor(live, viewId));
    const names = 'rejected' in columns ? [] : columns.map(({ name }) => name);
    const made = names.filter((name) => (MADE as readonly string[]).includes(name));
    return pick(made.length > 0 && chance(0.7) ? made : names) ?? 'size';
  };
  /** What words name in their text: a step, also with the number of rows there, a bookmark, or a saved selection. */
  const refs = (): readonly object[] => {
    const commit = pick(chance(0.8) ? session.commits('path') : session.log.records)?.id;
    const [bookmark, saved] = [pick(session.bookmarks())?.id, pick(session.saved())?.id];
    const claim = { measure: 'rows', value: int(7), table: pick(session.tablesAt()) };
    return [
      ...(commit !== undefined && chance(0.5) ? [{ commit, ...(chance(0.6) ? { claim } : {}) }] : []),
      ...(bookmark !== undefined && chance(0.4) ? [{ bookmark }] : []),
      ...(saved !== undefined && chance(0.2) ? [{ saved }] : []),
    ].map((ref) => ({ span: [0, 5], ...ref }));
  };
  const haveRun = (): readonly string[] => Object.keys(def.analyses!).filter((id) => session.log.records.some(({ viewId }) => viewId === `analysis:${id}`));
  const [KIM, ASSISTANT] = [{ kind: 'human', by: 'Kim' }, { kind: 'agent', model: 'm' }] as const;
  const words = async (viewId: string, author: typeof KIM | typeof ASSISTANT = pick([KIM, ASSISTANT])): Promise<object> => {
    pickedThen.push(Object.fromEntries([...(session as unknown as LiveSession).activeFilters].map(([chart, clause]) => [chart, { ...clause }])));
    const basis = {
      ...(viewId !== 'dashboard' && !isNoteSubject(viewId) && chance(0.7) ? { encodings: await axesStated(viewId) } : {}),
      ...(chance(0.5) ? { filters: chance(0.5) ? pickedThen.at(-1) : pick(pickedThen) } : {}),
      // the door asks for one that the definition has, and not whether it ever ran
      ...(chance(0.4) ? { analysisId: pick(chance(0.6) && haveRun().length > 0 ? haveRun() : Object.keys(def.analyses!)) } : {}),
      ...(chance(0.5) ? { columns: [await columnOf(viewId)] } : {}),
    };
    return { text: `words ${session.log.records.length}`, author, refs: refs(), ...(author.kind === 'agent' || chance(0.6) ? { basis } : {}) }; // an assistant has to state one
  };
  const describe = async (): Promise<void> => {
    const viewId = pick(['sheet', 'sheet', 'map', 'map', 'dots', 'dashboard', 'note:n1', 'note:n1', 'net', 'net~edges', 'list~nodes', 'list~cut']);
    const at = { verb: 'describe', viewId, slot: pick(isNoteSubject(viewId) ? (['title', 'caption'] as const) : (['title', 'caption', 'howToRead'] as const)), cause } as const;
    const draft = session.log.records.filter(({ field }) => field.endsWith(':proposal')).at(-1);
    if (draft !== undefined && chance(0.4)) {
      const its = { ...at, viewId: draft.viewId.slice('prose:'.length), slot: draft.field.slice(0, -':proposal'.length) as 'title' };
      await session.dispatch(chance(0.6) ? { ...its, accept: draft.id } : { ...its, decline: { proposal: draft.id, reason: 'not yet' } });
    } else await session.dispatch(chance(0.2) ? { ...at, record: null } : { ...at, record: (await words(viewId)) as never, ...(chance(0.3) ? { proposal: true, cause: agent } : {}) });
  };
  /** A person edits the words of an assistant, or an edit of them, as the library's own editor does it. Some bring their edit to another path at once. */
  const edit = async (): Promise<void> => {
    const theirs = () => [...(session as unknown as LiveSession).activeProse].flatMap(([viewId, slots]) => [...slots].filter(([, { author }]) => author.kind === 'agent' || author.kind === 'humanEdited').map(([slot, there]) => ({ viewId, slot, there })));
    if (theirs().length === 0) await session.dispatch({ verb: 'describe', viewId: 'map', slot: 'title', record: (await words('map', ASSISTANT)) as never, cause });
    if (theirs().length === 0) return;
    const { viewId, slot, there: { author: { model }, basis } } = pick(theirs());
    const record = { text: `edit ${session.log.records.length}`, author: { kind: 'humanEdited', by: 'Kim', ...(model === undefined ? {} : { model }) }, basis };
    const { commit } = (await session.dispatch({ verb: 'describe', viewId, slot, record: record as never, cause })) as { readonly commit?: CommitRecord };
    if (commit === undefined || chance(0.6)) return;
    await session.seek(earlier()!, 'user');
    await session.bringOver(commit.id, { as: 'user' });
  };
  const probe = async (): Promise<void> => {
    const [viewId, table] = pick(PLACES);
    const fields = PICKED[table][chance(0.65) ? 0 : 1];
    const field = pick(fields);
    const cell = await cellOf(table, field);
    if (cell === undefined || cell === null) return;
    // a part of a whole number makes nearly every range its own, and a range may be open at one end, or leave its end out
    const range = (value: number): IntervalBounds<number> => {
      const [low, high] = [value - int(3) - int(1000) / 1000, value + int(3) + int(1000) / 1000];
      return pick<IntervalBounds<number>>([[low, 1000], [-1000, high], [low, null], [null, high], [{ exclusive: low }, null], [-1000, { exclusive: high }]]);
    };
    if (viewId === 'map' && chance(0.3)) {
      const other = pick(fields);
      const its = await cellOf(table, other);
      if (its !== undefined && its !== null && other !== field) await session.dispatch({ verb: 'select', viewId, fields: [field, other], values: [typeof cell === 'number' ? range(cell) : cell as string, typeof its === 'number' ? range(its) : its as string], cause });
    } else if (viewId === 'map' && chance(0.4)) await session.dispatch({ verb: 'select', viewId, field, values: [cell, `none ${int(1000)}`], ...(chance(0.3) ? { exclude: true } : {}), cause });
    else if (typeof cell === 'number' && chance(0.75)) await session.dispatch({ verb: 'filter', viewId, field, range: range(cell), cause });
    else await session.dispatch({ verb: 'select', viewId, field, value: cell, cause });
  };
  const clearOne = async (): Promise<void> => {
    const live = [...(session as unknown as LiveSession).activeFilters];
    if (live.length === 0) return;
    const [viewId, clause] = pick(live);
    await session.dispatch(
      clause.kind === 'neighbourhood' ? { verb: 'select', viewId, field: clause.fields[0], seed: null, cause }
      : clause.kind === 'cell' ? { verb: 'select', viewId, fields: clause.fields, values: null, cause }
      : clause.kind === 'interval' ? { verb: 'filter', viewId, field: clause.field, range: null, cause }
      : { verb: 'select', viewId, field: clause.field, values: null, cause },
    );
  };
  /** The picks in force get a name, and stand again later under that name. */
  const save = async (): Promise<unknown> => {
    const name = pick(session.saved())?.name;
    return name === undefined || chance(0.3) ? session.saveSelection(`these ${session.log.records.length}`, { live: 'all' }) : session.applySaved(name, cause, { mode: pick(['replace', 'layer'] as const) });
  };
  const earlier = (): string | undefined => (session.log.records.length === 0 ? undefined : pick(session.log.records).id);
  const adopt = async (): Promise<void> => {
    const [there, on] = [earlier(), earlier()];
    if (there === undefined || on === undefined) return;
    const name = `p${session.log.records.length}`;
    session.newPathAt(there, name);
    session.newPathAt(on, `${name}here`);
    await session.adoptPath(name, { as: 'user' });
  };

  const acts: readonly (readonly [weight: number, act: () => unknown])[] = [
    [38, async () => { const [table, record] = recordOf(random); await analyze(`${record.builtin}_${table}`, { def: record, table, ...handedRows(random, table) }); }],
    [8, async () => { const [table, record] = recordOverMade(random); await analyze(`${record.builtin}_${table}`, { def: record, table }); }],
    [13, () => analyze(pick(['column', 'column', 'states', 'tested', 'fill', 'fill', 'plain', 'cutting']), { table: 'nodes', ...handedRows(random, 'nodes') })],
    [20, probe],
    [6, () => asked(() => session.dispatch({ verb: 'select', viewId: pick(['net~edges', 'list~edges']), field: 'source', seed: pick(['p', 'q', 'r', 's']), cause }))],
    [4, clearOne],
    [1, () => session.dispatch({ verb: 'select', viewId: 'selections:clear', clear: 'all', cause })],
    [4, () => { const viewId = pick(['sheet', 'map', 'dots'] as const); return session.dispatch({ verb: 'reencode', viewId, channel: pick<string>(AXES[viewId]), field: pick(['size', 'slot', 'kind', 'shelf', ...MADE]), cause }); }],
    [2, () => session.dispatch({ verb: 'reencode', viewId: 'sheet', bindings: { x: pick(['kind', 'k1']), y: pick(['size', 'k2']) }, cause })],
    [4, () => {
      const [source, target, columns] = pick([['sheet', 'map', ['size', 'k1']], ['sheet', 'map', ['size', 'k1']], ['list~cut', 'sheet', ['total', 'k1']], ['net~made', 'net~nodes', ['total', 'k2']]] as const);
      return session.dispatch({ verb: 'link', source, kind: 'interval', target, response: pick(['filter', 'highlight', null]), ...(chance(0.5) ? { mapping: [{ from: pick<string>(columns), to: pick(['slot', 'k2']) }] } : {}), cause });
    }],
    [3, () => session.dispatch({ verb: 'link', ...followLink(random, pick(FOLLOWERS)), response: pick(['follow', 'follow', 'none', null]), cause })],
    [3, () => session.bookmark(`mark ${session.log.records.length}`)],
    [2, save],
    [10, describe],
    [3, edit],
    [2, () => session.dispatch({ verb: 'annotate', target: chance(0.6) ? earlier() ?? 'sheet' : 'sheet', note: 'a note', cause })],
    [1, () => session.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'columns', value: pick(['1', '2']), cause })],
    [2, () => session.proposeChart({ id: `chart${session.log.records.length}`, claim: 'they go together', spec: { mark: { type: 'circle' }, params: [{ name: 'b', select: { type: 'interval', encodings: ['x'] } }], encoding: { x: { field: pick(['size', 'shelf', 'k1']), type: 'quantitative' }, y: { field: pick(['slot', 'k2']), type: 'quantitative' } } } })],
    [4, () => { const id = earlier(); return id === undefined ? undefined : session.seek(id, 'user'); }],
    [5, () => { const id = pick(session.commits('path'))?.id; return id === undefined ? undefined : session.undo(id, { as: 'user' }); }],
    [4, () => { const id = earlier(); return id === undefined ? undefined : session.bringOver(id, { as: 'user' }); }],
    [3, () => { const id = pick(session.log.records.filter(({ viewId }) => viewId.startsWith('prose:')))?.id; return id === undefined ? undefined : session.bringOver(id, { as: 'user' }); }],
    [2, adopt],
  ];
  const lots = acts.flatMap(([weight, act]) => Array.from({ length: weight }, () => act));
  for (let step = 0; step < steps; step += 1) {
    if (step === openedAt) {
      const log = withThem ? withUncounted(session.log.records, random) : { saved: session.log.records, uncounted: [] };
      for (const id of log.uncounted) uncounted.add(id);
      session = await opened(again, log.saved);
      listener = listenTo(session);
    }
    try {
      await pick(lots)();
    } catch {
      // a call that throws leaves no commit either
    }
  }
  return { def, session, heard, handed, uncounted, again };
}

/** Opens new sessions of a dashboard. The page's own engines are new ones each time: an engine holds the columns that a session made. */
function opener(def: DashboardDef, told: Told, options: SessionOptions): () => Session {
  const engines = () => Object.fromEntries((['nodes', 'edges'] as const).map((table) => [table, memoryProvider(ROWS[table].map((row) => ({ ...row })), { tableName: table })]));
  return () => buildDashboard(def, { analyses: allCalculations, ...told === 'rows' ? {} : { providers: engines() } }).createSession(options);
}

async function opened(again: () => Session, log: readonly CommitRecord[]): Promise<Session> {
  const session = again();
  const answer = await session.replay(serializeLog(log));
  if (log.length > 0 && !answer.ok) throw new Error(`the saved session does not open: ${JSON.stringify(answer)}`);
  return session;
}

/**
 * The same session as a version before 11.8.0 would have saved it, opened here: no commit says which columns the page's own code
 * made, and none says that the page handed rows in.
 */
export async function asOlder(one: RandomSession): Promise<RandomSession> {
  const log = one.session.log.records.map((commit) => {
    if (!commit.viewId.startsWith('analysis:')) return commit;
    const { lands: _, rows: __, ...value } = commit.value as Readonly<Record<string, unknown>>;
    return { ...commit, value };
  });
  return { ...one, session: await opened(one.again, log) };
}

// ── a definition that has changed since ───────────────────────────────────────

/** The definition with something less: one of its charts, a column of a table, or the table that code fills. What names it goes with it, as the definition's own door asks. */
export function lessOf(def: DashboardDef, missing: { readonly chart: string } | { readonly column: 'shelf' } | { readonly table: 'made' }): DashboardDef {
  if ('chart' in missing) {
    const isAbout = ({ viewId }: { readonly viewId: string }): boolean => viewId === missing.chart;
    return {
      ...def,
      actors: Object.fromEntries(Object.entries(def.actors).filter(([viewId]) => viewId !== missing.chart)),
      encodings: def.encodings!.filter((its) => !isAbout(its)),
      capabilities: def.capabilities!.filter((its) => !isAbout(its)),
      links: def.links!.filter(({ source, target }) => source !== missing.chart && target !== missing.chart),
      prose: def.prose!.filter((its) => !isAbout(its)),
    };
  }
  if ('column' in missing) {
    const kept = <T>(named: Readonly<Record<string, T>>): Record<string, T> => Object.fromEntries(Object.entries(named).filter(([name, column]) => name !== missing.column && column !== missing.column));
    const { rows, columns, ...nodes } = def.data['nodes']!;
    return {
      ...def,
      data: { ...def.data, nodes: { ...nodes, rows: (rows as readonly Row[]).map(kept), ...(columns === undefined ? {} : { columns: kept(columns) }) } },
      encodings: def.encodings!.map((its) => ({ ...its, initial: kept(its.initial ?? {}) })),
    };
  }
  const { made: _, ...data } = def.data;
  const { fill: __, ...analyses } = def.analyses!;
  return {
    ...def, data, analyses,
    relations: def.relations!.filter(({ to }) => to.table !== missing.table),
    encodings: def.encodings!.map((its) => (its.layers === undefined ? its : { ...its, layers: its.layers.filter(({ table }) => table !== missing.table) })),
  };
}

/**
 * The same log, opened with another definition. A pick on a chart that it lacks is counted by no session, so the calculations are
 * made anew without it, and what the engines heard before is of no use here. Nothing where the log has a calculation over a table
 * that the definition lacks: that log does not open.
 */
export async function openedWith(one: RandomSession, told: Told, def: DashboardDef): Promise<RandomSession | undefined> {
  const log = one.session.log.records;
  const isLost = (table: string): boolean => table in one.def.data && !(table in def.data);
  if (log.some(({ viewId, value }) => viewId.startsWith('analysis:') && isLost((value as { readonly table: string }).table))) return undefined;
  const again = opener(def, told, {});
  const session = await opened(again, log);
  const picksElsewhere = log.filter(({ viewId }) => !viewId.includes(':') && !isHere({ session }, viewId));
  return { ...one, def, session, heard: new Map(), uncounted: new Set([...one.uncounted, ...picksElsewhere.map(({ id }) => id)]), again };
}
