/**
 * THE HOST'S TWO LISTS AS ONE MAP SHOWS THEM. The map says which nodes, boxes and lines there are, and never changes for
 * a filter. The host's rows, found by their keys, say what a node looks like and whether it is kept. A node whose row is
 * not among them is drawn by its key, and dimmed.
 */
import { networkOf, networkPicture, type Network, type NetworkColumns, type NetworkMap, type PlacedShape } from 'vizfootprint/interaction';
import { placesOnMap } from 'vizfootprint/analysis';
import { cellName } from '../../binding/network/words.js';
import { cellOf, keyCell } from '../../contract/rowValues.js';
import type { RenderRow } from '../../contract/types.js';
import { inSet } from '../../primitives/useSelection.js';
import { slotValue } from '../../primitives/slotValues.js';
import { pressable, type DrawnNetwork } from './joined.js';
import { PAD } from './layout.js';
import { halfOf, RING } from './mapBox.js';
import type { EdgeKindsRead, NetworkEdgeKind } from '../edgeKinds/types.js';
import type { NetworkAutoLayout } from './autoLayout.js';
import type { NetworkReading } from './reading.js';
import type { NetworkEdge, NetworkNode, NetworkNodeShape, VizNetworkProps } from './types.js';

const NOWHERE = { x: NaN, y: NaN };
const NO_ENDS = { sx: NaN, sy: NaN, tx: NaN, ty: NaN };

/** A key as an entry of a `Map`: two dates of one moment are one key, and an invalid date is none. */
const entryOf = (key: unknown): unknown => (!(key instanceof Date) ? key : Number.isNaN(key.getTime()) ? null : `date ${key.getTime()}`);
const entryOfEnds = (...ends: readonly [source: unknown, target: unknown]): string => JSON.stringify(ends.map((end) => String(entryOf(end))));

/** The host's marks for one map, found by key. */
export interface MapMarks {
  /** One for each node and box of the map, in its order. Each `id` is there once, though a box and a node may hold one key. */
  readonly nodes: readonly NetworkNode[];
  /** One for each line of the map. A line that stands for others has no row. */
  readonly edges: readonly NetworkEdge[];
  readonly nodeOf: (key: unknown) => NetworkNode | undefined;
  /** By the position of the row in the edge table. */
  readonly edgeOf: (row: number) => NetworkEdge | undefined;
}

export function marksOn(map: NetworkMap, { key, source, target, edgeKey }: NetworkColumns, given: Pick<VizNetworkProps, 'nodes' | 'edges'>): MapMarks {
  /** What a row holds in a column, and for a host that hands over no row, or rows without that column, what its mark says. */
  const held = (row: RenderRow | undefined, column: string, mark: unknown): unknown => { const cell = row && cellOf(row, column); return cell === undefined ? mark : cell; };
  const keyOfId = new Map(given.nodes.map((node) => [node.id, held(node.row, key, slotValue(node.id, node.cell))]));
  const byKey = new Map(given.nodes.map((node) => [entryOf(keyOfId.get(node.id)), node]));
  const nodeOf = (of: unknown) => byKey.get(entryOf(of));

  // An edge is found by its key. A row may say that it has none, or not say (`silent`): it has lost the column, or there is
  // no row. Then the two ends say which edge it is, and those with the same ends are told apart by nothing
  const [keyed, none, silent] = [new Map<unknown, NetworkEdge>(), new Map<string, NetworkEdge[]>(), new Map<string, NetworkEdge[]>()];
  const endOf = (row: RenderRow | undefined, column: string, id: string) => held(row, column, keyOfId.get(id) ?? id);
  for (const edge of given.edges) {
    const { row } = edge, own = row && edgeKey !== undefined ? entryOf(cellOf(row, edgeKey)) : undefined;
    if (own != null) { keyed.set(own, edge); continue; }
    const into = own === null ? none : silent, ends = entryOfEnds(endOf(row, source, edge.source), endOf(row, target, edge.target)), alike = into.get(ends);
    if (alike) alike.push(edge);
    else into.set(ends, [edge]);
  }
  const { nodes: all, edges: rows } = map.whole;
  const byEnds = (from: typeof none, edge: (typeof rows)[number]) => from.get(entryOfEnds(all[edge.source]!.key, all[edge.target]!.key))?.shift();
  const byRow = new Map(rows.map((edge) => [edge.row, edge.key == null ? byEnds(none, edge) : keyed.get(entryOf(edge.key))]));
  const left = rows.filter(({ row }) => !byRow.get(row));
  // beside rows that say it, a silent one is first of all that of an edge without a key: some formats drop an empty cell
  if (keyed.size || none.size) left.sort((a, b) => Number(a.key != null) - Number(b.key != null));
  for (const edge of left) byRow.set(edge.row, byEnds(silent, edge));

  const taken = new Set<string>();
  const ids: string[] = [];
  // a node keeps its own id, so the boxes made from values are named last
  for (const described of [true, false]) {
    map.nodes.forEach((node, at) => {
      if (node.row >= 0 !== described) return;
      let id = (described && nodeOf(node.key)?.id) || String(node.key);
      while (taken.has(id)) id += '·';
      taken.add(id);
      ids[at] = id;
    });
  }
  return {
    nodes: map.nodes.map((node, at) => ({
      ...((node.row >= 0 && nodeOf(node.key)) || { ...NOWHERE, ...keyCell(node.key), ...(node.row < 0 && { label: cellName(node.key) }) }),
      id: ids[at]!, ...(node.box && { box: { inside: node.box.inside } }),
    })),
    edges: map.edges.map((edge) => ({ ...((!edge.rows && byRow.get(edge.row)) || NO_ENDS), source: ids[edge.source]!, target: ids[edge.target]! })),
    nodeOf, edgeOf: (row) => byRow.get(row),
  };
}

