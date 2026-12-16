import { measureText, numberText } from '../primitives/amount.js';
import type { ChartAccessSnapshot } from './source.js';

/** One final observation per burst. Ignore geometry and transient hover. */
export function announceChange(previous: ChartAccessSnapshot, next: ChartAccessSnapshot) {
  const { title, rows, summary, unit } = next;
  if (!rows) return title + '. ' + summary + ' Measured values unavailable.';
  if (!previous.rows || unit !== previous.unit || previous.rows.length !== rows.length) {
    return title + '. ' + summary + ' Data table updated.';
  }
  const changed = rows.filter((row, i) => {
    const before = previous.rows![i]!;
    return before.label !== row.label || before.measure !== row.measure || before.outline !== row.outline;
  });
  if (!changed.length) return title + '. ' + summary;
  if (changed.length > 1) return title + '. ' + numberText(changed.length) + ' table rows changed.';
  const row = changed[0]!;
  const state = row.outline === 'none' ? 'No outline' : row.outline;
  const subject = title === row.label ? title : title + '. ' + row.label;
  return subject + ', ' + measureText(row, unit) + '. ' + state + '.';
}
