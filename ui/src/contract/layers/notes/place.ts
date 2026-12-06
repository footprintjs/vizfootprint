import type { NoteValue } from 'vizfootprint/def';
import { bandCentre, bandStart, bandWidth, dateOfEpoch, scaleFor } from '../../../primitives/scales.js';
import type { MarkDraw } from '../../markDraw.js';
import { valueAt, valueAxis, valueWords, type ValueAxis } from '../placeable.js';

/**
 * ONE AXIS OF THE PLOT, as a note is placed on it — read from the draw the
 * frame hands the notes layer: the shared resolution of each axis under the
 * axis's own name (`draw.frame.x`, `draw.frame.y`), judged by the one owner of
 * what a value can stand on (`../placeable.ts` · `valueAxis`), and the spans
 * the layers DRAW on (`draw.domain`, after the frame's own widening and a
 * count's floor, `VizFrame` · `drawnSpan`), so a note stands where a mark of
 * the same value stands.
 */
export type NoteAxis =
  | (Extract<ValueAxis, { readonly kind: 'band' }> & { readonly from: number; readonly to: number })
  | (Extract<ValueAxis, { readonly kind: 'number' | 'date' }> & { readonly span: readonly [number, number]; readonly scale: (value: number) => number })
  | Extract<ValueAxis, { readonly kind: 'none' }>;

/** Where a value stands on an axis, in the layer's pixels — or why it cannot be placed. */
export type Placed = { readonly start: number; readonly centre: number; readonly end: number } | { readonly refused: string };

/** The axis a note is placed on, or why there is none to place it on. */
export function noteAxis(draw: MarkDraw, axis: 'x' | 'y'): NoteAxis {
  const on = valueAxis(draw.frame?.[axis], axis, draw.domain.categories);
  if (on.kind === 'none') return on;
  const [from, to] = axis === 'x' ? [0, draw.width] : [draw.height, 0];
  if (on.kind === 'band') return { ...on, from, to };
  const span = draw.domain[axis];
  if (span === undefined) return { kind: 'none', axis, why: `the ${axis} axis has no span folded from the data to place it on` };
  return { ...on, span, scale: scaleFor(on.curve)(span[0], span[1], from, to) };
}

const pair = (words: (v: number) => string, [lo, hi]: readonly [number, number]): string => `[${words(lo)}, ${words(hi)}]`;

/**
 * WHERE ONE VALUE STANDS ON ONE AXIS, in the layer's pixels. What it can stand
 * on is the one owner's (`../placeable.ts` · `valueAt`, the rule the frame's
 * widening asks too); this adds the span the axis is DRAWN on. A category
 * stands in its band's slot (`bandStart`, `bandCentre`, the slot geometry every
 * band mark shares); a number and a date stand where the axis's own scale puts
 * them (`scaleFor`, on the declared curve), when the drawn span holds them.
 */
export function placeOn(axis: NoteAxis, value: NoteValue): Placed {
  const where = valueAt(axis, value);
  if ('refused' in where) return where;
  if (axis.kind === 'band') {
    const slot = (where as { readonly slot: number }).slot;
    const width = bandWidth(axis.from, axis.to, axis.categories.length);
    const start = bandStart(axis.from, width, slot);
    return { start, centre: bandCentre(axis.from, width, slot), end: start + width };
  }
  const at = (where as { readonly at: number }).at;
  // `none` returned its refusal above, so this is a run with a span
  const run = axis as Extract<NoteAxis, { readonly span: unknown }>;
  const [lo, hi] = [Math.min(...run.span), Math.max(...run.span)];
  if (at < lo || at > hi) return { refused: `${run.axis} ${valueWords(value)} is outside the span the ${run.axis} axis is drawn on ${pair(run.kind === 'date' ? dateOfEpoch : String, [lo, hi])}` };
  const px = run.scale(at);
  return { start: px, centre: px, end: px };
}
