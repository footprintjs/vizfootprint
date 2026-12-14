import { FRAME_PADS, framePlotBox } from '../../../charts/VizFrame.js';
import { layerAddress } from 'vizfootprint/def';
import { MAX_SCREEN_ROWS, type MarkScreen } from '../../locate.js';
import type { MarkDraw } from '../../markDraw.js';
import { layerAxis, placeOn } from '../axisPlacement.js';
import { acceptAsGiven, countWords } from '../laws.js';
import type { LayeredLayerSpec } from '../spec.js';
import type { LayerAdapter, LayerContext, LayerMount, LayerSummary } from '../types.js';
import { intervalsOf } from './intervals.js';
import { intervalFrame, type PaintedInterval } from './screen.js';
import { endTicks, sameEndpoints } from './ticks.js';

const PAD = FRAME_PADS.point;
const SVG = 'http://www.w3.org/2000/svg';
const TICK = 4;

// One kind and five x/low/high triples fit the dashboard's sixteen scalar detail slots.
const SUMMARY_INTERVALS = 5;

/** Vertical error bars for supplied lower (y) and upper (y2) values, on a shared frame. */
export const errorBarLayer: LayerAdapter<LayeredLayerSpec> = {
  kind: 'errorbar',
  check: acceptAsGiven,
  facts: (_spec, rows, bindings) => ({
    channels: { x: 'x', y: 'y' }, x: 'column', countY: false, pad: PAD, ySide: 'none',
    brush: false, point: false, highlight: false, emissionKinds: [], brushScales: [],
    zeroGuideChannels: [], legendInBox: false, dateText: false, refusals: {},
    extent: intervalsOf(rows, bindings).intervals.map(({ x, low, high }) => ({ x: [x], y: [low, high] })),
  }),
  describe: () => 'Vertical error bars',
  mount: (g, draw, _spec, context) => mountBars(g, draw, context),
};

type BindScreen = (address: string) => MarkScreen | undefined;

/** Only a host can enroll a particular full layer address for measured reads. */
export function createErrorBarsAdapter({ screen }: { readonly screen: BindScreen }): LayerAdapter<LayeredLayerSpec> {
  return {
    ...errorBarLayer,
    mount: (g, draw, _spec, context) => mountBars(g, draw, context, screen),
  };
}

function mountBars(g: SVGGElement, draw: MarkDraw, context: LayerContext, bind?: BindScreen): LayerMount {
  const share = context.includeValues !== false;
  const screen = share && bind && draw.layerId !== undefined ? bind(layerAddress(draw.viewId, draw.layerId)) : undefined;
  let painted: PaintedInterval[] = [];
  let summary: LayerSummary;
  function paint(next: MarkDraw): void {
    const plot = framePlotBox(PAD, next.width, next.height);
    const inner = { ...next, width: plot.right - plot.left, height: plot.bottom - plot.top };
    const xAxis = layerAxis(inner, 'x');
    const yAxis = layerAxis(inner, 'y');
    const { intervals, warnings } = intervalsOf(next.rows, next.encodings);
    const marks = g.ownerDocument.createDocumentFragment();
    const details: Record<string, string | number> | undefined = share ? { layer: 'errorbar' } : undefined;
    const endpoints: PaintedInterval[] = [];
    let count = 0;
    let unplaced = 0;
    for (const { x, low, high } of intervals) {
      const at = placeOn(xAxis, x);
      const lower = placeOn(yAxis, low);
      const upper = placeOn(yAxis, high);
      if ('refused' in at || 'refused' in lower || 'refused' in upper) {
        unplaced++;
        continue;
      }
      const cx = plot.left + at.centre;
      const left = Math.max(plot.left, cx - TICK);
      const right = Math.min(plot.right, cx + TICK);
      const bottom = plot.top + lower.centre;
      const top = plot.top + upper.centre;
      const path = g.ownerDocument.createElementNS(SVG, 'path');
      path.setAttribute('class', 'vzf-error-bar');
      const stem = `M${cx},${bottom}V${top}`;
      path.setAttribute('d', screen ? stem : `${stem}M${left},${top}H${right}M${left},${bottom}H${right}`);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.style.pointerEvents = 'none';
      path.setAttribute('role', 'img');
      path.setAttribute('aria-label', `At ${x}, lower bound ${low}, upper bound ${high}`);
      marks.append(path);
      count++;
      if (details && count <= SUMMARY_INTERVALS) {
        details['x' + count] = x;
        details['low' + count] = low;
        details['high' + count] = high;
      }
      if (screen) {
        const ticks = endTicks(marks, left, right, top, bottom);
        // Keep one extra pair for an explicit over-limit refusal. Never serve a clipped prefix.
        if (endpoints.length * 2 <= MAX_SCREEN_ROWS) endpoints.push({ x, low, high, ...ticks });
      }
    }
    if (!screen || !sameEndpoints(painted, endpoints, count)) {
      g.replaceChildren(marks);
      painted = endpoints;
    }
    summary = { marks: count, omitted: next.rows.length - count, details, ...(count > SUMMARY_INTERVALS && { partial: true }) };
    if (unplaced) warnings.push(`${countWords(unplaced, 'One row', 'rows')} omitted because x or an endpoint cannot be placed on the shared axes.`);
    context.report(warnings);
  }
  paint(draw);
  let active = true;
  const detach = screen?.attach(() => active ? intervalFrame(g, painted, summary.omitted) : undefined);
  return {
    summary: () => summary,
    update(next) {
      paint(next);
      screen?.changed?.();
    },
    unmount() {
      active = false;
      detach?.();
      g.replaceChildren();
    },
  };
}
