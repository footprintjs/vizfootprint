// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createPointIndex } from 'vizfootprint/interaction';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { createScheduler, manual } from '../../scheduler/index.js';
import { evenSlices } from '../markLayers/index.js';
import { VizScatter } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';

polyfillPointerEvent();
afterEach(cleanup);

const data = [{ id: 'dot', x: 50, y: 50, rowIds: ['row'] }];
const chart = { width: 500, height: 300, domain: { x: [0, 100], y: [0, 100] } as const, data };
const nearby = { createIndex: createPointIndex, field: 'id' };
const at = { pointerId: 1, clientX: 100, clientY: 100 };

it.each([
  ['x', 3, 40],
  ['y', 40, 3],
  ['xy', 40, 0],
  ['xy', 0, 40],
] as const)('keeps the %s brush clear after a %i × %i release, even with unbounded search', (brushAxis, x, y) => {
  const onPick = vi.fn(), onEmit = vi.fn();
  const { container } = render(<VizScatter {...chart} onEmit={onEmit} brushAxis={brushAxis}
    nearby={{ ...nearby, maxDistance: Infinity, onPick }} />);
  const svg = container.querySelector('svg')!;
  const release = { ...at, clientX: at.clientX + x, clientY: at.clientY + y };
  fireEvent.pointerDown(svg, at);
  fireEvent.pointerMove(svg, release);
  fireEvent.pointerUp(svg, release);
  expect(onPick).not.toHaveBeenCalled();
  const encoding = brushAxis === 'xy' ? { kind: 'cell', fields: ['x', 'y'] } : { kind: 'interval', field: brushAxis };
  expect(onEmit.mock.calls).toEqual([[{ rawValue: null, encoding }]]);
});

it('keeps the ordinary clear when the picture changed under a press or a background tap found no marks', () => {
  const onPick = vi.fn(), onEmit = vi.fn();
  const props = { ...chart, onEmit, nearby: { ...nearby, onPick } };
  const { container, rerender } = render(<VizScatter {...props} />);
  const dot = container.querySelector('.vzf-dot')!;
  const svg = dot.closest('svg')!;
  const center = { ...at, clientX: Number(dot.getAttribute('cx')), clientY: Number(dot.getAttribute('cy')) };
  fireEvent.pointerDown(dot, center);
  rerender(<VizScatter {...props} data={[{ ...data[0]!, id: 'replacement' }]} />);
  fireEvent.pointerUp(svg, center);
  fireEvent.pointerDown(svg, at);
  fireEvent.pointerUp(svg, at);
  expect(onPick).not.toHaveBeenCalled();
  const clear = { rawValue: null, encoding: { kind: 'interval', field: 'x' } };
  expect(onEmit.mock.calls).toEqual([[clear], [clear]]);
});

it('a malformed nearest result cannot clear or replace the current selection', () => {
  const onPick = vi.fn(), onEmit = vi.fn();
  const createIndex = () => ({ ...createPointIndex([]), nearest: () => [-1] });
  const { container } = render(<VizScatter {...chart} nearby={{ ...nearby, onPick, createIndex }} onEmit={onEmit} />);
  const svg = container.querySelector('svg')!;
  fireEvent.pointerDown(svg, at);
  fireEvent.pointerUp(svg, at);
  expect(onPick).not.toHaveBeenCalled();
  expect(onEmit).not.toHaveBeenCalled();
});

it('rejects invalid options before gestures on both charts, without constructing the index', () => {
  const createIndex = vi.fn(createPointIndex);
  for (const invalid of [
    { k: 0 }, { k: 257 }, { k: 1.5 },
    { maxDistance: -1 }, { maxDistance: NaN }, { maxDistance: '12' as never },
    { strategy: 'random' as never }, { mode: 'random' as never }, { createIndex: null as never },
  ]) {
    const options = { createIndex, ...invalid };
    expect(() => renderToStaticMarkup(<VizScatter {...chart} nearby={options} />)).toThrow(/Expected|Unknown/);
    expect(() => renderToStaticMarkup(<VizLine data={[{ at: 1, value: 2 }]} nearby={options} />)).toThrow(/Expected|Unknown/);
  }
  renderToStaticMarkup(<VizScatter {...chart} nearby={{ createIndex, k: 256, maxDistance: 0 }} />);
  expect(createIndex).not.toHaveBeenCalled();
});

