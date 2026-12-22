import type { RenderEncodings, RenderLayer, RenderRow, TitledColumn } from '../types.js';
import { frameDomains, type ResolvedChannel } from 'vizfootprint/def';
import { boundField } from '../../charts/binding.js';
import { cellOf, keyCell, keyLike, num } from '../rowValues.js';
import type { ChartDomain } from '../../primitives/scales.js';
import type { NetworkEdge, NetworkNode, VizNetworkProps } from '../../charts/VizNetwork.js';
import { cellName } from '../../binding/network/words.js';
import { axisTitleOf } from '../../charts/axisTitle.js';
import { slotValue } from '../../primitives/slotValues.js';
import { captioned, type EdgeLayerOptions } from './networkKinds.js';

// ── network (protocol 1.2 — the first first-party renderer that layers) ────────

/**
 * How many nodes ONE SVG frame draws before this renderer refuses to draw it.
 * A ceiling, not a capability: capabilities are booleans about BEHAVIOUR, and
 * "how many circles one DOM carries" is a size judgement about this medium.
 * The chart underneath knows nothing about it and would happily draw 20,000.
 */
export const NETWORK_NODE_CEILING = 1000;

/**
 * How many LINKS the same frame draws — the other half of the same judgement,
 * and the half that usually bites first: edges grow as n² in a co-occurrence
 * graph, and each one is a `<line>` plus a `<title>` exactly as each node is a
 * `<circle>` plus a `<title>`. Four times the node ceiling: past four links per
 * node at 1000 nodes the picture is ink rather than structure, which is the
 * same size the matrix reading is offered for.
 */
export const NETWORK_EDGE_CEILING = 4000;

export interface NetworkRendererOptions extends EdgeLayerOptions {
  /** The nodes layer's key column, when its layer binds no `key` channel. Default `'id'`. */
  readonly keyField?: string;
  /**
   * Experimental. The edges layer's own key column. Naming it lets a person press an edge, and the press lands under the
   * edges layer. A `key` channel the layer binds does not: it names a column, and asks for nothing.
   */
  readonly edgeKeyField?: string;
  /** Experimental. Draw the nodes yourself (`VizNetworkProps.node`). */
  readonly node?: VizNetworkProps['node'];
  /** Experimental. Draw the edges yourself (`VizNetworkProps.edge`). */
  readonly edge?: VizNetworkProps['edge'];
  /**
   * Experimental. Let the chart find the places: `autoLayout(layered)` (`VizNetworkProps.layout`). The layers then bind
   * no positions, and the edges layer is the one that binds `source` or `target`.
   */
  readonly layout?: VizNetworkProps['layout'];
}

/** The four endpoint-position channels an EDGE layer binds — `bringOver`'s columns, named by the `network` requirement row. */
const ENDPOINT_CHANNELS = ['sourceX', 'sourceY', 'targetX', 'targetY'] as const;

/** The four endpoint fields, NAMED — no positional tuple, so a reorder of `ENDPOINT_CHANNELS` cannot swap a link's geometry. */
interface EndpointFields {
  readonly sx: string;
  readonly sy: string;
  readonly tx: string;
  readonly ty: string;
}

/**
 * The four endpoint fields this layer binds — or null when it binds fewer,
 * which is how the renderer tells the EDGE layer from the nodes one.
 *
 * WHY the channels and not the chart kind: a `RenderLayer` carries no chartKind —
 * a renderer receives a layer's table, rows and ENCODINGS, and the encodings are
 * where the endpoints were named (src/encoding/requirements.ts, the `network`
 * row's optional channels). A layer binding three of the four cannot be drawn as
 * links, so it draws none — no half-links, no guessing.
 */
function endpointFieldsOf(layer: RenderLayer): EndpointFields | null {
  const [sx, sy, tx, ty] = ENDPOINT_CHANNELS.map((channel) => layer.encodings[channel]);
  if (sx === undefined || sy === undefined || tx === undefined || ty === undefined) return null;
  return { sx, sy, tx, ty };
}

/**
 * Does this layer carry ANY endpoint column? A layer that does is an edge table
 * by construction, and is therefore never the NODES layer — which is the law
 * the partition is written in. Choosing the nodes layer by exclusion instead
 * ("whatever is not the one edge layer") makes a layer binding three of four,
 * or a SECOND edge layer of a multiplex graph, draw its own rows as the node
 * circles and drop the real node table in silence.
 */
export function bindsEndpoint(layer: RenderLayer): boolean {
  return ENDPOINT_CHANNELS.some((channel) => layer.encodings[channel] !== undefined);
}

/** The edge layer and the fields it binds, found in ONE pass so the four never have to be recovered with a `!`. */
export function edgeLayerOf(layers: readonly RenderLayer[]): { readonly layer: RenderLayer; readonly endpoints: EndpointFields } | null {
  for (const layer of layers) {
    const endpoints = endpointFieldsOf(layer);
    if (endpoints !== null) return { layer, endpoints };
  }
  return null;
}

