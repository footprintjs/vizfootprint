/**
 * A CHART'S WINDOW: the range of x and / or y the chart shows, as the session
 * serves it (`ViewInfo.window`, `vizfootprint/session` · `ViewWindow`). A window
 * filters nothing: the data the chart is handed is whole, and the marks outside
 * the window are clipped at the plot's edge, never dropped.
 *
 * A window is read onto an axis by `./windowSpan.ts` (the two bounds as
 * positions on the axis's own scale, or none when the window cannot be drawn
 * there, so the chart draws its whole range rather than a guessed one); this
 * file is the folder's door to it and to the window's words.
 */
import { windowShownWords, type ViewWindow, type WindowShown } from 'vizfootprint/session';

/**
 * The words a chart says about its window are the core's (`vizfootprint/session`, the one owner of a
 * window's words): handed on here, so a component reaches them through this folder's door, never a
 * library door (`../../layers.test.ts`, rule 2; the `../../primitives/rangeInForce.ts` precedent).
 */
export { windowShownWords, type ShownChannel, type WindowShown } from 'vizfootprint/session';

/** What a chart adds to its window's words while a window a person made is sent and its record has not answered. */
export const WINDOW_WAITING_WORDS = 'not recorded yet';

/**
 * What a chart says about its window NOW: the core's words, and, while a window a person made waits for its
 * record (`./useWindowGestures.ts` · `waiting`), that it is not recorded yet. The picture is then that window,
 * and no record holds it: a chart that only said "showing x 25 – 75" would say more than is true.
 */
export function windowWordsNow(at: WindowShown, waiting: boolean): string {
  const words = windowShownWords(at);
  return waiting ? `${words === '' ? 'the whole range is shown' : words}; ${WINDOW_WAITING_WORDS}` : words;
}

/** The window a chart is handed: the one name across the session and the charts. */
export type ChartWindow = ViewWindow;

/** Which window an axis draws, and why it draws none: the shared rule (`./windowSpan.ts`). */
export { windowSpan, windowRefusal, type WindowAxisKind } from './windowSpan.js';

/** Is a window set on any channel this chart draws? */
export function isWindowed(window: ChartWindow | undefined, channels: readonly ('x' | 'y')[]): boolean {
  return window !== undefined && channels.some((channel) => window[channel] !== undefined);
}
