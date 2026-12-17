import type { ColumnView } from '../../adapter/types.js';
import type { Compatibility } from '../../primitives/compat.js';
import type { BoxPlotDatum } from './types.js';
import { edgePos } from '../histogramBins.js';

/**
 * The x-channel compat: a box-plot category wants a string OR numeric column
 * (the VizHeatmap `y`-channel precedent, one chart over) — boolean/date have
 * no honest category vocabulary here (a date belongs on the value axis).
 */
export function categoryCompat(channel: string, column: ColumnView): Compatibility {
  if (column.type === 'string' || column.type === 'number') return { ok: true };
  return { ok: false, reason: `${channel} needs a category (string) or numeric column — "${column.field}" is ${column.type}` };
}

/**
 * A category tick label fitted to its OWN band width — truncated (with an
 * ellipsis) when the full name would not fit, and left BLANK (never a
 * colliding fragment) when the band is too tight for even one character plus
 * the ellipsis. WIDTH-AWARE, the VizHeatmap row-label discipline (`fitLabel`
 * + its adaptive gutter) applied per-band instead of to one shared gutter: a
 * box-plot label can't be THINNED the way VizHistogram skips crowded edge
 * ticks (every visible box IS its own category, so there is no redundant
 * neighbour tick to drop instead) — but an HONESTLY EMPTY label plays the
 * same role histogram's dropped tick does: nothing shown beats two labels
 * bleeding into each other. The full name is never lost regardless of how
 * tight the truncation gets: it rides the hit column's own `aria-label`/
 * `title` (below), the same "truncate on screen, keep the whole name in the
 * accessible name" split VizHeatmap uses.
 */
export function fitCategoryLabel(label: string, band: number): string {
  // .vzf-tick rides a 10px monospace font; ~6px/character is a safe (slightly
  // generous) estimate, with a small margin so a label never crowds its
  // neighbour's own band
  const CHAR_W = 6;
  const MARGIN = 4;
  const maxWhole = Math.floor((band - MARGIN) / CHAR_W);
  if (label.length <= maxWhole) return label; // fits as-is — no ellipsis needed
  const maxTruncated = maxWhole - 1; // one glyph of the budget is the ellipsis itself
  if (maxTruncated < 1) return ''; // too tight for even one character — honest silence, never a collision
  return `${label.slice(0, maxTruncated)}…`;
}

/** One outlier, paired with its placed position (kept together so a skipped-unplaceable outlier never shifts another's index). */
interface OutlierGeom {
  readonly value: number | string;
  readonly p: number;
}

export interface BoxGeom extends BoxPlotDatum {
  readonly q1p: number;
  readonly medianP: number;
  readonly q3p: number;
  readonly loP: number;
  readonly hiP: number;
  readonly outlierGeoms: readonly OutlierGeom[];
}

/** Positionable boxes — a category whose core statistics cannot be placed is skipped entirely, never guessed. */
export function toGeoms(data: readonly BoxPlotDatum[]): BoxGeom[] {
  const geoms: BoxGeom[] = [];
  for (const d of data) {
    const q1p = edgePos(d.q1);
    const medianP = edgePos(d.median);
    const q3p = edgePos(d.q3);
    const loP = edgePos(d.whiskerLo);
    const hiP = edgePos(d.whiskerHi);
    if (q1p === null || medianP === null || q3p === null || loP === null || hiP === null) continue;
    const outlierGeoms: OutlierGeom[] = [];
    for (const value of d.outliers) {
      const p = edgePos(value);
      if (p !== null) outlierGeoms.push({ value, p }); // an unplaceable outlier is skipped individually, never guessed
    }
    geoms.push({ ...d, q1p, medianP, q3p, loP, hiP, outlierGeoms });
  }
  return geoms;
}
