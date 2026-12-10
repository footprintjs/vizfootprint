/**
 * THE ONE JUDGE OF A WINDOW, on both sides of the record.
 *
 * WRITE SIDE: what a `navigate` with `window` may ask, judged before anything
 * moves (law 1). The ask is read ONCE into plain data by the library's reader
 * for caller input (`../meaning/readData.ts`: own data properties only, no
 * getter called, a throwing Proxy a sentence), and that copy is what is judged
 * and stored — a value that answers differently when asked again cannot pass
 * the judge with one answer and land another.
 *
 * READ SIDE: a stored window is judged by the SAME rules before it is served
 * ({@link windowOfView}), because a record can come from a replay or another
 * writer. A stored channel the rules refuse is never served as `window`: the
 * view shows its whole range and `windowNote` says why.
 *
 * The rules, per channel, in this order:
 *
 * 1. the channel is `x` or `y`, and its value is `[lo, hi]` or `null`;
 * 2. `null` (show the whole range again) needs nothing more — unless the view
 *    can have no window on either channel, when it is refused as a set is;
 * 3. the view is not drawn in layers (a window on a layered view is not in
 *    this version);
 * 4. the view binds a column on that channel — except a histogram's count axis,
 *    which binds none and is refused by rule 6's reason;
 * 5. that column's type (`ColumnFacet.type`) is `'number'` or `'date'`: a
 *    category axis has no window in this version;
 * 6. the honesty rule of `../encoding/frame.ts` (`ZERO_ANCHORED_KINDS`, asked
 *    through its one owner `zeroAnchorsChannel`): a bar's, a histogram's and a
 *    box's extent is read from zero, so a window on the axis that extent is read
 *    on is refused; a line or a point chart may zoom;
 * 7. the bounds are of the column's kind — two finite numbers, or two date
 *    strings that name a moment by the rule a `filter` range reads its ends by
 *    (`../data/rangeEnd.ts` · `momentOf`; an end a range would refuse is
 *    refused in the range's words) — and the low end comes strictly first.
 *
 * What this judge does NOT know: which channels the chart on screen can draw.
 * That is the renderer's (`canPanZoom`), and no route carries it to the session
 * today, so a window the session accepts is the range the view was ASKED to
 * show; a chart that cannot draw it says so on screen.
 */
import { newRangeIssue } from '../data/rangeEnd.js';
import type { ColumnType } from '../data/types.js';
import { zeroAnchorsChannel } from '../encoding/index.js';
import { Problems } from '../meaning/problems.js';
import { readFields, readList, UNREAD } from '../meaning/readData.js';
import { WINDOW_CHANNELS, boundsKind, parseWindow, type StoredChannel, type WindowBounds, type WindowChannel } from './viewWindow.js';

