/**
 * THE DOOR'S RULES FOR A WINDOW: what a `navigate` with `window` may ask, judged
 * before anything moves (law 1). A pure function over what the session hands
 * in, so every refusal is one sentence the caller can read, and the table of
 * them is tested without a session.
 *
 * Judged per channel the act names, in this order:
 *
 * 1. the channel is `x` or `y`, and its value is `[lo, hi]` or `null`;
 * 2. `null` (show the whole range again) needs nothing more;
 * 3. the view binds a column on that channel — except a histogram's count axis,
 *    which binds none and is refused by rule 5's reason;
 * 4. that column's type (`ColumnFacet.type`) is `'number'` or `'date'`: a
 *    category axis has no window in this version;
 * 5. the honesty rule of `../encoding/frame.ts` (`ZERO_ANCHORED_KINDS`, asked
 *    through its one owner `zeroAnchorsChannel`): a bar's, a histogram's and a
 *    box's extent is read from zero, so a window on the axis that extent is read
 *    on is refused; a line or a point chart may zoom;
 * 6. the bounds are of the column's kind — two finite numbers, or two date
 *    strings `Date.parse` reads (the instants a `filter` range takes) — and the
 *    low end comes strictly first.
 */
import type { ColumnType } from '../data/types.js';
import { zeroAnchorsChannel } from '../encoding/index.js';
import { boundsKind, isWindowChannel, type StoredChannel, type WindowChannel } from './viewWindow.js';

/** What the session knows about the view, handed to {@link judgeWindowAsk}. */
export interface WindowContext {
  readonly viewId: string;
  /** The kind the definition declares for the view; absent when it declares no encoding. */
  readonly chartKind?: string;
  /** What the view shows on each channel now (own bindings, followed ones laid over). */
  readonly bindings: Readonly<Record<string, string>>;
  /** A column's type on the view's table, or `undefined` when the table has no such column. */
  readonly typeOf: (field: string) => ColumnType | undefined;
}

/** The act's channels, judged: each set to a stored entry, or `null` to show the whole range. */
export type WindowSet = Readonly<Partial<Record<WindowChannel, StoredChannel | null>>>;

/** A refusal: the sentence, and the name it is about (a channel or a column). */
export interface WindowRefusal {
  readonly refusal: string;
  readonly target: string;
}

export function judgeWindowAsk(ask: unknown, ctx: WindowContext): WindowRefusal | { readonly set: WindowSet } {
  if (ask === null || typeof ask !== 'object' || Array.isArray(ask)) {
    return { refusal: 'a window names x and/or y, each [lo, hi] or null to show the whole range', target: 'window' };
  }
  const keys = Object.keys(ask);
  if (keys.length === 0) return { refusal: 'a window names at least one channel: x or y', target: 'window' };
  const set: Partial<Record<WindowChannel, StoredChannel | null>> = {};
  for (const channel of keys) {
    if (!isWindowChannel(channel)) {
      return { refusal: `a window is on x or y; "${channel}" is not a position channel`, target: channel };
    }
    const bounds = (ask as Record<string, unknown>)[channel];
    if (bounds === null) {
      set[channel] = null;
      continue;
    }
    const judged = judgeChannel(channel, bounds, ctx);
    if ('refusal' in judged) return judged;
    set[channel] = judged;
  }
  return { set };
}

function judgeChannel(channel: WindowChannel, bounds: unknown, ctx: WindowContext): WindowRefusal | StoredChannel {
  if (!Array.isArray(bounds) || bounds.length !== 2) {
    return { refusal: `the ${channel} window is [lo, hi], or null to show the whole ${channel} range`, target: channel };
  }
  const kind = ctx.chartKind;
  const field = ctx.bindings[channel];
  if (field === undefined) {
    if (kind === 'histogram') return { refusal: zeroSentence(kind, channel, 'its counts'), target: channel };
    return { refusal: `view "${ctx.viewId}" shows no column on ${channel}, so it has no ${channel} window`, target: channel };
  }
  const type = ctx.typeOf(field);
  if (type === undefined || type === 'unknown') {
    return { refusal: `the type of "${field}" on ${channel} is not known, so a window on it cannot be judged`, target: field };
  }
  if (type === 'string') {
    // the session folds a string column as categories (`frameScaleOf`), whatever its cells spell; the repair for
    // a column of date strings is the def's own word for it, `columns.<field>.type: 'date'`
    return {
      refusal: `"${field}" on ${channel} is a string column: a window is on a number or a date column, and a category axis has no window (a column of date strings is a date column once the table declares its type 'date')`,
      target: field,
    };
  }
  if (type !== 'number' && type !== 'date') {
    return { refusal: `"${field}" on ${channel} is a ${type} column: a window is on a number or a date column, and a category axis has no window`, target: field };
  }
  if (zeroAnchorsChannel(kind, channel)) {
    return { refusal: zeroSentence(kind!, channel, `"${field}"`), target: field };
  }
  const got = boundsKind(bounds);
  const [lo, hi] = bounds as readonly unknown[];
  if (type === 'number' && got !== 'number') {
    return typeof lo === 'number' && typeof hi === 'number' && Number.isFinite(lo) && Number.isFinite(hi)
      ? { refusal: `the ${channel} window needs its low end first: [${lo}, ${hi}] is not lo < hi`, target: field }
      : { refusal: `the ${channel} window on "${field}" takes two finite numbers, low end first`, target: field };
  }
  if (type === 'date' && got !== 'date') {
    return typeof lo === 'string' && typeof hi === 'string' && Number.isFinite(Date.parse(lo)) && Number.isFinite(Date.parse(hi))
      ? { refusal: `the ${channel} window needs its earlier date first: ["${lo}", "${hi}"] is not lo < hi`, target: field }
      : { refusal: `the ${channel} window on "${field}" takes two dates (ISO-8601 strings, as a filter range takes), earlier first`, target: field };
  }
  return { field, lo: lo as number | string, hi: hi as number | string };
}

function zeroSentence(kind: string, channel: WindowChannel, what: string): string {
  return `a ${kind} is read from zero: a window on its ${channel} axis (${what}) would cut the baseline and overstate the differences; a line or a point chart may zoom`;
}
