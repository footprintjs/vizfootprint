/**
 * RANDOM SESSIONS for the checks of a record (`./sessionRecord.property.test.ts`): two tables that a network ties, a third
 * one that code fills, charts with and without layers, and steps of every kind on several paths. So a step finds picks,
 * columns and tables that steps before it made, and a calculation reads beside them.
 *
 * A step that is refused leaves no commit, and that is a fine answer here.
 */
import { flowChart } from 'footprintjs';
import { defineAnalysis } from '../analysis/index.js';
import type { Cause } from '../cause/index.js';
import { memoryProvider, type DataProvider, type PredicateClause, type Row } from '../data/index.js';
import { buildDashboard, type AnalysisSlot, type BuiltinAnalysisDecl, type DashboardDef, type DataSourceDef } from '../def/index.js';
import { splitLayerAddress } from '../def/layerAddress.js';
import { serializeLog, type CommitRecord } from '../log/index.js';
import type { DeclareAnalysisOptions } from '../session/index.js';
import type { LiveSession } from '../session/runtime/state.js';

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
  nodes: [[...MADE, 'x', 'id_total'], ['size', 'kind', 'slot', 'id']],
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
    actors: Object.fromEntries(['sheet', 'map', 'net', 'list'].map((id) => [id, { actor: 'user', label: id }])),
    encodings: [
      { viewId: 'sheet', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'kind', y: 'size' } },
      { viewId: 'map', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'shelf' } },
      ...['net', 'list'].map((viewId) => ({ viewId, chartKind: 'network', channels: ['x'], layers })),
    ],
    capabilities: [
      ...['net', 'list'].map((viewId) => ({ viewId, canProbe: true, encodings: ['point', 'interval', 'neighbourhood'] as const })),
      ...['map', 'sheet'].map((viewId) => ({ viewId, canProbe: true, encodings: ['point', 'interval', 'match', 'cell'] as const })),
    ],
    links: [{ source: 'sheet', kind: 'interval', target: 'map', response: 'highlight' }],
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
    case 'regression': return [table, { builtin: 'regression', x: a, y: b, minPoints: 2 }];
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
  /** The page's own engines, new ones for every dashboard: an engine holds the columns that a session made. */
  const engines = () => Object.fromEntries((['nodes', 'edges'] as const).map((table) => [table, memoryProvider(ROWS[table].map((row) => ({ ...row })), { tableName: table })]));
  const again = (): Session => buildDashboard(def, told === 'rows' ? {} : { providers: engines() }).createSession();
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
  const [KIM, ASSISTANT] = [{ kind: 'human', by: 'Kim' }, { kind: 'agent', model: 'm' }] as const;
  const words = (viewId: string, author: typeof KIM | typeof ASSISTANT = pick([KIM, ASSISTANT])): object => {
    pickedThen.push(Object.fromEntries([...(session as unknown as LiveSession).activeFilters].map(([chart, clause]) => [chart, { ...clause }])));
    const said = { text: `words ${session.log.records.length}`, author };
    const earlier = pick(session.log.records)?.id;
    const analysisId = pick(session.log.records.filter((commit) => commit.viewId.startsWith('analysis:')))?.viewId.slice(9);
    const basis = {
      ...(viewId !== 'dashboard' && chance(0.6) ? { encodings: { ...session.viewEncodings(viewId), ...(chance(0.5) ? { [pick(['x', 'y'])]: pick(['size', 'slot', 'kind', 'k1']) } : {}) } } : {}),
      ...(chance(0.5) ? { filters: chance(0.5) ? pickedThen.at(-1) : pick(pickedThen) } : {}),
      ...(analysisId !== undefined && chance(0.6) ? { analysisId } : {}),
      ...(chance(0.4) ? { columns: [pick(['size', 'k1'])] } : {}),
    };
    return { ...said, ...(chance(0.5) && earlier !== undefined ? { refs: [{ span: [0, 5], commit: earlier }] } : {}), ...(author.kind === 'agent' || chance(0.5) ? { basis } : {}) }; // an assistant has to state one
  };
  const describe = async (): Promise<void> => {
    const at = { verb: 'describe', viewId: pick(['sheet', 'sheet', 'map', 'dashboard']), slot: pick(['title', 'caption'] as const), cause } as const;
    const draft = session.log.records.filter(({ field }) => field.endsWith(':proposal')).at(-1);
    if (draft !== undefined && chance(0.4)) {
      const its = { ...at, viewId: draft.viewId.slice('prose:'.length), slot: draft.field.slice(0, -':proposal'.length) as 'title' };
      await session.dispatch(chance(0.6) ? { ...its, accept: draft.id } : { ...its, decline: { proposal: draft.id, reason: 'not yet' } });
    } else await session.dispatch(chance(0.2) ? { ...at, record: null } : { ...at, record: words(at.viewId) as never, ...(chance(0.4) ? { proposal: true, cause: agent } : {}) });
  };
  /** A person edits the words of an assistant, or an edit of them, as the library's own editor does it. Some bring their edit to another path at once. */
  const edit = async (): Promise<void> => {
    const theirs = () => [...(session as unknown as LiveSession).activeProse].flatMap(([viewId, slots]) => [...slots].filter(([, { author }]) => author.kind === 'agent' || author.kind === 'humanEdited').map(([slot, there]) => ({ viewId, slot, there })));
    if (theirs().length === 0) await session.dispatch({ verb: 'describe', viewId: 'map', slot: 'title', record: words('map', ASSISTANT) as never, cause });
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
    // a part of a whole number makes nearly every range its own
    const range = (value: number): [number, number] => (chance(0.5) ? [value - int(3) - int(1000) / 1000, 1000] : [-1000, value + int(3) + int(1000) / 1000]);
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
    [3, () => session.dispatch({ verb: 'reencode', viewId: pick(['sheet', 'map']), channel: pick(['x', 'y']), field: pick(['size', 'slot', 'kind', ...MADE]), cause })],
    [2, () => session.dispatch({ verb: 'reencode', viewId: 'sheet', bindings: { x: pick(['kind', 'k1']), y: pick(['size', 'k2']) }, cause })],
    [3, () => session.dispatch({ verb: 'link', source: 'sheet', kind: 'interval', target: 'map', response: pick(['filter', 'highlight', null]), ...(chance(0.5) ? { mapping: [{ from: pick(['size', 'k1']), to: pick(['slot', 'k2']) }] } : {}), cause })],
    [7, describe],
    [3, edit],
    [2, () => session.dispatch({ verb: 'annotate', target: chance(0.6) ? earlier() ?? 'sheet' : 'sheet', note: 'a note', cause })],
    [1, () => session.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'columns', value: pick(['1', '2']), cause })],
    [2, () => session.proposeChart({ id: `chart${session.log.records.length}`, claim: 'they go together', spec: { mark: { type: 'circle' }, params: [{ name: 'b', select: { type: 'interval', encodings: ['x'] } }], encoding: { x: { field: pick(['size', 'k1']), type: 'quantitative' }, y: { field: pick(['slot', 'k2']), type: 'quantitative' } } } })],
    [4, () => { const id = earlier(); return id === undefined ? undefined : session.seek(id, 'user'); }],
    [5, () => { const id = pick(session.commits('path'))?.id; return id === undefined ? undefined : session.undo(id, { as: 'user' }); }],
    [4, () => { const id = earlier(); return id === undefined ? undefined : session.bringOver(id, { as: 'user' }); }],
    [2, adopt],
  ];
  const lots = acts.flatMap(([weight, act]) => Array.from({ length: weight }, () => act));
  for (let step = 0; step < steps; step += 1) {
    if (step === openedAt) {
      const log = withThem ? withUncounted(session.log.records, random) : { saved: session.log.records, uncounted: [] };
      for (const id of log.uncounted) uncounted.add(id);
      session = again();
      const opened = await session.replay(serializeLog(log.saved));
      if (!opened.ok) throw new Error(`the saved session does not open: ${JSON.stringify(opened)}`);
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

/**
 * The same session as a version before 11.8.0 would have saved it, opened here: no commit says which columns the page's own code
 * made, and none says that the page handed rows in.
 */
export async function asOlder(one: RandomSession): Promise<RandomSession> {
  const { session, again } = one;
  const log = session.log.records.map((commit) => {
    if (!commit.viewId.startsWith('analysis:')) return commit;
    const { lands: _, rows: __, ...value } = commit.value as Readonly<Record<string, unknown>>;
    return { ...commit, value };
  });
  const older = again();
  const opened = await older.replay(serializeLog(log));
  if (log.length > 0 && !opened.ok) throw new Error(`the older session does not open: ${JSON.stringify(opened)}`);
  return { ...one, session: older };
}
