/** A pure linear scale with an inverse (data ⇄ pixel), no chart-library dep. */
export interface LinearScale {
  (v: number): number;
  invert(px: number): number;
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
}

export function linearScale(d0: number, d1: number, r0: number, r1: number): LinearScale {
  const m = (r1 - r0) / (d1 - d0 || 1);
  // A finite value can span more than Number.MAX_VALUE from the opposite
  // extreme, or two subnormal values can overflow the ordinary multiplier.
  // Normalize in domain units before scaling, retaining the usual rounding
  // on ordinary axes.
  if (!Number.isFinite(d1 - d0) || !Number.isFinite(m)) {
    const unit = Number.isFinite(d1 - d0) ? 1 : 2;
    const low = d0 / unit;
    const span = d1 / unit - low;
    const scale = (v: number) => r0 + ((v / unit - low) / span) * (r1 - r0);
    const invert = (px: number) => (low + ((px - r0) / (r1 - r0)) * span) * unit;
    return Object.assign(scale, { domain: [d0, d1] as const, range: [r0, r1] as const, invert });
  }
  const f = ((v: number) => r0 + (v - d0) * m) as ((v: number) => number) & {
    invert(px: number): number;
    domain: [number, number];
    range: [number, number];
  };
  f.invert = (px: number) => d0 + (px - r0) / m;
  f.domain = [d0, d1];
  f.range = [r0, r1];
  return f;
}

/**
 * THE VALUE UNDER A POINTER: the scale's own inverse of the pixel, as it is —
 * never snapped to a mark and never rounded, because a bound that has moved
 * either drops a mark the pointer covered or claims one it did not.
 *
 * A POINTER HELD AT AN END OF THE SCALE'S RANGE (a drag that reached the edge
 * of the plot, where a brush holds it) is at the axis's own end, and that end
 * is answered EXACTLY. The inverse of the edge pixel can differ from it in the
 * last bit, which is enough to leave the smallest or the largest value outside
 * a drag across everything.
 *
 * ONE OWNER, for every chart that reads a value off a pointer (the scatter's
 * and the numeric line's drags, the histogram's tap).
 */
export function pointerValue(scale: LinearScale, px: number): number {
  // A DOMAIN WITH NO LENGTH HAS NO ENDS TO ANSWER. A scale built over one value (5 … 5) still draws,
  // one unit wide, and reports the same number for both ends, so "the end of the domain" is not what
  // stands at the far end of its range. There the scale's own inverse is the only honest answer.
  if (scale.domain[0] === scale.domain[1]) return scale.invert(px);
  const [r0, r1] = scale.range;
  const [first, last] = r0 <= r1 ? [0, 1] : [1, 0];
  if (px <= Math.min(r0, r1)) return scale.domain[first]!;
  if (px >= Math.max(r0, r1)) return scale.domain[last]!;
  return scale.invert(px);
}

/** The [min, max] extent of a numeric accessor over rows, padded by `pad`. */
export function extent<T>(rows: readonly T[], get: (r: T) => number, pad = 0): [number, number] {
  if (rows.length === 0) return [0 - pad, 1 + pad];
  let lo = Infinity;
  let hi = -Infinity;
  for (const r of rows) {
    const v = get(r);
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0 - pad, 1 + pad];
  if (lo === hi) return [lo - pad - 1, hi + pad + 1];
  return [lo - pad, hi + pad];
}

/** `n+1` evenly-spaced tick values across [lo, hi]. */
export function ticks(lo: number, hi: number, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k <= n; k++) out.push(lo + ((hi - lo) * k) / n);
  return out;
}
