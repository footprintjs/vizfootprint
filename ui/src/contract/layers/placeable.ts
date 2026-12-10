import { quote, scaleKindOf } from 'vizfootprint/def';
import { epochOf, type ScaleKind } from '../../primitives/scales.js';
import type { ResolvedChannel } from '../types.js';

/** A value a layer places on an axis by its data value (the Vega-Lite `datum`): a number, a category, or a date as the axis reads dates. */
export type PlaceValue = number | string;

/**
 * ONE AXIS OF A FRAME, AS A VALUE IS PLACED ON IT — read off the stack's
 * shared resolution of that axis, before any span is drawn: a band of
 * categories (along x), a number axis on its curve with its declared bounds,
 * a date axis — or why a value cannot be placed on it at all.
 */
export type ValueAxis =
  | { readonly kind: 'band'; readonly axis: 'x' | 'y'; readonly categories: readonly string[] }
  | {
      readonly kind: 'number' | 'date';
      readonly axis: 'x' | 'y';
      readonly curve?: ScaleKind;
      readonly bounds?: readonly [number, number];
      /** The axis is a count, drawn from zero (`countSpan`), so nothing below zero has a place on it. */
      readonly fromZero?: boolean;
    }
  | { readonly kind: 'none'; readonly axis: 'x' | 'y'; readonly why: string };

/** Where a value stands on an axis before its span is drawn: its slot on a band, its position on a run (a number, or a date's epoch) — or why it has none. */
export type ValueAt = { readonly slot: number } | { readonly at: number } | { readonly refused: string };

/** A value as a sentence prints it: a number as it is, a category or a date quoted (`quote`, the library's one). */
export function valueWords(value: PlaceValue): string {
  return typeof value === 'number' ? String(value) : quote(value);
}

/**
 * The axis a value is placed on, from the stack's shared resolution of it
 * (`resolved`, under the axis's own name) and the band's categories (the
 * frame's one band order). A channel the layers do not share, a band along y,
 * and an axis with no span folded from the data place nothing, and say why.
 */
export function valueAxis(resolved: ResolvedChannel | undefined, axis: 'x' | 'y', categories: readonly string[] | undefined, fromZero = false): ValueAxis {
  if (resolved === undefined || resolved.mode !== 'shared') return { kind: 'none', axis, why: `the frame has no shared ${axis} axis to place it on` };
  const noSpan: ValueAxis = { kind: 'none', axis, why: `the ${axis} axis has no span folded from the data to place it on` };
  const column = scaleKindOf(resolved);
  if (column === 'categorical') {
    if (axis === 'y') return { kind: 'none', axis, why: 'the y axis is a band of categories, and a value is placed on a band only along x in this version' };
    return categories === undefined ? noSpan : { kind: 'band', axis, categories };
  }
  if (resolved.domain === undefined) return noSpan;
  if (column === 'temporal' && (epochOf(String(resolved.domain[0])) === null || epochOf(String(resolved.domain[1])) === null)) return noSpan;
  return {
    kind: column === 'temporal' ? 'date' : 'number',
    axis,
    ...(resolved.transform === undefined ? {} : { curve: resolved.transform }),
    ...(resolved.bounds === undefined ? {} : { bounds: resolved.bounds }),
    ...(fromZero ? { fromZero } : {}),
  };
}

const pair = ([lo, hi]: readonly [number, number]): string => `[${String(lo)}, ${String(hi)}]`;

/**
 * WHERE ONE VALUE STANDS ON ONE AXIS, before any span — the ONE owner of what
 * a value placed by its data value can stand on. The frame asks it to decide
 * which values may widen a shared scale (`./extent.ts`, law 4), and the notes
 * layer asks it before it draws (`./axisPlacement.ts`), so a value that widens
 * an axis is exactly a value that is drawn on it. What it cannot place is said,
 * never guessed: a category not on the band, a value not of the axis's kind,
 * zero or a negative number on a logarithm, a value below zero on a count, a
 * value outside the declared bounds, a date the axis cannot read.
 */
export function valueAt(on: ValueAxis, value: PlaceValue): ValueAt {
  if (on.kind === 'none') return { refused: on.why };
  const said = `${on.axis} ${valueWords(value)}`;
  if (on.kind === 'band') {
    const slot = on.categories.indexOf(String(value));
    return slot < 0 ? { refused: `${said} is not a category on the ${on.axis} axis` } : { slot };
  }
  if (on.kind === 'date') {
    const epoch = typeof value === 'string' ? epochOf(value) : null;
    return epoch === null ? { refused: `${said} is not a date the ${on.axis} axis can read` } : { at: epoch };
  }
  if (typeof value !== 'number') return { refused: `${said} is not a number, and the ${on.axis} axis is a number axis` };
  if (on.curve === 'log' && value <= 0) return { refused: `${said} cannot be placed on the logarithmic ${on.axis} axis, which has no place for zero or a negative number` };
  if (on.fromZero === true && value < 0) return { refused: `${said} is below zero, where the count on the ${on.axis} axis starts` };
  if (on.bounds !== undefined && (value < on.bounds[0] || value > on.bounds[1])) return { refused: `${said} is outside the ${on.axis} axis's declared bounds ${pair(on.bounds)}` };
  return { at: value };
}
