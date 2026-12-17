import { numberText } from '../../primitives/amount.js';
import type { SheetFindAnswer } from '../types.js';

/** The find strip's height, reserved out of the body's so the rows never sit under it. */
export const SHEET_FIND_HEIGHT = 30;

/** What a data layer that cannot find, and offers no sentence of its own, is saying. */
export const SHEET_CANNOT_FIND = 'this data layer cannot find';

/**
 * Where a find starts, given where the person is standing — and whether that
 * start is already a WRAP.
 *
 * "Next" means the row AFTER the one you are on, and "previous" the one before
 * it, so pressing next twice never lands on the same row twice. Both ends are
 * pre-empted here rather than left to the door: `from: -1` is a MALFORMED ask
 * (the port refuses it in words), and a person pressing "previous" on row 0
 * means "wrap to the bottom", not "show me a refusal".
 */
export function findFrom(row: number, direction: 'forward' | 'backward', count: number): { readonly from: number; readonly wrapped: boolean } {
  if (direction === 'forward') return row + 1 >= count ? { from: 0, wrapped: true } : { from: row + 1, wrapped: false };
  return row - 1 < 0 ? { from: Math.max(0, count - 1), wrapped: true } : { from: row - 1, wrapped: false };
}

/**
 * What a find answer says, in the words the readout already counts rows in.
 *
 * Three honest sentences and no fourth: nothing in the view holds the text; a
 * match, with its place among them and the row it is on; or — the race — no
 * match from here after all, with the count still stated. A wrap SAYS it
 * wrapped, because a jump backwards through the table is otherwise a surprise.
 */
export function findWords(text: string, answer: SheetFindAnswer, wrapped: 'top' | 'bottom' | null): string {
  if (answer.matches === 0) return `no cell contains \u201c${text}\u201d`;
  if (answer.position === null) return `no match from here \u00b7 ${numberText(answer.matches)} in this view`;
  // WHICH match, when the door said (it always does on a hit) — and honestly
  // vague when it did not, rather than a confident "match 0"
  const place = answer.ordinal === undefined ? `a match of ${numberText(answer.matches)}` : `match ${numberText(answer.ordinal)} of ${numberText(answer.matches)}`;
  // 1-based, the way the readout counts rows — one grid never numbers a row two ways
  const said = `${place} \u00b7 row ${numberText(answer.position + 1)}`;
  // WHICH END is the caller's fact, not a guess from the position: a forward wrap
  // restarts at the top and may still land in the middle of the table.
  return wrapped === null ? said : `${said} \u00b7 wrapped to the ${wrapped}`;
}
