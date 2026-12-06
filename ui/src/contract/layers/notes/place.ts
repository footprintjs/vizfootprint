import { scaleKindOf, type NoteValue } from 'vizfootprint/def';
import { bandCentre, bandStart, bandWidth, dateOfEpoch, epochOf, scaleFor, type ScaleKind } from '../../../primitives/scales.js';
import type { MarkDraw } from '../../markDraw.js';
import { sharedOn } from '../../sharedChannel.js';
import { valueWords } from './words.js';

/**
 * ONE AXIS OF THE PLOT, as a note is placed on it — read from the draw the
 * frame hands the notes layer: the shared resolution of each axis under the
 * axis's own name (`draw.frame.x`, `draw.frame.y`: what the column is, the
 * declared bounds), and the spans the layers DRAW on (`draw.domain`, after the
 * frame's own widening and a count's floor, `VizFrame` · `drawnSpan`), so a
 * note stands where a mark of the same value stands.
 */
export type NoteAxis =
  | { readonly kind: 'band'; readonly axis: 'x' | 'y'; readonly categories: readonly string[]; readonly from: number; readonly to: number }
  | {
      readonly kind: 'number' | 'date';
      readonly axis: 'x' | 'y';
      readonly span: readonly [number, number];
      readonly curve?: ScaleKind;
      readonly bounds?: readonly [number, number];
      readonly scale: (value: number) => number;
    }
  | { readonly kind: 'none'; readonly axis: 'x' | 'y'; readonly why: string };

/** Where a value stands on an axis, in the layer's pixels — or why it cannot be placed. */
export type Placed = { readonly start: number; readonly centre: number; readonly end: number } | { readonly refused: string };

/** The axis a note is placed on, or why there is none to place it on. */
export function noteAxis(draw: MarkDraw, axis: 'x' | 'y'): NoteAxis {
  const resolved = sharedOn(draw.frame, axis);
  if (resolved === undefined) return { kind: 'none', axis, why: `the frame has no shared ${axis} axis to place it on` };
  const [from, to] = axis === 'x' ? [0, draw.width] : [draw.height, 0];
  const noSpan: NoteAxis = { kind: 'none', axis, why: `the ${axis} axis has no span folded from the data to place it on` };
  const column = scaleKindOf(resolved);
  if (column === 'categorical') {
    if (axis === 'y') return { kind: 'none', axis, why: 'the y axis is a band of categories, and a note is placed on a band only along x in this version' };
    const categories = draw.domain.categories;
    return categories === undefined ? noSpan : { kind: 'band', axis, categories, from, to };
  }
  const span = draw.domain[axis];
  if (span === undefined) return noSpan;
  const curve = draw.domain.transform?.[axis];
  return {
    kind: column === 'temporal' ? 'date' : 'number',
    axis,
    span,
    ...(curve === undefined ? {} : { curve }),
    ...(resolved.bounds === undefined ? {} : { bounds: resolved.bounds }),
    scale: scaleFor(curve)(span[0], span[1], from, to),
  };
}

const pair = (words: (v: number) => string, [lo, hi]: readonly [number, number]): string => `[${words(lo)}, ${words(hi)}]`;

/** A position on a run: the value's pixel, or the sentence that says why it is not drawn. */
function onRun(axis: Extract<NoteAxis, { readonly scale: unknown }>, value: NoteValue): Placed {
  const said = `${axis.axis} ${valueWords(value)}`;
  let at: number;
  if (axis.kind === 'date') {
    const epoch = typeof value === 'string' ? epochOf(value) : null;
    if (epoch === null) return { refused: `${said} is not a date the ${axis.axis} axis can read` };
    at = epoch;
  } else {
    if (typeof value !== 'number') return { refused: `${said} is not a number, and the ${axis.axis} axis is a number axis` };
    if (axis.curve === 'log' && value <= 0) return { refused: `${said} cannot be placed on the logarithmic ${axis.axis} axis, which has no place for zero or a negative number` };
    if (axis.bounds !== undefined && (value < axis.bounds[0] || value > axis.bounds[1])) return { refused: `${said} is outside the ${axis.axis} axis's declared bounds ${pair(String, axis.bounds)}` };
    at = value;
  }
  const [lo, hi] = [Math.min(...axis.span), Math.max(...axis.span)];
  if (at < lo || at > hi) return { refused: `${said} is outside the span the ${axis.axis} axis is drawn on ${pair(axis.kind === 'date' ? dateOfEpoch : String, [lo, hi])}` };
  const px = axis.scale(at);
  return { start: px, centre: px, end: px };
}

/**
 * WHERE ONE VALUE STANDS ON ONE AXIS — the one owner of what a note can be
 * placed on. A category stands in its band's slot (`bandStart`, `bandCentre`,
 * the slot geometry every band mark shares); a number and a date stand where
 * the axis's own scale puts them (`scaleFor`, on the declared curve). What it
 * cannot place is said, never guessed: a category not on the band, a value
 * that is not of the axis's kind, zero or a negative number on a logarithm, a
 * value outside the declared bounds, a date the axis cannot read, a value
 * outside the span the axis is drawn on.
 */
export function placeOn(axis: NoteAxis, value: NoteValue): Placed {
  if (axis.kind === 'none') return { refused: axis.why };
  if (axis.kind !== 'band') return onRun(axis, value);
  const index = axis.categories.indexOf(String(value));
  if (index < 0) return { refused: `${axis.axis} ${valueWords(value)} is not a category on the ${axis.axis} axis` };
  const width = bandWidth(axis.from, axis.to, axis.categories.length);
  const start = bandStart(axis.from, width, index);
  return { start, centre: bandCentre(axis.from, width, index), end: start + width };
}
