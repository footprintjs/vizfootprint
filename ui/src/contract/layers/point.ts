import { FRAME_PADS } from '../../charts/VizFrame.js';
import { pointEmissionKinds, pointMark } from '../pointMark.js';
import { reactLayer } from './bridge.js';
import { acceptAsGiven, brushScalesOf, countWords, zeroGuideChannelsOf } from './laws.js';
import type { LayeredLayerSpec } from './spec.js';

const CHANNELS = Object.freeze({ x: 'x', y: 'y' });

/**
 * A POINT (a scatter) as a frame layer. Its x is its column's, and a column
 * folded as categories is refused: `VizScatter` places x on a run and draws no
 * band in this version. It may take either edge of a two-scale frame and
 * dims under a highlight.
 */
export const pointLayer = reactLayer<LayeredLayerSpec>({
  kind: 'point',
  check: acceptAsGiven,
  facts: (spec) => ({
    channels: CHANNELS,
    x: 'column',
    countY: false,
    pad: FRAME_PADS.point,
    brush: true,
    point: false,
    highlight: true,
    emissionKinds: pointEmissionKinds(spec.brushAxis, false, spec.nearby?.field),
    ySide: 'either',
    brushScales: brushScalesOf('point'),
    zeroGuideChannels: zeroGuideChannelsOf('point', CHANNELS),
    legendInBox: false,
    dateText: false,
    refusals: {
      onBand: (subject, column, apart) => `${subject} is a point on a band — column "${column}" is a category — and a point chart draws no band in this version. Draw it as a line${apart}.`,
    },
  }),
  describe: (_spec, rows) => countWords(rows.length, 'one point', 'points'),
  // in a frame its legend would move its plot top off the frame's, so it draws none in its own box
  mark: (draw, spec, includeValues) => pointMark(draw, { ...spec, legend: false }, includeValues ? spec.pointScreen : undefined),
});
