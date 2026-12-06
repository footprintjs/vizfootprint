import type { BinGeom } from '../histogramBins.js';

/** The distinct bins of every group, in edge order: the buckets a reader presses, one per pair of edges. */
export function sharedBins(geoms: readonly BinGeom[]): BinGeom[] {
  const byEdges = new Map<string, BinGeom>();
  for (const g of geoms) {
    const key = `${String(g.p0)}|${String(g.p1)}`;
    if (!byEdges.has(key)) byEdges.set(key, g);
  }
  return [...byEdges.values()].sort((a, b) => a.p0 - b.p0 || a.p1 - b.p1);
}

/**
 * ONE GROUP'S BINS AS AN OUTLINE STEP (matplotlib's `histtype='step'`,
 * ggplot2's `geom_step`): up from the baseline at a run's first edge, across
 * each bin at its count, down to the baseline at the run's last edge. A gap
 * between two of its bins (a bin the group has no row for) ends the run and
 * starts another, so a missing bin is drawn missing, never as zero. Bins are
 * placed by their own edges, so a step stands where its counts were made.
 */
export function stepPath(bins: readonly BinGeom[], x: (at: number) => number, y: (count: number) => number, base: number): string {
  const sorted = [...bins].sort((a, b) => a.p0 - b.p0);
  let path = '';
  sorted.forEach((bin, i) => {
    const prev = sorted[i - 1];
    if (prev === undefined || prev.p1 !== bin.p0) {
      if (prev !== undefined) path += `V${String(base)}`;
      path += `M${String(x(bin.p0))},${String(base)}`;
    }
    path += `V${String(y(bin.count))}H${String(x(bin.p1))}`;
  });
  return sorted.length === 0 ? '' : `${path}V${String(base)}`;
}
