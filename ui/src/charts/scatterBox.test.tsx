// @vitest-environment jsdom
/**
 * THE SCATTER CAN HOLD Y OR A BOX — `brushAxis` is `'x'` (the default), `'y'` or `'xy'`.
 *
 * Case | What a drag (or the keys) lands | What the session holds | What is drawn
 * x, omitted, or any other value | one interval on the x field, byte for byte today's | the same clause an agent's `filter` on x lands | a band on x
 * y | one interval on the y field | the same clause an agent's `filter` on y lands | a band on y
 * xy | ONE cell on `[x field, y field]` | the same clause an agent's `select` with both fields lands | a box whose edges stand where the dots for its bounds stand
 * xy, a tap, or a box with no extent on one side | the cleared cell | nothing | no box
 * xy, a cancelled pointer | nothing | — | no box
 * xy, the keys | one "Select a box" button, then four thumbs, each a tab stop; Enter lands the drag's cell, an untouched side as recorded; Escape puts the box in force back | — | —
 * both mounts: the component and the renderer contract (and a point layer of the layered renderer)
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import { createSessionView, sessionSource, viewFrameFor, type ViewFrameRequest } from '../adapter/index.js';
import { emptySelection, layeredRenderer, scatterRenderer, selectionForView, RENDERER_PROTOCOL_VERSION } from '../contract/index.js';
import type { RenderSelection } from '../contract/index.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { VizScatter } from './VizScatter.js';
import { idNames } from '../primitives/idNames.js';

polyfillPointerEvent();
afterEach(cleanup);

const ROWS = [
  { id: 'a', units: 10, price: 5 },
  { id: 'b', units: 20, price: 8 },
  { id: 'c', units: 30, price: 2 },
  { id: 'd', units: 40, price: 6 },
];
const WIDTH = 400;
const HEIGHT = 300;
const agent = { requestedBy: 'agent', computedBy: 'agent', intent: 'the middle' } as const;
type Mode = 'x' | 'y' | 'xy';

const dot = (svg: SVGSVGElement, at: number): { x: number; y: number } => {
  const circle = svg.querySelectorAll('circle.vzf-dot')[at]!;
  return { x: Number(circle.getAttribute('cx')), y: Number(circle.getAttribute('cy')) };
};
const drag = (svg: SVGSVGElement, from: { x: number; y: number }, to: { x: number; y: number }, end: 'up' | 'cancel' = 'up'): void => {
  fireEvent.pointerDown(svg, { clientX: from.x, clientY: from.y, pointerId: 1 });
  fireEvent.pointerMove(svg, { clientX: to.x, clientY: to.y, pointerId: 1 });
  if (end === 'up') fireEvent.pointerUp(svg, { clientX: to.x, clientY: to.y, pointerId: 1 });
  else fireEvent.pointerCancel(svg, { clientX: to.x, clientY: to.y, pointerId: 1 });
};
const held = (svg: SVGSVGElement): Element | null => svg.querySelector('rect.vzf-brush[data-brush="in-force"]');

/** A session with one scatter view, the chart mounted on it in the given mode, drawn from the session's own fold. */
async function mounted(mode: Mode | undefined, mount: 'component' | 'contract') {
  const dashboard = buildDashboard({
    defaultTable: 'data',
    data: { data: { rows: ROWS, key: 'id', columns: { id: { type: 'string' }, units: { type: 'number' }, price: { type: 'number' } } } },
    actors: { v: { actor: 'user' } },
    encodings: [{ viewId: 'v', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'price' } }],
  } as never);
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  const emitted: ChartEmission[] = [];
  const onEmit = (e: ChartEmission): void => { emitted.push(e); };
  const el = document.createElement('div');
  document.body.append(el);
  const options = mode === undefined ? {} : { brushAxis: mode };
  const live = mount === 'contract' ? scatterRenderer(options).mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION, callbacks: { emit: onEmit, hover() {}, navigate() {}, reencodeRequest() {} } }) : undefined;
  let view: { rerender(ui: JSX.Element): void; unmount(): void } | undefined;
  const chart = (selection: RenderSelection): JSX.Element => (
    <VizScatter viewId="v" xField="units" yField="price" {...options} data={ROWS.map((r) => ({ id: r.id, x: r.units, y: r.price, row: r }))} selection={selection} onEmit={onEmit} width={WIDTH} height={HEIGHT} />
  );
  const draw = (): SVGSVGElement => {
    const selection = selectionForView(store.getState().selections, 'v');
    if (live !== undefined) live.update({ rows: ROWS, encodings: { x: 'units', y: 'price' }, selection, hover: null, theme: {}, size: { width: WIDTH, height: HEIGHT } });
    else if (view === undefined) view = render(chart(selection), { container: el });
    else view.rerender(chart(selection));
    return el.querySelector('svg')!;
  };
  /** What the session holds for the view: the clause as the record keeps it. */
  const clause = (): unknown => {
    const entry = store.getState().selections.find((s) => s.viewId === 'v') as { kind: string; field: string; fields?: unknown; value: unknown } | undefined;
    return entry === undefined ? undefined : { kind: entry.kind, field: entry.field, fields: entry.fields, value: entry.value };
  };
  const close = async (): Promise<void> => { live?.unmount(); view?.unmount(); el.remove(); store.dispose(); await dashboard.close(); };
  return { session, store, draw, emitted, clause, close };
}

