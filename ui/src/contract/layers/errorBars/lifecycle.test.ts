// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { expect, it, vi } from 'vitest';
import { createDashboardContext, DashboardContextProvider } from '../../../chartContext/index.js';
import { createErrorBarsAdapter, emptySelection, type MarkDraw, type ResolvedChannel } from '../../../index.js';
import type { MarkFrame } from '../../locate.js';
import { layerElement } from '../bridge.js';

const shared = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 8] } as ResolvedChannel;
const draw: MarkDraw = {
  viewId: 'v', layerId: 'range', width: 400, height: 300, axes: false,
  selection: emptySelection('v'), hover: null, frame: { x: shared, y: shared },
  domain: { x: [0, 8], y: [0, 8] }, encodings: { x: 'x', y: 'low', y2: 'high' },
  callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() },
  rows: [{ x: 1, low: 3, high: 7 }, { x: 8, low: 5, high: 5 }, { x: 6, low: 0, high: 9 }],
};

it('keeps two real, separately readable ticks at equal bounds and retires the registered reader on unmount', () => {
  const detach = vi.fn();
  const changed = vi.fn();
  const attach = vi.fn((_read: () => MarkFrame | undefined) => detach);
  const screen = vi.fn((id: string) => id === 'v~range' ? { attach, changed } : undefined);
  const adapter = createErrorBarsAdapter({ screen });
  const context = { report: vi.fn() };
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const layer = adapter.mount(g, draw, { kind: 'errorbar' }, context);
  const read = attach.mock.calls[0]![0];
  const first = read()!;
  expect(first.omitted).toBe(1);
  const marks = first.marks;
  if (typeof marks === 'string') throw Error(marks);
  expect(marks.map(m => m.measure)).toEqual([3, 7, 5, 5]);
  expect(new Set(marks.map(m => m.element)).size).toBe(4);
  expect(marks.every(m => g.contains(m.element) && m.element.getAttribute('aria-hidden') === 'true')).toBe(true);
  expect(g.querySelectorAll('.vzf-error-bar')).toHaveLength(2);
  layer.update({ ...draw, rows: draw.rows.map(row => ({ ...row })) });
  expect(read()!.marks).toEqual(marks);
  expect(marks.every(m => g.contains(m.element))).toBe(true);
  layer.update({ ...draw, rows: [draw.rows[0]!, { x: 8, low: 5, high: 6 }] });
  expect(read()).toMatchObject({ omitted: 0, marks: [{}, {}, { measure: 5 }, { measure: 6 }] });
  expect(marks.every(m => !g.contains(m.element))).toBe(true);
  expect(changed).toHaveBeenCalledTimes(2);
  layer.update({ ...draw, rows: Array.from({ length: 300 }, () => draw.rows[0]!) });
  expect(read()!.marks).toBe('context_too_large');
  expect(g.querySelectorAll('.vzf-error-bar')).toHaveLength(300);
  layer.unmount();
  expect(read()).toBeUndefined();
  expect(detach).toHaveBeenCalledOnce();
  expect(g.childElementCount).toBe(0);

  for (const layerId of ['another', undefined]) {
    const unshared = adapter.mount(g, { ...draw, layerId }, { kind: 'errorbar' }, context);
    expect(g.querySelectorAll('.vzf-error-bar')).toHaveLength(2);
    expect(g.querySelectorAll('path[aria-hidden]')).toHaveLength(0);
    unshared.unmount();
  }
  expect(screen.mock.calls).toEqual([['v~range'], ['v~another']]);
  expect(attach).toHaveBeenCalledOnce();
});

it('moves the identical live layer to a new dashboard, retiring the previous reader even under equal grants', () => {
  const first = createDashboardContext();
  const second = createDashboardContext();
  const hidden = createDashboardContext({ includeValues: false });
  const detach = vi.fn();
  const attach = vi.fn((_read: () => MarkFrame | undefined) => detach);
  const adapter = createErrorBarsAdapter({ screen: () => ({ attach }) });
  const children = layerElement(adapter, { kind: 'errorbar' }, draw, {
    kind: 'errorbar', layerId: 'range', description: 'Error bars',
  });
  const board = (context: typeof first) => createElement(DashboardContextProvider, { context, children });
  const { rerender, unmount } = render(board(first));
  try {
    const before = first.read().charts;
    expect(before).toMatchObject([{ viewId: 'v~range', marks: 2, details: { high1: 7 } }]);
    const previous = attach.mock.calls[0]![0];
    rerender(board(second));
    expect(first.read().charts).toEqual([]);
    expect(second.read().charts).toEqual(before);
    expect(previous()).toBeUndefined();
    expect(detach).toHaveBeenCalledOnce();
    const current = attach.mock.calls[1]![0];
    expect(current()).toBeDefined();
    rerender(board(hidden));
    expect(current()).toBeUndefined();
    expect(detach).toHaveBeenCalledTimes(2);
    expect(attach).toHaveBeenCalledTimes(2);
    expect(second.read().charts).toEqual([]);
    expect(hidden.read().charts).toMatchObject([{ viewId: 'v~range', marks: 2 }]);
    expect(hidden.read().charts[0]!.details).toBeUndefined();
  } finally {
    unmount();
  }
  expect(hidden.read().charts).toEqual([]);
});
