import { logOnExtentRefusal } from 'vizfootprint/def';
import { FRAME_PADS } from '../../charts/VizFrame.js';
import { namedField } from '../../charts/share/index.js';
import { barMark } from '../barMark.js';
import { reactLayer } from './bridge.js';
import { acceptAsGiven, brushScalesOf, countWords, lengthSideOf, zeroGuideChannelsOf } from './laws.js';
import type { LayeredLayerSpec } from './spec.js';

// a bar is declared with `channels: ['category']`, so its x is its category channel
const CHANNELS = Object.freeze({ x: 'category', y: 'y' });

/**
 * A BAR as a frame layer: slots on a band whatever its column, a count read
 * from zero on y (never logarithmic), the first edge of a two-scale frame at
 * most (law 2), a tap that selects. It draws a highlight only as the part its
 * host aggregated (`highlightCountField`), exactly as `barRenderer` declares.
 */
export const barLayer = reactLayer<LayeredLayerSpec>({
  kind: 'bar',
  check: acceptAsGiven,
  facts: (spec) => ({
    channels: CHANNELS,
    x: 'band',
    countY: true,
    pad: FRAME_PADS.bar,
    brush: false,
    point: true,
    highlight: namedField(spec.highlightCountField) !== undefined,
    emissionKinds: ['point', 'match'],
    ySide: lengthSideOf('bar', CHANNELS),
    brushScales: brushScalesOf('bar'),
    zeroGuideChannels: zeroGuideChannelsOf('bar', CHANNELS),
    legendInBox: false,
    dateText: false,
    refusals: { logY: (subject) => logOnExtentRefusal(subject, 'bar', 'y') },
  }),
  describe: (_spec, rows) => countWords(rows.length, 'one bar', 'bars'),
  mark: (draw, spec) => barMark(draw, spec),
});
