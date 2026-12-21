import { useMemo } from 'react';
import { aggregateChartRows, type ObservationFields } from 'vizfootprint/data';
import type { VizBarProps } from '../barProps.js';
import { selectedDateBar } from './dateBars.js';

export type RawBarProps = Omit<VizBarProps, 'data' | 'field' | 'undrawn' | 'groupField' | 'measurement'>
  & ObservationFields & { readonly data: readonly object[] };

export function useBarRows(input: RawBarProps | VizBarProps): { props: VizBarProps; aggregate?: string; omitted?: number } {
  const raw = 'x' in input && input.x !== undefined ? input : undefined;
  const x = raw && (raw.encoding?.category ?? raw.encoding?.x ?? raw.x);
  const y = raw && (raw.encoding?.y ?? raw.y);
  const projection = useMemo(() => x === undefined ? undefined :
    aggregateChartRows(input.data, { x, y, idField: raw?.idField, aggregate: raw?.aggregate }),
    [input.data, x, y, raw?.idField, raw?.aggregate]);
  if (!projection) return { props: input as VizBarProps };
  const measure = y === undefined ? undefined
    : projection.aggregate === 'count' ? { field: y, label: 'count' }
    : input.measure?.field === y ? input.measure : { field: y, label: projection.aggregate + ' ' + y };
  const selected = input.selected === undefined ? selectedDateBar(input.selection, x!, projection.data) : input.selected;
  return { ...projection, props: { ...input, data: projection.data, measure, field: x, selected } as VizBarProps };
}