/** The agent's act for the same selection, through the session door. */
function agentAct(mode: Mode, rawValue: unknown): unknown {
  return mode === 'xy'
    ? { verb: 'select', viewId: 'v', fields: ['units', 'price'], values: rawValue, cause: agent }
    : { verb: 'filter', viewId: 'v', field: mode === 'y' ? 'price' : 'units', range: rawValue, cause: agent };
}

const CASES = (['x', 'y', 'xy'] as const).flatMap((mode) => (['component', 'contract'] as const).map((mount) => ({ mode, mount })));

describe.each(CASES)('brushAxis $mode ($mount)', ({ mode, mount }) => {
  it('a drag emits the act the session door lands for an agent, and the chart draws what the record holds', async () => {
    const m = await mounted(mode, mount);
    const other = await mounted(mode, mount);
    try {
      const svg = m.draw();
      // from the dot for (20, 8) to the dot for (30, 2)
      drag(svg, dot(svg, 1), dot(svg, 2));
      expect(m.emitted).toHaveLength(1);
      const emission = m.emitted[0]!;
      const want = mode === 'xy' ? [[20, 30], [2, 8]] : mode === 'y' ? [2, 8] : [20, 30];
      const flat = (v: unknown): number[] => (v as unknown[]).flat() as number[];
      flat(emission.rawValue).forEach((n, i) => expect(n).toBeCloseTo(flat(want)[i]!));
      expect(emission.encoding).toEqual(mode === 'xy' ? { kind: 'cell', fields: ['units', 'price'] } : { kind: 'interval', field: mode === 'y' ? 'price' : 'units' });
      expect((await m.store.emit('v', emission)).ok).toBe(true);
      await m.store.refresh();
      // the same selection, made by an agent through the session door, is the same clause
      expect(((await other.session.dispatch(agentAct(mode, emission.rawValue) as never, { as: 'agent' } as never)) as { ok: boolean }).ok).toBe(true);
      await other.store.refresh();
      expect(m.clause()).toEqual(other.clause());

      // the band or the box stands where the dots for its bounds stand
      const drawn = held(m.draw())!;
      const [b, c] = [dot(svg, 1), dot(svg, 2)];
      if (mode !== 'y') {
        expect(Number(drawn.getAttribute('x'))).toBeCloseTo(b.x);
        expect(Number(drawn.getAttribute('x')) + Number(drawn.getAttribute('width'))).toBeCloseTo(c.x);
      }
      if (mode !== 'x') {
        expect(Number(drawn.getAttribute('y'))).toBeCloseTo(b.y);
        expect(Number(drawn.getAttribute('y')) + Number(drawn.getAttribute('height'))).toBeCloseTo(c.y);
      }
      // and the agent's own act is drawn the same way
      expect(held(other.draw())!.outerHTML).toBe(drawn.outerHTML);
    } finally { await m.close(); await other.close(); }
  });
});

