/** The small shop of `../../adapter/shop.fixture.ts` as the network chart of a real session, wired the way a host wires it. For the tests of going inside a box, also in a browser. */
import { grid } from 'vizfootprint/analysis';
import type { Row } from 'vizfootprint/data';
import { layerAddress, type DashboardDef } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ThemeVars } from 'vizfootprint/theme';
import type { NetworkInsideRequest } from '../../adapter/networkInside.js';
import { openShop, shopDef, VIEWS } from '../../adapter/shop.fixture.js';
import type { NetworkRendererOptions } from '../../contract/render/networkData.js';
import { networkRenderer } from '../../contract/renderers.js';
import { selectionForView } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type RendererCallbacks, type RenderLayer } from '../../contract/types.js';
import { boxNode } from '../networkBox/boxNode.js';
import { autoLayout, networkMaps } from '../VizNetwork.js';

export interface ShopChartOptions {
  readonly def?: DashboardDef;
  /** Open on this session, in place of a new one. */
  readonly on?: Pick<ReturnType<typeof openShop>, 'session' | 'view'>;
  /** What the relations do not say. */
  readonly request?: Pick<NetworkInsideRequest, 'columns' | 'directed'>;
  readonly renderer?: NetworkRendererOptions;
  readonly nodeChannels?: Readonly<Record<string, string>>;
  /** What the edge layer binds beside its two ends: a `kind`, a `label`. */
  readonly edgeChannels?: Readonly<Record<string, string>>;
  readonly theme?: ThemeVars;
  readonly size?: { readonly width: number; readonly height: number };
  /** How the host takes a step, and what it hands back. By default it emits, and returns the answer of the view. */
  readonly answer?: (emit: () => Promise<unknown>) => unknown;
  /** The rows the host passes on, in place of all of them. */
  readonly rows?: (table: string, rows: readonly Row[]) => readonly Row[];
  /** What each change of the page runs in: `act` in a test, nothing in a browser. */
  readonly within?: (change: () => Promise<void>) => Promise<void>;
}

/** `el` shows the map of the session. Every change of the view and of the maps draws it again, as on a page. */
export async function mountShop(el: HTMLElement, { def = shopDef(), on, request, renderer = {}, nodeChannels = {}, edgeChannels = {}, theme = {}, size = { width: 600, height: 400 }, answer = (emit) => emit(), rows = (_, all) => all, within = (change) => change() }: ShopChartOptions = {}) {
  const { session, view } = on ?? openShop(def);
  const sent: { readonly address: string; readonly emission: ChartEmission }[] = [];
  let maps!: ReturnType<typeof networkMaps>;
  let mounted!: ReturnType<ReturnType<typeof networkRenderer>['mount']>;
  const paint = () => {
    const { selections, links, cleared, views } = view.getState();
    const at = (address: string) => selectionForView(selections, address, 'intersect', links, cleared);
    const layers = views.find(({ viewId }) => viewId === 'map')!.layers!.map(({ layerId, table, ends }): RenderLayer => ({
      layerId, table, rows: rows(table!, (def.data[table!] as { readonly rows: readonly Row[] }).rows) as RenderLayer['rows'], selection: at(layerAddress('map', layerId)), ...(ends && { ends }),
      encodings: layerId === 'places' ? { key: 'place', ...nodeChannels } : { source: 'from', target: 'to', ...edgeChannels },
    }));
    mounted.update({ rows: [], encodings: {}, selection: at('map'), hover: null, theme, size, layers, maps: maps.getState() });
  };
  const voice = (address: string): RendererCallbacks => ({
    emit(emission) { sent.push({ address, emission }); return answer(() => view.emit(address, emission)) as void; },
    hover() {}, navigate() {}, reencodeRequest() {},
  });
  await within(async () => {
    await view.refresh();
    maps = networkMaps(session, view, { views: VIEWS, ...request });
    mounted = networkRenderer({ node: boxNode(), layout: autoLayout(grid), edgeKeyField: 'ask', ...renderer }).mount(el, {
      protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'map', callbacks: voice('map'), layers: { places: voice(VIEWS.nodes), asks: voice(VIEWS.edges) },
    });
    maps.subscribe(paint);
    paint();
  });
  return { session, view, maps, sent, paint, unmount: () => { maps.dispose(); mounted.unmount(); } };
}
