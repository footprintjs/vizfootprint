// @vitest-environment jsdom
/**
 * A HELLO DECLARES WHAT ITS VIEW CAN SEND. For every brushing chart, on both doors (a plain view and a layer of
 * a frame), and for every value its brush option takes, each emission a drag or the keyboard path lands is of
 * a kind the hello declared. A scatter's box (`brushAxis: 'xy'`) lands a `cell`, so its hello says `cell`.
 *
 * | door           | chart             | brush modes                           | gestures                              |
 * |----------------|-------------------|---------------------------------------|---------------------------------------|
 * | plain view     | scatter           | none, `'x'`, `'y'`, `'xy'`, `'z'`     | a drag; Enter, an arrow, Enter        |
 * | plain view     | line, histogram   | their one brush                       | the same                              |
 * | frame layer    | point             | none, `'x'`, `'y'`, `'xy'`, `'z'`     | the same                              |
 * | frame layer    | line, histogram   | their one brush                       | the same                              |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';
import { emptySelection } from './selection.js';
import {
  histogramRenderer,
  layeredRenderer,
  lineRenderer,
  scatterRenderer,
  RENDERER_PROTOCOL_VERSION,
  type ChartEmission,
  type RendererCallbacks,
  type RenderLayer,
  type RenderRow,
  type ResolvedChannel,
} from './index.js';
import type { Renderer } from './types.js';

polyfillPointerEvent();
afterEach(() => { document.body.innerHTML = ''; });

const POINTS: readonly RenderRow[] = [{ id: 'a', x: 10, y: 5 }, { id: 'b', x: 20, y: 8 }, { id: 'c', x: 30, y: 2 }, { id: 'd', x: 40, y: 6 }];
const BINS: readonly RenderRow[] = [{ x0: 10, x1: 20, count: 1 }, { x0: 20, x1: 30, count: 1 }, { x0: 30, x1: 40, count: 2 }];
const MODES = [undefined, 'x', 'y', 'xy', 'z'] as const;
const SIZE = { width: 400, height: 300 };
const callbacks = (emitted: ChartEmission[]): RendererCallbacks => ({ emit: (e) => { emitted.push(e); }, hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
const shared = (domain: readonly [number, number]): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain }) as ResolvedChannel;

/** A drag across the svg, on both axes, then the keyboard path: the start button, one arrow, Enter. */
function gestures(svg: SVGSVGElement): void {
  fireEvent.pointerDown(svg, { clientX: 100, clientY: 80, pointerId: 1 });
  fireEvent.pointerMove(svg, { clientX: 300, clientY: 200, pointerId: 1 });
  fireEvent.pointerUp(svg, { clientX: 300, clientY: 200, pointerId: 1 });
  const start = svg.querySelector<SVGElement>('.vzf-brush-start');
  if (start !== null) {
    start.focus();
    fireEvent.keyDown(start, { key: 'Enter' });
  }
  const thumb = svg.querySelector<SVGElement>('[role="slider"]')!;
  fireEvent.keyDown(thumb, { key: 'ArrowRight' });
  fireEvent.keyDown(thumb, { key: 'Enter' });
}

interface Door {
  readonly name: string;
  readonly mount: (emitted: ChartEmission[]) => { readonly declared: readonly string[]; readonly svg: SVGSVGElement };
}

function plain(renderer: Renderer, rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>) {
  return (emitted: ChartEmission[]) => {
    const el = document.createElement('div');
    document.body.append(el);
    const mounted = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION, callbacks: callbacks(emitted) });
    mounted.update({ rows, encodings, selection: emptySelection('v'), hover: null, theme: {}, size: SIZE });
    return { declared: mounted.hello.capabilities.emissionKinds, svg: el.querySelector('svg')! };
  };
}

function layer(spec: Readonly<Record<string, unknown>>, rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>) {
  return (emitted: ChartEmission[]) => {
    const el = document.createElement('div');
    document.body.append(el);
    const options = { layers: { p: spec } } as unknown as Parameters<typeof layeredRenderer>[0];
    const mounted = layeredRenderer(options).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks([]), layers: { p: callbacks(emitted) } });
    const layers: RenderLayer[] = [{ layerId: 'p', table: 't', rows, encodings }];
    mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: SIZE, layers, frame: { x: shared([0, 50]), y: shared([0, 10]) } });
    return { declared: mounted.hello.capabilities.emissionKinds, svg: el.querySelector<SVGSVGElement>('[data-layer="p"] svg')! };
  };
}

const DOORS: readonly Door[] = [
  ...MODES.map((brushAxis): Door => ({ name: `a plain scatter, brushAxis ${String(brushAxis)}`, mount: plain(scatterRenderer(brushAxis === undefined ? {} : { brushAxis: brushAxis as 'x' }), POINTS, { x: 'x', y: 'y' }) })),
  { name: 'a plain line', mount: plain(lineRenderer(), POINTS, { x: 'x', y: 'y' }) },
  { name: 'a plain histogram', mount: plain(histogramRenderer(), BINS, { x: 'x' }) },
  ...MODES.map((brushAxis): Door => ({ name: `a point layer, brushAxis ${String(brushAxis)}`, mount: layer({ kind: 'point', ...(brushAxis === undefined ? {} : { brushAxis }) }, POINTS, { x: 'x', y: 'y' }) })),
  { name: 'a line layer', mount: layer({ kind: 'line' }, POINTS, { x: 'x', y: 'y' }) },
  { name: 'a histogram layer', mount: layer({ kind: 'histogram' }, BINS, { x: 'x0', y: 'count' }) },
];

describe('every kind a brush can land is in its hello', () => {
  it.each(DOORS)('$name', ({ mount }) => {
    const emitted: ChartEmission[] = [];
    const { declared, svg } = mount(emitted);
    gestures(svg);
    // the drag and the keys each landed one act
    expect(emitted).toHaveLength(2);
    for (const emission of emitted) expect(declared).toContain(emission.encoding.kind);
  });

  it('a box declares the cell it lands, on both doors, and nothing else; every other mode declares the interval', () => {
    const helloOf = (door: Door) => door.mount([]).declared;
    expect(helloOf(DOORS[3]!)).toEqual(['cell']);
    expect(helloOf(DOORS.find((d) => d.name === 'a point layer, brushAxis xy')!)).toEqual(['cell']);
    for (const name of ['a plain scatter, brushAxis undefined', 'a plain scatter, brushAxis z', 'a point layer, brushAxis y']) {
      expect(helloOf(DOORS.find((d) => d.name === name)!)).toEqual(['interval']);
    }
  });
});
