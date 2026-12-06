import { histogramCountLogRefusal } from 'vizfootprint/def';
import { FRAME_PADS } from '../../charts/VizFrame.js';
import { namedField } from '../../charts/share/index.js';
import { histogramMark } from '../histogramMark.js';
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
  describe: (_spec, rows, encodings) => markWords(rows, encodings ?? {}, ['bin', 'bins'], 'histogram'),
  mark: (draw, spec) => histogramMark(draw, spec, false),
  // overlaid groups, named beside the plot with each outline's dash; the histogram draws its own key only standing alone
  seriesKey: (spec, draw) => groupSeriesKey(draw.rows, draw.encodings, spec.colorOf, true),
});
