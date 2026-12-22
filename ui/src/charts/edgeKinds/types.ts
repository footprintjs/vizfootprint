import type { ReactNode } from 'react';
import type { ChartEmission } from 'vizfootprint/selection';
import type { BoundDescription } from '../../binding/types.js';
import type { RenderSelection } from '../../contract/types.js';
import type { NetworkEdge } from '../VizNetwork/types.js';

/** Experimental. How a line is stroked. */
export type EdgeLine = 'solid' | 'dashed' | 'dotted' | 'dash-dot';

/** Experimental. What a host says of one kind. All of it is optional. */
export interface EdgeKindLook {
  /** What a person calls it. The value itself when absent or blank. */
  readonly label?: string;
  /** The next line that no kind before it took, when absent. */
  readonly line?: EdgeLine;
  /** A thinner line. */
  readonly light?: boolean;
}

/** Experimental. One kind of edge, and how the chart draws it. */
export interface NetworkEdgeKind {
  /** The value as text. Absent for edges whose cell is blank. */
  readonly name?: string;
  readonly label: string;
  /** `double`, two thin lines side by side, is no kind of the table's: it is for one line that stands for edges of several kinds. */
  readonly line: EdgeLine | 'double';
  readonly light: boolean;
  /** `line` as an SVG `stroke-dasharray`, empty for one without a dash. */
  readonly dash: string;
}

/** Experimental. What {@link edgeKinds} is told. */
export interface EdgeKindsOptions {
  /** The column of the edge table that says what kind an edge is. Read from `NetworkEdge.row`. */
  readonly field: string;
  /** What a person calls that column. */
  readonly label?: string;
  /** By the value as text. A kind that is not named here gets the next free line. */
  readonly looks?: Readonly<Record<string, EdgeKindLook>>;
  /** Every kind the whole table holds, in the order to show them. Without it the rows are asked, sorted, and a kind that `looks` does not name can change its line when rows go away. */
  readonly names?: readonly string[];
  /** The voice of the edges layer. With it, a press on an entry of the legend selects that kind. */
  readonly emit?: (emission: ChartEmission) => void;
}

/** Experimental. The kinds of edges of one network, made by {@link edgeKinds}. The chart asks it, and does not load the kinds or the legend otherwise. */
export interface NetworkEdgeKinds extends Pick<EdgeKindsOptions, 'field' | 'emit'> {
  /** Say `several` when one line may stand for several edges, so the legend shows the line for several kinds too. */
  readonly read: (edges: readonly NetworkEdge[], textScale: number, several?: boolean) => EdgeKindsRead;
}

/** Experimental. The kinds of the rows that one line stands for. */
export interface KindsUnderLine {
  /** The kind of every row under it, or the one whose `line` is `double` when they are of several. Absent when no row is under it. */
  readonly kind?: NetworkEdgeKind;
  /** The part of its name that says the kind, or how many rows of each kind it stands for. Empty when no row is under it. */
  readonly words: string;
}

/** Experimental. The same, for the edges of one draw. An edge is named by its place in the list this was read from: its `row`. */
export interface EdgeKindsRead {
  readonly kindOf: (row: number) => NetworkEdgeKind;
  /** What the edge's row holds in `field`. */
  readonly cellOf: (row: number) => unknown;
  /** The part of an edge's name that says its kind. */
  readonly wordsOf: (row: number) => string;
  /** The kind and the words of one line that stands for several edges. */
  readonly under: (rows: readonly number[]) => KindsUnderLine;
  /** Adds to the assistant's description the kinds, and how many of the drawn edges each has, in the same order. */
  readonly describe: (network: BoundDescription, drawn: readonly { readonly row: number }[]) => BoundDescription;
  /** How much of `height` is left for the drawing. The legend takes the rest. `apart` as in `withLegend`. */
  readonly roomIn: (width: number, height: number, apart: boolean) => number;
  /** The drawing with the legend under it. When the drawing scrolls they stay `apart`: the legend is `under` it, in an SVG of its own. */
  readonly withLegend: (drawing: ReactNode, at: { readonly viewBox: string; readonly width: number; readonly selection: RenderSelection | undefined; readonly apart: boolean }) => {
    readonly viewBox: string; readonly drawn: ReactNode; readonly under: ReactNode;
  };
}