/** What the session knows about the view, handed to the judge. */
export interface WindowContext {
  readonly viewId: string;
  /** The kind the definition declares for the view; absent when it declares no encoding. */
  readonly chartKind?: string;
  /** True for a view drawn in layers (a frame): it has no window in this version. */
  readonly layered?: boolean;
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

/** An ask read as plain data: per channel named, two bounds as they were read, or `null`. */
type PlainAsk = ReadonlyMap<WindowChannel, readonly [unknown, unknown] | null>;

const PAIR_WORDS = (channel: WindowChannel) => ({ subject: `the ${channel} window`, path: `window.${channel}`, one: 'bound', many: 'bounds' });

/**
 * Read the caller's ask ONCE, as data: a plain object holding only `x` / `y`,
 * each `null` or a plain list of two. Every property is asked for once; no
 * getter is called. Answers the plain copy, or the first problem as a refusal.
 */
export function readWindowAsk(ask: unknown): PlainAsk | WindowRefusal {
  const problems = new Problems();
  const fields = readFields(ask, WINDOW_CHANNELS, { noun: 'window' }, 'the window', problems);
  const plain = new Map<WindowChannel, readonly [unknown, unknown] | null>();
  if (fields !== undefined) {
    for (const channel of WINDOW_CHANNELS) {
      if (!fields.has(channel)) continue;
      const value = fields.get(channel);
      if (value === UNREAD) continue; // already a problem
      if (value === null) {
        plain.set(channel, null);
        continue;
      }
      const items = readList(value, 2, PAIR_WORDS(channel), problems);
      if (items === undefined) continue;
      if (items.length !== 2) {
        problems.add(`the ${channel} window is [lo, hi], or null to show the whole ${channel} range`);
        continue;
      }
      plain.set(channel, [items[0]!.value, items[1]!.value]);
    }
  }
  const [first] = problems.sentences();
  if (first !== undefined) return { refusal: `${first}; a window names x and/or y, each [lo, hi] or null to show the whole range`, target: 'window' };
  if (plain.size === 0) return { refusal: 'a window names at least one channel: x or y', target: 'window' };
  return plain;
}

/** Judge an ask: read it once ({@link readWindowAsk}), then judge that copy, channel by channel. */
export function judgeWindowAsk(ask: unknown, ctx: WindowContext): WindowRefusal | { readonly set: WindowSet } {
  const plain = readWindowAsk(ask);
  if ('refusal' in plain) return plain;
  const set: Partial<Record<WindowChannel, StoredChannel | null>> = {};
  for (const [channel, bounds] of plain) {
    if (bounds === null) {
      // a reset on a view that can have no window at all is refused as a set is; on a view that can have one,
      // a reset of a channel that cannot is a reset of nothing (a host sends the whole window, null where it shows none)
      const refused = channelRefusal(channel, ctx);
      if (refused !== undefined && WINDOW_CHANNELS.every((other) => channelRefusal(other, ctx) !== undefined)) return refused;
      set[channel] = null;
      continue;
    }
    const judged = judgeWindowChannel(channel, bounds, ctx);
    if ('refusal' in judged) return judged;
    set[channel] = judged;
  }
  return { set };
}

/**
 * One channel's bounds against the view: rules 3–7. Shared by the door and by
 * {@link windowOfView}, so a stored window passes exactly what an ask passes.
 */
export function judgeWindowChannel(channel: WindowChannel, bounds: readonly [unknown, unknown], ctx: WindowContext): WindowRefusal | StoredChannel {
  const refused = channelRefusal(channel, ctx);
  if (refused !== undefined) return refused;
  const field = ctx.bindings[channel]!;
  const type = ctx.typeOf(field);
  const got = boundsKind(bounds);
  const [lo, hi] = bounds;
  if (type === 'number' && got !== 'number') {
    return typeof lo === 'number' && typeof hi === 'number' && Number.isFinite(lo) && Number.isFinite(hi)
      ? { refusal: `the ${channel} window needs its low end first: [${lo}, ${hi}] is not lo < hi`, target: field }
      : { refusal: `the ${channel} window on "${field}" takes two finite numbers, low end first`, target: field };
  }
  if (type === 'date' && got !== 'date') {
    if (typeof lo !== 'string' || typeof hi !== 'string') return { refusal: `the ${channel} window on "${field}" takes two dates (ISO-8601 strings, as a filter range takes), earlier first`, target: field };
    const unread = dateEndIssue(channel, lo, 0) ?? dateEndIssue(channel, hi, 1);
    return { refusal: unread ?? `the ${channel} window needs its earlier date first: ["${lo}", "${hi}"] is not lo < hi`, target: field };
  }
  return { field, lo: lo as number | string, hi: hi as number | string };
}

/**
 * One end of a date window as a range would judge it, in the range's own words
 * (`../data/rangeEnd.ts` · `newRangeIssue`, asked of that end alone), or `null`
 * when it names a moment. So a window and a `filter` refuse `"Jan 5 2020"` with
 * one sentence.
 */
function dateEndIssue(channel: WindowChannel, end: string, at: 0 | 1): string | null {
  const names = (side: 0 | 1): string => `the ${side === 0 ? 'low' : 'high'} end of the ${channel} window`;
  return newRangeIssue(at === 0 ? [end, null] : [null, end], names);
}

/** Rules 3–6: can this channel of this view have a window at all? `undefined` when it can. */
function channelRefusal(channel: WindowChannel, ctx: WindowContext): WindowRefusal | undefined {
  if (ctx.layered === true) return layeredRefusal(ctx.viewId);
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
  return undefined;
}

/** What a view serves about its window: the window it was asked to show, and a sentence when a stored one is not applied. */
export interface WindowProjection {
  readonly window?: { readonly x?: WindowBounds; readonly y?: WindowBounds };
  readonly windowNote?: string;
}

/**
 * THE ONE PROJECTION of the layout fold into what a view serves. `stored` is
 * the fold's value for the view's window prop (absent when none was ever set).
 * Each stored channel is served only when the view still shows the column it
 * was set on AND the judge accepts it now; otherwise the view shows that
 * channel's whole range and `windowNote` says why.
 */
export function windowOfView(stored: string | undefined, ctx: WindowContext): WindowProjection {
  if (stored === undefined) return {};
  const parsed = parseWindow(stored);
  if (parsed === undefined) {
    return { windowNote: 'a window is recorded for this view that this version cannot read, so the view shows its whole range' };
  }
  // not called `window`: `openSession` reaches this module, and refuses a reach for the screen global by that name
  const shown: { x?: WindowBounds; y?: WindowBounds } = {};
  const notes: string[] = [];
  for (const channel of WINDOW_CHANNELS) {
    const entry = parsed[channel];
    if (entry === undefined) continue;
    const now = ctx.bindings[channel];
    if (now !== entry.field) {
      notes.push(now === undefined
        ? `the ${channel} window was set on "${entry.field}"; ${channel} shows no column now, so it is not applied`
        : `the ${channel} window was set on "${entry.field}"; ${channel} shows "${now}" now, so it is not applied`);
      continue;
    }
    const judged = judgeWindowChannel(channel, [entry.lo, entry.hi], ctx);
    if ('refusal' in judged) notes.push(`the ${channel} window recorded for this view is not one it can take (${judged.refusal}), so it is not applied`);
    else shown[channel] = [judged.lo, judged.hi] as WindowBounds;
  }
  return {
    ...(Object.keys(shown).length > 0 ? { window: shown } : {}),
    ...(notes.length > 0 ? { windowNote: notes.join('; ') } : {}),
  };
}

/**
 * A recorded window as an ask for the window door, so a bring-over (or an
 * adopted path) re-lands it through the one judge and never around it. The
 * record holds the WHOLE window, so a channel it does not hold is asked back to
 * its whole range — but only where the target holds one (a reset of nothing is
 * no ask). A channel the record set on another column than the target shows is
 * refused: those bounds are a range of a different column. `ask` is absent
 * when there is nothing to ask.
 */
export function askOfRecorded(recorded: string, held: string | undefined, bindings: Readonly<Record<string, string>>): WindowRefusal | { readonly ask?: Partial<Record<WindowChannel, WindowBounds | null>> } {
  const parsed = parseWindow(recorded);
  if (parsed === undefined) return { refusal: 'the window in this step is not one this version can read, so it cannot be brought over', target: 'window' };
  const heldNow = held === undefined ? undefined : parseWindow(held);
  const ask: Partial<Record<WindowChannel, WindowBounds | null>> = {};
  for (const channel of WINDOW_CHANNELS) {
    const entry = parsed[channel];
    if (entry === undefined) {
      if (heldNow?.[channel] !== undefined) ask[channel] = null;
      continue;
    }
    const now = bindings[channel];
    if (now !== entry.field) {
      return {
        refusal: `the ${channel} window in this step was set on "${entry.field}"; ${channel} shows ${now === undefined ? 'no column' : `"${now}"`} here, so it cannot be brought over`,
        target: entry.field,
      };
    }
    ask[channel] = [entry.lo, entry.hi] as WindowBounds;
  }
  return Object.keys(ask).length > 0 ? { ask } : {};
}

function layeredRefusal(viewId: string): WindowRefusal {
  return { refusal: `view "${viewId}" is drawn in layers; a window on a layered view is not in this version`, target: viewId };
}

function zeroSentence(kind: string, channel: WindowChannel, what: string): string {
  return `a ${kind} is read from zero: a window on its ${channel} axis (${what}) would cut the baseline and overstate the differences; a line or a point chart may zoom`;
}
