import { edgeLabel } from './histogramBins.js';

/** A bucket on an axis of edges: its two edges as written (`x0`, `x1`) and as placed on the axis (`p0`, `p1`). */
export interface EdgeSpan {
  readonly x0: number | string;
  readonly x1: number | string;
  readonly p0: number;
  readonly p1: number;
}

/** An edge tick: where it stands, in the axis's own units, and its label. */
export interface EdgeTick {
  readonly pos: number;
  readonly label: string;
}

/** The room an edge label is given along the axis, in pixels: date labels are wider than numbers. */
export function edgeLabelWidth(spans: readonly EdgeSpan[]): number {
  return typeof spans[0]?.x0 === 'string' ? 68 : 44;
}

/**
 * THE EDGE TICKS of a histogram's or a heatmap's bucket axis, thinned by the pixels actually available
 * (a narrow cockpit cell fits 2-3 labels, a wide one all of them). The LAST edge always shows; a stepped
 * label that would crowd it, or crowd the stepped label before it, is dropped instead. Stepping spaces
 * the stepped labels a label width apart only when the buckets are equally wide on the axis; buckets of
 * unequal width (a logarithmic axis over buckets of equal steps, or buckets given by hand) can put two
 * stepped edges closer, and without the second guard their labels were drawn over each other. `x` places
 * an edge, and `plotWidth` is the pixels the axis spans.
 */
export function edgeTicks(spans: readonly EdgeSpan[], x: (at: number) => number, plotWidth: number): EdgeTick[] {
  const edges: EdgeTick[] = [];
  if (spans.length > 0) {
    const labelW = edgeLabelWidth(spans);
    const fit = Math.max(2, Math.floor(plotWidth / labelW));
    const step = Math.max(1, Math.ceil((spans.length + 1) / fit));
    const last = spans[spans.length - 1]!;
    for (let i = 0; i < spans.length; i += step) {
      if (Math.abs(x(spans[i]!.p0) - x(last.p1)) < labelW) continue; // would collide with the final edge label
      const before = edges[edges.length - 1];
      if (before !== undefined && Math.abs(x(spans[i]!.p0) - x(before.pos)) < labelW) continue; // would collide with the label before it
      edges.push({ pos: spans[i]!.p0, label: edgeLabel(spans[i]!.x0) });
    }
    edges.push({ pos: last.p1, label: edgeLabel(last.x1) });
  }
  return edges;
}

/**
 * Is the axis `edgeTicks` gave readable? Its labels keep apart by construction, so what is left to ask is
 * whether it has two of them (one label gives no scale; `roundTicksThatFit` keeps two for the same reason)
 * when the buckets span any width. Buckets with no width at all stand at one place, where one label is all
 * there is to say. An axis with no buckets has nothing to label.
 */
export function edgeLabelsFit(spans: readonly EdgeSpan[], ticks: readonly EdgeTick[], x: (at: number) => number): boolean {
  return spans.length === 0 || ticks.length >= 2 || x(spans[0]!.p0) === x(spans[spans.length - 1]!.p1);
}
