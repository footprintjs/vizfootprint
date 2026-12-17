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
import { createPointIndex } from 'vizfootprint/interaction';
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

describe.each(['scatter', 'point layer', 'line', 'line layer'])('row-key region selection on %s', (kind) => {
  function draw(field: string, first: unknown, last: unknown) {
    // The source key differs from the display id. The outside rows establish
    // the plot extents, and one of them has no key at all.
    const rows = [
      { id: 'left', x: 10, y: 1 },
      { id: 'middle-a', ticket: first, x: 20, y: 5 },
      { id: 'middle-b', ticket: last, x: 25, y: 6 },
      { id: 'right', ticket: 42, x: 40, y: 9 },
    ];
    const encoding = { x: 'x', y: 'y' };
    const onPick = vi.fn();
    const options = { idField: 'ticket', nearby: { field, createIndex: createPointIndex, mode: 'box' as const, onPick } };
    const mount = kind === 'scatter' ? plain(scatterRenderer(options), rows, encoding)
      : kind === 'line' ? plain(lineRenderer(options), rows, encoding)
      : layer({ ...options, kind: kind === 'point layer' ? 'point' : 'line' }, rows, encoding);
    const emitted: ChartEmission[] = [];
    const { declared, svg } = mount(emitted);
    const dots = svg.querySelectorAll('.vzf-dot,.vzf-line-dot');
    expect(dots).toHaveLength(4);
    const point = (i: number, pad: number) => ({
      pointerId: 1, clientX: Number(dots[i]!.getAttribute('cx')) + pad, clientY: Number(dots[i]!.getAttribute('cy')) - pad,
    });
    fireEvent.pointerDown(svg, point(1, -4));
    fireEvent.pointerMove(svg, point(2, 4));
    expect(emitted).toEqual([]);
    fireEvent.pointerUp(svg, point(2, 4));
    expect(onPick).toHaveBeenCalledTimes(1);
    return { declared, emitted, rowIds: onPick.mock.calls[0]![0].rowIds };
  }

  it('declares and sends one match with the actual number and distinct text cell', () => {
    const { declared, emitted, rowIds } = draw('ticket', 7, '07');
    expect(declared).toContain('match');
    expect(rowIds).toEqual(['7', '07']);
    expect(emitted).toEqual([{ encoding: { kind: 'match', field: 'ticket' }, rawValue: { values: [7, '07'] } }]);
  });

  it('never borrows a different field, incomplete key, ambiguous spelling or bigint to form a match', () => {
    expect(draw('id', 7, '07')).toMatchObject({ rowIds: ['7', '07'], emitted: [] });
    expect(draw('ticket', 7, undefined)).toMatchObject({ rowIds: undefined, emitted: [] });
    expect(draw('ticket', 7, '7')).toMatchObject({ rowIds: ['7'], emitted: [] });
    expect(draw('ticket', 7, 8n)).toMatchObject({ rowIds: ['7', '8'], emitted: [] });
  });
});
