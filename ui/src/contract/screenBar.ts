/** Only the aggregate and the outline the chart drew. No source cells or row ids. */
export interface ScreenBar {
  readonly label: string;
  readonly measure: number;
  readonly outline: 'selected' | 'excluded' | 'none';
  /**
   * The chart writes this number with its plain digits: a place on an axis (a
   * scatter's point, a reference line) or a table's cell, so a year is read out
   * as `2008`. Without it the number is an amount, and is read out as `3,775`.
   */
  readonly plain?: boolean;
}

/** Read each display fact once, and nothing else a host's row may carry. */
export function copyBar({ label, measure, outline, plain }: ScreenBar): ScreenBar {
  return { label, measure, outline, ...(plain === true && { plain }) };
}

export const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** Both bar and mark ports accept host-provided rows. Check even the
 * off-page labels, because the locator searches the entire chart. */
export function invalidRows(rows: readonly ScreenBar[]) {
  const labels = new Set<string>();
  for (const { label, measure, outline } of rows) {
    if (!text(label) || !Number.isFinite(measure) || !['none', 'selected', 'excluded'].includes(outline)) return 'unsupported';
    if (labels.has(label)) return 'ambiguous';
    labels.add(label);
  }
  return undefined;
}
