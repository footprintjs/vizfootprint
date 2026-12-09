/**
 * THE WORDS OF A WINDOW ACT — what a `navigate` with `window` did, said plainly
 * (`../../viewWindow.ts`). A window changes what a view shows and filters
 * nothing, so every sentence says both:
 *
 * | stored window                 | words                                                              |
 * |-------------------------------|--------------------------------------------------------------------|
 * | `{ x }`                       | `showing x (price) from 60 to 80 on scatter; nothing is filtered`   |
 * | `{ x, y }`                    | `showing x (price) from 60 to 80 and y (rating) from 2 to 3 on scatter; nothing is filtered` |
 * | `{}`                          | `showing the whole range of scatter again; nothing is filtered`    |
 * | a value the codec cannot read | `a window on scatter (a value these words cannot say)`            |
 *
 * The record holds the window AFTER the act, not the change, so the words say
 * what the view shows, never "zoomed in" or "out" (law 1 of `./README.md`). A
 * caller that holds the views' labels passes them and the view is named by its
 * label; the commit log's chip names it by its id. Text from outside goes
 * through the caller's {@link Text} strategy, like every other commit's words.
 */
import { LAYOUT_VIEW_PREFIX } from '../../../branches/fold.js';
import { WINDOW_CHANNELS, WINDOW_FIELD, parseWindow, windowScope } from '../../viewWindow.js';
import type { Text } from './commitWords.js';

/** Text exactly as it came (the chip's strategy; `./commitWords.ts` · `asGiven`, spelled here so the two files do not import each other's values). */
const asGiven: Text = (text) => text;

const SCOPE = windowScope('');
const PREFIX = `${LAYOUT_VIEW_PREFIX}${SCOPE}`;

/** The view a commit's id names a window of, or `undefined` when it is not a window commit. */
export function windowViewOf(viewId: unknown, field: unknown): string | undefined {
  if (typeof viewId !== 'string' || field !== WINDOW_FIELD || !viewId.startsWith(PREFIX)) return undefined;
  const view = viewId.slice(PREFIX.length);
  return view.length > 0 ? view : undefined;
}

/** One bound: a number to six significant digits (a zoom can be narrow), a date as written. */
const boundWords = (v: number | string, text: Text): string => (typeof v === 'number' ? String(Number(v.toPrecision(6))) : text(v));

/**
 * The words of a window commit, or `undefined` when the commit is not one
 * (its id is not `layout:window:<viewId>` or its prop is not `window`). The
 * view is named by its label when `labels` holds one, else by its id.
 */
export function windowWords(
  c: { readonly viewId?: unknown; readonly field?: unknown; readonly value?: unknown },
  text: Text = asGiven,
  labels?: Readonly<Record<string, string>>,
): string | undefined {
  const say = typeof text === 'function' ? text : asGiven;
  const labelOf = (view: string): string | undefined => (labels !== null && typeof labels === 'object' && typeof labels[view] === 'string' ? labels[view] : undefined);
  return windowSentence(c, say, (view) => say(labelOf(view) ?? view));
}

/**
 * {@link windowWords} with the strategy already chosen and the view's name
 * decided by the caller (the commit log names a labelled chart as it names
 * every chart, `./commitWords.ts` · `commitBody`).
 */
export function windowSentence(
  c: { readonly viewId?: unknown; readonly field?: unknown; readonly value?: unknown },
  say: Text,
  nameOf: (view: string) => string,
): string | undefined {
  const fields = c !== null && typeof c === 'object' ? c : {};
  const view = windowViewOf(fields.viewId, fields.field);
  if (view === undefined) return undefined;
  const named = nameOf(view);
  // not called `window`: `openSession` reaches this module, and refuses a reach for the screen global by that name
  const stored = typeof fields.value === 'string' ? parseWindow(fields.value) : undefined;
  if (stored === undefined) return `a window on ${named} (a value these words cannot say)`;
  const shown = WINDOW_CHANNELS.flatMap((channel) => {
    const entry = stored[channel];
    return entry === undefined ? [] : [`${channel} (${say(entry.field)}) from ${boundWords(entry.lo, say)} to ${boundWords(entry.hi, say)}`];
  });
  if (shown.length === 0) return `showing the whole range of ${named} again; nothing is filtered`;
  return `showing ${shown.join(' and ')} on ${named}; nothing is filtered`;
}
