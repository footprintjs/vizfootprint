/**
 * THE HAND AND THE TOOL CALL: what the rows share. A gesture on a mounted chart, the agent's two
 * most used calls, the places a gesture starts from, and the worlds a row may open instead of
 * the fixture's.
 */
import type { ChartEmission } from 'vizfootprint/selection';
import { EDGES, NETWORK_CAPABILITIES, NETWORK_RELATIONS, NODES, edgesLayer, nodesLayer } from '../../ui/src/adapter/network.fixture.js';
import type { LiveScreen, MountedChart } from './screen.js';
import { DEFINITION, openWorld, personCause, type ToolResult, type World } from './world.js';

// ── the hand on a chart ─────────────────────────────────────────────────────────

export interface Gesture {
  /** What the chart emitted during the gesture. */
  readonly emissions: readonly ChartEmission[];
  readonly hovers: number;
  /** True when the chart's own picture changed before the host pushed it anything. */
  readonly moved: boolean;
}

/** Make a gesture on a chart of the open screen, wait for what it asked of the store, and say what it said. */
export async function onChart(screen: LiveScreen, viewId: string, gesture: (el: HTMLElement, chart: MountedChart) => void): Promise<Gesture> {
  const chart = screen.chart(viewId);
  const before = chart.el.innerHTML;
  const emitted = screen.heard.emissions.length;
  const hovered = screen.heard.hovers;
  gesture(chart.el, chart);
  await screen.idle();
  return { emissions: screen.heard.emissions.slice(emitted), hovers: screen.heard.hovers - hovered, moved: chart.el.innerHTML !== before };
}

export const need = <T>(found: T | null | undefined, what: string): T => {
  if (found === null || found === undefined) throw new Error(`the screen holds no ${what}`);
  return found;
};
export const bar = (el: HTMLElement, name: string): Element => need(el.querySelector(`rect.vzf-barrect[aria-label^="select ${name} "]`), `bar ${name}`);
export const said = (heard: Gesture): string => (heard.emissions.length === 0 ? 'it emits nothing' : `it emits ${heard.emissions.map((e) => `${e.encoding.kind} ${JSON.stringify(e.rawValue)}`).join(', ')}`);

// ── the agent's calls ───────────────────────────────────────────────────────────

export const dispatch = (world: World, args: Record<string, unknown>): Promise<ToolResult> => world.agent.call('viz.dispatch', args);
export const paths = (world: World, args: Record<string, unknown>): Promise<ToolResult> => world.agent.call('viz.paths', args);

// ── places a gesture starts from (made as the person, in both worlds) ───────────

export const pickSouth = async (world: World): Promise<void> => {
  await world.store.emit('regions' as never, { rawValue: 'South', encoding: { kind: 'point', field: 'region' } }, 'the South');
};
export const twoSteps = async (world: World): Promise<void> => {
  await pickSouth(world);
  await world.store.emit('sizes' as never, { rawValue: [20, 40], encoding: { kind: 'interval', field: 'units' } }, 'big orders');
};
/** Two steps on `main`, then one on a second path named `coffee`, which is where the world stands. */
export const twoPaths = async (world: World): Promise<void> => {
  await twoSteps(world);
  await world.store.newPathAt('s1', 'coffee');
  await world.store.emit('products' as never, { rawValue: 'b', encoding: { kind: 'point', field: 'id' } }, 'one coffee order');
};
export const savedBig = async (world: World): Promise<void> => {
  await twoSteps(world);
  await world.store.saveSelection('big in the South');
};
export const draft = async (world: World): Promise<void> => {
  await world.session.dispatch({ verb: 'describe', viewId: 'sizes', slot: 'caption', record: { text: 'Bigger orders cost more.', author: { kind: 'agent' }, levels: ['trend'], basis: { columns: ['units', 'price'] } }, proposal: true, cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'a draft' } } as never, { as: 'agent' });
  await world.store.refresh();
};
export const proposalOf = (world: World): string => need(world.store.getState().views.find((v) => v.viewId === 'sizes')?.proposals?.[0]?.proposal, 'open proposal');
/** The fixture with its one declared link set to the response a row is about. */
export const linked = (response: string) => (): Promise<World> => openWorld({ ...DEFINITION, links: [{ source: 'sizes', kind: 'interval', target: 'products', response }] });
export const dragSizes = (world: World): Promise<unknown> => world.store.emit('sizes' as never, { rawValue: [20, 40], encoding: { kind: 'interval', field: 'units' } }, 'big orders');
export const agentDrag = (world: World, why: string | undefined): Promise<ToolResult> => dispatch(world, { verb: 'filter', viewId: 'sizes', field: 'units', range: [20, 40], intent: why });

export const words = (kind: 'human' | 'agent', text: string): Record<string, unknown> => ({ text, author: kind === 'human' ? { kind, by: 'the analyst' } : { kind }, levels: ['construction'], basis: { columns: ['units'] } });

const NETWORK = {
  meta: { title: 'a node-link' },
  data: {
    nodes: { rows: NODES, key: 'id', columns: { id: { role: 'identifier' }, size: { role: 'measure' }, group: { role: 'dimension' } } },
    edges: { rows: EDGES, columns: { source: { role: 'dimension' }, target: { role: 'dimension' }, weight: { role: 'measure' } } },
  },
  actors: { net: { actor: 'user', label: 'Disease network' } },
  encodings: [{ viewId: 'net', chartKind: 'network', channels: ['x', 'y'], layers: [nodesLayer, edgesLayer] }],
  defaultTable: 'nodes',
  relations: NETWORK_RELATIONS,
  capabilities: NETWORK_CAPABILITIES,
};
/** The node-link world. Its chart is a stack of two layers, which this screen does not draw: panels only. */
export const openNetwork = (): Promise<World> => openWorld(NETWORK, {});

export const CHART_SPEC = { mark: 'point', encoding: { x: { field: 'units', type: 'quantitative' }, y: { field: 'price', type: 'quantitative' } } };
