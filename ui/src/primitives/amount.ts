/**
 * AN AMOUNT AS A CHART WRITES IT: `3,775 flights`, `13.3%`. The words are the library's
 * (`vizfootprint/def` · `amountText`, `src/encoding/amount.ts`), so a chart, the Studio and a page's own
 * text write a number the same way. Every file of this package takes them from here. Two things are the
 * charts' own: a mean they worked out is rounded (`meanText`), and a mark says how its number is written
 * (`measureText`).
 */
import { amountText, numberText, withUnit } from 'vizfootprint/def';

export { amountText, numberText, unitSign, withUnit } from 'vizfootprint/def';

/** A mean a chart worked out, to two decimals, or to three digits below one, so a small mean is never read as zero. */
function roundedMean(mean: number): number {
  // Larger representable values are already whole numbers. Scaling can overflow.
  if (Number.isInteger(mean)) return mean;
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
