/**
 * THE NETWORK AND ITS PICTURE, from the chart's own two lists. Nodes and edges are tied by the text ids the classic
 * drawing ties them by, and each node then gets the key its row holds, which is what is sent and judged. A selection,
 * a hover or the focus never makes the picture again: it is kept until something it is made of changes. That holds for
 * the places a layout finds too, so a layout runs once for one network.
 */
import { useRef, type JSX, type ReactNode } from 'react';
import { networkOf, networkPicture, type Network, type NetworkMark, type NetworkColumns, type NetworkPicture, type PictureEdge, type PictureNode } from 'vizfootprint/interaction';
import type { NetworkSurfaceFrame, NetworkSurfaceOptions } from '../../binding/network/surface.js';
import { cellOf } from '../../contract/rowValues.js';
import { slotValue } from '../../primitives/slotValues.js';
import { placedNode } from '../positions/network.js';
import { radiusOf } from './layout.js';
import type { NetworkReading } from './reading.js';
import type { MapBox } from './mapBox.js';
import type { NetworkEdge, NetworkNode, NetworkNodeChannels, NetworkNodeShape, VizNetworkProps } from './types.js';

export interface DrawnNetwork {
  readonly network: Network;
  readonly picture: NetworkPicture;
  readonly columns: NetworkColumns;
  /** The part of the SVG that holds every mark, `x y width height`: the chart's own box, or a larger one of its proportions. */
  readonly viewBox: string;
  /** The same in numbers, where a layout found the places: it is drawn one to one. */
  readonly map?: MapBox;
}

/** What the drawing of a map of boxes adds to the drawing of a network (`./MapNetwork.tsx`). There the host's lists follow the marks, one for one. */
export interface MapParts {
  readonly title: string;
  readonly desc: string;
  /** Why nothing is drawn now. The element stays, and with it the focus. */
  readonly unavailable: string | undefined;
  readonly frame: Pick<NetworkSurfaceFrame, 'boxes' | 'nameOf' | 'wordsOf' | 'silent'>;
  readonly act: NetworkSurfaceOptions['act'];
  /** What a press on this mark does, when its words do not say it. */
  readonly hint: (mark: NetworkMark) => string | false;
  /** How many of the selected nodes stand in this closed box, or of the selected edges under this line. 0 for any other mark. */
  readonly selectedIn: (frame: NetworkSurfaceFrame) => (mark: PictureNode | PictureEdge) => number;
  /** What the path on top says, so that no note says it again. */
  readonly saidAbove: (frame: NetworkSurfaceFrame) => readonly string[];
  /** The drawing with the path on top. */
  readonly around: (drawing: ReactNode, frame: NetworkSurfaceFrame) => JSX.Element;
}

/** The outline of each node, and what was thrown where a slot had none to give. */
export interface NodeShapes {
  readonly shapes: readonly NetworkNodeShape[];
  readonly thrown: ReadonlyMap<number, unknown>;
}

/** One object, so a mark is not drawn again for it. */
export const NO_CHANNELS: NetworkNodeChannels = {};

const PRESS = 12;
/** A line is pressed from 12 px on either side, 24 px in all (WCAG 2.2, target size). The nearest line still wins. */
export const pressable = (made: NetworkPicture): NetworkPicture => ({ ...made, markAt: (at, reach) => made.markAt(at, Math.max(reach, PRESS)) });

const LARGEST = 10_000; // px: far past any chart, and far inside the limit of a picture

/**
 * Asked only for the nodes that are drawn: with a layout every node that has a key is, as the layout needs the size to find the place.
 * The sizes are copied, each read once: a measured rectangle has getters, and a place of its own.
 */
export function shapesOf({ nodes, node: slot, nodeRadius, keyField, nodeChannels: channels = NO_CHANNELS, layout }: VizNetworkProps, textScale: number): NodeShapes {
  const plain = { r: radiusOf(nodeRadius) };
  const thrown = new Map<number, unknown>();
  const shapes = nodes.map((node, i): NetworkNodeShape => {
    if (slot === undefined || !(layout || placedNode(node)) || named(node.id, node.row, keyField) === undefined) return plain;
    try {
      const given = typeof slot.shape === 'function' ? slot.shape(node, { textScale, channels }) : slot.shape;
      const shape = 'r' in given ? { r: given.r } : { width: given.width, height: given.height };
      const sizes = Object.values(shape);
      if (sizes.every((size) => Number.isFinite(size) && size > 0 && size <= LARGEST)) return shape;
      throw new RangeError(`the shape has the size ${sizes.join(' by ')}, and a size is above 0 and at most ${LARGEST}`);
    } catch (error) {
      thrown.set(i, error);
      return plain;
    }
  });
  return { shapes, thrown };
}

/** The text that ties a node or an end, or nothing where the row's cell is empty and the text only spells that. */
function named(id: string, row: NetworkNode['row'], field: string): string | undefined {
  const cell = row === undefined ? id : cellOf(row, field);
  return cell == null && id === String(cell) ? undefined : id;
}

const columnsOf = ({ keyField, ends, edgePress }: VizNetworkProps): NetworkColumns => ({
  key: keyField, source: ends?.source ?? 'source', target: ends?.target ?? 'target', ...(edgePress && { edgeKey: edgePress.field }),
});

