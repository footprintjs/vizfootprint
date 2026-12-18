import { columnTitle, isolate } from 'vizfootprint/def';

/** Values supplied at the displayed grain. Fields stay fixed to the supplied measurement. */
export interface ChartMeasurement {
  readonly statistic: string;
  readonly unit: string;
  readonly scope: string;
  readonly window: string;
}

/** The same measurement qualifies the plot, its brush and the committed description. */
export function measurementWords(measurement?: ChartMeasurement) {
  if (!measurement) return '';
  const { statistic, unit, scope, window } = measurement;
  return ` · ${columnTitle({ field: statistic, unit })} · ${isolate(scope)} · ${isolate(window)}`;
}

/** Scope, time and even a statistic label can contain source values. Never spread a host result. */
export function measurementDetails(measurement: ChartMeasurement | undefined, includeValues: boolean) {
  if (!measurement || !includeValues) return {};
  const { statistic, scope, window } = measurement;
  return { statistic, scope, window };
}