it.each(['slicing', 'empty'] as const)('keeps the ordinary scatter clear when the picture is %s', status => {
  const onEmit = vi.fn(), onPick = vi.fn(), createIndex = vi.fn(createPointIndex);
  const scheduler = createScheduler({ frames: manual() });
  const draw = { slices: evenSlices({ whole: 2, size: 1 }), scheduler: () => scheduler };
  const rows = [1, 2, 3].map(i => ({ id: String(i), rowIds: [String(i)], x: status === 'empty' ? NaN : i, y: i }));
  const { container } = render(<VizScatter {...chart} data={rows} draw={status === 'slicing' ? draw : undefined}
    onEmit={onEmit} nearby={{ ...nearby, onPick, createIndex, maxDistance: Infinity }} />);
  const svg = container.querySelector('svg')!;
  expect(svg.querySelectorAll('.vzf-dot')).toHaveLength(status === 'slicing' ? 1 : 0);
  fireEvent.pointerDown(svg, at);
  fireEvent.pointerUp(svg, at);
  expect(onEmit.mock.calls).toEqual([[{ rawValue: null, encoding: { kind: 'interval', field: 'x' } }]]);
  expect(onPick).not.toHaveBeenCalled();
  expect(createIndex).not.toHaveBeenCalled();
});

it('falls back to the brush for a duplicate dot ID without snapping to another dot', () => {
  const onEmit = vi.fn(), onPick = vi.fn();
  const rows = [data[0]!, { ...data[0]!, x: 75, rowIds: ['other'] }];
  const { container } = render(<VizScatter {...chart} data={rows} onEmit={onEmit}
    nearby={{ ...nearby, onPick, maxDistance: Infinity }} />);
  const dot = container.querySelector('.vzf-dot')!;
  const center = { ...at, clientX: Number(dot.getAttribute('cx')), clientY: Number(dot.getAttribute('cy')) };
  fireEvent.pointerDown(dot, center);
  fireEvent.pointerUp(dot.closest('svg')!, center);
  expect(onPick).not.toHaveBeenCalled();
  expect(onEmit.mock.calls).toEqual([[{ rawValue: null, encoding: { kind: 'interval', field: 'x' } }]]);
});

it.each(['scatter', 'line'])('neither selects nor clears a %s hit bound to the wrong field', kind => {
  const onEmit = vi.fn(), onPick = vi.fn();
  const rows = [25, 50, 75].map(x => ({ id: 'mark' + x, x, y: x, at: x, value: x, rowIds: ['row-' + x] }));
  const wrong = { ...nearby, field: 'region', onPick };
  const draw = (options: typeof wrong & { idField?: string }) => kind === 'scatter'
    ? <VizScatter {...chart} data={rows} nearby={options} onEmit={onEmit} />
    : <VizLine width={500} height={300} data={rows} nearby={options} onEmit={onEmit} />;
  const app = render(draw(wrong));
  const tap = () => {
    const dot = app.container.querySelectorAll('.vzf-dot,.vzf-line-dot')[1]!;
    const center = { ...at, clientX: Number(dot.getAttribute('cx')), clientY: Number(dot.getAttribute('cy')) };
    fireEvent.pointerDown(dot, center);
    fireEvent.pointerUp(dot.closest('svg')!, center);
  };
  tap();
  expect(onPick).toHaveBeenCalledOnce();
  expect(onEmit).not.toHaveBeenCalled();
  expect(app.getByText('Selection unavailable. No change.').getAttribute('role')).toBe('status');
  app.rerender(draw({ ...wrong, idField: 'region' }));
  tap();
  expect(onEmit).toHaveBeenCalledOnce();
  expect(onEmit.mock.calls[0]![0]).toEqual({ encoding: { kind: 'match', field: 'region' }, rawValue: { values: ['row-50'] } });
});