/** Everything the picture is made of, as one flat list of plain values. */
function partsOf(props: VizNetworkProps, { frame }: NetworkReading, shapes: readonly NetworkNodeShape[]) {
  const columns = columnsOf(props);
  const nodes = props.nodes.map((node) => named(node.id, node.row, columns.key));
  const edges = props.edges.map((edge) => ({
    source: named(edge.source, edge.row, columns.source),
    target: named(edge.target, edge.row, columns.target),
    key: columns.edgeKey === undefined || edge.row === undefined ? undefined : cellOf(edge.row, columns.edgeKey),
  }));
  const { width = 420, height = 340, directed = false, layout } = props;
  // the places a layout finds are not known yet, and the size of the chart does not change them
  const places = props.nodes.map((node, i) => (layout ? { x: 0, y: 0, ...shapes[i]! } : placedNode(node) ? { x: frame.x(node.x), y: frame.y(node.y), ...shapes[i]! } : null));
  return {
    columns, nodes, edges, places, width, height, directed, layout,
    flat: [
      ...(layout ? [layout, 0] : [width, height]), directed, columns.key, columns.source, columns.target, columns.edgeKey, props.nodes.length,
      ...props.nodes.flatMap((node, i) => [nodes[i], node.cell, ...sizeOf(places[i]!)]),
      ...edges.flatMap(({ source, target, key }) => [source, target, key]),
    ],
  };
}

const sizeOf = (place: ({ x: number; y: number } & NetworkNodeShape) | null): unknown[] =>
  (place === null ? [null, null, null, null] : 'r' in place ? [place.x, place.y, place.r, null] : [place.x, place.y, place.width, place.height]);

/**
 * The chart's box, or one of the same proportions around it when a loop, a bow or a large node reaches past it. What belongs to
 * a node outside the box is cut off, as in the classic drawing: there `domain` named a window smaller than the data.
 */
function viewBoxOf({ nodes, edges }: NetworkPicture, width: number, height: number): string {
  let [left, top, right, bottom] = [0, 0, width, height];
  if (!(width > 0 && height > 0)) return `0 0 ${width} ${height}`; // not measured yet
  const hold = (x: number, y: number, dx = 2, dy = dx) => {
    [left, top, right, bottom] = [Math.min(left, x - dx), Math.min(top, y - dy), Math.max(right, x + dx), Math.max(bottom, y + dy)];
  };
  const inside = new Set<number>();
  for (const node of nodes) {
    if (node.x < 0 || node.x > width || node.y < 0 || node.y > height) continue;
    inside.add(node.node);
    // the focus ring stands 3 px outside, and is 2 px wide
    if ('r' in node) hold(node.x, node.y, node.r + 5);
    else hold(node.x, node.y, node.width / 2 + 5, node.height / 2 + 5);
  }
  const held = edges.filter(({ source, target }) => inside.has(source) && inside.has(target));
  for (const { points } of held) for (const { x, y } of points) hold(x, y);
  const scale = Math.max((right - left) / width, (bottom - top) / height);
  if (scale === 1) return `0 0 ${width} ${height}`;
  const [w, h] = [width * scale, height * scale];
  return [(left + right - w) / 2, (top + bottom - h) / 2, w, h].map((n) => Math.round(n * 100) / 100).join(' ');
}

function draw({ columns, nodes, edges, places, width, height, directed, layout }: ReturnType<typeof partsOf>, given: readonly NetworkNode[]): DrawnNetwork | { readonly rejected: string } {
  const { key, source, target, edgeKey } = columns;
  const network = networkOf(
    nodes.map((id) => ({ [key]: id })),
    // the ends are written last: a chart may name one of them as the key of the edge
    edges.map((edge) => ({ ...(edgeKey !== undefined && { [edgeKey]: edge.key }), [source]: edge.source, [target]: edge.target })),
    columns, { directed },
  );
  if ('rejected' in network) return network;
  // from here on a node and an edge are known by the key their own row holds, also an edge whose key is one of its ends
  const typed: Network = {
    ...network,
    nodes: network.nodes.map(({ row }) => ({ row, key: slotValue(given[row]!.id, given[row]!.cell) })),
    edges: network.edges.map((edge) => ({ ...edge, key: edges[edge.row]!.key ?? edge.key })),
  };
  const stand = typed.nodes.map(({ row }) => places[row]!);
  // a layout by itself has a `place` too, so it is told by a part only `autoLayout` makes
  if (layout && layout.boxOf === undefined) return { rejected: 'write its layout as autoLayout(layered)' };
  const found = layout ? layout.place(typed, stand) : { places: stand };
  if ('rejected' in found) return found;
  let made: NetworkPicture;
  try {
    made = networkPicture(typed, found.places, { around: found.places.some((place) => place && 'width' in place) });
  } catch (error) {
    return { rejected: (error as Error).message }; // a node far outside the window `domain` names
  }
  const picture = pressable(made);
  return { network: typed, picture, columns, viewBox: viewBoxOf(picture, width, height), ...layout?.boxOf(picture) };
}

const same = (a: unknown, b: unknown): boolean => Object.is(a, b) || (a instanceof Date && b instanceof Date && a.getTime() === b.getTime());

/** The drawn network, or the sentence that says why there is none. The same parts answer the same object. */
export function useDrawnNetwork(props: VizNetworkProps, reading: NetworkReading, shapes: readonly NetworkNodeShape[]): DrawnNetwork | { readonly rejected: string } {
  const kept = useRef<{ readonly flat: readonly unknown[]; readonly answer: DrawnNetwork | { readonly rejected: string } } | null>(null);
  const parts = partsOf(props, reading, shapes);
  const last = kept.current;
  if (last && last.flat.length === parts.flat.length && last.flat.every((part, i) => same(part, parts.flat[i]))) return last.answer;
  const answer = draw(parts, props.nodes);
  kept.current = { flat: parts.flat, answer };
  return answer;
}
