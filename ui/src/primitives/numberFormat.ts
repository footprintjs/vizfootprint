/**
 * A LOGARITHMIC TICK'S LABEL. The linear axes round to whole numbers, which on
 * a logarithmic axis would print the 0.1 decade as "0" — a wrong axis, not a
 * short one. So: the value as written for the readable middle, exponential
 * notation once the decades run past what a reader can count zeroes in.
 */
export function logTickLabel(v: number): string {
  if (v >= 10000 || v < 0.001) return v.toExponential(0);
  return String(Number(v.toPrecision(6)));
}

/** Host display functions run on numeric tick values while the scale still places the original numbers. */
export type NumberFormat = (value: number) => string;
export interface NumericAxisOptions {
  readonly tickFormat?: Readonly<Partial<Record<'x' | 'y', NumberFormat>>>;
}

/** Names the outermost displayed ticks when the chart itself is one accessible image. */
export function tickWords(
  axis: 'x' | 'y',
  format: NumberFormat | undefined,
  ticks: readonly { readonly label: string }[],
): string {
  if (!format || !ticks.length) return '';
  const first = ticks[0]!.label;
  return ` — ${axis} axis ticks: ${first}${ticks.length === 1 ? '' : ' to ' + ticks[ticks.length - 1]!.label}`;
}

/** Date edges keep their existing spelling even when an axis has a numeric formatter. */
export function edgeText(
  value: number | string,
  format: NumberFormat | undefined,
  ordinary: (v: number | string) => string,
): string {
  return typeof value === 'number' && format ? format(value) : ordinary(value);
}
