/**
 * THE BINS A HISTOGRAM IS HANDED, and where each one stands: the host's datum,
 * an edge's position and label, and the bins a scale can place. Read by
 * `VizHistogram`, which draws them and never bins or counts. What a press on a
 * bucket lands ({@link pressedRange}, {@link isRangeInForce}) is read by
 * `VizHeatmap` too, for the binned side of a cell.
 */
import { binRange, matchesClause, sameRange, type IntervalClause } from 'vizfootprint/data';
import { epochOf, dayOf, placeable, type ScaleKind } from '../primitives/scales.js';
import type { HoverRows } from './hover/index.js';

/**
 * THE RANGE A PRESS ON BUCKETS `first`..`last` LANDS — the library's bin rule as a range (`binRange`, the one owner
 * beside the count): every bucket but the last leaves its upper edge out, so a press selects exactly the rows the
 * bars it covers count. `buckets` is every bucket the chart draws, in edge order.
 */
export function pressedRange(buckets: readonly { readonly x0: number | string; readonly x1: number | string }[], first: number, last: number = first): readonly [unknown, unknown] {
  return binRange(buckets, first, last);
}

/**
 * The buckets in EDGE ORDER (low edge, then high edge), a sorted copy: which bucket is last is read off its
 * edges, never off the place the host gave it in its array. A stable sort, so buckets already in order keep it.
 */
export function inEdgeOrder<T extends { readonly p0: number; readonly p1: number }>(buckets: readonly T[]): T[] {
  return [...buckets].sort((a, b) => a.p0 - b.p0 || a.p1 - b.p1);
}

/** Whether this actual observation belongs to this drawn bin. Use the same edges as a press. */
export function binHoldsFinding(edges: readonly { x0: number | string; x1: number | string }[], i: number, value: unknown): boolean {
  return matchesClause({ v: value }, { kind: 'interval', field: 'v', value: binRange(edges, i) as IntervalClause['value'] });
}

/** Is the range in force the range a press lands? Structural, end by end (`sameRange`; anything that is not a pair is not): a press on its own range clears it. */
export const isRangeInForce = (own: unknown, pressed: readonly [unknown, unknown]): boolean => sameRange(own, pressed);

/** One HOST-computed bucket: edges (numeric, or ISO-date strings) + its count. */
export interface HistogramBinDatum extends HoverRows {
  /** Inclusive lower edge. */
  readonly x0: number | string;
  /** Upper edge (the host's counting is right-open except the last bucket). */
  readonly x1: number | string;
  readonly count: number;
  /**
   * THE HIGHLIGHTED PART of this bin: the host's count, on these same edges, of
   * the rows a highlight keeps. Leave it out (or `null`) on every bin for an
   * ordinary chart. Once any bin carries one, a count that is not a number from
   * 0 to `count` (and a bin without one) is drawn as not known (`./share/README.md`).
   */
  readonly highlightCount?: number | null;
  /** THE GROUP CELL of this bin, read only when the chart is given a `groupField` (`../groups`): one row per bin and group, on shared edges. */
  readonly group?: unknown;
}

/** A bucket edge's position on the linear axis — numbers as-is, ISO dates by epoch. */
export function edgePos(edge: number | string): number | null {
  return typeof edge === 'number' ? (Number.isFinite(edge) ? edge : null) : epochOf(edge);
}

/** A bucket edge's short label — numbers to ≤2 decimals, dates to their day. */
export function edgeLabel(edge: number | string): string {
  return typeof edge === 'number' ? String(Math.round(edge * 100) / 100) : dayOf(edge);
}

export interface BinGeom extends HistogramBinDatum {
  readonly p0: number;
  readonly p1: number;
}

/**
 * Positionable bins in edge order — a bin whose edge cannot be placed is
 * skipped, never guessed — and how many the TRANSFORM could not place.
 *
 * TWO KINDS OF SKIP, deliberately not summed. An unparseable edge is an ABSENCE
 * the adapter already owns, and it is skipped as it always was. A bin a
 * logarithm cannot place (an edge ≤ 0) is a cell the data speaks plainly about,
 * so it is skipped WHOLE — an edge is half a bin, and half a bin is a guess —
 * and COUNTED, the same law the library's fold keeps with
 * `ResolvedDomain.excluded`. The count is only ever non-zero once a transform
 * is declared, so a chart with none is byte-identical to the one before the key.
 */
export function toGeoms(data: readonly HistogramBinDatum[], kind?: ScaleKind): { geoms: BinGeom[]; excluded: number } {
  const geoms: BinGeom[] = [];
  let excluded = 0;
  for (const b of data) {
    const p0 = edgePos(b.x0);
    const p1 = edgePos(b.x1);
    if (p0 === null || p1 === null) continue;
    if (kind !== undefined && (!placeable(kind, p0) || !placeable(kind, p1))) {
      excluded += 1;
      continue;
    }
    geoms.push({ ...b, p0, p1 });
  }
  return { geoms, excluded };
}
