import type { ChartDescriptionInput } from '../../chartContext/types.js';
import { measurementDetails, type ChartMeasurement } from '../measurement.js';
import type { DrawStatus } from '../markLayers/index.js';
import type { LineDotOptions } from '../lineDots/markers.js';

interface LineMarks extends LineDotOptions {
  readonly aggregate?: string;
  readonly measurement?: ChartMeasurement;
  readonly includeValues?: boolean;
  readonly nearby?: Pick<ChartDescriptionInput, 'actions' | 'details'>;
  readonly painted: number;
  readonly draw: DrawStatus;
  readonly zoomed: boolean;
  readonly hasOutside: boolean;
  readonly series: number;
  readonly data: number;
  readonly scoped: number;
  readonly contributors: number;
  readonly filtered?: number;
  readonly canEmit: boolean;
  readonly canSelect: boolean;
  readonly canHover: boolean;
  readonly canZoom: boolean;
  readonly canReencode: boolean;
}

/** Project the completed render decisions only when a chart context is mounted. */
export function describeLineMarks({
  nearby, measurement, aggregate, includeValues = true, painted, draw, zoomed, hasOutside, dots, series, data, scoped, contributors, filtered,
  canEmit, canSelect, canHover, canZoom, canReencode,
}: LineMarks): Pick<ChartDescriptionInput, 'marks' | 'partial' | 'omitted' | 'details' | 'actions'> {
  return {
    // Clipping and hidden singleton dots can each make a vertex count misleading.
    marks: draw === 'whole' && !zoomed && !hasOutside && dots !== 'none' ? painted : undefined,
    partial: draw !== 'whole' ? true : undefined,
    omitted: scoped - contributors,
    details: {
      ...nearby?.details,
      series, ...measurementDetails(measurement, includeValues),
      aggregate: measurement ? (includeValues ? measurement.statistic : 'supplied') : aggregate ?? 'mean',
      dots: dots ?? 'all', draw, zoomed,
      outsideScope: data - scoped, filtered,
    },
    actions: [
      ...(nearby?.actions ?? []),
      ...(canEmit && painted ? ['brush'] : []),
      ...(canEmit && painted && canSelect ? ['select'] : []),
      ...(canZoom ? ['zoom'] : []),
      ...(canHover && painted ? ['hover'] : []),
      ...(canReencode ? ['reencode'] : []),
    ],
  };
}
