import type { Point, PointIndexOptions, SearchBox, createPointIndex } from 'vizfootprint/interaction';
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

export interface NearbyOptions extends PointIndexOptions {
  /** Pass createPointIndex from vizfootprint/interaction to opt in. */
  readonly createIndex: typeof createPointIndex;
  /** Requested marks, including the pressed mark. Defaults to 1. */
  readonly k?: number;
  /** Inclusive radius in projected SVG units. Defaults to 12. */
  readonly maxDistance?: number;
  /** A deliberate pick. The host decides whether to commit a selection. */
  readonly onPick: (pick: NearbyPick) => void;
  /** Wire a keyboard command to the current picture. Removed commands always return false. */
  readonly bind?: (pick: NearbyPickById | null) => void;
}