/** Does this layer name an end of an edge, by a key or by a position? */
const bindsEnd = (layer: RenderLayer): boolean => bindsEndpoint(layer) || layer.encodings['source'] !== undefined || layer.encodings['target'] !== undefined;

/** Which of the layers holds the nodes and which the edges, where a layout finds the places: a layer that binds neither end can still be the edges, when the relations declare its ends. */
export function layersToPlace(layers: readonly RenderLayer[]): { readonly nodes: RenderLayer | undefined; readonly edges: RenderLayer | undefined } {
  const edges = layers.find(bindsEnd) ?? layers.find((layer) => layer.ends !== undefined);
  return { edges, nodes: layers.find((layer) => layer !== edges && !bindsEnd(layer)) };
}

/** What the nodes layer binds beside its key and its place. */
const NODE_CHANNELS = ['label', 'subtitle', 'status', 'tone', 'badge'] as const;

/** The columns those channels are bound to with what a person calls them, or nothing when none is bound. */
export function nodeChannelsOf(encodings: RenderEncodings, fieldLabels: readonly TitledColumn[] | undefined): VizNetworkProps['nodeChannels'] {
  const bound = NODE_CHANNELS.flatMap((channel) => {
    const field = encodings[channel];
    return field === undefined ? [] : [[channel, { field, label: axisTitleOf(field, undefined, undefined, fieldLabels).text }] as const];
  });
  return bound.length === 0 ? undefined : Object.fromEntries(bound);
}

/** The nodes of one layer's rows, positioned by the columns the layout act wrote. */
export function nodesOf(rows: readonly RenderRow[], encodings: RenderEncodings, keyField: string): NetworkNode[] {
  const xField = boundField(encodings, 'x', 'x');
  const yField = boundField(encodings, 'y', 'y');
  const colorField = encodings['color'];
  const labelField = encodings['label'];
  return rows.map((row) => ({
    id: String(cellOf(row, keyField)),
    ...keyCell(cellOf(row, keyField)),
    x: num(cellOf(row, xField)),
    y: num(cellOf(row, yField)),
    ...(colorField === undefined ? {} : { category: String(cellOf(row, colorField)) }),
    ...(labelField === undefined ? {} : { label: cellName(cellOf(row, labelField)) }),
    row,
  }));
}

/** Which columns hold an edge's ends, whether they point a way, and whether the layer binds its two channels the other way round. */
interface EdgeEnds {
  readonly ends: NonNullable<VizNetworkProps['ends']>;
  readonly directed: boolean;
  readonly reversed: boolean;
}

/**
 * The edges layer's endpoint IDENTITY columns — what each link NAMES, as
 * against the four position columns it is drawn by. One reader, because three
 * ask: the links (whose ends these are), the walk (whose seed is judged against
 * one of them) and the arrows.
 *
 * THE DECLARED DIRECTION WINS over the order the layer binds: `end` in the relations says which column an edge starts
 * from, and a channel only says which column is drawn. So a layer that binds the two the other way round gets the same
 * arrows, and one that binds neither takes the declared columns. A layer that binds ANOTHER column draws edges nobody
 * declared a direction for, so they get none.
 */
export function endsOf({ encodings, ends }: RenderLayer): EdgeEnds {
  const { source, target } = encodings;
  if (ends !== undefined && (source ?? ends.source) !== (target ?? ends.target)
    && [source, target].every((bound) => bound === undefined || bound === ends.source || bound === ends.target)) {
    return { ends, directed: true, reversed: source === ends.target };
  }
  return { ends: { source: boundField(encodings, 'source', 'source'), target: boundField(encodings, 'target', 'target') }, directed: false, reversed: false };
}

/**
 * A node's key as the edges hold it. A walk is judged on the endpoint columns, so where the two tables spell one
 * key differently (`7` and `"7"`) the edges' spelling is the one that finds its ties. When no edge row on this frame
 * names the node, its key takes the kind the other edge keys have (`keyLike`), and stays its own when they do not
 * tell. A `Date` is one key in any spelling the walk reads, so it is sent as it is.
 */
export function endpointKeyOf(layer: RenderLayer, node: NetworkNode): unknown {
  const own = slotValue(node.id, node.cell);
  if (own instanceof Date) return own;
  const { ends } = endsOf(layer);
  const fields = [ends.source, ends.target];
  const keys = layer.rows.flatMap((row) => fields.map((field) => cellOf(row, field)));
  const named = keys.filter((key) => String(key) === node.id);
  if (named.includes(own)) return own;
  return named.find((key) => typeof key === 'string' || keyCell(key).cell !== undefined) ?? keyLike(node.id, keys) ?? own;
}

