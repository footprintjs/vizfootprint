/** An invented bakery as the network chart of a real session, wired the way a host wires it. For the tests of this folder, also in a browser. */
import { buildDashboard, layerAddress, type RelationDecl } from 'vizfootprint/def';
import type { ThemeVars } from 'vizfootprint/theme';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import type { NetworkRendererOptions } from '../../contract/render/networkData.js';
import { networkRenderer } from '../../contract/renderers.js';
import { selectionForView } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type RendererCallbacks, type RenderLayer } from '../../contract/types.js';
import type { ChartEmission } from 'vizfootprint/selection';

const PLACES: Readonly<Record<string, readonly [number, number]>> = {
  flour: [0, 6], water: [3, 7], starter: [0, 3], butter: [8, 6], salt: [6, 7], dough: [3, 3], bread: [2, 0], croissant: [6, 0], toast: [8, 3],
};
const NAMES = Object.keys(PLACES);
const STEPS = [
  ['flour', 'starter'], ['water', 'starter'], ['starter', 'starter'], ['flour', 'dough'], ['water', 'dough'], ['starter', 'dough'], ['dough', 'starter'],
  ['dough', 'bread'], ['dough', 'croissant'], ['butter', 'croissant'], ['butter', 'croissant'], ['bread', 'toast'],
] as const;

/** What the boxes of the bakery say: a kind, how it is doing, and how many are left. */
const SAYS: Readonly<Record<string, object>> = {
  flour: { what: 'rye and wheat from the mill by the river', state: 'in stock', health: 'good', left: 12 }, water: { what: 'from the tap' },
  starter: { what: 'fed every morning', state: 'hungry', health: 'warning', left: 0 }, butter: { what: 'cold', state: 'sold out', health: 'bad', left: 0 },
  salt: { what: 'fine' }, dough: { what: 'rests for a night', state: 'resting', left: 3 }, bread: { what: 'baked at six', state: 'on the shelf', health: 'good', left: 24 },
  croissant: { what: 'three folds of butter', state: 'late', health: 'warning' }, toast: { state: 'on request' },
};

export interface BakeryOptions {
  /** The keys are numbers, in both tables. */
  readonly numbers?: boolean;
  /** The table of steps is a tree: one row for each item that is made, keyed by that item. The keys are of this kind, in both tables. */
  readonly tree?: 'text' | 'number' | 'date';
  /** `end` on the relations. Default: `uses` is the source and `makes` the target. */
  readonly ends?: 'declared' | 'none';
  /** The edge layer binds its two channels the other way round, or binds neither of them. */
  readonly bound?: 'as declared' | 'reversed' | 'not at all';
  /** Two plain tables with no position in them, and the nodes bind what a box shows. The renderer needs a `layout` then. */
  readonly boxes?: boolean;
  readonly renderer?: NetworkRendererOptions;
  readonly theme?: ThemeVars;
  readonly size?: { readonly width: number; readonly height: number };
  /** What each change of the page runs in: `act` in a test, nothing in a browser. */
  readonly within?: (change: () => Promise<void>) => Promise<void>;
}

/** The key of an item, as both tables hold it. */
export const itemKey = (name: string, numbers = false): string | number => (numbers ? NAMES.indexOf(name) + 1 : name);

