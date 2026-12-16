import { amountText } from 'vizfootprint/def';
import { displayValues } from '../../dashboardCharts/marks.js';
import type { WorkspaceFigure } from './citation.js';

/** Only compute a signed difference for a fully verified, compatible pair. */
export function comparison(figures: readonly (WorkspaceFigure | undefined)[]): string | undefined {
  const [a, b] = figures;
  if (figures.length !== 2 || !a || !b) return;
  if (a.measure !== b.measure) return 'The measures differ, so no difference is shown.';
  if (a.unit !== b.unit) return 'The units differ, so no difference is shown.';
  if (a.period !== b.period) return 'The periods differ, so no difference is shown.';
  const difference = b.value - a.value;
  if (!Number.isFinite(difference)) return 'The difference exceeds the numeric range.';
  const shown = displayValues([difference]).get(difference)!;
  return `Second minus first ${shown === difference ? '=' : '≈'} ${amountText(shown, a.unit)}`;
}
