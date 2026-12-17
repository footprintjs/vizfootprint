import type { Point } from '../../interaction/search/bounds.js';
import type { PointIndexOptions, SearchBox, PointIndexFactory } from '../../interaction/pointIndex.js';

/** One drawn mark, projected into the renderer’s coordinate system. */
export interface NearbyMark extends Point {
  readonly rowIds?: readonly (string | undefined)[];
  readonly id: string;
}

export interface NearbyPick {
  /** Nearest first. Includes every tie at the final distance. */
  readonly markIds: readonly string[];
  /** Distinct source rows in first-seen order. Undefined if any source identity is unavailable. */
  readonly rowIds: readonly string[] | undefined;
}

export type PickMode = 'nearest' | 'radius' | 'lasso' | 'box';
export type PickRegion =
  | { mode: 'lasso'; vertices: readonly Point[] }
  | { mode: 'radius'; center: Point; radius: number }
  | { mode: 'box'; box: SearchBox };

/** Chart input for observation, row-key selection or a custom spatial index. */
export interface MarkPickerOptions extends PointIndexOptions {
  /** Pass createPointIndex from vizfootprint/interaction or implement the four queries. */
  readonly createIndex: PointIndexFactory;
  /** Requested marks, including the pressed mark. Defaults to 1. */
  readonly k?: number;
  /** Inclusive radius in projected plot units. Defaults to 12. */
  readonly maxDistance?: number;
  /** Nearest keeps the ordinary drag brush. Region modes own a primary drag inside the plot. */
  readonly mode?: PickMode;
  /** Emit a single match on this stable row key. Without it the callback only inspects hits. */
  readonly field?: string;
  /** Field whose cells supplied rowIds. Direct charts default to 'id'. Sessions bind the declared key, or null if absent. */
  readonly idField?: string | null;
  /** Resolve a chart's text row keys to the actual selection cells. Return undefined to decline. */
  readonly cells?: (ids: readonly string[]) => readonly (string | number)[] | undefined;
  /** Optional observer. Supplying field also routes the choice through onEmit. */
  readonly onPick?: (pick: NearbyPick) => void;
}
