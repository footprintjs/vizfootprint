/**
 * ONE WORLD: a real session, the person's screen store over it and the agent's port over it.
 *
 * Every cell of the loop table is measured in a world built here, through the doors a host
 * uses, with their defaults: `buildDashboard(...).createSession()`,
 * `createSessionView(sessionSource(session))` (the person: the store acts as `user` unless told
 * otherwise) and `vizAsTools(session)` (the agent: the port acts as the session's default
 * actor, `agent`). The host turns on three reading ports an agent does not get by default, and
 * grants each everything it can take: the acts page (`openOrderedHistory` + `openHistoryReader`,
 * every row allowed, handed to the port as `acts`), the recent-acts preview (`openRecentActs`,
 * the whole journal, values included) and the selection history (`selectionHistory`, every view
 * and field). Only the column "reaches the agent" reads them, and a `yes` there that only one of
 * them gives says so; `README.md` ("What the harness turns on") lists each and why. NOT opened
 * here: the enrolled receivers for the journal's other formats (match, link, undo, value
 * omission), which need a host that keeps an inbox and custody of its own.
 */
import { receiveMessageOnPort } from 'node:worker_threads';
import { buildDashboard, vizAsTools, type VizToolsPort } from 'vizfootprint';
import { buildDashboardAsync, type SourceAdapter } from 'vizfootprint/def';
import { openRecentActs } from 'vizfootprint/agent';
import {
  openHistoryReader,
  openOrderedHistory,
  type InteractionSession,
  type OrderedHistory,
  type ReaderState,
  type ReaderStore,
} from 'vizfootprint/session';
import { createSessionView, sessionSource, type SessionView } from '../../ui/src/adapter/index.js';
import { allCalculations } from 'vizfootprint/calculations';

/** The views of the fixture, with the mark each is drawn as. */
export const CHARTS = { sizes: 'scatter', regions: 'bar', products: 'table', grid: 'heatmap' } as const;
export type ChartId = keyof typeof CHARTS;
export const TABLE = 'sales';

const ROWS = [
  { id: 'a', region: 'North', product: 'Tea', units: 12, price: 4 },
  { id: 'b', region: 'North', product: 'Coffee', units: 30, price: 6 },
  { id: 'c', region: 'South', product: 'Tea', units: 7, price: 4 },
  { id: 'd', region: 'South', product: 'Coffee', units: 22, price: 6 },
  { id: 'e', region: 'South', product: 'Coffee', units: 25, price: 6 },
  { id: 'f', region: 'East', product: 'Tea', units: 15, price: 5 },
];

/**
 * Four charts over one table. One link is declared, so one drag on `sizes` answers in two ways:
 * `products` highlights (the declared link) and `regions` and `grid` filter (the default rule).
 */
export const DEFINITION = {
  meta: { title: 'the loop table' },
  data: { [TABLE]: { rows: ROWS, key: 'id' } },
  defaultTable: TABLE,
  actors: {
    sizes: { actor: 'user', label: 'Order sizes' },
    regions: { actor: 'user', label: 'Orders by region' },
    products: { actor: 'user', label: 'Orders' },
    grid: { actor: 'user', label: 'Price by region' },
  },
  encodings: [
    { viewId: 'sizes', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'price' } },
    { viewId: 'regions', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
    { viewId: 'grid', chartKind: 'heatmap', channels: ['x', 'y'], initial: { x: 'price', y: 'region' } },
  ],
  links: [{ source: 'sizes', kind: 'interval', target: 'products', response: 'highlight' }],
  analyses: { revenue: { builtin: 'formula', expression: 'units * price', name: 'revenue', table: TABLE } },
};

export type ToolResult = Record<string, unknown>;

export interface World {
  /** The charts this world's screen draws, with the mark each is drawn as. */
  readonly charts: Readonly<Record<string, (typeof CHARTS)[ChartId]>>;
  /** Explicit host option for the scatter's y-interval row. */
  readonly scatterBrushAxis?: 'y';
  readonly session: InteractionSession;
  /** The person's screen store. Every act through it is made as `user`, the store's default. */
  readonly store: SessionView;
  /** The agent's port. Every act through it is made as `agent`, the session's default actor. */
  readonly agent: VizToolsPort;
  readonly journal: OrderedHistory;
  /** Ask the acts page the way an agent's host does: qualify, issue, read through the tool, accept. */
  readActs(): Promise<ActsPage>;
  /** Ask `viz.recent_acts` the way its host does: a real port, the whole journal granted, values included. */
  recentActs(): ActsPage;
  /** Ask `viz.selection_changes` (every view and field granted): with no marker for where it stands, with one for what came after. */
  selectionChanges(after?: string): Readonly<Record<string, unknown>>;
  /** In the world whose table has a source (`openReplacingWorld`): replace its rows with others under a new version, as a host's refresh does, and re-read the screen. */
  readonly replaceData?: () => Promise<void>;
}