describe('the default is today’s brush, byte for byte', () => {
  it.each([undefined, 'x', 'z'])('brushAxis %s draws the same markup and emits the same interval on x', (mode) => {
    const byMode = (brushAxis: unknown): { html: string; emitted: ChartEmission[] } => {
      const emitted: ChartEmission[] = [];
      const { container, unmount } = render(<VizScatter data={ROWS.map((r) => ({ id: r.id, x: r.units, y: r.price }))} {...(brushAxis === undefined ? {} : { brushAxis: brushAxis as never })} width={WIDTH} height={HEIGHT} onEmit={(e) => emitted.push(e)} />);
      const svg = container.querySelector('svg')!;
      const html = container.innerHTML;
      drag(svg, { x: dot(svg, 0).x, y: 100 }, { x: dot(svg, 1).x, y: 140 });
      unmount();
      return { html, emitted };
    };
    const today = byMode(undefined);
    const now = byMode(mode);
    expect(idNames(now.html)).toBe(idNames(today.html));
    expect(JSON.stringify(now.emitted)).toBe(JSON.stringify(today.emitted));
    expect(now.emitted).toHaveLength(1);
    expect(now.emitted[0]!.encoding).toEqual({ kind: 'interval', field: 'x' });
    expect(now.emitted[0]!.rawValue).toEqual([expect.closeTo(10), expect.closeTo(20)]);
  });
});

