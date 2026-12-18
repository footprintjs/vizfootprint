/**
 * WHICH WINDOW AN AXIS DRAWS: the shared rule, in a file of its own so that
 * whoever must not offer a window the chart refuses (the pointer's
 * `placementOf`) asks the chart's rule and not a copy of it
 * (`../../layers.test.ts`, rule 5). Types only from the session, and one value:
 * the library's one reader of a date cell. No chart, no component and no
 * session value comes with it.
 *
 * A window is read onto an axis as its two bounds placed on the axis's own
 * scale (a number as it is, a date as its epoch, read by `momentOf`, the rule
 * a range compares its ends by and the charts place a date by). The axis refuses it, and the chart then draws its
 * whole range rather than a guessed one, when the bounds are not the axis's
 * kind, when they do not run low to high, or when a logarithmic axis cannot
 * place its low end.
 */
import { momentOf } from 'vizfootprint/def';
import type { ViewWindow } from 'vizfootprint/session';

/** How an axis places its values: numbers, or dates placed by their epoch. */
export type WindowAxisKind = 'numbers' | 'dates';

/** A window read onto an axis: its span of the axis's positions, low first, or why the axis draws none. */
type Reading = { readonly span: readonly [number, number] } | { readonly why: string };

/** Two bounds as an act may carry them, before anything says they are a window: each a number or a text. */
export type AskedBounds = readonly [number | string, number | string];

function read(bounds: AskedBounds, kind: WindowAxisKind, transform: 'linear' | 'log' | undefined): Reading {
  const [lo, hi] = bounds;
  const at = (v: number | string): number | undefined => {
    if (kind === 'numbers') return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
    if (typeof v !== 'string') return undefined;
    return momentOf(v) ?? undefined;
  };
  const [a, b] = [at(lo), at(hi)];
  if (a === undefined || b === undefined) return { why: kind === 'numbers' ? 'its axis places numbers, and the two bounds are not both numbers' : 'its axis places dates, and the two bounds are not both dates' };
  // a date window the session takes (the range rule's exact order) can lie inside one millisecond, the axis's unit
  if (kind !== 'numbers' && a === b) return { why: 'its axis places dates by the millisecond, and the two bounds fall in one millisecond' };
  if (!(a < b)) return { why: 'the two bounds do not run low to high' };
  if (transform === 'log' && a <= 0) return { why: 'a logarithmic axis has no place for a low end at or below zero' };
  return { span: [a, b] };
}

/**
 * One channel's window as a span of the axis's positions, low first; `undefined`
 * when there is none, when its bounds are not the axis's kind, when they do not
 * run low to high, or when a logarithmic axis cannot place its low end.
 */
export function windowSpan(bounds: ViewWindow['x'], kind: WindowAxisKind, transform?: 'linear' | 'log'): readonly [number, number] | undefined {
  if (bounds === undefined) return undefined;
  const reading = read(bounds, kind, transform);
  return 'span' in reading ? reading.span : undefined;
}

/**
 * Why an axis draws no window between two bounds, in words that finish "… because"; `undefined` when it draws
 * one. The same reading as {@link windowSpan}: it answers a span exactly when this answers nothing.
 */
export function windowRefusal(bounds: AskedBounds, kind: WindowAxisKind, transform?: 'linear' | 'log'): string | undefined {
  const reading = read(bounds, kind, transform);
  return 'why' in reading ? reading.why : undefined;
}
