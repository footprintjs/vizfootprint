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
