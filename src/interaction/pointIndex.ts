import type { PackedTree } from './search/packed.js';
import { checkCount, checkDistance, checkStrategy } from './options.js';
import { coordinate, copy } from './coordinates.js';
import { pointSearch, radiusBounds, type Point, type Strategy } from './search/index.js';
import { inRing } from './ring.js';

export interface SearchBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface NearestOptions {
  /** Return every tie at the last distance, even when this gives more than k results. */
  readonly k?: number;
  /** Inclusive distance in the same coordinate system as the points. Default is unbounded. */
  readonly maxDistance?: number;
  /** Original array position to exclude, for example the mark from which to find neighbors. */
  readonly exclude?: number;
}

export interface PointIndexOptions {
  /** Auto scans below 512 points and builds tree branches on demand otherwise. Pin any strategy to override. */
  readonly strategy?: Strategy;
}

/** Adapter contract. Positions refer to the supplied snapshot, including coincident marks. */
export interface PointQueries {
  /** Euclidean distance first, then source order. */
  nearest(at: Point, options?: NearestOptions): readonly number[];
  /** Boxes, circles and lassos include their boundaries and return source order. */
  box(bounds: SearchBox): readonly number[];
  radius(center: Point, distance: number): readonly number[];
  lasso(vertices: readonly Point[]): readonly number[];
}

/** A renderer supplies projected coordinates only. No row or session access is required. */
export type PointIndexFactory = (points: readonly Point[], options: PointIndexOptions) => PointQueries;

export interface PointIndex extends PointQueries {
  readonly size: number;
  /** Strategy for this snapshot. A broad automatic region may bypass its tree. */
  readonly lastStrategy: Exclude<Strategy, 'auto'>;
}

/** Snapshot visible centers once. Rebuild if the visible rows, projection or scale changes. */
export function createPointIndex(points: readonly Point[], options: PointIndexOptions = {}): PointIndex {
  const strategy = options.strategy ?? 'auto';
  checkStrategy(strategy);
  return indexOnSnapshot(Array.from(points, copy), strategy);
}

/** Internal bridge for prepared indexes and dense plots. The caller owns this validated snapshot. */
export function indexOnSnapshot(marks: readonly Point[], strategy: Strategy, packed?: PackedTree): PointIndex {
  const search = pointSearch(marks, strategy, packed);
  return {
    size: marks.length,
    get lastStrategy() { return search.lastStrategy; },
    nearest(at, { k = 1, maxDistance = Infinity, exclude } = {}) {
      checkCount(k);
      if (exclude !== undefined && (!Number.isInteger(exclude) || exclude < 0 || exclude >= marks.length)) {
        throw new RangeError('Excluded index is outside this snapshot');
      }
      checkDistance(maxDistance);
      return search.nearest(coordinate(at.x), coordinate(at.y), k, maxDistance, exclude ?? -1);
    },
    box({ left, right, top, bottom }) {
      const x0 = coordinate(left), x1 = coordinate(right), y0 = coordinate(top), y1 = coordinate(bottom);
      return search.box(Math.min(x0,x1), Math.min(y0,y1), Math.max(x0,x1), Math.max(y0,y1));
    },
    radius(at, distance) {
      checkDistance(distance);
      const { x, y } = copy(at);
      const { x0, y0, x1, y1 } = radiusBounds(x, y, distance);
      return search.box(x0, y0, x1, y1).filter(i => {
        const p = marks[i]!;
        return Math.hypot(p.x-x, p.y-y) <= distance;
      });
    },
    lasso(vertices) {
      if (vertices.length < 3 || vertices.length > 512) throw new RangeError('Expected 3 to 512 lasso vertices');
      const ring = Array.from(vertices, copy);
      const xs = ring.map(p => p.x), ys = ring.map(p => p.y);
      return search.box(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys))
        .filter(i => inRing(marks[i]!, ring));
    },
  };
}