export async function openBakery(el: HTMLElement, { numbers = false, tree, ends = 'declared', bound = 'as declared', boxes = false, renderer = {}, theme = {}, size = { width: 420, height: 340 }, within = (change) => change() }: BakeryOptions = {}) {
  const keyOf = (name: string) => (tree === 'date' ? new Date(Date.UTC(2026, 2, NAMES.indexOf(name) + 1)) : itemKey(name, numbers || tree === 'number'));
  const items = NAMES.map((name) => ({ item: keyOf(name), name, ...(boxes ? SAYS[name] : { x: PLACES[name]![0], y: PLACES[name]![1] }) }));
  const drawn = tree === undefined ? STEPS : STEPS.filter(([, makes], i) => STEPS.findIndex(([, made]) => made === makes) === i);
  const edgeKey = tree === undefined ? 'step' : 'makes';
  const steps = drawn.map(([uses, makes], i) => ({
    step: numbers ? 100 + i : `s${i}`, uses: keyOf(uses), makes: keyOf(makes),
    ...(!boxes && { uses_x: PLACES[uses]![0], uses_y: PLACES[uses]![1], makes_x: PLACES[makes]![0], makes_y: PLACES[makes]![1] }),
  }));
  const itemChannels: Record<string, string> = boxes ? { key: 'item', label: 'name', subtitle: 'what', status: 'state', tone: 'health', badge: 'left' } : { x: 'x', y: 'y', key: 'item' };
  const [from, to] = bound === 'reversed' ? ['makes', 'uses'] : ['uses', 'makes'];
  const stepChannels = { ...(bound === 'not at all' ? {} : { source: from, target: to }), ...(!boxes && { sourceX: `${from}_x`, sourceY: `${from}_y`, targetX: `${to}_x`, targetY: `${to}_y` }), key: edgeKey };
  const relation = (column: string, end: 'source' | 'target', label: string): RelationDecl => ({ from: { table: 'steps', column }, to: { table: 'items', column: 'item' }, label, ...(ends === 'declared' && { end }) });
  const dashboard = buildDashboard({
    data: { items: { rows: items, key: 'item' }, steps: { rows: steps, key: edgeKey } },
    defaultTable: 'items',
    actors: { recipe: { actor: 'user' }, table: { actor: 'user' } },
    encodings: [{ viewId: 'recipe', chartKind: 'network', channels: ['x', 'y'], layers: [
      { layerId: 'steps', table: 'steps', chartKind: 'network', channels: Object.keys(stepChannels), initial: stepChannels },
      { layerId: 'items', table: 'items', chartKind: 'network', channels: Object.keys(itemChannels), initial: itemChannels },
    ] }, { viewId: 'table', chartKind: 'table', channels: ['x'] }],
    capabilities: [{ viewId: 'recipe', canProbe: true, encodings: ['point', 'match', 'neighbourhood'] }, { viewId: 'table', canProbe: true, encodings: ['point', 'match'] }],
    relations: [relation('uses', 'source', 'ingredient'), relation('makes', 'target', 'result')],
    // a walk is made on the steps, and the items read it
    links: [{ source: layerAddress('recipe', 'steps'), kind: 'neighbourhood', target: layerAddress('recipe', 'items'), response: 'highlight' }],
  } as never);

  /** One more session of the same dashboard, on the same page element or another. */
  async function draw(into: HTMLElement, session = dashboard.createSession({ as: 'user' })) {
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    const sent: { readonly address: string; readonly emission: ChartEmission }[] = [];
    let landed: Promise<unknown> = Promise.resolve();
    const voice = (address: string): RendererCallbacks => ({
      emit(emission) { sent.push({ address, emission }); landed = landed.then(() => view.emit(address, emission)).then(show); },
      hover() {}, navigate() {}, reencodeRequest() {},
    });
    const mounted = networkRenderer(renderer).mount(into, {
      protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'recipe', callbacks: voice('recipe'),
      layers: { items: voice(layerAddress('recipe', 'items')), steps: voice(layerAddress('recipe', 'steps')) },
    });
    const paint = () => {
      const { selections, links, cleared, views } = view.getState();
      const at = (address: string) => selectionForView(selections, address, 'intersect', links, cleared);
      const layers = views.find(({ viewId }) => viewId === 'recipe')!.layers!.map(({ layerId, table, initial, ends: declared }): RenderLayer => ({
        layerId, table, rows: table === 'items' ? items : steps, encodings: initial!, selection: at(layerAddress('recipe', layerId)), ...(declared && { ends: declared }),
      }));
      mounted.update({ rows: items, encodings: {}, selection: at('recipe'), hover: null, theme, size, layers });
    };
    const show = async () => { await view.refresh(); paint(); };
    /** Do it, wait until what it sent has landed, and draw what the session then says. */
    const settle = async (gesture: () => unknown = () => undefined) => {
      await within(async () => { await gesture(); await landed; await show(); });
    };
    await within(async () => paint());
    return { session, view, sent, settle, unmount: () => mounted.unmount() };
  }
  return { dashboard, steps, draw, ...await draw(el) };
}
