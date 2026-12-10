// @vitest-environment jsdom
/**
 * | Case | 5.3.0 | Corrected |
 * | --- | --- | --- |
 * | Shared ISO date, stock scatter alone or in a frame | Dates collapse at zero | Distinct points at their actual instants |
 * | Point and error-bar layers | Only intervals follow the time scale | Points align with both ends at each instant |
 * | Unreadable date on an otherwise temporal axis | Spurious point at zero | No point at an invented instant |
 * | Temporal y, numeric x | Dates collapse on y | Read each axis independently |
 * | Ordinary numeric coordinates, including untyped rows | Points follow the numeric scale | Same coordinates |
 * | Same rows, new axis reading | Reuses numeric points | Recompute positions for the new scale |
 */
import { afterEach, expect, it } from 'vitest';
import { buildDashboard, layerAddress } from 'vizfootprint/def';
import * as ui from '../index.js';

const days = ['2025-01-02', '2025-01-10', '2025-02-01'];
const elapsed = [0, 8, 30];
const cleanups: (() => void)[] = [];
afterEach(() => { for (const close of cleanups.splice(0).reverse()) close(); });

async function chart(door: 'plain' | 'points' | 'intervals', axis: 'x' | 'y', daysOrNumbers: readonly (string | number)[], typed = true) {
  const dated = daysOrNumbers.some(value => typeof value === 'string');
  const rows = daysOrNumbers.map((at, i) => ({ at, value: i + 1, low: i, high: i + 2 }));
  const encodings = axis === 'x' ? { x: 'at', y: 'value' } : { x: 'value', y: 'at' };
  const point = { layerId: 'points', table: 't', chartKind: 'point', channels: ['x', 'y'], initial: encodings };
  const range = { layerId: 'range', table: 't', chartKind: 'errorbar', channels: ['x', 'y', 'y2'], initial: { x: 'at', y: 'low', y2: 'high' } };
  const layers = door === 'intervals' ? [point, range] : [point];
  const resolution = door === 'plain' ? { basis: 'table' } as const : { mode: 'shared' } as const;
  const columns = { at: { type: dated ? 'date' : 'number' }, value: { type: 'number' } } as const;
  const session = buildDashboard({ defaultTable: 't', data: { t: { rows, ...(typed ? { columns } : {}) } },
    actors: { v: { actor: 'user' } }, encodings: [{ viewId: 'v', chartKind: 'point', channels: ['x', 'y'], initial: encodings,
      frame: { x: resolution, y: resolution }, ...(door === 'plain' ? {} : { layers }) }] }).createSession();
  const store = ui.createSessionView(ui.sessionSource(session));
  cleanups.push(() => store.dispose());
  await store.refresh();
  const state = store.getState();
  const request = { viewId: 'v', frame: state.views[0]!.frame!, columns: state.columns };
  const visible = await session.viewQuery({ viewId: 'v', table: 't' });
  if (!visible.ok) throw Error(visible.reason);
  const stack = door === 'plain' ? [] : await Promise.all(layers.map(async layer => {
    const address = layerAddress('v', layer.layerId);
    const result = await ui.layerRowsFor(session, address);
    if (!result.ok) throw Error(result.reason);
    return { ...layer, encodings: state.encodings[address]!, rows: result.rows };
  }));
  const frame = door === 'plain' ? await ui.viewFrameFor(session, { ...request, table: 't', chartKind: 'point', encodings })
    : await ui.frameFor(session, { ...request, layers: stack });
  expect(frame[axis]).toMatchObject({ scale: dated ? 'temporal' : 'quantitative' });
  const renderer = door === 'plain' ? ui.scatterRenderer() : ui.layeredRenderer({
    layers: Object.fromEntries(layers.map(l => [l.layerId, { kind: l.chartKind }])),
    ...(door === 'intervals' ? { adapters: [...ui.defaultLayerAdapters, ui.errorBarLayer] } : {}),
  });
  const el = document.createElement('div');
  const callbacks = { emit() {}, navigate() {}, hover() {}, reencodeRequest() {} };
  const mount = renderer.mount(el, { viewId: 'v', protocolVersion: ui.RENDERER_PROTOCOL_VERSION, callbacks });
  cleanups.push(() => mount.unmount());
  const draw = { rows: visible.rows, encodings, layers: stack, frame, selection: ui.emptySelection('v'), size: { width: 480, height: 320 }, hover: null, theme: {} };
  mount.update(draw);
  const positions = () => [...el.querySelectorAll('.vzf-dot')].map(p => Number(p.getAttribute(axis === 'x' ? 'cx' : 'cy')));
  return { el, draw, mount, positions };
}

function expectSpacing(values: number[], axis: 'x' | 'y') {
  expect(values).toHaveLength(3);
  const [first, middle, last] = values as [number, number, number];
  expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...values)).toBeLessThanOrEqual(axis === 'x' ? 480 : 320);
  expect((axis === 'x' ? 1 : -1) * (last - first)).toBeGreaterThan(0);
  expect((middle - first) / (last - first)).toBeCloseTo(8 / 30);
}

it.each(['plain', 'points', 'intervals'] as const)('places dated points at their instants through the %s renderer', async door => {
  const { el, positions } = await chart(door, 'x', days);
  const xs = positions();
  expectSpacing(xs, 'x');
  if (door === 'intervals') {
    const bars = [...el.querySelectorAll('.vzf-error-bar')];
    expect(bars).toHaveLength(xs.length);
    bars.forEach((bar, i) => expect(Number(/^M([^,]+)/.exec(bar.getAttribute('d')!)![1])).toBeCloseTo(xs[i]!));
  }
});

it('skips an impossible day on a temporal axis', async () => {
  const { positions } = await chart('points', 'x', [...days, '2025-02-30']);
  expectSpacing(positions(), 'x');
});

it('places native Date cells and skips raw numbers and invalid Dates on the same temporal axis', async () => {
  const { mount, draw, positions } = await chart('plain', 'x', days);
  const initial = positions();
  const cells = [new Date(days[0]!), new Date(days[1]!), days[2]!, Date.parse(days[1]!), new Date(NaN)];
  mount.update({ ...draw, rows: cells.map((at, i) => ({ at, value: i + 1 })) });
  expectSpacing(positions(), 'x');
  expect(positions()).toEqual(initial);
});

it('keeps epoch zero and places timezone offsets by the instant they name', async () => {
  const xs = (await chart('points', 'x', [
    '1969-12-31T23:59:59.999Z', '1970-01-01T01:00:00+01:00', '1970-01-01T00:00:00.001Z',
  ])).positions();
  expect(xs).toHaveLength(3);
  expect(xs[2]!).toBeGreaterThan(xs[0]!);
  expect(xs[1]).toBeCloseTo((xs[0]! + xs[2]!) / 2);
});

it('reads a temporal y independently of x', async () => {
  expectSpacing((await chart('points', 'y', days)).positions(), 'y');
});

it.each([true, false])('preserves numeric spacing with typed columns = %s', async typed => {
  expectSpacing((await chart('points', 'x', elapsed, typed)).positions(), 'x');
});

it.each(['x', 'y'] as const)('uses the new %s axis reading when the same rows are painted again', async axis => {
  const { mount, draw, positions } = await chart('points', axis, days);
  const numbers = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 30] } as const;
  mount.update({ ...draw, frame: { ...draw.frame, [axis]: numbers } });
  expect(positions()).toEqual([]); // dates have no position on the numeric axis
  mount.update(draw);
  expectSpacing(positions(), axis);
});