/**
 * What stays bright. `reading` answers for the host's rows. A box is bright while one node in it is, and a line while one
 * of the rows it stands for is.
 */
export function readingOn(map: NetworkMap, marks: MapMarks, reading: NetworkReading): NetworkReading {
  const { nodes: all, edges: rows } = map.whole;
  const kept = all.map(({ key }) => { const node = marks.nodeOf(key); return node !== undefined && reading.nodeSurvives(node.id); });
  const byRow = new Map(rows.map((edge) => [edge.row, edge]));
  const lineKept = (row: number): boolean => {
    const [edge, { source, target }] = [marks.edgeOf(row), byRow.get(row)!];
    return edge !== undefined && kept[source]! && kept[target]! && reading.edgeSurvives(edge);
  };
  const nodes = new Set(map.nodes.flatMap((node, at) => (map.within(node).some((each) => kept[each]) ? [marks.nodes[at]!.id] : [])));
  const edges = new Set(map.edges.flatMap(({ row, rows: under = [row] }, at) => (under.some(lineKept) ? [marks.edges[at]!] : [])));
  const { set } = reading;
  return {
    ...reading, nodes: marks.nodes, edges: marks.edges, reached: null,
    // a set names keys, and a box may hold the text of one
    drawnSet: { ...set, values: map.nodes.flatMap(({ row, key }, at) => (row >= 0 && inSet(key, set) ? [marks.nodes[at]!.id] : [])) },
    nodeSurvives: (id) => nodes.has(id), edgeSurvives: (edge) => edges.has(edge),
  };
}

/**
 * The kinds of the lines of one map, each named by the row it begins with. `read` answers for the host's edges, also for
 * a line that stands for several of them. While the host left out one of those nobody knows its kind, so then nothing
 * is said of kinds.
 */
export function kindsOnMap(read: EdgeKindsRead, map: NetworkMap, { edgeOf }: MapMarks, given: readonly NetworkEdge[]): EdgeKindsRead {
  const places = new Map<NetworkEdge | undefined, number>(given.map((edge, at) => [edge, at]));
  const placeOf = (row: number) => places.get(edgeOf(row));
  const lines = new Map(map.edges.map(({ row, rows = [row] }) => {
    const under = rows.map(placeOf).filter((at) => at !== undefined);
    return [row, { under, ...(under.length === rows.length && read.under(under)) }] as const;
  }));
  return {
    ...read,
    cellOf(row) { const at = placeOf(row); return at === undefined ? undefined : read.cellOf(at); },
    kindOf: (row) => lines.get(row)!.kind as NetworkEdgeKind, // the plain line where there is none
    wordsOf: (row) => lines.get(row)!.words ?? '',
    // every row the lines stand for is counted, once
    describe: (network) => read.describe(network, [...lines.values()].flatMap(({ under }) => under.map((row) => ({ row })))),
  };
}

const NOTHING = networkOf([], [], { key: 'key', source: 'source', target: 'target' }, { directed: false }) as Network;

/** Without a map to show, or without places for it, there is an empty picture, so the drawing keeps its place on the page and the focus. */
export function emptyOn(network: Network = NOTHING, columns: NetworkColumns, layout: NetworkAutoLayout): DrawnNetwork {
  const picture = networkPicture(network, network.nodes.map(() => null));
  return { network, picture, columns, ...layout.boxOf(picture) };
}

/** The picture of one map, or why there is none. */
export function drawnOn(map: NetworkMap, columns: NetworkColumns, shapes: readonly NetworkNodeShape[], layout: NetworkAutoLayout, width: number): DrawnNetwork | { readonly rejected: string } {
  const sizes = shapes.map((shape) => { const [x, y] = halfOf(shape); return { width: 2 * x, height: 2 * y }; });
  // no height is asked for: a small map stands in the middle of the chart, with the marks beside it near
  const found = placesOnMap(map, { size: { width: Math.max(0, width - 2 * PAD.l), height: 0 }, sizes, layout: layout.layout });
  if ('rejected' in found) return found;
  // the room at the sides is for the rows beside. What is left of it goes, so the map is as large as what is on it
  const edge = (side: 'x' | 'y', size: 'width' | 'height') => RING - found.places.reduce((least, place, at) => (place ? Math.min(least, place[side] - sizes[at]![size] / 2) : least), Infinity);
  const [left, top] = [edge('x', 'width'), edge('y', 'height')];
  const picture = pressable(networkPicture(map, found.places.map((place, at): PlacedShape | null => place && { ...shapes[at]!, x: place.x + left, y: place.y + top }), { around: true }));
  return { network: map, picture, columns, ...layout.boxOf(picture) };
}