describe('a box', () => {
  const box = (onEmit: (e: ChartEmission) => void = vi.fn(), selection?: RenderSelection) => render(
    <VizScatter viewId="v" data={ROWS.map((r) => ({ id: r.id, x: r.units, y: r.price }))} brushAxis="xy" width={WIDTH} height={HEIGHT} onEmit={onEmit} {...(selection === undefined ? {} : { selection })} />,
  );
  const cleared = { rawValue: null, encoding: { kind: 'cell', fields: ['x', 'y'] } };

  it('a drag is drawn as a box while it lasts', () => {
    const { container } = box();
    const svg = container.querySelector('svg')!;
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 160, clientY: 180, pointerId: 1 });
    const live = svg.querySelector('rect.vzf-brush')!;
    expect([live.getAttribute('x'), live.getAttribute('y'), live.getAttribute('width'), live.getAttribute('height')]).toEqual(['100', '100', '60', '80']);
    expect(live.hasAttribute('data-brush')).toBe(false);
  });

  it('a tap clears the cell, and so does a box with no extent on one side', () => {
    const onEmit = vi.fn();
    const { container } = box(onEmit);
    const svg = container.querySelector('svg')!;
    drag(svg, { x: 100, y: 100 }, { x: 101, y: 101 });
    drag(svg, { x: 100, y: 100 }, { x: 200, y: 102 });
    drag(svg, { x: 100, y: 100 }, { x: 102, y: 200 });
    expect(onEmit.mock.calls.map(([e]) => e)).toEqual([cleared, cleared, cleared]);
    expect(svg.querySelector('.vzf-brush')).toBeNull();
  });

  it('with Ctrl only a press that stays where it is clears: one that moved, along one side or both, changes nothing', () => {
    const onEmit = vi.fn();
    const { container } = box(onEmit);
    const svg = container.querySelector('svg')!;
    const press = (x: number, y: number): void => {
      fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, pointerId: 1, ctrlKey: true });
      fireEvent.pointerMove(svg, { clientX: x, clientY: y, pointerId: 1, ctrlKey: true });
      fireEvent.pointerUp(svg, { clientX: x, clientY: y, pointerId: 1, ctrlKey: true });
    };
    press(200, 102);
    press(102, 200);
    press(200, 200);
    expect(onEmit).not.toHaveBeenCalled();
    press(101, 101);
    expect(onEmit.mock.calls).toEqual([[cleared]]);
  });

  it('a cancelled pointer lands nothing and drops the box', () => {
    const onEmit = vi.fn();
    const { container } = box(onEmit);
    const svg = container.querySelector('svg')!;
    drag(svg, { x: 100, y: 100 }, { x: 200, y: 200 }, 'cancel');
    expect(onEmit).not.toHaveBeenCalled();
    expect(svg.querySelector('.vzf-brush')).toBeNull();
  });

  /** The one control a box with nothing in force has: it starts a preview of four thumbs. */
  const begin = (svg: Element): void => {
    const start = svg.querySelector<SVGElement>('.vzf-brush-start')!;
    start.focus();
    fireEvent.keyDown(start, { key: 'Enter' });
  };

  it('the keys: one "Select a box" button with nothing in force; then four thumbs, each a tab stop, x then y, each saying its axis', () => {
    const { container } = box();
    const start = container.querySelector('.vzf-brush-start')!;
    expect(start.getAttribute('aria-label')).toBe('Select a box of x and y');
    expect(container.querySelectorAll('[role="slider"]')).toHaveLength(0);
    begin(container);
    const thumbs = [...container.querySelectorAll('[role="slider"]')];
    expect(thumbs.map((t) => t.getAttribute('data-edge'))).toEqual(['x-from', 'x-to', 'y-from', 'y-to']);
    expect(thumbs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '0', '0', '0']);
    expect(thumbs.map((t) => t.getAttribute('aria-label'))).toEqual(['x, from', 'x, to', 'y, from', 'y, to']);
    expect(thumbs.map((t) => t.getAttribute('aria-orientation'))).toEqual(['horizontal', 'horizontal', 'vertical', 'vertical']);
    expect(document.activeElement).toBe(thumbs[0]);
    expect(container.querySelector('.vzf-brush-keys')!.getAttribute('aria-label')).toBe('box of x and y: a preview, not applied until Enter');
  });

  it('Enter lands ONE cell, equal to a drag over the same box; Escape puts the box in force back', () => {
    const byKeys: ChartEmission[] = [];
    const first = box((e) => byKeys.push(e));
    const svg = first.container.querySelector('svg')!;
    const edge = (which: string): SVGElement => svg.querySelector<SVGElement>(`[data-edge="${which}"]`)!;
    const press = (which: string, key: string, times: number): void => {
      for (let n = 0; n < times; n += 1) fireEvent.keyDown(edge(which), { key });
    };
    begin(svg);
    press('x-from', 'ArrowRight', 12);
    press('x-to', 'ArrowLeft', 23);
    press('y-from', 'ArrowUp', 7);
    press('y-to', 'ArrowDown', 19);
    expect(byKeys).toHaveLength(0);
    const preview = svg.querySelector('rect.vzf-brush')!;
    const corner = { x: Number(preview.getAttribute('x')), y: Number(preview.getAttribute('y')) };
    const far = { x: corner.x + Number(preview.getAttribute('width')), y: corner.y + Number(preview.getAttribute('height')) };
    fireEvent.keyDown(edge('y-to'), { key: 'Enter' });
    expect(byKeys).toHaveLength(1);
    expect(byKeys[0]!.encoding).toEqual({ kind: 'cell', fields: ['x', 'y'] });
    first.unmount();

    const byDrag: ChartEmission[] = [];
    const again = box((e) => byDrag.push(e));
    drag(again.container.querySelector('svg')!, corner, far);
    expect(byDrag).toEqual(byKeys);
    again.unmount();

    // with the cell in force, a preview hides it and Escape puts it back
    const own = selectionForView([{ viewId: 'v', field: 'x × y', fields: ['x', 'y'], kind: 'cell', value: byKeys[0]!.rawValue } as never], 'v');
    const third = box(vi.fn(), own);
    const surface = third.container.querySelector('svg')!;
    const where = (rect: Element): (string | null)[] => ['x', 'y', 'width', 'height'].map((name) => rect.getAttribute(name));
    const inForce = where(held(surface)!);
    fireEvent.keyDown(surface.querySelector('[data-edge="y-from"]')!, { key: 'ArrowDown' });
    expect(held(surface)).toBeNull();
    fireEvent.keyDown(surface.querySelector('[data-edge="y-from"]')!, { key: 'Escape' });
    expect(where(held(surface)!)).toEqual(inForce);
    // moving one side of the box keeps the other side's bounds exactly as the record holds them
    const onEmit = vi.fn();
    third.unmount();
    const fourth = box(onEmit, own);
    fireEvent.keyDown(fourth.container.querySelector('[data-edge="x-to"]')!, { key: 'ArrowRight' });
    fireEvent.keyDown(fourth.container.querySelector('[data-edge="x-to"]')!, { key: 'Enter' });
    const [xs, ys] = onEmit.mock.calls[0]![0].rawValue as [[number, number], [number, number]];
    const [recordedX, recordedY] = byKeys[0]!.rawValue as [[number, number], [number, number]];
    expect(xs[0]).toBe(recordedX[0]);
    expect(xs[1]).toBeGreaterThan(recordedX[1]);
    expect(ys).toEqual(recordedY);
  });

  it('an interval on x in force, in a box: the button starts from it, and the box lands with x as recorded', () => {
    const onEmit = vi.fn();
    const own = selectionForView([{ viewId: 'v', field: 'x', kind: 'interval', value: [20, 30] } as never], 'v');
    const { container } = box(onEmit, own);
    expect(container.querySelector('.vzf-brush-start')!.getAttribute('aria-label')).toBe('Select a box of x and y');
    begin(container);
    const edge = (which: string): SVGElement => container.querySelector<SVGElement>(`[data-edge="${which}"]`)!;
    expect(edge('x-from').getAttribute('aria-valuenow')).toBe('20');
    fireEvent.keyDown(edge('y-from'), { key: 'ArrowUp' });
    fireEvent.keyDown(edge('y-from'), { key: 'Enter' });
    const [xs] = onEmit.mock.calls[0]![0].rawValue as [[number, number], [number, number]];
    expect(xs).toEqual([20, 30]);
  });

  it('a preview belongs to the axes it was made on: a new brushAxis drops it', () => {
    const onEmit = vi.fn();
    const data = ROWS.map((r) => ({ id: r.id, x: r.units, y: r.price }));
    const { container, rerender } = render(<VizScatter data={data} brushAxis="xy" width={WIDTH} height={HEIGHT} onEmit={onEmit} />);
    begin(container);
    fireEvent.keyDown(container.querySelector('[data-edge="x-from"]')!, { key: 'ArrowRight' });
    expect(container.querySelector('rect.vzf-brush')).not.toBeNull();
    rerender(<VizScatter data={data} brushAxis="x" width={WIDTH} height={HEIGHT} onEmit={onEmit} />);
    expect(container.querySelector('rect.vzf-brush')).toBeNull();
    expect(container.querySelector('[data-edge]')).toBeNull();
    expect(onEmit).not.toHaveBeenCalled();
  });
});

