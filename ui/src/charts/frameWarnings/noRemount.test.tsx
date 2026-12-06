// @vitest-environment jsdom
/**
 * A chart keeps its place in the tree while its warnings come and go, so React re-renders it and never
 * remounts it: the svg node stays the same node, and what a reader was doing in it (focus, a brush, an
 * open picker) survives. Main kept it (a plain view had no collection at all); the collection must too.
 *
 * | view                          | none → some → none (a value moves past the axis's span and back)     |
 * |-------------------------------|----------------------------------------------------------------------|
 * | plain scatter, list           | same svg node, the focused x-axis control keeps focus               |
 * | plain scatter, badge          | same svg node, the focused x-axis control keeps focus               |
 * | layered frame, list           | same layer svg node, which keeps focus                               |
 *
 * A frame's layer has no control of its own to focus, so the test gives the layer's svg a `tabindex`
 * and focuses it: React leaves an attribute it does not manage alone, and a remounted node would not have it.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { layeredRenderer, scatterRenderer } from '../../contract/renderers.js';
import { emptySelection } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type Renderer, type ResolvedChannel } from '../../contract/types.js';

const dispose: (() => void)[] = [];
afterEach(() => { for (const fn of dispose.splice(0)) fn(); });

const callbacks = () => ({ emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() });
const y = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 12], bounds: [0, 5] } as ResolvedChannel;
const x = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 4] } as ResolvedChannel;

function mount(renderer: Renderer, layered: boolean) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const handle = renderer.mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), ...(layered ? { layers: { dots: callbacks() } } : {}) });
  dispose.push(() => { handle.unmount(); el.remove(); });
  const push = (value: number) => {
    const rows = [{ id: 'a', x: 1, y: 2 }, { id: 'b', x: 2, y: value }];
    handle.update({ rows, encodings: { x: 'x', y: 'y' }, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 320, height: 240 },
      frame: { x, y }, ...(layered ? { layers: [{ layerId: 'dots', table: 't', rows, encodings: { x: 'x', y: 'y' } }] } : {}) });
  };
  return { el, push };
}

const CASES: { view: string; renderer: () => Renderer; layered: boolean }[] = [
  { view: 'plain scatter, list', renderer: () => scatterRenderer(), layered: false },
  { view: 'plain scatter, badge', renderer: () => scatterRenderer({ warningPlacement: 'badge' }), layered: false },
  { view: 'layered frame, list', renderer: () => layeredRenderer({ layers: { dots: { kind: 'point' } } }), layered: true },
];

it.each(CASES)('$view: the chart node and its focus survive none → some → none', ({ renderer, layered }) => {
  const { el, push } = mount(renderer(), layered);
  push(3);
  const svg = el.querySelector<SVGSVGElement>('svg.vzf-scatter')!;
  const control = svg.querySelector<SVGElement>('[tabindex="0"]') ?? svg;
  if (control === svg) svg.setAttribute('tabindex', '-1');
  expect(layered).toBe(control === svg);
  control.focus();
  expect(document.activeElement).toBe(control);
  expect(el.querySelectorAll('ul.vzf-frame-warnings li')).toHaveLength(0);

  push(12);
  expect(el.querySelectorAll('ul.vzf-frame-warnings li')).toHaveLength(1);
  expect(el.querySelector('svg.vzf-scatter')).toBe(svg);
  expect(document.activeElement).toBe(control);

  push(3);
  expect(el.querySelectorAll('ul.vzf-frame-warnings li')).toHaveLength(0);
  expect(el.querySelector('svg.vzf-scatter')).toBe(svg);
  expect(document.activeElement).toBe(control);
});
