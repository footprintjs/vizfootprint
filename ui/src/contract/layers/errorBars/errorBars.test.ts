// @vitest-environment jsdom
/**
 * | Case | Today | With the error-bar adapter |
 * | --- | --- | --- |
 * | Declared x, y and y2, typed or inline rows | Unknown mark refusal | Draw each supplied interval on the frame, name its bounds |
 * | Zero or equal endpoints | Unknown mark refusal | Preserve zero and draw a visible tick for equal ends |
 * | Missing, reversed or unplaceable values | Unknown mark refusal | Omit that interval and report the reason |
 * | Bounds reach past the observations | Unknown mark refusal | Shared axes include drawable endpoints and respect declared limits |
 * | Stock points or an omitted adapter | Points draw or the kind is refused | Same outcome |
 */
import { afterEach, expect, it, vi } from 'vitest';
import { buildDashboard, layerAddress, type DashboardDef } from 'vizfootprint/def';
import * as ui from '../../../index.js';
import { createVizDashboardAssistant } from '../../../pointer/index.js';

const rows = [
  { sample: 1, value: 3, low: 0, high: 7 },
  { sample: 2, value: 5, low: 5, high: 5 },
];
const cleanups: (() => void)[] = [];
afterEach(() => { while (cleanups.length) cleanups.pop()!(); });

interface ChartInput {
  dashboardContext?: ui.DashboardContext;
  adapter?: typeof ui.errorBarLayer;
  rows?: Record<string, number | string | null>[];
  xType?: 'date' | 'string';
  frame?: NonNullable<DashboardDef['encodings']>[number]['frame'];
}

async function chart(mode: 'points' | 'ordinary' | 'intervals', typed: boolean, input: ChartInput = {}) {
  const measureKind = input.xType === undefined ? 'point' : 'line';
  const layers = [{ layerId: 'measure', table: 'data', chartKind: measureKind, channels: ['x', 'y'], initial: { x: 'sample', y: 'value' } }];
  const intervals = { layerId: 'range', table: 'data', chartKind: 'errorbar', channels: ['x', 'y', 'y2'], initial: { x: 'sample', y: 'low', y2: 'high' } };
  if (mode !== 'points') layers.push(intervals);
  const columns = {
    sample: { type: input.xType ?? 'number' }, value: { type: 'number' },
    low: { type: 'number' }, high: { type: 'number' },
  } as const;
  const session = buildDashboard({
    meta: { title: 'Measured ranges' }, defaultTable: 'data', data: { data: { rows: input.rows ?? rows, ...(typed ? { columns } : {}) } },
    actors: { v: { actor: 'user', label: 'Measurements' } },
    encodings: [{ viewId: 'v', chartKind: measureKind, channels: ['x', 'y'], initial: { x: 'sample', y: 'value' },
      frame: input.frame ?? { x: { mode: 'shared' }, y: { mode: 'shared' } }, layers }],
  }).createSession({ as: 'user' });
  const store = ui.createSessionView(ui.sessionSource(session), { as: 'user' });
  cleanups.push(() => store.dispose());
  await store.refresh();
  const state = store.getState();
  const view = state.views.find(v => v.viewId === 'v')!;
  const data = await Promise.all(view.layers!.map(async layer => {
    const address = layerAddress('v', layer.layerId);
    const reply = await ui.layerRowsFor(session, address);
    if (!reply.ok) throw new Error(reply.reason);
    return { ...layer, rows: reply.rows, encodings: state.encodings[address]! };
  }));
  const frame = await ui.frameFor(session, { viewId: 'v', columns: state.columns, frame: view.frame!, layers: data });
  const el = document.createElement('div');
  document.body.append(el);
  cleanups.push(() => el.remove());
  const callbacks = { emit: vi.fn(), navigate: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn() };
  const renderer = ui.layeredRenderer({
    ...(mode === 'intervals' ? { adapters: [...ui.defaultLayerAdapters, input.adapter ?? ui.errorBarLayer] } : {}),
    layers: Object.fromEntries(layers.map(layer => [layer.layerId, { kind: layer.chartKind, ...(layer.chartKind === 'line' ? { dots: 'all' as const } : {}) }])),
  });
  const bind = (dashboardContext: ui.DashboardContext) => {
    const result = ui.bindRenderer(renderer, el, {
      viewId: 'v', callbacks, dashboardContext,
      layers: { layerIds: layers.map(layer => layer.layerId), callbacksFor: () => callbacks },
    });
    if (!result.ok) throw Error(result.gap.detail);
    return result.view;
  };
  const mounted = input.dashboardContext ? bind(input.dashboardContext) : renderer.mount(el, {
    protocolVersion: ui.RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks,
    layers: Object.fromEntries(layers.map(l => [l.layerId, callbacks])),
  });
  cleanups.push(() => mounted.unmount());
  const draw = { rows: [], encodings: {}, selection: ui.emptySelection('v'), hover: null, theme: {}, size: { width: 480, height: 320 }, layers: data, frame };
  mounted.update(draw);
  return { el, draw, mounted, callbacks };
}

