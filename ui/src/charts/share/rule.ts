/**
 * THE RULE: what a chart knows about the highlighted part of each of its marks.
 * One function for every chart that draws one (`sharesOf`), so a bar and a
 * histogram bin can never read the same input two ways.
 */
import { numberText } from '../../primitives/amount.js';

/**
 * One mark's highlighted part.
 *  - `none`: nothing to say. The chart's highlight is not live, or this mark's
 *    total is a number at or below zero, so there is nothing a part could be of.
 *  - `known`: the host sent a number from 0 to the total. Zero is known. A
 *    part the words print equal to the total (`countText`) IS the total.
 *  - `unknown`: the highlight is live and what the host sent for this mark is
 *    not such a number (absent, a string, NaN, negative, over the total), or
 *    the mark's own total is not a finite number, so no part can be read of it.
 */
export type Share =
  | { readonly state: 'none' }
  | { readonly state: 'known'; readonly part: number; readonly total: number }
  | { readonly state: 'unknown'; readonly total: unknown };

/** What a chart holds for one mark: what the host sent as its highlighted count, and the mark's total. */
export interface MarkInput {
  readonly sent: unknown;
  readonly total: unknown;
}

/** Every mark of one chart, read by the shared rule. */
export interface Shares {
  /** At least one mark carries a highlighted count. `false` = an ordinary chart: every share is `none`. */
  readonly live: boolean;
  /** One per slot handed in, in order. A slot with no mark is `none`. */
  readonly shares: readonly Share[];
  /** How many slots hold a mark. */
  readonly marks: number;
  /** How many of those marks are `unknown`. */
  readonly unknown: number;
}

const NONE: Share = { state: 'none' };

/** Whether the host sent anything at all for a mark: the input is there and is not `null`. */
function isSent(sent: unknown): boolean {
  return sent !== undefined && sent !== null;
}

/**
 * A count as words: a whole number as written, anything else to 12 significant
 * digits, which drops a float's tail (0.1 + 0.2 reads "0.3"), the thousands
 * grouped (`numberText`). It is the rule's as much as the words': two counts
 * that print the same are the same count.
 */
export function countText(n: number): string {
  return numberText(Number.isInteger(n) ? n : Number(n.toPrecision(12)));
}

/** One mark of a chart whose highlight is live. Never clamped, never read as zero. */
export function shareOf(sent: unknown, total: unknown): Share {
  // a total the chart cannot measure a part of: not known, never an ordinary mark beside live neighbours
  if (typeof total !== 'number' || !Number.isFinite(total)) return { state: 'unknown', total };
  if (total <= 0) return NONE;
  if (typeof sent !== 'number') return { state: 'unknown', total };
  // ONE reading of a float's tail, here and in the words: a part printed equal to its total is full
  if (countText(sent) === countText(total)) return { state: 'known', part: total, total };
  // one range test refuses NaN and both infinities with the rest
  return sent >= 0 && sent <= total ? { state: 'known', part: sent, total } : { state: 'unknown', total };
}

/** A chart's marks, slot by slot (`undefined` = a slot with no mark). */
export function sharesOf(slots: readonly (MarkInput | undefined)[]): Shares {
  const marks = slots.filter((slot) => slot !== undefined);
  const live = marks.some((mark) => isSent(mark.sent));
  const shares = slots.map((slot) => (live && slot !== undefined ? shareOf(slot.sent, slot.total) : NONE));
  return { live, shares, marks: marks.length, unknown: shares.filter((share) => share.state === 'unknown').length };
}

/** The row field a renderer option names, or `undefined` when it names none. Decided from the option alone, before any row exists. */
export function namedField(option: unknown): string | undefined {
  return typeof option === 'string' && option !== '' ? option : undefined;
}

/**
 * A host row's cell as a chart's highlighted-count prop takes it: nothing when
 * the row carries nothing, the number when it is one, and NaN (not a number)
 * for anything else, so a string or a boolean reaches the rule as a value that
 * was sent and cannot be read, never as an absence and never as zero.
 */
export function sentCount(cell: unknown): number | undefined {
  if (!isSent(cell)) return undefined;
  return typeof cell === 'number' ? cell : Number.NaN;
}
