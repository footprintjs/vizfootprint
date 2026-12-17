import { type LinearScale, extent } from './linear.js';

// ── the logarithmic axis (protocol 1.6) — a transform is not a resolution ─────

/**
 * WHICH CURVE A CHANNEL IS DRAWN ON. The renderer's half of the library's
 * `ChannelResolution.transform`: an axis is linear (the default, and the word
 * is spellable so a def can say it out loud) or logarithmic, base 10.
 */
export type ScaleKind = 'linear' | 'log';

/**
 * A BASE-10 LOGARITHMIC SCALE, the same shape {@link linearScale} returns
 * (data ⇄ pixel with an inverse) so a chart's positioning code never branches
 * on which one it holds.
 *
 * IT NEVER ACCEPTS A NON-POSITIVE BOUND, and refuses loudly rather than
 * returning a scale that answers NaN: a logarithm has no answer for 0 or a
 * negative number, and an axis whose bounds are NaN draws every mark at the
 * same wrong pixel — a drawn lie, which is the one thing this repo refuses to
 * ship. Deciding what a non-positive bound MEANS is the caller's job because
 * only the caller's channel knows; {@link scaleFor} is the caller every chart
 * uses, and {@link logDomain} is the decision it makes.
 *
 * A VALUE outside the domain is still placed (the ChartDomain law: nothing is
 * clamped), but a value ≤ 0 has no logarithm and so has no position at all —
 * ask {@link placeable} before drawing it, and count what you did not draw
 * ({@link excludedNote}).
 */
export function logScale(d0: number, d1: number, r0: number, r1: number): LinearScale {
  if (!(d0 > 0) || !(d1 > 0)) {
    throw new RangeError(`logScale: a logarithmic axis has no place for ${d0 > 0 ? d1 : d0} — clamp the domain to positive numbers first (scaleFor does)`);
  }
  const l0 = Math.log10(d0);
  const l1 = Math.log10(d1);
  const m = (r1 - r0) / (l1 - l0 || 1);
  const f = ((v: number) => r0 + (Math.log10(v) - l0) * m) as ((v: number) => number) & {
    invert(px: number): number;
    domain: [number, number];
    range: [number, number];
  };
  f.invert = (px: number) => 10 ** (l0 + (px - r0) / m);
  f.domain = [d0, d1];
  f.range = [r0, r1];
  return f;
}

/**
 * THE DOMAIN A LOGARITHMIC SCALE CAN BE BUILT OVER: the pair, lifted to
 * strictly positive bounds and widened by a decade when it is flat.
 *
 * Three decisions, each the log spelling of something {@link domainOr} and
 * `extent` already do linearly:
 *
 *   1. a FLAT domain gets a decade either side — `extent`'s ±1, in the units a
 *      logarithm measures in (a factor, not a difference).
 *   2. a low bound ≤ 0 is lifted to one decade below the high bound, because a
 *      logarithm cannot reach it and a reader still needs an axis under the
 *      marks that ARE placeable.
 *   3. NOTHING POSITIVE AT ALL gets the placeholder decade [1, 10]. No mark can
 *      be drawn on it — every cell was excluded — so the axis labels nothing,
 *      and the chart's words carry the whole story ({@link excludedNote}).
 *      Invented, and only ever under a picture with no marks in it.
 */
export function logDomain(d0: number, d1: number): [number, number] {
  // both ends kept INSIDE what a number can hold, on the way in and on the way out: an infinite end is
  // the largest number, a decade below the smallest numbers rounds to zero (which a logarithm cannot
  // take), and a decade above the largest to infinity
  const lo = Math.min(Number.MAX_VALUE, Math.min(d0, d1));
  const hi = Math.min(Number.MAX_VALUE, Math.max(d0, d1));
  if (!(hi > 0)) return [1, 10];
  const below = Math.max(Number.MIN_VALUE, hi / 10);
  if (lo === hi) return [below, Math.min(Number.MAX_VALUE, hi * 10)];
  return [lo > 0 ? lo : below, hi];
}

