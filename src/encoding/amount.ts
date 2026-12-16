/**
 * AN AMOUNT AS A PERSON READS IT, one owner of how a number and its unit are written.
 *
 *   3775            3,775             the thousands are grouped, the same way on every machine
 *   3775, flights   3,775 flights     a unit that is a word follows a space
 *   13.3, %         13.3%             a percent, a per mille or a degree sign stands against its number
 *   13.3, % of x    13.3% of x        and the words behind that sign follow it
 *
 * The digits are the number's own (`String`), every one of them: nothing is rounded here. It is words for
 * people only. An agent, a record and a press carry the number itself. And they are for amounts only: a
 * place on an axis (a tick, a bin's edge, a reference line) keeps the axis's format, so a year reads `2019`.
 *
 * The unit is a person's word, kept as it is written. It is read by the two rules a column's title reads it
 * by (`columnTitle.ts`): a unit nobody can see is none, and one with a direction of its own is isolated, so it
 * cannot turn the number or the words after it round.
 */
import { isolate } from '../name/isolate.js';
import { visible } from '../name/visible.js';

/** A number with its thousands grouped. Anything that is no plain decimal (`1e+21`, `NaN`) is written as it is. */
export function numberText(value: number): string {
  const [whole, ...fraction] = String(value).split('.');
  return [whole!.replace(/\B(?=(?:\d{3})+$)/g, ','), ...fraction].join('.');
}

/** The sign a unit starts with, which stands against its number (`%`, `‰`, `°C`), else nothing: a bare value has room for `13.3%`, not for `% of flights`. */
export function unitSign(unit: string | undefined): string {
  return unit === undefined ? '' : /^(?:[%‰°]\S*)?/.exec(unit)![0];
}

/** A number already written, with its unit after it. */
export function withUnit(text: string, unit: string | undefined): string {
  return visible(unit) ? `${text}${unitSign(unit) === '' ? ' ' : ''}${isolate(unit)}` : text;
}

/** A number and its unit: `3,775 flights`, `13.3%`. */
export function amountText(value: number, unit?: string): string {
  return withUnit(numberText(value), unit);
}
