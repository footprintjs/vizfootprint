import { type LinearScale, linearScale } from './linear.js';
import { type ScaleKind, logScale, logDomain, extentFor } from './log.js';

/** The share of its own span a chart leaves empty at each end of an axis it sizes itself. */
export const EXTENT_ROOM = 0.05;

/**
 * THE DOMAIN A CHART GIVES ITSELF when the host declared none: the data's
 * extent, with room at each end so no mark sits on the plot's edge.
 *
 * THE ROOM IS A SHARE OF THE SPAN, never a number of data units. It used to be
 * a fixed 5 units on a scatter's x axis and 0.5 on y, which suits data in the
 * hundreds and swamps data near zero: points between −0.5 and 0.5 were drawn
 * on an axis from −5.5 to 5.5, a thin blob in the middle of the plot. A share
 * keeps the same picture whatever units the data is in.
 *
 *  - a span: `share` of it at each end (5% by default, the usual figure);
 *  - ONE value (a flat span): the same share of the value's own size at each
 *    side, or ±1 around zero, so a single point still gets an axis to sit on;
 *  - nothing to measure: `[0, 1]`, the placeholder an empty linear axis has
 *    always had;
 *  - a LOGARITHMIC axis: no room at all, as before ({@link padFor} says why),
 *    and the log-aware empty answer of {@link extentFor}.
 */
export function roomyExtent<T>(rows: readonly T[], get: (r: T) => number, kind: ScaleKind | undefined, share: number = EXTENT_ROOM): [number, number] {
  if (kind === 'log') return extentFor(rows, get, 0, kind);
  let lo = Infinity;
  let hi = -Infinity;
  for (const r of rows) {
    const v = get(r);
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  // a share that is not a share (negative, not a number) is no room; so is room that would overflow
  const part = share >= 0 && Number.isFinite(share) ? share : 0;
  const room = lo === hi ? (lo === 0 ? 1 : Math.abs(lo) * part) : (hi - lo) * part;
  const [from, to] = [lo - room, hi + room];
  return Number.isFinite(from) && Number.isFinite(to) ? [from, to] : [lo, hi];
}

/** The shape {@link scaleFor} hands back: the same signature `linearScale` has. */
export type ScaleBuilder = (d0: number, d1: number, r0: number, r1: number) => LinearScale;

/**
 * THE ONE OWNER OF "WHICH SCALE BUILDER FOR THIS CHANNEL". Every chart
 * positions through this, so no chart holds its own answer and no two charts
 * can drift on it.
 *
 * The logarithmic builder clamps through {@link logDomain} on the way in, which
 * is why {@link logScale} itself can stay strict: the strictness catches a
 * caller who bypassed this owner, and this owner makes sure no chart ever does.
 *
 * WHAT A TRANSFORM MAY MEAN is the def door's judgement (`src/def/layers.ts`
 * law 11: no zero, numbers only, and never a bar's or a box's extent), not a
 * second fence here — the same division of labour the zero policy already
 * keeps, where a chart takes the domain it is given and never re-decides
 * whether it should have reached zero.
 */
export function scaleFor(kind: ScaleKind | undefined): ScaleBuilder {
  if (kind !== 'log') return linearScale;
  return (d0, d1, r0, r1) => logScale(...logDomain(d0, d1), r0, r1);
}

/**
 * CAN A SCALE OF THIS KIND PLACE THIS VALUE? A linear scale places every finite
 * number; a logarithm places only the positive ones. Asked before a mark is
 * drawn, so what cannot be placed is left out of the picture AND out of the
 * extent the axis is folded from — a 0 in a logarithmic column must not drag
 * the low bound down to a value the axis cannot label.
 */
export function placeable(kind: ScaleKind | undefined, v: number): boolean {
  if (!Number.isFinite(v)) return false;
  return kind === 'log' ? v > 0 : true;
}

/**
 * THE ADDITIVE PADDING AN AXIS OF THIS KIND TAKES — the breathing room a chart
 * puts around its OWN extent so the marks are not drawn on the plot's edge.
 *
 * A LOGARITHMIC AXIS TAKES NONE. Additive room is a linear idea (a difference),
 * and adding it to a logarithmic domain does not widen the axis, it breaks it:
 * `extent`'s ±0.5 around [10, 1000] is a rounding error nobody asked for, and a
 * box plot's 8%-of-span pushes the low bound of [10, 1000] to −69, which no
 * logarithm can place at all — so the clamp would then invent a domain a decade
 * under the high bound and every box would fall off the picture. The decade
 * ticks are a logarithmic axis's breathing room.
 */
export function padFor(kind: ScaleKind | undefined, pad: number): number {
  return kind === 'log' ? 0 : pad;
}
