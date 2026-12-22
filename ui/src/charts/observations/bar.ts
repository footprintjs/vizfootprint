import { useMemo } from 'react';
import { aggregateChartRows, type ObservationFields } from 'vizfootprint/data';
import type { VizBarProps } from '../barProps.js';
import { measureWords } from './measureWords.js';

export type RawBarProps = Omit<VizBarProps, 'data' | 'field' | 'undrawn' | 'groupField' | 'measurement'>
  & ObservationFields & { readonly data: readonly object[] };

/** A bar chart's props, and what only source rows have: `raw`, absent for prepared bars. */
export function useBarRows(input: RawBarProps | VizBarProps) {
  const raw = 'x' in input && input.x !== undefined ? input : undefined;
  const x = raw && (raw.encoding?.category ?? raw.encoding?.x ?? raw.x);
  const y = raw && (raw.encoding?.y ?? raw.y);
  const projection = useMemo(() => x === undefined ? undefined :
    aggregateChartRows(input.data, { x, y, idField: raw?.idField, aggregate: raw?.aggregate }),
    [input.data, x, y, raw?.idField, raw?.aggregate]);
  if (!projection) return { props: input as VizBarProps };
  const { data, aggregate, omitted, leftOut } = projection;
  // a measure of another column is what the chart showed before its y was bound again
  const own = !y || input.measure?.field === y ? input.measure : undefined;
  const words = measureWords(aggregate, y, own?.label, input);
  // a count of rows measures no column, so it names none
  const measure = y ? { field: y, label: words, unit: aggregate === 'count' ? undefined : own?.unit } : undefined;
  return { props: { ...input, data, measure, field: x } as VizBarProps, raw: { aggregate, omitted, leftOut, words } };
}
