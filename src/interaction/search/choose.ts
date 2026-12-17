import type { Bounds, Point, Query } from './bounds.js';
import { density } from './density.js';

export type Strategy = 'auto' | 'scan' | 'grid' | 'kd-tree';
export type Selected = Exclude<Strategy, 'auto'>;

export function searchPolicy(points: readonly Point[], strategy: Strategy, domain: () => Bounds) {
  let sketch: ReturnType<typeof density> | undefined;
  let index: Selected | undefined;
  let fresh = true;
  return function choose({ area, focus, limit }: Query, wanted: number): Selected {
    if (strategy !== 'auto') return strategy;
    if (points.length < 512) return 'scan';
    // A single nearest tap after a redraw should not pay for an index.
    if (fresh) {
      fresh = false;
      if (focus) return 'scan';
    }
    sketch ??= density(points, domain());
    if (wanted >= points.length / 8 && sketch.crowded(area)) return 'scan';
    // For an unbounded search, start near the pointer. Keep only one
    // spatial index per picture, even as the pointer crosses cluster edges.
    if (index) return index;
    const dense = focus && limit === Infinity ? sketch.dense(focus) : sketch.concentrated;
    index = dense ? 'kd-tree' : 'grid';
    return index;
  };
}
