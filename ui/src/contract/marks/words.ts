/**
 * THE ROWS THAT DRAW NOTHING, IN WORDS — one clause per reason that counted a
 * row, in the order of `UndrawnRows`, so a caption or an accessible name says
 * what the picture leaves out instead of leaving it out quietly.
 */
import type { UndrawnReason, UndrawnRows } from './types.js';

const ONE: Readonly<Record<UndrawnReason, string>> = {
  filtered: 'is kept out by a selection',
  noValue: 'has no value to draw',
  notANumber: 'holds a value that cannot be placed as a number or a date',
  outside: 'lies outside the axis',
};
const MANY: Readonly<Record<UndrawnReason, string>> = {
  filtered: 'are kept out by a selection',
  noValue: 'have no value to draw',
  notANumber: 'hold a value that cannot be placed as a number or a date',
  outside: 'lie outside the axis',
};
const ORDER: readonly UndrawnReason[] = ['filtered', 'noValue', 'notANumber', 'outside'];

/**
 * `"3 rows draw nothing: 2 have no value to draw, 1 lies outside the axis"`,
 * or `undefined` when every row is drawn. Pass `without` to leave reasons out
 * of the sentence a host says elsewhere (a selection's count, say).
 */
export function undrawnWords(undrawn: UndrawnRows, without: readonly UndrawnReason[] = []): string | undefined {
  const said = ORDER.filter((reason) => undrawn[reason] > 0 && !without.includes(reason));
  if (said.length === 0) return undefined;
  const total = said.reduce((sum, reason) => sum + undrawn[reason], 0);
  const parts = said.map((reason) => `${String(undrawn[reason])} ${undrawn[reason] === 1 ? ONE[reason] : MANY[reason]}`);
  return `${String(total)} ${total === 1 ? 'row draws' : 'rows draw'} nothing: ${parts.join(', ')}`;
}
