import { FRAME_PADS } from '../../charts/VizFrame.js';
import { framedLineKey } from '../../charts/lineLegend/frameKey.js';
import { lineSeriesControls } from '../../charts/lineSelection/controls.js';
import { lineData } from '../lineData.js';
import { lineMark } from '../lineMark.js';
import { sharedScaleOf } from '../sharedChannel.js';
import { reactLayer } from './bridge.js';
import { acceptAsGiven, brushScalesOf, countWords, zeroGuideChannelsOf } from './laws.js';
import type { LayeredLayerSpec } from './spec.js';

const CHANNELS = Object.freeze({ x: 'x', y: 'y' });

/**
 * A LINE as a frame layer. Its x is its column's (a band over a category, a
 * run over a number or a date); it may take either edge of a two-scale frame;
 * its drag lands an interval over a run, a match over a band, and its tap a
 * point (law 13). In a frame its legend is the frame's series key, never its
 * own box.
 */
export const lineLayer = reactLayer<LayeredLayerSpec>({
  kind: 'line',
  check: acceptAsGiven,
  facts: (spec) => ({
    channels: CHANNELS,
    x: 'column',
    countY: false,
    pad: FRAME_PADS.line,
    brush: true,
    point: true,
    highlight: spec.selectSeries === true,
    emissionKinds: ['interval', 'match', 'point'],
    ySide: 'either',
    brushScales: brushScalesOf('line'),
    zeroGuideChannels: zeroGuideChannelsOf('line', CHANNELS),
    legendInBox: spec.legend !== false && !Array.isArray(spec.legend),
    dateText: true,
    refusals: {},
  }),
  // the frame draws the key beside the plot, so the line draws none inside its own box
  describe: (_spec, rows) => `a line over ${countWords(rows.length, 'one row', 'rows')}`,
  mark: (draw, spec) => lineMark(draw, { ...spec, legend: false }),
  seriesKey(spec, draw) {
    if (!(spec.legend && spec.legend.length > 0)) return undefined;
    // the same points the mark draws: its bound scale, typed data and address
    const { data } = lineData(draw, sharedScaleOf(draw.frame, 'x'), spec.idField);
    const key = framedLineKey(data, spec.legend, spec.colorOf);
    return spec.selectSeries ? { ...key, actions: lineSeriesControls(draw.encodings.color, data, draw.selection, draw.callbacks.emit).legendActions(key.names) } : key;
  },
});
