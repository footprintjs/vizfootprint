// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import { selectionForView } from '../contract/selection.js';
import { VizHistogram } from './VizHistogram.js';
import { VizLine } from './VizLine.js';
import { VizScatter } from './VizScatter.js';
import { hoverPort } from './hover/index.js';
import { evenSlices } from './markLayers/slices.js';
import { WarningLayer } from './frameWarnings/markWarnings.js';

afterEach(cleanup);

function picture(element: ReactNode) {
  const context = createDashboardContext();
  const page = (chart: ReactNode) => <DashboardContextProvider context={context}>{chart}</DashboardContextProvider>;
  const view = render(page(element));
  return {
    show: (chart: ReactNode) => view.rerender(page(chart)),
    read: () => context.read().charts[0]!,
    count: (selector: string) => view.container.querySelectorAll(selector).length,
  };
}

const fieldLabels = [{ field: 'latency', label: 'Latency', unit: 'ms' }];
const emit = vi.fn();
const hover = hoverPort(['private-row'], vi.fn());
const draw = { slices: evenSlices({ whole: 0, size: 1 }), scheduler: () => new Promise<never>(() => {}) };
const undrawn = { filtered: 5, noValue: 0, notANumber: 0, outside: 0 };

describe('descriptions from the marks and axes of the committed plot', () => {
  it('reports means per series, counts unplaced readings separately, and follows a field change and zoom', () => {
    const points = [{ at: 1, value: 4 }, { at: 1, value: 8 }, { at: 2, value: NaN }, { at: 3, value: 12 }];
    const props = {
      viewId: 'timeline', valueField: 'old', encoding: { x: 'index', y: 'latency' }, fieldLabels,
      data: points, onEmit: emit, hover, onReencode: vi.fn(), onWindow: vi.fn(),
    };
    const { read, count, show } = picture(<VizLine {...props} />);
    expect(count('.vzf-line-dot')).toBe(2);
    expect(read()).toMatchObject({
      kind: 'line', viewId: 'timeline', title: 'Latency (ms) over index',
      marks: 2, omitted: 1, hovered: 1, details: { aggregate: 'mean', series: 1, dots: 'all', draw: 'whole', zoomed: false },
      channels: { x: { field: 'index', scale: 'linear', domain: [1, 3] }, y: { field: 'latency', unit: 'ms', scale: 'linear' } },
    });
    expect(read().actions).toEqual(expect.arrayContaining(['brush', 'zoom', 'hover', 'reencode']));
    show(<VizLine {...props} ariaLabel="Rate" encoding={{ x: 'hour', y: 'ops' }} window={{ x: [1, 2] }} />);
    expect(read()).toMatchObject({ title: 'Rate', channels: { x: { field: 'hour', domain: [1, 2] }, y: { field: 'ops' } }, details: { zoomed: true } });
    expect(read().marks).toBeUndefined();
    expect(read().channels.y?.unit).toBeUndefined();
    show(<VizLine {...props} xDomain={[1, 2]} undrawn={undrawn} />);
    expect(read()).toMatchObject({ marks: 1, omitted: 1, details: { outsideScope: 1, filtered: 5, zoomed: false } });
    show(<VizLine data={points} draw={draw} />);
    expect(read().details).toMatchObject({ draw: 'drawing' });
    expect(read().partial).toBe(true);
    expect(read().marks).toBeUndefined();
    show(<VizLine data={points} dots="none" />);
    expect(read().marks).toBeUndefined();
    expect(read().details).toMatchObject({ dots: 'none' });
  });

  it('distinguishes slots, log numbers and dates, and does not invent an empty scale or retain marks after refusal', () => {
    const { read, show } = picture(<VizLine data={[{ category: 'A', value: 1 }, { category: 'B', value: 2 }]} onEmit={emit} />);
    expect(read().channels.x).toMatchObject({ scale: 'band', domain: ['A', 'B'] });
    expect(read().actions).toContain('select');
    show(<VizLine data={[{ at: 1, value: 2, series: 'A' }, { at: 5, value: 8, series: 'B' }]}
      encoding={{ color: 'node' }} selectSeries onEmit={emit} domain={{ transform: { x: 'log', y: 'log' } }} />);
    expect(read()).toMatchObject({ channels: { color: { field: 'node' }, x: { scale: 'log' }, y: { scale: 'log' } }, details: { series: 2 } });
    const data = ['2026-04-01T23:00:00-05:00', '2026-04-02T01:00:00Z', '2026-04-02T05:00:00Z'].map((date, value) => ({ date, value }));
    show(<VizLine data={data} />);
    expect(read().channels.x).toMatchObject({ scale: 'date', domain: [Date.parse(data[1]!.date), Date.parse(data[2]!.date)] });
    show(<VizLine data={data} width={160} height={80} />);
    expect(read().unavailable).toBeTruthy();
    expect(read().marks).toBeUndefined();
    show(<VizLine data={[]} />);
    expect(read().marks).toBe(0);
    expect(read().channels.x?.domain).toBeUndefined();
    expect(read().channels.y?.domain).toBeUndefined();
  });

  it('reports scatter encodings, typed ranges, and available actions without publishing source rows', () => {
    const data = [
      { id: 'a', x: 2, y: 5, category: 'east', row: { extra: 'private-note' }, rowIds: ['private-row'] },
      { id: 'b', x: 4, y: 6, category: 'west' }, { id: 'c', x: NaN, y: 0 },
    ];
    const selection = selectionForView([{ viewId: 'dots', kind: 'interval', field: 'time', value: [1, 4] }], 'dots');
    const { read, count, show } = picture(<VizScatter data={data} viewId="dots" fieldLabels={fieldLabels}
      encoding={{ x: 'time', y: 'latency', color: 'site' }} selection={selection} selectGroups brushAxis="xy"
      domain={{ x: [1, 5], y: [1, 10], transform: { x: 'log', y: 'log' } }}
      hover={hover} onEmit={emit} onWindow={vi.fn()} onReencodeRequest={vi.fn()} />);
    expect(count('.vzf-dot')).toBe(2);
    expect(read()).toMatchObject({
      kind: 'scatter', viewId: 'dots', marks: 2, omitted: 1, hovered: 1, details: { brushAxis: 'xy', zoomed: false },
      channels: { x: { field: 'time', scale: 'log', domain: [1, 5] }, y: { field: 'latency', unit: 'ms' }, color: { field: 'site' } },
    });
    expect(read().selections).toHaveLength(1);
    expect(read().actions).toEqual(expect.arrayContaining(['brush', 'select', 'zoom', 'hover', 'reencode']));
    expect(JSON.stringify(read())).not.toContain('private-');
    show(<VizScatter ariaLabel="Zoomed" data={data} window={{ y: [4, 6] }} />);
    expect(read()).toMatchObject({ title: 'Zoomed', channels: { y: { scale: 'linear', domain: [4, 6] } }, details: { zoomed: true } });
    expect(read().marks).toBeUndefined();
    show(<VizScatter data={data} draw={draw} />);
    expect(read().details).toMatchObject({ draw: 'drawing' });
    expect(read().partial).toBe(true);
    expect(read().marks).toBeUndefined();
    show(<VizScatter data={[]} hover={hover} onEmit={emit} undrawn={undrawn} />);
    expect(read().marks).toBe(0);
    expect(read().actions).toEqual([]);
    expect(read().details?.filtered).toBe(5);
    expect(read().channels.x?.domain).toBeUndefined();
    expect(read().channels.y?.domain).toBeUndefined();
    show(<VizScatter data={data} width={30} />);
    expect(read().unavailable).toBeTruthy();
    expect(read().marks).toBeUndefined();
  });

  it('distinguishes precomputed counts from a source field, overlapping groups, dates and absent bins', () => {
    const data = [{ x0: 1, x1: 2, count: 2, group: 'east' }, { x0: 1, x1: 2, count: 3, group: 'west' }];
    const { read, show } = picture(<VizHistogram data={data} groupField="site" countLabel="requests"
      encoding={{ x: 'latency' }} fieldLabels={fieldLabels} domain={{ transform: { x: 'log' } }}
      onEmit={emit} onReencode={vi.fn()} hover={hover} />);
    expect(read()).toMatchObject({
      kind: 'histogram', title: 'histogram of Latency (ms)', marks: 2, omitted: 0, details: { bins: 1, aggregate: 'count' },
      channels: {
        x: { field: 'latency', unit: 'ms', scale: 'log', domain: [1, 2] },
        y: { label: 'requests', domain: [0, 3] }, group: { field: 'site', domain: ['east', 'west'] },
      },
    });
    expect(read().channels.y?.field).toBeUndefined();
    expect(read().actions).toEqual(expect.arrayContaining(['select', 'brush', 'hover', 'reencode']));
    show(<VizHistogram data={[data[0]!, { ...data[1]!, x1: 4 }]} groupField="site" />);
    expect(read().unavailable).toBeTruthy();
    expect(read().marks).toBeUndefined();
    show(<VizHistogram data={[{ x0: '2026-01-01', x1: '2026-01-02', count: 3 }, { x0: 'unknown', x1: 'bad', count: 8 }]} />);
    expect(read()).toMatchObject({ channels: { x: { scale: 'date' } }, marks: 1, omitted: 1 });
    show(<VizHistogram ariaLabel="Empty" data={[]} onEmit={emit} hover={hover} undrawn={undrawn} />);
    expect(read().actions).toEqual([]);
    expect(read().details?.filtered).toBe(5);
    expect(read().channels.x?.domain).toBeUndefined();
    expect(read().channels.y?.domain).toBeUndefined();
    show(<VizHistogram data={data} domain={{ y: [0, 1] }} />);
    expect(read().marks).toBeUndefined();
    show(<VizHistogram data={data} width={20} axes={false} />);
    expect(read().unavailable).toBeTruthy();
    expect(read().marks).toBeUndefined();
  });

  it('withholds counts when points lie outside the declared bounds and a frame collected the warnings', () => {
    const clipped = (chart: ReactNode) => <WarningLayer.Provider value={{ layer: 'one', publish: vi.fn() }}>{chart}</WarningLayer.Provider>;
    const domain = { y: [0, 1] as const };
    const { read, show } = picture(clipped(<VizLine data={[{ at: 1, value: 2 }]} domain={domain} />));
    expect(read().marks).toBeUndefined();
    show(clipped(<VizScatter data={[{ id: 'a', x: 1, y: 2 }]} domain={domain} />));
    expect(read().marks).toBeUndefined();
    show(clipped(<VizHistogram data={[{ x0: 1, x1: 2, count: 2 }]} domain={domain} />));
    expect(read().marks).toBeUndefined();
  });
});