it('draws ordinary points through the public session and frame', async () => {
  const { el } = await chart('points', true);
  expect(el.querySelectorAll('circle.vzf-dot')).toHaveLength(2);
});

it('retires a turn when a painted bound alone moves on fixed axes, without granting mark access', async () => {
  const dashboardContext = ui.createDashboardContext();
  const { el, draw, mounted } = await chart('intervals', true, { dashboardContext });
  const [point, range] = draw.layers;
  const revision = () => 'same grant';
  const measure = layerAddress('v', 'measure');
  const bounds = layerAddress('v', 'range');
  const assistant = createVizDashboardAssistant(dashboardContext, {
    charts: [], revision, frames: ['v'], describeOnly: [measure],
  });
  cleanups.push(() => assistant.dispose());
  const before = dashboardContext.read();
  const layer = (viewId: string) => dashboardContext.read().charts.find(chart => chart.viewId === viewId);
  const frame = layer('v');
  const dots = layer(measure);
  expect(frame?.channels.y?.domain).toEqual([0, 7]);
  expect(layer(bounds)).toMatchObject({
    kind: 'custom', marks: 2, omitted: 0,
    details: { layer: 'errorbar', x1: 1, low1: 0, high1: 7, x2: 2, low2: 5, high2: 5 },
  });
  expect(() => assistant.prepare()).toThrow('View unavailable');
  assistant.reconfigure({ describeOnly: [measure, bounds] });
  const turn = assistant.prepare();
  expect(turn.tools).toHaveLength(0);
  expect(await turn.call('chart_context', {})).toMatchObject({ ok: false });
  turn.acknowledge();
  mounted.update(draw);
  expect(dashboardContext.read()).toBe(before);
  expect(turn.current()).toBe(true);
  mounted.update({ ...draw, layers: [point!, { ...range!, rows: [rows[0]!, { ...rows[1], high: 6 }] }] });
  expect(el.querySelectorAll('.vzf-error-bar')[1]?.getAttribute('aria-label')).toBe('At 2, lower bound 5, upper bound 6');
  expect(turn.current()).toBe(false);
  expect(layer('v')).toBe(frame);
  expect(layer(measure)).toBe(dots);
  const after = assistant.prepare(true);
  expect(after.packet).toMatchObject({ kind: 'delta', changed: [{ chart: { viewId: bounds, details: { high2: 6 } } }] });
  expect(ui.applyDashboardUpdate(before, after.packet)).toEqual(dashboardContext.read());
  mounted.unmount();
  expect(dashboardContext.read().charts).toEqual([]);
  expect(after.current()).toBe(false);
});

