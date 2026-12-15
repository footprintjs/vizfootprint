/** Only the aggregate and the outline the chart drew. No source cells or row ids. */
export interface ScreenBar {
  readonly label: string;
  readonly measure: number;
  readonly outline: 'selected' | 'excluded' | 'none';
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
