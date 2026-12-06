import { logOnExtentRefusal } from 'vizfootprint/def';
import { FRAME_PADS } from '../../charts/VizFrame.js';
import { namedField } from '../../charts/share/index.js';
import { barData, barMark, barSlotChannel, type BarRendererOptions } from '../barMark.js';
import { groupFieldOf } from '../../charts/groups/groups.js';
import { groupedBars, type GroupPlan } from '../../charts/groups/plan.js';
import type { RenderRow } from '../types.js';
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
  describe: (spec, rows, encodings) => markWords(rows.length, barGroups(spec, rows, encodings ?? {}, undefined), ['bar', 'bars']),
  mark: (draw, spec) => barMark(draw, spec, false),
  // a grouped layer's groups, named beside the plot; the bar draws its own key only standing alone
  seriesKey: (spec, draw) => groupSeriesKey(barGroups(spec, draw.rows, draw.encodings, draw.domain.groups), spec.colorOf, false),
});

/** A grouped bar layer's plan — the one its chart draws by — or none where it binds no group. */
function barGroups(spec: BarRendererOptions, rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, given: readonly string[] | undefined): GroupPlan<unknown> | undefined {
  const field = groupFieldOf(encodings);
  return field === undefined ? undefined : groupedBars(field, barData(rows, encodings, spec), given);
}
