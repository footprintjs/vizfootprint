import type { Point, PointIndexOptions, SearchBox, PointIndexFactory, createPointIndex } from 'vizfootprint/interaction';
import type { HoverRows } from '../hover/index.js';

/** One drawn mark, projected into the SVG coordinate system. */
export interface NearbyMark extends Point, HoverRows {
  readonly id: string;
}

export interface NearbyPlot extends SearchBox {
  readonly width: number;
  readonly height: number;
}

export interface NearbyPick {
  /** Nearest first. Includes every tie at the final distance. */
  readonly markIds: readonly string[];
  /** Distinct source rows in first-seen order. Undefined if any source identity is unavailable. */
  readonly rowIds: readonly string[] | undefined;
}

export type NearbyPickById = (markId: string) => boolean;

export type PickMode = 'nearest' | 'radius' | 'lasso' | 'box';
export type PickRegion =
  | { mode: 'lasso'; vertices: readonly Point[] }
  | { mode: 'radius'; center: Point; radius: number }
  | { mode: 'box'; box: SearchBox };

/** Chart input for observation, row-key selection or a custom spatial index. */
export interface NearbyInput extends PointIndexOptions {
  /** Pass createPointIndex from vizfootprint/interaction or implement the four queries. */
  readonly createIndex: PointIndexFactory;
  /** Requested marks, including the pressed mark. Defaults to 1. */
  readonly k?: number;
  /** Inclusive radius in projected SVG units. Defaults to 12. */
  readonly maxDistance?: number;
  /** Nearest keeps the ordinary drag brush. Region modes own a primary drag inside the plot. */
  readonly mode?: PickMode;
  /** Emit a single match on this stable row key. Without it the callback only inspects hits. */
  readonly field?: string;
  /** Resolve a chart's text row keys to the actual selection cells. Return undefined to decline. */
  readonly cells?: (ids: readonly string[]) => readonly (string | number)[] | undefined;
  /** Optional observer. Supplying field also routes the choice through onEmit. */
  readonly onPick?: (pick: NearbyPick) => void;
  /** Issue a shape against this picture only. Stale commands return false. */
  readonly bindRegion?: (command: ((region: PickRegion) => boolean) | null) => void;
  /** Wire a keyboard command to the current picture. Removed commands always return false. */
  readonly bind?: (pick: NearbyPickById | null) => void;
}

/** The original observer contract keeps the full index and a callable onPick. */
export interface NearbyOptions extends NearbyInput {
  readonly createIndex: typeof createPointIndex;
  readonly onPick: (pick: NearbyPick) => void;
}