it('withholds interval triples with values off and bounds an authorized summary by painted marks', async () => {
  const hidden = ui.createDashboardContext({ includeValues: false });
  const screen = vi.fn();
  await chart('intervals', true, { dashboardContext: hidden, adapter: ui.createErrorBarsAdapter({ screen }) });
  expect(screen).not.toHaveBeenCalled();
  const layer = hidden.read().charts.find(c => c.viewId === 'v~range')!;
  expect(layer).toMatchObject({ marks: 2, omitted: 0 });
  expect(layer.details).toBeUndefined();
  const visible = ui.createDashboardContext();
  const many = Array.from({ length: 6 }, (_, i) => ({ sample: i + 1, value: 1, low: 0, high: 2 }));
  const { el } = await chart('intervals', true, {
    dashboardContext: visible, rows: [{ sample: 0, value: 1, low: 2, high: 0 }, ...many],
  });
  expect(el.querySelectorAll('.vzf-error-bar')).toHaveLength(6);
  const range = visible.read().charts.find(c => c.viewId === 'v~range')!;
  expect(range).toMatchObject({ partial: true, marks: 6, omitted: 1, details: { x1: 1, x5: 5 } });
  expect(range.details).not.toHaveProperty('x6');
});

it('requires an adapter for an error-bar layer', async () => {
  const { el } = await chart('ordinary', true);
  expect(el.textContent).toContain('errorbar owns its own frame');
});

it.each([true, false])('draws both supplied intervals on the shared point frame (typed: %s)', async typed => {
  const { el } = await chart('intervals', typed);
  const bars = [...el.querySelectorAll<SVGPathElement>('.vzf-error-bar')];
  const dots = [...el.querySelectorAll('circle.vzf-dot')];
  expect(bars.map(b => b.getAttribute('aria-label'))).toEqual(['At 1, lower bound 0, upper bound 7', 'At 2, lower bound 5, upper bound 5']);
  const [range, equal] = bars.map(b => b.getAttribute('d')!.match(/-?\d+(?:\.\d+)?/g)!.map(Number));
  const [a, b] = dots.map(dot => ({ x: Number(dot.getAttribute('cx')), y: Number(dot.getAttribute('cy')) }));
  expect(range![0]).toBeCloseTo(a!.x);
  expect(equal![0]).toBeCloseTo(b!.x);
  expect(equal![1]).toBeCloseTo(b!.y);
  expect(equal![2]).toBeCloseTo(b!.y);
  expect(equal![5]).toBeGreaterThan(equal![3]!);
  const step = (a!.y - b!.y) / 2;
  expect(step).toBeGreaterThan(0);
  expect(range![1]).toBeCloseTo(a!.y + 3 * step);
  expect(range![2]).toBeCloseTo(b!.y - 2 * step);
  expect(range![2]).toBeGreaterThanOrEqual(0);
  expect(bars.every(bar => bar.style.pointerEvents === 'none')).toBe(true);
});

it('draws only ordered complete rows and clears old warnings when data changes', async () => {
  const { el, draw, mounted, callbacks } = await chart('intervals', true);
  const [point, range] = draw.layers;
  const update = (bad: readonly ui.RenderRow[]) => mounted.update({ ...draw, layers: [point!, { ...range!, rows: [...bad, rows[0]!] }] });
  update([
    { sample: 0, low: 2 }, { sample: 1, low: 900, high: 1 }, { sample: {}, low: 2, high: 3 },
    { sample: 1, low: null, high: 4 }, { sample: 2, low: 1, high: Infinity },
  ]);
  expect(el.querySelectorAll('.vzf-error-bar')).toHaveLength(1);
  expect(el.textContent).toContain('4 rows omitted because x is missing or invalid, or the bounds are not finite numbers');
  expect(el.textContent).toContain('One row omitted because the upper bound is below the lower bound');
  update([]);
  expect(el.textContent).not.toContain('omitted');
  expect(callbacks.emit).not.toHaveBeenCalled();
});

