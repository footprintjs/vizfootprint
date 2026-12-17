import { coordinate, copy } from '../coordinates.js';
import type { SearchBox } from '../pointIndex.js';
import { ringPosition } from '../ring.js';
import { extent, radiusBounds, type Bounds, type Point } from '../search/bounds.js';
import { onSegment } from './segment.js';
import { boundsHold } from '../contains.js';
import { tree, union } from './tree.js';

/** One projected piece of ink. Send one segment per drawn edge, never across a gap. */
export type MarkGeometry =
  | ({ readonly kind: 'box' } & SearchBox)
  | { readonly kind: 'segment'; readonly from: Point; readonly to: Point; readonly radius?: number }
  | { readonly kind: 'area'; readonly rings: readonly (readonly Point[])[] };

export interface GeometryIndexOptions {
  /** The plot's visible rectangle, when ink outside it is clipped. */
  readonly clip?: SearchBox;
  /** Bulk-load an R-tree (default) or visit every shape. */
  readonly strategy?: 'tree' | 'scan';
}

export interface GeometryIndex {
  readonly size: number;
  /** All hits including boundaries, as positions in the original input. */
  hit(at: Point): readonly number[];
}

function bounds(box: SearchBox): Bounds {
  const x = coordinate(box.left), y = coordinate(box.top);
  const right = coordinate(box.right), bottom = coordinate(box.bottom);
  return { x0: Math.min(x, right), x1: Math.max(x, right), y0: Math.min(y, bottom), y1: Math.max(y, bottom) };
}

/** Even-odd fill across rings. Hole interiors miss but their outlines still count. */
function inArea(at: Point, rings: readonly Point[][]): boolean {
  let inside = false;
  for (const ring of rings) {
    const position = ringPosition(at, ring);
    if (position === 'edge') return true;
    if (position === 'inside') inside = !inside;
  }
  return inside;
}

function snapshot(shape: MarkGeometry) {
  switch (shape.kind) {
    case 'box': {
      const box = bounds(shape);
      return { bounds: box, includes: (at: Point) => boundsHold(box, at) };
    }
    case 'segment': {
      const a = copy(shape.from), b = copy(shape.to), radius = coordinate(shape.radius ?? 0);
      if (radius < 0) throw new RangeError('Expected a nonnegative stroke radius');
      return {
        bounds: union(radiusBounds(a.x, a.y, radius), radiusBounds(b.x, b.y, radius)),
        includes: (at: Point) => onSegment(at, a, b, radius),
      };
    }
    case 'area': {
      if (!shape.rings.length) throw new RangeError('Expected at least one ring');
      const rings = Array.from(shape.rings, ring => {
        if (ring.length < 3) throw new RangeError('Expected at least three vertices per ring');
        return Array.from(ring, copy);
      });
      return { bounds: rings.map(extent).reduce(union), includes: (at: Point) => inArea(at, rings) };
    }
    default: throw new RangeError('Unknown mark geometry');
  }
}

/** Snapshot visible geometry once. The spatial index only prunes candidates. */
export function createGeometryIndex(shapes: readonly MarkGeometry[], { strategy = 'tree', clip }: GeometryIndexOptions = {}): GeometryIndex {
  if (strategy !== 'tree' && strategy !== 'scan') throw new RangeError('Unknown geometry search strategy');
  const entries = Array.from(shapes, snapshot);
  const visible = clip && bounds(clip);
  const visit = strategy === 'tree' ? tree(entries) : undefined;
  return {
    size: entries.length,
    hit(at) {
      const p = copy(at);
      if (visible && !boundsHold(visible, p)) return [];
      const hits: number[] = [];
      const check = (i: number) => { if (entries[i]!.includes(p)) hits.push(i); };
      if (visit) {
        visit(p, check);
        hits.sort((a, b) => a - b);
      } else for (let i = 0; i < entries.length; i++) check(i);
      return hits;
    },
  };
}
