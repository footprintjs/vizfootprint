/**
 * THE ROWS THAT DRAW NOTHING, IN WORDS — one clause per reason that counted a
 * row, in the order of `UndrawnRows`, so a caption or an accessible name says
 * what the picture leaves out instead of leaving it out quietly.
 *
 * The `notANumber` clause names only the kinds the axis takes, so the caller
 * says which (`takes`): a scatter places numbers, a line's run numbers or
 * dates, a histogram the one kind of its domain. Not said, the clause names no
 * kind at all rather than one the axis does not take.
 */
import { numberText } from '../../primitives/amount.js';
import type { UndrawnReason, UndrawnRows } from './types.js';

/** The kinds of value an axis places: what a `notANumber` row failed to be. */
export type AxisTakes = 'number' | 'date' | 'number or date';

const PLACED: Readonly<Record<AxisTakes, string>> = {
  number: 'cannot be placed as a number',
  date: 'cannot be placed as a date',
  'number or date': 'cannot be placed as a number or a date',
};
const UNNAMED = 'cannot be placed on the axis';

const ONE: Readonly<Record<Exclude<UndrawnReason, 'notANumber'>, string>> = {
  filtered: 'is kept out by a selection',
  noValue: 'has no value to draw',
  outside: 'lies outside the axis',
};
const MANY: Readonly<Record<Exclude<UndrawnReason, 'notANumber'>, string>> = {
  filtered: 'are kept out by a selection',
  noValue: 'have no value to draw',
  outside: 'lie outside the axis',
};
const ORDER: readonly UndrawnReason[] = ['filtered', 'noValue', 'notANumber', 'outside'];

export interface UndrawnWordsOptions {
  /** Reasons a host says elsewhere (a selection's count, say), left out of the sentence. */
  readonly without?: readonly UndrawnReason[];
  /** The kinds the door's axis places, named in the `notANumber` clause. Absent: no kind is named. */
  readonly takes?: AxisTakes;
}

function clause(reason: UndrawnReason, count: number, takes: AxisTakes | undefined): string {
  if (reason !== 'notANumber') return (count === 1 ? ONE : MANY)[reason];
  return `${count === 1 ? 'holds' : 'hold'} a value that ${takes === undefined ? UNNAMED : PLACED[takes]}`;
}

/**
 * `"3 rows draw nothing: 2 have no value to draw, 1 lies outside the axis"`,
 * or `undefined` when every row is drawn.
 */
export function undrawnWords(undrawn: UndrawnRows, options: UndrawnWordsOptions = {}): string | undefined {
  const without = options.without ?? [];
  const said = ORDER.filter((reason) => undrawn[reason] > 0 && !without.includes(reason));
  if (said.length === 0) return undefined;
  const total = said.reduce((sum, reason) => sum + undrawn[reason], 0);
  const parts = said.map((reason) => `${numberText(undrawn[reason])} ${clause(reason, undrawn[reason], options.takes)}`);
  return `${numberText(total)} ${total === 1 ? 'row draws' : 'rows draw'} nothing: ${parts.join(', ')}`;
}
