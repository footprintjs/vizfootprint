import type { Point } from '../../interaction/search/bounds.js';
import type { EdgeEntry, Network, NodeEntry } from '../network.js';

export type { Point };

/** Experimental. What a picture needs of a network. `networkOf` answers it, and so does a list made by hand. */
export type NetworkShape = Pick<Network, 'directed' | 'nodes' | 'edges'>;

/** Experimental. Where a node's middle is and how large it is, in pixels, with y growing downward: a circle, or a box. */
export type PlacedShape = Point & ({ readonly r: number } | { readonly width: number; readonly height: number });

/** Experimental. A node or an edge of the picture, as a position in the network's `nodes` or `edges`. */
export type NetworkMark =
  | { readonly node: number }
  | {
      readonly edge: number;
      /** The end a key press stepped onto the edge from. Default: the end its line starts at. */
      readonly from?: 'source' | 'target';
    };

/** Experimental. A node that is drawn. */
export type PictureNode = PlacedShape & NodeEntry & {
  /** Its position in the network's `nodes`. */
  readonly node: number;
  /** Every edge of the network that touches it, drawn or not. An edge to itself is one. */
  readonly edgeCount: number;
  /** Edges that come in. Absent when the network has no direction. */
  readonly edgesIn?: number;
  /** Edges that go out. Absent when the network has no direction. */
  readonly edgesOut?: number;
};

/** Experimental. An edge that is drawn. */
export interface PictureEdge extends EdgeEntry {
  /** Its position in the network's `edges`. */
  readonly edge: number;
  /** The line as straight pieces, from the source's border to the target's. Without a direction it runs from the node that comes first in `nodes`, whichever end is the `source`. */
  readonly points: readonly Point[];
  /** The same line as SVG path data. */
  readonly path: string;
  readonly middle: Point;
  /** Three corners, the tip first. Absent when the network has no direction. */
  readonly arrow?: readonly Point[];
}

/** Experimental. What is not shown, and what covers something. */
export interface PictureCounts {
  /** Nodes with no place, so not drawn. */
  readonly nodesWithoutPlace: number;
  /** Nodes that lie over another node, or under one. */
  readonly nodesOverlapping: number;
  /** Edges not drawn because a node of theirs has no place. */
  readonly edgesWithoutPlace: number;
  /** Edges not drawn because their two nodes leave no room between them. */
  readonly edgesWithoutRoom: number;
  /** Drawn edges that still run behind a node. Only looked at when lines go around. */
  readonly edgesBehindNodes: number | 'not checked';
}

/** Experimental. A network with its places, ready to draw, to press and to step through. */
export interface NetworkPicture {
  /** The network it was made of, as it was handed over. A picture made by hand may go without. */
  readonly network?: NetworkShape;
  /** The nodes that have a place, in the network's order. Draw them in this order, over the edges. */
  readonly nodes: readonly PictureNode[];
  /** The edges that can be seen, in the network's order. Draw them in this order. */
  readonly edges: readonly PictureEdge[];
  readonly counts: PictureCounts;
  /** The mark under a point. `reach` is how far from a line still counts, in pixels. */
  readonly markAt: (at: Point, reach: number) => NetworkMark | undefined;
  /** Where a key (`KeyboardEvent.key`) goes from a mark. Undefined when it leads nowhere. */
  readonly next: (from: NetworkMark | undefined, key: string) => NetworkMark | undefined;
}