it('retains declared y limits when one end falls beyond them', async () => {
  const { el } = await chart('intervals', true, { frame: { x: { mode: 'shared' }, y: { mode: 'shared', bounds: [0, 6] } } });
  expect([...el.querySelectorAll('.vzf-error-bar')].map(mark => mark.getAttribute('aria-label'))).toEqual(['At 2, lower bound 5, upper bound 5']);
  expect(el.textContent).toContain('One row omitted because x or an endpoint cannot be placed on the shared axes');
});

it('reports an unbound upper channel even when rows have a high field', async () => {
  const { el, draw, mounted } = await chart('intervals', true);
  const [point, range] = draw.layers;
  mounted.update({ ...draw, layers: [point!, { ...range!, encodings: { x: 'sample', y: 'low' } }] });
  expect(el.textContent).toContain('Bind x, y (lower bound) and y2 (upper bound)');
  expect(el.querySelectorAll('.vzf-error-bar')).toHaveLength(0);
  expect(el.querySelectorAll('circle.vzf-dot')).toHaveLength(2);
});

it.each([
  ['date', ['2025-01-01', '2025-01-02']],
  ['string', ['First', 'Last']],
] as const)('places the interval at its observation on a %s x axis', async (xType, values) => {
  const { el } = await chart('intervals', true, { xType, rows: rows.map((row, i) => ({ ...row, sample: values[i]! })) });
  const marks = [...el.querySelectorAll('.vzf-error-bar')];
  expect(marks.map(mark => mark.getAttribute('aria-label'))).toEqual(values.map((x, i) => `At ${x}, lower bound ${rows[i]!.low}, upper bound ${rows[i]!.high}`));
  // The line and error-bar layers have different left margins. Compare in frame pixels.
  const frameX = (mark: Element, localX: number) => localX + Number.parseFloat(mark.closest<HTMLElement>('[data-layer]')!.style.left);
  const points = [...el.querySelectorAll('circle.vzf-dot, circle.vzf-line-dot')];
  expect(points).toHaveLength(2);
  marks.forEach((mark, i) => {
    const x = Number(mark.getAttribute('d')!.slice(1).split(',')[0]);
    expect(frameX(mark, x)).toBeCloseTo(frameX(points[i]!, Number(points[i]!.getAttribute('cx'))));
  });
});

it('places the bounds on the actual logarithmic y curve and refuses a zero end there', async () => {
  const data = [
    { sample: 1, value: 10, low: 1, high: 100 },
    { sample: 2, value: 100, low: 0, high: 100 },
  ];
  const { el } = await chart('intervals', true, { rows: data, frame: { x: { mode: 'shared' }, y: { mode: 'shared', transform: 'log' } } });
  const marks = [...el.querySelectorAll('.vzf-error-bar')];
  expect(marks.map(m => m.getAttribute('aria-label'))).toEqual(['At 1, lower bound 1, upper bound 100']);
  const [, bottom, top] = marks[0]!.getAttribute('d')!.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  const middle = Number(el.querySelector('circle.vzf-dot')!.getAttribute('cy'));
  expect(middle).toBeCloseTo((top! + bottom!) / 2);
  expect(el.textContent).toContain('One row omitted because x or an endpoint cannot be placed');
});

it('passes the layer port checks for drawable, missing and unshared intervals', async () => {
  const { draw } = await chart('intervals', true);
  const base = { spec: { kind: 'errorbar' }, encodings: draw.layers[1]!.encodings, words: ['Vertical error bars'] };
  const result = await ui.checkLayerAdapter(ui.errorBarLayer, [
    { ...base, name: 'range', rows, frame: draw.frame },
    { ...base, name: 'missing', rows: [{ sample: 1, low: 0 }], frame: draw.frame, cannotDraw: true },
    { ...base, name: 'unshared', rows, cannotDraw: true },
  ]);
  expect(result.steps.filter(step => !step.ok)).toEqual([]);
});
