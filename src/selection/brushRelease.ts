/** Compare two positions on one axis, in plot units. Exactly four units starts a drag. */
export function withinTap(from: number, to: number): boolean {
  return Math.abs(to - from) < 4;
}

/** A brush tap runs the chart's normal tap action, including when one side of a box collapsed. */
export type BrushRelease =
  | { readonly kind: 'drop' }
  | { readonly kind: 'tap'; readonly at: readonly number[] }
  | { readonly kind: 'range'; readonly spans: readonly (readonly [number, number])[] };

/**
 * Supply clamped plot coordinates in the same axis order at both ends. Use one
 * coordinate for a band or two for a box. Pass null on cancellation. A press
 * with draws disabled may tap, but moving it leaves the existing range alone.
 * The caller still owns pointer identity, coordinate conversion and data scales.
 */
export function brushRelease(
  start: readonly number[],
  end: readonly number[] | null,
  { draws = true }: { readonly draws?: boolean } = {},
): BrushRelease {
  if (end === null || start.length !== end.length || start.length < 1 || start.length > 2) {
    return { kind: 'drop' };
  }
  let collapsed = false;
  for (let axis = 0; axis < start.length; axis++) {
    const from = start[axis]!;
    const to = end[axis]!;
    if (!Number.isFinite(from) || !Number.isFinite(to)) return { kind: 'drop' };
    if (withinTap(from, to)) collapsed = true;
    else if (!draws) return { kind: 'drop' };
  }
  if (collapsed) return { kind: 'tap', at: end.slice() };
  const spans = end.map((to, axis): readonly [number, number] =>
    [Math.min(start[axis]!, to), Math.max(start[axis]!, to)]);
  return { kind: 'range', spans };
}