export interface ActsPage {
  readonly status: string;
  readonly reason?: string;
  readonly acts: readonly Readonly<Record<string, unknown>>[];
}

export async function openWorld(definition: unknown = DEFINITION, charts: World['charts'] = CHARTS): Promise<World> {
  return worldOver(buildDashboard(JSON.parse(JSON.stringify(definition)) as never, { analyses: allCalculations }).createSession(), charts);
}

/**
 * The fixture with its table read from a source that versions what it hands over (`v1`, the six
 * rows), and a `replaceData` that hands over other rows under `v2` and refreshes the table, as a
 * host's refresh does. A position made before that is a position whose data was replaced since.
 */
export async function openReplacingWorld(): Promise<World> {
  let current = { rows: ROWS as readonly Record<string, unknown>[], version: 'v1' };
  const source: SourceAdapter = {
    via: 'http',
    open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }), close: async () => {} }),
  };
  const definition = { ...DEFINITION, data: { [TABLE]: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales' }, key: 'id' } } };
  const dashboard = await buildDashboardAsync(JSON.parse(JSON.stringify(definition)) as never, { analyses: allCalculations, sources: [source] });
  const world = await worldOver(dashboard.createSession(), CHARTS);
  const replaceData = async (): Promise<void> => {
    current = { rows: [...ROWS.slice(0, 2), { id: 'g', region: 'South', product: 'Tea', units: 9, price: 4 }], version: 'v2' };
    await dashboard.refresh([TABLE]);
    await world.store.refresh();
  };
  return { ...world, replaceData };
}

async function worldOver(session: InteractionSession, charts: World['charts']): Promise<World> {
  const journal = openOrderedHistory(session, { stream: 'loop-table', generation: 'one', dataRevision: '1' });
  const grant = { session, reader: 'the-agent', revision: '1', allows: () => true };
  let saved: ReaderState | undefined;
  const readerStore: ReaderStore = {
    transaction: (_key, apply) =>
      apply({ read: () => saved, write: (next) => { saved = next; }, accepted: () => undefined, rememberAcceptance: () => {} }),
  };
  const reader = openHistoryReader(journal, readerStore, () => grant);
  const selections = { session, revision: '1', reader: 'agent' as const, allows: () => true };
  // `clear_all`: the agent's one call for the person's one clear of every selection
  const agent = vizAsTools(session, { acts: reader, selectionHistory: () => selections, gestures: ['clear_all'] });
  const store = createSessionView(sessionSource(session));
  await store.refresh();

  async function readActs(): Promise<ActsPage> {
    const acts: Readonly<Record<string, unknown>>[] = [];
    for (;;) {
      const ready = reader.qualify();
      if (ready !== 'ready') return { status: acts.length > 0 ? 'ready' : String(ready), acts };
      const delivery = reader.issue();
      if (delivery === undefined) return { status: 'ready', acts };
      const page = (await agent.call('viz.whats_here', { of: ['acts'] }, { toolCallId: 'loop-table', historyDeliveryId: delivery })) as unknown as ActsPage & { boundary?: string };
      if (page.status !== 'ready') return { status: page.status, ...(page.reason !== undefined ? { reason: page.reason } : {}), acts };
      acts.push(...page.acts);
      reader.accept(delivery);
      if (page.acts.length === 0) return { status: 'ready', acts };
    }
  }

  const recent = openRecentActs(journal);
  function recentActs(): ActsPage {
    const channel = new MessageChannel();
    try {
      const route = recent.connect('the-agent', channel.port1);
      const through = journal.length;
      const rows = Array.from({ length: through }, (_, i) => ({ witness: journal.witness(i + 1), row: true, metadata: true, value: true, nullState: true, omission: true }));
      recent.authorize(route, { from: 0, through, fromWitness: journal.witness(0), throughWitness: journal.witness(through), count: true, rows } as never);
      const ticket = recent.prepare(route);
      if (ticket === undefined || !recent.send(ticket)) return { status: 'not sent', acts: [] };
      const body = receiveMessageOnPort(channel.port2 as never)?.message as unknown;
      return typeof body === 'string' ? (JSON.parse(body) as ActsPage) : { status: 'no answer', acts: [] };
    } finally {
      channel.port1.close();
      channel.port2.close();
    }
  }

  const selectionChanges = (after?: string): Readonly<Record<string, unknown>> =>
    JSON.parse(agent.selectionHistory.read(after === undefined ? {} : { after })) as Readonly<Record<string, unknown>>;

  return { charts, session, store, agent, journal, readActs, recentActs, selectionChanges };
}

/** The cause a person's own dispatch carries. */
export const personCause = (intent: string) => ({ requestedBy: 'user' as const, computedBy: 'user' as const, intent });
