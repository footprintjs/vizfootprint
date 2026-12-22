import type { MapEdge, Network, NetworkColumns, NetworkMap, NetworkPicture, PictureEdge } from 'vizfootprint/interaction';
import type { RenderSelection } from '../../contract/types.js';
import type { NetworkBoxes } from './boxes.js';

/** A name for a person, from a key. For a box, `path` holds the level values on the way in, and `key` is the last of them. */
export type NameOf = (key: unknown, path?: readonly unknown[]) => string;

/** Experimental. What one completed draw of a network showed. */
export interface NetworkFrame {
  /** What was drawn: a network, or one map of a network with boxes. */
  readonly network: Network | NetworkMap;
  /** `networkBoxes`, when `network` is one map of a network with boxes. It holds the words and the keys for boxes, so a page without them does not load it. */
  readonly boxes?: NetworkBoxes | undefined;
  readonly picture: NetworkPicture;
  /** The columns `networkOf` read. */
  readonly columns: NetworkColumns;
  readonly title?: string | undefined;
  /** The name a person knows a node or a box by. It is spoken and shown, and never reaches the assistant. */
  readonly nameOf?: NameOf | undefined;
  /** Nobody takes a step from this drawing, so no words promise that a box opens. */
  readonly silent?: boolean | undefined;
  /** What a person calls the three columns, for example `caller` and `called`. The column names, when absent. */
  readonly labels?: { readonly node?: string; readonly source?: string; readonly target?: string } | undefined;
  /** What is selected as it reaches the nodes: `selectionForView(selections, 'recipe~items')`. */
  readonly selection?: RenderSelection | undefined;
  /** The same for the edges. */
  readonly edgeSelection?: RenderSelection | undefined;
  /** What the drawing knows of an edge beside its key and its ends: what more is said of it, and one more column it can be selected by. */
  readonly edgeFacts?: {
    readonly wordsOf: (edge: PictureEdge) => readonly string[];
    readonly field?: string | undefined;
    /** Asked by the row of an edge, also for one that a map does not draw. */
    readonly cellOf?: (edge: Pick<PictureEdge, 'row'>) => unknown;
  } | undefined;
}

// The map this draw shows, when its network has boxes. It has the shape of a network, so ask before reading a node as a row.
export const mapIn = ({ network }: Pick<NetworkFrame, 'network'>): NetworkMap | undefined => ('pickOf' in network ? network : undefined);

// Every row there is, also the ones inside a closed box.
export const wholeOf = ({ network }: Pick<NetworkFrame, 'network'>): Network => (network as NetworkMap).whole ?? network;

// What knows boxes, when this draw is a map of them. A map without it would be read as a network of rows, so it is refused.
export function boxesIn({ network, boxes }: Pick<NetworkFrame, 'network' | 'boxes'>): NetworkBoxes | undefined {
  if (!('pickOf' in network)) return undefined;
  if (!boxes) throw new TypeError('pass `boxes: networkBoxes` with a map of boxes');
  return boxes;
}

// The edge rows a line stands for, when it is one of a map that stands for others.
export const linesUnder = (edge: PictureEdge): readonly number[] | undefined => (edge as MapEdge).rows;

// Two key cells that name one thing. Two dates of one moment do.
export const sameKey = (a: unknown, b: unknown): boolean => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b);
type MarkId = { readonly node?: number; readonly edge?: number } | undefined;
// The same node or the same edge of one picture. Two of nothing are the same too.
export const sameMark = (a: MarkId, b: MarkId): boolean => a?.node === b?.node && a?.edge === b?.edge;
// Two ways into the same box.
export const samePath = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((value, at) => sameKey(value, b[at]));
// The names of the three columns, as a person reads them.
export const labelsOf = ({ columns, labels }: Pick<NetworkFrame, 'columns' | 'labels'>) => ({
  node: labels?.node ?? columns.key, source: labels?.source ?? columns.source, target: labels?.target ?? columns.target,
});
