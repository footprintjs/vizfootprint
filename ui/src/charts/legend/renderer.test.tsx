// @vitest-environment jsdom
/**
 * THE SCATTER RENDERER'S LEGEND, through the contract door.
 *
 * | renderer options             | hello                                   | legend                         | a press          |
 * |------------------------------|-----------------------------------------|--------------------------------|------------------|
 * | none                         | today's: no point select, its brush kind | counts, no press               | —                |
 * | `selectGroups: true`         | `canPointSelect`, `point` beside the brush | a toolbar of toggle buttons | the point, emitted |
 * | `legend: false`              | —                                       | none                           | —                |
 * | `legendLimit: 2`             | —                                       | one entry and "and N more"     | —                |
 * | a point layer of a frame     | its brush kind                          | none: it would move the plot   | —                |
 * | a row whose colour cell is null | —                                    | its own entry, "null"          | the name, as the bar's |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { VizBar } from '../VizBar.js';
import { emptySelection } from '../../contract/selection.js';
import { layeredRenderer, scatterRenderer } from '../../contract/renderers.js';
import { RENDERER_PROTOCOL_VERSION, type RenderRow, type RendererCallbacks, type ScatterRendererOptions } from '../../contract/index.js';

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

const ROWS: RenderRow[] = [
  { id: 'a', price: 1, weight: 2, team: 7 },
  { id: 'b', price: 2, weight: 3, team: 8 },
  { id: 'c', price: 3, weight: 1, team: 7 },
];
const callbacks = (emit = vi.fn()): RendererCallbacks => ({ emit, hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
const state = (encodings: Record<string, string>) => ({ rows: ROWS, encodings, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 520, height: 340 } });

function mount(options: ScatterRendererOptions, encodings: Record<string, string> = { x: 'price', y: 'weight', color: 'team' }) {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const emit = vi.fn();
  const mounted = scatterRenderer(options).mount(root, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(emit) });
  mounted.update(state(encodings));
  return { root, emit, hello: mounted.hello, legend: () => root.querySelector('.vzf-scatter-legend') };
}

describe('scatterRenderer', () => {
  it('without selectGroups: the hello is today\'s, and the legend counts with no press', () => {
    const { hello, legend } = mount({});
    expect(hello.capabilities.canPointSelect).toBe(false);
    expect(hello.capabilities.emissionKinds).toEqual(['interval']);
    expect([...legend()!.querySelectorAll('text')].map((t) => t.textContent)).toEqual(['7 · 2', '8 · 1', 'all 2 groups share one colour']);
    expect(legend()!.querySelectorAll('[role="button"]')).toHaveLength(0);
  });

  it('with selectGroups: the hello says a point beside the brush, and a press lands the column\'s own value', () => {
    expect(mount({ brushAxis: 'xy', selectGroups: true }).hello.capabilities.emissionKinds).toEqual(['cell', 'point']);
    const { hello, emit, legend } = mount({ selectGroups: true, colorOf: (t) => (t === '7' ? '#123' : '#456') });
    expect(hello.capabilities.canPointSelect).toBe(true);
    expect(hello.capabilities.emissionKinds).toEqual(['interval', 'point']);
    fireEvent.click(within(legend() as HTMLElement).getByRole('button', { name: 'select 7 (2 points)' }));
    expect(emit.mock.calls).toEqual([[{ rawValue: 7, encoding: { kind: 'point', field: 'team' } }]]);
    // two colours of their own: nothing is said about a shared one
    expect(legend()!.querySelector('.vzf-legend-note')).toBeNull();
  });

  it('a row with no colour is a group of its own, named, counted and pressed as the bar names and presses a missing cell', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const emit = vi.fn();
    const mounted = scatterRenderer({ selectGroups: true }).mount(root, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(emit) });
    mounted.update({ ...state({ x: 'price', y: 'weight', color: 'team' }), rows: [...ROWS, { id: 'd', price: 4, weight: 4, team: null }, { id: 'e', price: 5, weight: 2, team: null }] });
    const legend = root.querySelector('.vzf-scatter-legend') as HTMLElement;
    expect([...legend.querySelectorAll(':scope > g text')].map((t) => t.textContent)).toEqual(['7 · 2', '8 · 1', 'null · 2']);
    fireEvent.click(within(legend).getByRole('button', { name: 'select null (2 points)' }));
    // the bar drawn for the same cell lands the same value
    const barEmit = vi.fn();
    const bar = render(<VizBar viewId="b" field="team" data={[{ category: 'null', cell: null, count: 2 }, { category: '7', cell: 7, count: 2 }]} onEmit={barEmit} />);
    fireEvent.click(within(bar.container).getByRole('button', { name: /^select null / }));
    expect(emit.mock.calls).toEqual(barEmit.mock.calls);
    expect(emit.mock.calls).toEqual([[{ rawValue: 'null', encoding: { kind: 'point', field: 'team' } }]]);
  });

  it('legend: false draws none; legendLimit cuts the groups', () => {
    expect(mount({ legend: false }).legend()).toBeNull();
    expect([...mount({ legendLimit: 1 }).legend()!.querySelectorAll(':scope > g text')].map((t) => t.textContent)).toEqual(['and 2 more · 3']);
  });

  it('a scatter not coloured draws no legend', () => {
    expect(mount({ selectGroups: true }, { x: 'price', y: 'weight' }).legend()).toBeNull();
  });

  it('a point layer of a frame draws none in its own box', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const mounted = layeredRenderer({ layers: { p: { kind: 'point' } } }).mount(root, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { p: callbacks() } });
    mounted.update({ ...state({}), layers: [{ layerId: 'p', table: 't', rows: ROWS, encodings: { x: 'price', y: 'weight', color: 'team' } }] });
    expect(root.querySelectorAll('.vzf-dot')).toHaveLength(3);
    expect(root.querySelector('.vzf-legend')).toBeNull();
  });
});