/**
 * The edges of the endpoint layer's rows — both ends already carried over by
 * `bringOver`, and a row missing either end is an absence rather than a link.
 * Each link keeps its SOURCE row, the way `nodesOf` keeps a node's: it is what
 * the edges layer's own fold judges (protocol 1.8, `VizNetwork.edgeSelection`).
 * Without endpoints no position is read: a layout finds the places.
 */
export function edgesOf(layer: RenderLayer, endpoints?: EndpointFields): NetworkEdge[] {
  const { ends, reversed } = endsOf(layer);
  // the four positions are bound beside the two channels, so they turn round with them
  const at = reversed && endpoints ? { sx: endpoints.tx, sy: endpoints.ty, tx: endpoints.sx, ty: endpoints.sy } : endpoints;
  const edges: NetworkEdge[] = [];
  for (const row of layer.rows) {
    const place = (field: string | undefined) => (field === undefined ? Number.NaN : num(cellOf(row, field)));
    const [sx, sy, tx, ty] = [place(at?.sx), place(at?.sy), place(at?.tx), place(at?.ty)];
    edges.push({ source: String(cellOf(row, ends.source)), target: String(cellOf(row, ends.target)), sx, sy, tx, ty, row });
  }
  return captioned(edges, layer.encodings['label']);
}

/**
 * THE SUBSTRATE A NODE-LINK IS DRAWN ON — the union of every node position and
 * every edge endpoint, folded by the LIBRARY.
 *
 * WHY `frameDomains` and not an extent here: a union over layers is the frame's
 * fold, and it has one owner (`vizfootprint/def`). This renderer used to hold a
 * second copy of it, which is how an axis and its marks come to disagree.
 *
 * The HOST's fold wins when it pushed one (protocol 1.5) — it read the whole
 * table, not just the rows on screen, so a filter elsewhere leaves the layout
 * where it was. It is taken only when it carries BOTH axes as shared
 * quantitative domains: half a fold from the host and half from here would put
 * one px-per-unit substrate on two different reads. And per axis it is the
 * UNION of every channel that axis is bound on — a node's own `x` and both of
 * the edge layer's endpoint channels — because a host folds per CHANNEL and
 * `x` alone is only where the nodes are.
 */
export function substrateOf(nodes: readonly NetworkNode[], edges: readonly NetworkEdge[], layers: readonly RenderLayer[], pushed: Readonly<Record<string, ResolvedChannel>> | undefined): ChartDomain | undefined {
  const fromHost = { x: hostSpan(pushed, SUBSTRATE_CHANNELS.x), y: hostSpan(pushed, SUBSTRATE_CHANNELS.y) };
  if (fromHost.x !== undefined && fromHost.y !== undefined) return { x: fromHost.x, y: fromHost.y };
  const folded = frameDomains([
    { layerId: layers[0]?.layerId ?? 'nodes', chartKind: 'point', channels: { x: { type: 'number', values: nodes.map((n) => n.x) }, y: { type: 'number', values: nodes.map((n) => n.y) } } },
    // both ends of every edge: a link running off the plot is a lie about where its far end is
    { layerId: layers[1]?.layerId ?? 'edges', chartKind: 'line', channels: { x: { type: 'number', values: edges.flatMap((e) => [e.sx, e.tx]) }, y: { type: 'number', values: edges.flatMap((e) => [e.sy, e.ty]) } } },
  ]);
  const x = quantitativeDomain(folded['x']);
  const y = quantitativeDomain(folded['y']);
  return x === undefined || y === undefined ? undefined : { x, y };
}

/** One resolved channel's numbers, when it is a shared quantitative one — otherwise nothing, never a coerced pair. */
function quantitativeDomain(channel: ResolvedChannel | undefined): readonly [number, number] | undefined {
  return channel !== undefined && channel.mode === 'shared' && channel.scale === 'quantitative' ? channel.domain : undefined;
}

/**
 * Which channels each AXIS of the substrate is bound on: the nodes' own
 * position and, off {@link ENDPOINT_CHANNELS} so the names have one owner, both
 * ends of every edge.
 */
const SUBSTRATE_CHANNELS: Readonly<Record<'x' | 'y', readonly string[]>> = {
  x: ['x', ...ENDPOINT_CHANNELS.filter((channel) => channel.endsWith('X'))],
  y: ['y', ...ENDPOINT_CHANNELS.filter((channel) => channel.endsWith('Y'))],
};

/** One axis of the host's fold: the union of the shared quantitative domains it pushed for that axis's channels, or nothing where it pushed none. */
function hostSpan(pushed: Readonly<Record<string, ResolvedChannel>> | undefined, channels: readonly string[]): readonly [number, number] | undefined {
  const domains = channels.map((channel) => quantitativeDomain(pushed?.[channel])).filter((domain): domain is readonly [number, number] => domain !== undefined);
  return domains.length === 0 ? undefined : [Math.min(...domains.map(([lo]) => lo)), Math.max(...domains.map(([, hi]) => hi))];
}
