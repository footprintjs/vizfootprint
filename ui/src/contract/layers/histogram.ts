import { histogramCountLogRefusal } from 'vizfootprint/def';
import { FRAME_PADS } from '../../charts/VizFrame.js';
import { namedField } from '../../charts/share/index.js';
import { histogramMark } from '../histogramMark.js';
import { reactLayer } from './bridge.js';
import { acceptAsGiven, brushScalesOf, countWords, lengthSideOf, zeroGuideChannelsOf } from './laws.js';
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
  describe: (_spec, rows) => countWords(rows.length, 'one bin', 'bins'),
  mark: (draw, spec) => histogramMark(draw, spec),
});
