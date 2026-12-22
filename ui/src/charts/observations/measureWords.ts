import { titleIsDeclared } from 'vizfootprint/def';
import type { ChartAggregate } from 'vizfootprint/data';
import type { VizBarProps } from '../barProps.js';
import { axisTitleOf } from '../axisTitle.js';

/**
 * What a chart of source rows measures, in the words of its title, axis and marks.
 * The statistic is always part of them. A count has none to add to `given`, the
 * caller's own label. A label with nothing a reader can see names nothing.
 */
export function measureWords(aggregate: ChartAggregate, y: string | undefined, given: string | undefined, { columns, fieldLabels }: Pick<VizBarProps, 'columns' | 'fieldLabels'>): string {
  const counts = aggregate === 'count';
  const own = titleIsDeclared({ field: '', label: given }) ? given : undefined;
  if (counts && own) return own;
  if (!y) return aggregate;
  // (a count is a number of readings, never an amount in the column's unit)
  return `${aggregate} ${axisTitleOf(y, columns, own, fieldLabels, counts ? '' : undefined).text}`;
}
