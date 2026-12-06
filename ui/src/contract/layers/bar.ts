import { logOnExtentRefusal } from 'vizfootprint/def';
import { FRAME_PADS } from '../../charts/VizFrame.js';
import { namedField } from '../../charts/share/index.js';
import { barMark, barSlotChannel } from '../barMark.js';
import { reactLayer } from './bridge.js';
import { groupSeriesKey, markWords } from './grouped.js';
import { acceptAsGiven, brushScalesOf, lengthSideOf, zeroGuideChannelsOf } from './laws.js';
import type { LayeredLayerSpec } from './spec.js';
import type { LayerFacts } from './types.js';

/**
 * A BAR as a frame layer: slots on a band whatever its column, a count read
 * from zero on y (never logarithmic), the first edge of a two-scale frame at
 * most (law 2), a tap that selects. It draws a highlight only as the part its
 * host aggregated (`highlightCountField`), exactly as `barRenderer` declares.
 * Its x is the channel its slots are bound on (`barSlotChannel`): `category`,
 * as a bar is declared, or `x` where the layer binds that.
 */
export const barLayer = reactLayer<LayeredLayerSpec>({
  kind: 'bar',
  check: acceptAsGiven,
  facts: (spec, _rows, encodings): LayerFacts => {
    const channels = Object.freeze({ x: barSlotChannel(encodings), y: 'y' });
    return {
      channels,
      x: 'band',
      countY: true,
      pad: FRAME_PADS.bar,
      brush: false,
      point: true,
      highlight: namedField(spec.highlightCountField) !== undefined,
      emissionKinds: ['point', 'match'],
      ySide: lengthSideOf('bar', channels),
      brushScales: brushScalesOf('bar'),
      zeroGuideChannels: zeroGuideChannelsOf('bar', channels),
      legendInBox: false,
      dateText: false,
      refusals: { logY: (subject) => logOnExtentRefusal(subject, 'bar', 'y') },
    };
  },
  describe: (_spec, rows, encodings) => markWords(rows, encodings ?? {}, ['bar', 'bars'], 'bar chart'),
  mark: (draw, spec) => barMark(draw, spec, false),
  // a grouped layer's groups, named beside the plot; the bar draws its own key only standing alone
  seriesKey: (spec, draw) => groupSeriesKey(draw.rows, draw.encodings, spec.colorOf, false),
});