/**
 * {@link extent}, LOG-AWARE: what a chart's OWN (undeclared) domain falls back
 * to when it has NO data at all.
 *
 * `extent([])` answers `[0, 1]` (widened by `pad`) — a fine LINEAR default, an
 * axis has to span something — but `padFor` already zeroes `pad` for a
 * logarithmic channel, so that default collapses to EXACTLY `[0, 1]`. Handed
 * to {@link logDomain}, `1` is a positive high bound, so it reads as clamp 2
 * ("lift the low bound") rather than clamp 3 ("nothing is placeable at all") —
 * the WRONG one of the two, because there was never a real span here, only
 * `extent`'s own placeholder.
 *
 * WHY `[0, 0]` is the right substitute: every row this function is ever
 * called with has already been filtered through {@link placeable} (a chart's
 * `drawable`/`placed` arrays), so a NON-EMPTY result can never touch zero
 * either — `padFor('log', …)` is 0, so nothing pads a real minimum down to it.
 * `[0, 0]` therefore never collides with a genuine positive extent; it only
 * ever stands for "there was nothing to measure", which is exactly what
 * `logDomain`'s own placeholder decade is for. Rows that hold nothing finite
 * get the same answer.
 *
 * AND ONE DISTINCT VALUE IS LEFT AS IT IS, `[v, v]`: on a logarithmic channel
 * the widening of a flat extent is `logDomain`'s (a decade each side), never
 * `extent`'s plus and minus one.
 */
export function extentFor<T>(rows: readonly T[], get: (r: T) => number, pad: number, kind: ScaleKind | undefined): [number, number] {
  if (kind !== 'log') return extent(rows, get, pad);
  // A LOGARITHMIC channel: the raw extent, with NO widening of a single value. `extent` widens one
  // distinct value by one each side, which is a linear idea; here it is {@link logDomain}'s to widen,
  // by a decade each side, so the value stands in the middle of its axis.
  let lo = Infinity;
  let hi = -Infinity;
  for (const r of rows) {
    const v = get(r);
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  // `pad` is kept for the caller that passes one (a logarithmic channel's is 0, `padFor`)
  return Number.isFinite(lo) && Number.isFinite(hi) ? [lo - pad, hi + pad] : [0, 0];
}

/**
 * DECADE TICKS across [lo, hi] — the powers of ten inside the span, thinned to
 * at most `max` while both ends are kept, so a reader of a logarithmic axis
 * always meets a labelled power of ten.
 *
 * WITH FEWER THAN TWO DECADES IN VIEW the decades alone would label almost
 * nothing, so the ticks fall back to the 1-2-5 mantissas of every decade the
 * span touches — the classic log minor ticks, and the decade itself is among
 * them whenever it is in range.
 *
 * An empty answer for a span no logarithm can describe (a non-positive bound,
 * or a reversed pair): no ticks at all, never an invented one.
 */
export function logTicks(lo: number, hi: number, max = 6): number[] {
  // a span that is not finite has no decades to walk: none, never a loop with no end
  if (!(lo > 0) || !(hi > lo) || !Number.isFinite(hi)) return [];
  const decades: number[] = [];
  for (let e = Math.ceil(Math.log10(lo)); e <= Math.floor(Math.log10(hi)); e++) decades.push(10 ** e);
  if (decades.length >= 2) {
    const step = Math.ceil(decades.length / max);
    return decades.filter((_, i) => i % step === 0 || i === decades.length - 1);
  }
  const out: number[] = [];
  for (let e = Math.floor(Math.log10(lo)); e <= Math.floor(Math.log10(hi)); e++) {
    for (const mantissa of [1, 2, 5]) {
      const v = mantissa * 10 ** e;
      if (v >= lo && v <= hi) out.push(v);
    }
  }
  return out;
}

/**
 * A LOGARITHMIC TICK'S LABEL. The linear axes round to whole numbers, which on
 * a logarithmic axis would print the 0.1 decade as "0" — a wrong axis, not a
 * short one. So: the value as written for the readable middle, exponential
 * notation once the decades run past what a reader can count zeroes in.
 */
export function logTickLabel(v: number): string {
  if (v >= 10000 || v < 0.001) return v.toExponential(0);
  return String(Number(v.toPrecision(6)));
}
