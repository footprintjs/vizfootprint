import { FRAME_PADS, framePlotBox } from '../../../charts/VizFrame.js';
import type { MarkDraw } from '../../markDraw.js';
import { layerAxis, placeOn } from '../axisPlacement.js';
import { acceptAsGiven, countWords } from '../laws.js';
import type { LayeredLayerSpec } from '../spec.js';
import type { LayerAdapter } from '../types.js';
import { intervalsOf } from './intervals.js';

const PAD = FRAME_PADS.point;
const SVG = 'http://www.w3.org/2000/svg';
const TICK = 4;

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
  mount(g, draw, _spec, context) {
    function paint(next: MarkDraw): void {
      const plot = framePlotBox(PAD, next.width, next.height);
      const inner = { ...next, width: plot.right - plot.left, height: plot.bottom - plot.top };
      const xAxis = layerAxis(inner, 'x');
      const yAxis = layerAxis(inner, 'y');
      const { intervals, warnings } = intervalsOf(next.rows, next.encodings);
      const marks = g.ownerDocument.createDocumentFragment();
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
        path.setAttribute('d', `M${cx},${bottom}V${top}M${left},${top}H${right}M${left},${bottom}H${right}`);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', 'currentColor');
        path.style.pointerEvents = 'none';
        path.setAttribute('role', 'img');
        path.setAttribute('aria-label', `At ${x}, lower bound ${low}, upper bound ${high}`);
        marks.append(path);
      }
      g.replaceChildren(marks);
      if (unplaced) warnings.push(`${countWords(unplaced, 'One row', 'rows')} omitted because x or an endpoint cannot be placed on the shared axes.`);
      context.report(warnings);
    }
    paint(draw);
    return { update: paint, unmount: () => g.replaceChildren() };
  },
};
