/**
 * A CHART'S WINDOW: the range of x and / or y the chart shows, as the session
 * serves it (`ViewInfo.window`, `vizfootprint/session` · `ViewWindow`). A window
 * filters nothing: the data the chart is handed is whole, and the marks outside
 * the window are clipped at the plot's edge, never dropped.
 *
 * This file reads a window onto an axis: the two bounds as positions on the
 * axis's own scale (a number as it is, a date as its epoch, read by `Date.parse`
 * as the charts place a date), or `undefined` when the window cannot be drawn
 * there — so the chart draws its whole range rather than a guessed one.
 */
import type { ViewWindow } from 'vizfootprint/session';

/**
 * The words a chart says about its window are the core's (`vizfootprint/session`, the one owner of a
 * window's words): handed on here, so a component reaches them through this folder's door, never a
 * library door (`../../layers.test.ts`, rule 2; the `../../primitives/rangeInForce.ts` precedent).
 */
export { windowShownWords, type ShownChannel, type WindowShown } from 'vizfootprint/session';

/** The window a chart is handed: the one name across the session and the charts. */
export type ChartWindow = ViewWindow;

/** How an axis places its values: numbers, or dates placed by their epoch. */
export type WindowAxisKind = 'numbers' | 'dates';

/**
 * One channel's window as a span of the axis's positions, low first; `undefined`
 * when there is none, when its bounds are not the axis's kind, when they do not
 * run low to high, or when a logarithmic axis cannot place its low end.
 */
export function windowSpan(bounds: ViewWindow['x'], kind: WindowAxisKind, transform?: 'linear' | 'log'): readonly [number, number] | undefined {
  if (bounds === undefined) return undefined;
  const [lo, hi] = bounds;
  const at = (v: number | string): number | undefined => {
    if (kind === 'numbers') return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
    if (typeof v !== 'string') return undefined;
    const epoch = Date.parse(v);
    return Number.isFinite(epoch) ? epoch : undefined;
  };
  const [a, b] = [at(lo), at(hi)];
  if (a === undefined || b === undefined || !(a < b)) return undefined;
  if (transform === 'log' && a <= 0) return undefined;
  return [a, b];
}

/** Is a window set on any channel this chart draws? */
export function isWindowed(window: ChartWindow | undefined, channels: readonly ('x' | 'y')[]): boolean {
  return window !== undefined && channels.some((channel) => window[channel] !== undefined);
}
