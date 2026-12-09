/**
 * A VIEW'S WINDOW: the range of a position channel (`x`, `y`) the view shows.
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
 * prices laid over weights) and the view says so in {@link WindowProjection.windowNote}.
 *
 * Plotly calls this the axis `range` and ECharts the data window; here `filter`
 * already owns the word range, so the word is window.
 */
import { LAYOUT_VIEW_PREFIX } from '../branches/index.js';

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
    const bounds = [lo, hi];
    if (boundsKind(bounds) === undefined) return undefined;
    out[key] = { field, lo: lo as number | string, hi: hi as number | string };
  }
  return out;
}

/** What a view serves about its window: the window it shows, and a sentence when a stored one is not applied. */
export interface WindowProjection {
  readonly window?: ViewWindow;
  readonly windowNote?: string;
}

/**
 * THE ONE PROJECTION of the layout fold into what a view shows. `stored` is the
 * fold's value for the view's window prop (absent when none was ever set);
 * `bindings` is what the view shows on each channel now.
 */
export function windowOfView(stored: string | undefined, bindings: Readonly<Record<string, string>>): WindowProjection {
  if (stored === undefined) return {};
  const parsed = parseWindow(stored);
  if (parsed === undefined) {
    return { windowNote: 'a window is recorded for this view that this version cannot read, so the view shows its whole range' };
  }
  // not called `window`: this module is reached by `openSession`, which refuses a reach for the screen global by that name
  const shown: { x?: WindowBounds; y?: WindowBounds } = {};
  const notes: string[] = [];
  for (const channel of WINDOW_CHANNELS) {
    const entry = parsed[channel];
    if (entry === undefined) continue;
    const now = bindings[channel];
    if (now === entry.field) {
      shown[channel] = [entry.lo, entry.hi] as WindowBounds;
    } else {
      notes.push(now === undefined
        ? `the ${channel} window was set on "${entry.field}"; ${channel} shows no column now, so it is not applied`
        : `the ${channel} window was set on "${entry.field}"; ${channel} shows "${now}" now, so it is not applied`);
    }
  }
  return {
    ...(Object.keys(shown).length > 0 ? { window: shown } : {}),
    ...(notes.length > 0 ? { windowNote: notes.join('; ') } : {}),
  };
}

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
 * Which kind of bounds a pair is: `'number'` for two finite numbers, low end
 * strictly first; `'date'` for two date strings `Date.parse` reads, earlier
 * instant first; `undefined` for anything else.
 */
export function boundsKind(bounds: unknown): 'number' | 'date' | undefined {
  if (!Array.isArray(bounds) || bounds.length !== 2) return undefined;
  const [lo, hi] = bounds as unknown[];
  if (typeof lo === 'number' && typeof hi === 'number') {
    return Number.isFinite(lo) && Number.isFinite(hi) && lo < hi ? 'number' : undefined;
  }
  if (typeof lo === 'string' && typeof hi === 'string') {
    const [a, b] = [Date.parse(lo), Date.parse(hi)];
    return Number.isFinite(a) && Number.isFinite(b) && a < b ? 'date' : undefined;
  }
  return undefined;
}

export function isWindowChannel(key: string): key is WindowChannel {
  return (WINDOW_CHANNELS as readonly string[]).includes(key);
}

/** An object `JSON.parse` made: never an array, never null. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
