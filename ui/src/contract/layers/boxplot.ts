import { logOnExtentRefusal } from 'vizfootprint/def';
import { FRAME_PADS } from '../../charts/VizFrame.js';
import { boxPlotMark } from '../boxPlotMark.js';
import { reactLayer } from './bridge.js';
import { acceptAsGiven, brushScalesOf, countWords, lengthSideOf, zeroGuideChannelsOf } from './laws.js';
import type { LayeredLayerSpec } from './spec.js';

const CHANNELS = Object.freeze({ x: 'x', y: 'y' });

/**
 * A BOX PLOT as a frame layer: slots on a band whatever its column, ordered by
 * its own rows (it reads no category list in this version, so it cannot line
 * up with another band), a y extent drawn as a length (never logarithmic),
 * neither edge of a two-scale frame, and a tap that selects.
 */
export const boxPlotLayer = reactLayer<LayeredLayerSpec>({
  kind: 'boxplot',
  check: acceptAsGiven,
  facts: () => ({
    channels: CHANNELS,
    x: 'band',
    countY: false,
    pad: FRAME_PADS.boxplot,
    brush: false,
    point: true,
    highlight: false,
    emissionKinds: ['point'],
    ySide: lengthSideOf('boxplot', CHANNELS),
    brushScales: brushScalesOf('boxplot'),
    zeroGuideChannels: zeroGuideChannelsOf('boxplot', CHANNELS),
    legendInBox: false,
    dateText: false,
    refusals: {
      logY: (subject) => logOnExtentRefusal(subject, 'boxplot', 'y'),
      sharedBand: (subject, other) => `${subject} is a box plot on a shared band: a box plot orders its slots by its own rows in this version, so it cannot line up with ${other}. Give it a frame of its own.`,
    },
  }),
  describe: (_spec, rows) => countWords(rows.length, 'one box', 'boxes'),
  mark: (draw, spec) => boxPlotMark(draw, spec),
});
