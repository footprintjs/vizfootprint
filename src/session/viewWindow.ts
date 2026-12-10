/**
 * A VIEW'S WINDOW: the range of a position channel (`x`, `y`) the view is
 * asked to show (a chart that cannot draw a channel's range says so).
 *
 * A person zooms a chart to look closer. That is attention, not a decision:
 * nothing is filtered, every count stays what it was. The window is recorded so
 * an agent can read what range a person is looking at, set it, and so a step
 * back in the history restores it.
 *
 * THE RECORD. A window rides the layout note the record already has (the
 * `layout:<scope>` door, `session.ts · doLayoutNote`): scope `window:<viewId>`,
 * prop {@link WINDOW_FIELD}, and a value this module alone writes and reads. So
 * there is no new commit shape and no new checkpoint part, and the fold that
 * already restores a layout on undo, seek and branch restores a window too. A
 * session that never sets a window writes the bytes it always wrote.
 *
 * THE VALUE carries the column each channel showed when its window was set. A
 * window is a range of THAT column's values: when the channel is later bound to
 * another column, the stored range is not applied there (it would be a range of
 * prices laid over weights) and the view says so in `windowNote` (`./windowAsk.ts` · `windowOfView`).
 *
 * Plotly calls this the axis `range` and ECharts the data window; here `filter`
 * already owns the word range, so the word is window.
 */
import { LAYOUT_VIEW_PREFIX } from '../branches/index.js';
import { momentOrder, newRangeIssue } from '../data/rangeEnd.js';

/** The position channels a window can be on. */
export const WINDOW_CHANNELS = Object.freeze(['x', 'y'] as const);
export type WindowChannel = (typeof WINDOW_CHANNELS)[number];

/**
 * One channel's window, low end first: two numbers on a number column, two
 * date strings (ISO-8601, the instants a `filter` range takes) on a date column.
 */
export type WindowBounds = readonly [number, number] | readonly [string, string];

/** What a view shows on each position channel that has a window. A channel with none shows its whole range. */
export interface ViewWindow {
  readonly x?: WindowBounds;
  readonly y?: WindowBounds;
}

/**
 * What a `navigate` asks for: per channel, the bounds to show, or `null` to
 * show the whole range again. A channel left out keeps the window it has.
 */
export interface WindowAsk {
  readonly x?: WindowBounds | null;
  readonly y?: WindowBounds | null;
}

/** One stored channel: the column it showed when the window was set, and the bounds. */
export interface StoredChannel {
  readonly field: string;
  readonly lo: number | string;
  readonly hi: number | string;
}

/** The whole stored window of one view, as the record holds it. */
export type StoredWindow = Readonly<Partial<Record<WindowChannel, StoredChannel>>>;

/** The layout prop a window is stored under, inside its scope. */
export const WINDOW_FIELD = 'window';

const SCOPE_PREFIX = 'window:';

/** The layout scope a view's window lands under: `window:<viewId>`. */
export function windowScope(viewId: string): string {
  return `${SCOPE_PREFIX}${viewId}`;
}

/** The `viewId` a window commit lands under: `layout:window:<viewId>`. */
export function windowLayoutId(viewId: string): string {
  return `${LAYOUT_VIEW_PREFIX}${windowScope(viewId)}`;
}

/**
 * The stored value, written in one fixed order (channels x then y; keys field,
 * lo, hi), so the same window is always the same bytes.
 */
export function encodeWindow(stored: StoredWindow): string {
  const out: Record<string, StoredChannel> = {};
  for (const channel of WINDOW_CHANNELS) {
    const entry = stored[channel];
    if (entry !== undefined) out[channel] = { field: entry.field, lo: entry.lo, hi: entry.hi };
  }
  return JSON.stringify(out);
}

/**
 * Read a stored value back. `undefined` when it is not one this module wrote
 * (a host can land any string under a layout scope by hand): the caller serves
 * that as no window plus a note, never as a guessed range.
 */
export function parseWindow(text: string): StoredWindow | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isPlainObject(raw)) return undefined;
  const out: Partial<Record<WindowChannel, StoredChannel>> = {};
  for (const [key, entry] of Object.entries(raw)) {
    if (!isWindowChannel(key)) return undefined;
    if (!isPlainObject(entry) || Object.keys(entry).length !== 3) return undefined;
    const { field, lo, hi } = entry as Record<string, unknown>;
    if (typeof field !== 'string' || field.length === 0) return undefined;
    // shape only: each channel's bounds are judged on their own (`./windowAsk.ts` · `judgeWindowChannel`)
    if (boundsShape([lo, hi]) === undefined) return undefined;
    out[key] = { field, lo: lo as number | string, hi: hi as number | string };
  }
  return out;
}

/* The projection of a stored window onto what a view serves is the judge's (`./windowAsk.ts` · `windowOfView`): one set of rules on both sides. */

/**
 * Lay an act's channels over the stored window: bounds replace, `null` removes,
 * a channel the act left out keeps what it had.
 */
export function mergeWindow(stored: StoredWindow, set: Readonly<Partial<Record<WindowChannel, StoredChannel | null>>>): StoredWindow {
  const out: Partial<Record<WindowChannel, StoredChannel>> = { ...stored };
  for (const channel of WINDOW_CHANNELS) {
    if (!(channel in set)) continue;
    const entry = set[channel];
    if (entry === null || entry === undefined) delete out[channel];
    else out[channel] = entry;
  }
  return out;
}

/**
 * The SHAPE of a pair of bounds: `'number'` for two finite numbers, `'date'`
 * for two strings, `undefined` for anything else. Shape only — whether the
 * strings name moments and the low end comes first is {@link boundsIssue}'s,
 * asked per channel, so one bad channel never costs a stored window its other.
 */
export function boundsShape(bounds: unknown): 'number' | 'date' | undefined {
  if (!Array.isArray(bounds) || bounds.length !== 2) return undefined;
  const [lo, hi] = bounds as unknown[];
  if (typeof lo === 'number' && typeof hi === 'number') return Number.isFinite(lo) && Number.isFinite(hi) ? 'number' : undefined;
  return typeof lo === 'string' && typeof hi === 'string' ? 'date' : undefined;
}

/**
 * What is wrong with bounds of a right shape ({@link boundsShape}), in words,
 * or `null` when the channel can take them. Two numbers: the low end strictly
 * first. Two dates: each end names a moment by the rule a `filter` range reads
 * its ends by — an end it refuses is refused in the range's own words
 * (`../data/rangeEnd.ts` · `newRangeIssue`) — and the low end strictly first
 * by that rule's exact order (`momentOrder`, digits below a millisecond and
 * all). The window door and the history sentence both say these words.
 */
export function boundsIssue(channel: WindowChannel, lo: number | string, hi: number | string): string | null {
  if (typeof lo === 'number' && typeof hi === 'number') {
    return lo < hi ? null : `the ${channel} window needs its low end first: [${lo}, ${hi}] is not lo < hi`;
  }
  const names = (at: 0 | 1): string => `the ${at === 0 ? 'low' : 'high'} end of the ${channel} window`;
  const unread = newRangeIssue([lo, null], names) ?? newRangeIssue([null, hi], names);
  if (unread !== null) return unread;
  return momentOrder(lo, hi)! < 0 ? null : `the ${channel} window needs its earlier date first: ["${lo}", "${hi}"] is not lo < hi`;
}

export function isWindowChannel(key: string): key is WindowChannel {
  return (WINDOW_CHANNELS as readonly string[]).includes(key);
}

/** An object `JSON.parse` made: never an array, never null. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
