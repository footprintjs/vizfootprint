import { histogramCountLogRefusal } from 'vizfootprint/def';
import { FRAME_PADS } from '../../charts/VizFrame.js';
import { namedField } from '../../charts/share/index.js';
import { histogramData, histogramMark, type HistogramRendererOptions } from '../histogramMark.js';
import { groupFieldOf } from '../../charts/groups/groups.js';
import { overlaidBins, type GroupPlan } from '../../charts/groups/plan.js';
import type { ChartDomain } from '../../primitives/scales.js';
import type { RenderRow } from '../types.js';
import { reactLayer } from './bridge.js';
import { groupSeriesKey, markWords } from './grouped.js';
import { acceptAsGiven, brushScalesOf, lengthSideOf, zeroGuideChannelsOf } from './laws.js';
import type { LayeredLayerSpec } from './spec.js';

const CHANNELS = Object.freeze({ x: 'x', y: 'y' });

/**
 * A HISTOGRAM as a frame layer: its bins sit on a run of numbers whatever the
 * column, its y is its count (a length, never logarithmic), it takes neither
 * edge of a two-scale frame, and its drag lands an interval. It draws a
 * highlight only as the part its host aggregated, as `histogramRenderer` does.
 */
export const histogramLayer = reactLayer<LayeredLayerSpec>({
  kind: 'histogram',
  check: acceptAsGiven,
  facts: (spec) => ({
    channels: CHANNELS,
    x: { run: 'its bins sit on a number' },
    countY: true,
    pad: FRAME_PADS.histogram,
    brush: true,
    point: false,
    highlight: namedField(spec.highlightCountField) !== undefined,
    emissionKinds: ['interval'],
    ySide: lengthSideOf('histogram', CHANNELS),
    brushScales: brushScalesOf('histogram'),
    zeroGuideChannels: zeroGuideChannelsOf('histogram', CHANNELS),
    legendInBox: false,
    dateText: false,
    refusals: { logY: histogramCountLogRefusal },
  }),
  describe: (spec, rows, encodings) => markWords(rows.length, binGroups(spec, rows, encodings ?? {}, undefined), ['bin', 'bins']),
  mark: (draw, spec) => histogramMark(draw, spec, false),
  // overlaid groups, named beside the plot with each outline's dash; the histogram draws its own key only standing alone
  seriesKey: (spec, draw) => groupSeriesKey(binGroups(spec, draw.rows, draw.encodings, draw.domain), spec.colorOf, true),
});

/** An overlaid histogram layer's plan — the one its chart draws by — or none where it binds no group. */
function binGroups(spec: HistogramRendererOptions, rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, domain: ChartDomain | undefined): GroupPlan<unknown> | undefined {
  const field = groupFieldOf(encodings);
  return field === undefined ? undefined : overlaidBins(field, histogramData(rows, encodings, spec), domain?.groups, domain?.transform?.x).plan;
}
