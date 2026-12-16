/**
 * AN AMOUNT AS A PERSON READS IT, one owner of how a chart writes a number and its unit.
 *
 *   3775            3,775             the thousands are grouped, the same way on every machine
 *   3775, flights   3,775 flights     a unit that is a word follows a space
 *   13.3, %         13.3%             a percent, a per mille or a degree sign stands against its number
 *
 *   13.3, % of x    13.3% of x        and the words behind that sign follow it
 *
 * The digits are the number's own (`String`), every one of them. Only a mean the chart itself worked out is
 * rounded (`meanText`). It is words for people only. An agent, a record and a press carry the number itself.
 * And they are for amounts only: a place on an axis (a tick, a bin's edge, a reference line) keeps the axis's
 * format, so a year reads `2019`.
 */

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
  return unit === undefined || unit === '' ? text : `${text}${unitSign(unit) === '' ? ' ' : ''}${unit}`;
}

/** A number and its unit: `3,775 flights`, `13.3%`. */
export function amountText(value: number, unit?: string): string {
  return withUnit(numberText(value), unit);
}

/** A mean a chart worked out, to two decimals, or to three digits below one, so a small mean is never read as zero. */
function roundedMean(mean: number): number {
  return Math.abs(mean) < 1 ? Number(mean.toPrecision(3)) : Math.round(mean * 100) / 100;
}

/** That mean as it is written. */
export const meanText = (mean: number): string => numberText(roundedMean(mean));

/**
 * What a drawn mark measures, with its unit, the way its chart writes it: an amount, or a number with its plain
 * digits (`ScreenBar.plain`); either one rounded where the chart worked it out as a mean (`ScreenBar.mean`).
 */
export function measureText({ measure, plain, mean }: { readonly measure: number; readonly plain?: boolean; readonly mean?: boolean }, unit?: string): string {
  const value = mean ? roundedMean(measure) : measure;
  return plain ? withUnit(String(value), unit) : amountText(value, unit);
}
