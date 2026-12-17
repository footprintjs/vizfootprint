import type { Bounds, Point, Query } from './bounds.js';
import { clustered } from './density.js';

export type Strategy = 'auto' | 'scan' | 'grid' | 'kd-tree';
export type Selected = Exclude<Strategy, 'auto'>;

function fraction(lo: number, hi: number, from: number, to: number) {
  if (hi < from || lo > to) return 0;
  if (from === to) return 1;
  return (Math.min(to, hi) - Math.max(from, lo)) / (to - from);
}

/** A tiny rectangle can hold most of a dense cluster. Sample only to choose
 * the traversal. The final predicate still sees every candidate. */
function manyHits(points: readonly Point[], area: Bounds): boolean {
  const step = points.length / 128;
  let hits = 0;
  for (let i = 0; i < 128; i++) {
    const { x, y } = points[Math.floor((i + 0.5) * step)]!;
    if (x >= area.x0 && x <= area.x1 && y >= area.y0 && y <= area.y1 && ++hits >= 16) return true;
  }
  return false;
}

// The policy only chooses a traversal. Keep its density decision per snapshot.
export function searchPolicy(points: readonly Point[], strategy: Strategy, domain: () => Bounds) {
  let skewed: boolean | undefined;
  let fresh = true;
  return function choose({ area, focus }: Query, wanted: number): Selected {
    if (strategy !== 'auto') return strategy;
    if (points.length < 512) return 'scan';
    // A single tap after a redraw need not pay for an index. A region
    // can already have built one, so defer only on a fresh snapshot.
    if (fresh) {
      fresh = false;
      if (focus) return 'scan';
    }
    const { x0, x1, y0, y1 } = domain();
    const coverage = fraction(area.x0, area.x1, x0, x1) * fraction(area.y0, area.y1, y0, y1);
    // A nearest search can stop after its first occupied rings even with no
    // radius limit. Only broad requests for many results warrant a full scan.
    if (coverage >= 1 / 8 && wanted >= points.length / 8) return 'scan';
    skewed ??= clustered(points, domain());
    if (!skewed) return 'grid';
    return wanted === points.length && manyHits(points, area) ? 'scan' : 'kd-tree';
  };
}