it('a point layer of the layered renderer brushes a box the same way', async () => {
  const encodings = { x: 'units', y: 'price' };
  const columns = { units: { type: 'number' as const }, price: { type: 'number' as const } };
  const spec = { layerId: 'points', table: 'data', chartKind: 'point', channels: ['x', 'y'], initial: encodings };
  const dashboard = buildDashboard({ defaultTable: 'data', data: { data: { rows: ROWS, columns } },
    actors: { view: { actor: 'user' } }, encodings: [{ viewId: 'view', chartKind: 'scatter', channels: ['x', 'y'], initial: encodings, layers: [spec] }] } as never);
  const session = dashboard.createSession();
  const store = createSessionView(sessionSource(session));
  const el = document.createElement('div');
  const emit = vi.fn();
  const live = layeredRenderer({ layers: { points: { kind: 'point', brushAxis: 'xy' } } }).mount(el, { viewId: 'view', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit, hover() {}, navigate() {}, reencodeRequest() {} } });
  try {
    await store.refresh();
    const query = await session.viewQuery({ viewId: 'view', table: 'data' });
    if (!query.ok) throw Error(JSON.stringify(query));
    const frame = await viewFrameFor(session, { viewId: 'view', table: 'data', chartKind: 'scatter', encodings, columns: store.getState().columns as ViewFrameRequest['columns'] });
    live.update({ rows: query.rows, encodings, frame, selection: emptySelection('view'), hover: null, size: { width: WIDTH, height: HEIGHT }, theme: {},
      layers: [{ ...spec, rows: query.rows, encodings }] } as never);
    const svg = el.querySelector<SVGSVGElement>('svg.vzf-scatter')!;
    drag(svg, dot(svg, 1), dot(svg, 2));
    expect(emit).toHaveBeenCalledTimes(1);
    const body = emit.mock.calls[0]![0] as ChartEmission;
    expect(body.encoding).toEqual({ kind: 'cell', fields: ['units', 'price'] });
    expect((await store.emit('view~points', body)).ok).toBe(true);
  } finally { live.unmount(); store.dispose(); await dashboard.close(); }
});
