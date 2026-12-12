// @vitest-environment jsdom
import { flushSync } from 'react-dom';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { buildDashboard, type ViewEncodingDecl } from 'vizfootprint/def';
import type { ViewQueryResult } from 'vizfootprint/session';
import {
  createDashboardContext, DashboardContextProvider, emptySelection, mountFacetGrid, VizBar,
  MAX_FACETS, type FacetSource,
} from '../index.js';

const rows = [
  { id: 'b8', cohort: 'B', dose: 8, response: 100 },
  { id: 'a2', cohort: 'A', dose: 2, response: 10 },
  { id: 'b3', cohort: 'B', dose: 3, response: 40 },
  { id: 'a4', cohort: 'A', dose: 4, response: 25 },
];

async function mount({ enroll = true, includeValues = true, independent = false } = {}) {
  const view: ViewEncodingDecl = {
    viewId: 'dots', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'dose', y: 'response' },
    facet: { field: 'cohort', columns: 2, ...(independent && { scales: { y: 'independent' } }) },
  };
  const board = buildDashboard({
    defaultTable: 't', data: { t: { key: 'id', rows } }, actors: { dots: { actor: 'user' } }, encodings: [view],
  });
  const session = board.createSession({ as: 'user' });
  const all = await session.viewQuery({ viewId: 'dots', table: 't' });
  if (!all.ok) throw Error(all.rejected);
  const ctx = createDashboardContext({ includeValues, hoverKeys: true, metadata: { dots: { title: 'Response' } } });
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  flushSync(() => root.render(<DashboardContextProvider context={ctx}>
    <VizBar viewId="control" field="cohort" data={[{ category: 'A', count: 2 }, { category: 'B', count: 2 }]} />
    <section />
  </DashboardContextProvider>));
  const host = container.querySelector('section')!;
  let visible = all;
  const source: FacetSource = { cursor: session.cursor(), version: null, viewQuery: () => visible };
  const current = vi.fn<() => FacetSource | undefined>(() => source);
  const grid = mountFacetGrid(host, {
    view, table: 't', current, callbacks: { emit: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn(), hover: vi.fn() },
    ...(enroll && { dashboardContext: ctx }),
  });
  const state = {
    encodings: session.viewEncodings('dots'), size: { width: 640, height: 420 },
    hover: null, selection: emptySelection('dots'), theme: {},
  };
  const chart = () => ctx.read().charts.find(c => c.viewId === 'dots');
  return {
    host, ctx, session, current, source, state, all, grid, chart,
    panels: () => chart()?.facets?.panels,
    show: (next: typeof all) => { visible = next; },
    async close() {
      grid.unmount();
      root.unmount();
      container.remove();
      await board.close();
    },
  };
}

it.each([false, true])('the separately mounted panel roots join one view only by opt-in (%s)', async enroll => {
  const f = await mount({ enroll });
  try {
    const initial = f.ctx.read();
    await f.grid.update(f.state);
    const prior = f.ctx.read();
    expect(f.host.querySelectorAll('.vzf-dot')).toHaveLength(4);
    expect(prior.charts.map(c => c.viewId)).toEqual(enroll ? ['control', 'dots'] : ['control']);
    const first = f.panels()?.[0];
    if (enroll) {
      expect(f.chart()).toMatchObject({
        kind: 'scatter', title: 'Response', partial: true,
        channels: { x: { field: 'dose' }, y: { field: 'response' }, facet: { field: 'cohort' } },
        facets: { membership: 'observed', scales: { x: 'shared', y: 'shared' }, panels: [
          { label: 'A', marks: 2, omitted: 0, rows: 2 },
          { label: 'B', marks: 2, omitted: 0, rows: 2 },
        ] },
      });
      expect(first?.domains).toEqual(f.panels()![1]!.domains);
      expect(first?.actions).toContain('brush');
    }
    f.show({ ...f.all, count: 1, rows: [rows[1]!], rowIds: ['a2'] });
    await f.grid.update(f.state);
    expect(f.host.querySelectorAll('.vzf-dot')).toHaveLength(1);
    const next = f.ctx.read();
    if (enroll) {
      expect(f.panels()).toMatchObject([{ id: first!.id, label: 'A', marks: 1, rows: 1 }]);
      expect(f.ctx.forTurn(prior)).toMatchObject({
        kind: 'delta', base: prior.revision, changed: [{ index: 1, chart: f.chart() }],
      });
      expect(Object.isFrozen(f.panels()![0]!.domains)).toBe(true);
    } else expect(next).toBe(initial);
    await f.grid.update(f.state);
    expect(f.ctx.read()).toBe(next);
    f.grid.unmount();
    expect(f.ctx.read().charts).toEqual(initial.charts);
  } finally {
    await f.close();
  }
});

it('describes the actual independent scale and complete group membership without another query', async () => {
  const f = await mount({ independent: true });
  try {
    const scope: FacetSource = {
      ...f.source, viewQuery: vi.fn(q => f.session.viewQuery(q)), readUniverse: vi.fn((_, q) => f.session.viewQuery(q)),
    };
    f.current.mockReturnValue(scope);
    await f.grid.update({ ...f.state, hover: ['a4', 'a4'], hoverPartly: ['b3'] });
    expect(scope.viewQuery).toHaveBeenCalledTimes(1);
    expect(scope.readUniverse).toHaveBeenCalledTimes(1);
    expect(f.chart()).toMatchObject({
      hovered: 1, hoveredKeys: ['a4'], partlyHovered: 1,
      facets: { membership: 'complete', scales: { x: 'shared', y: 'independent' } },
    });
    expect(f.chart()?.partial).toBeUndefined();
    const [a, b] = f.panels()!;
    expect(a!.domains?.x).toEqual(b!.domains?.x);
    expect(a!.domains?.y).not.toEqual(b!.domains?.y);
  } finally { await f.close(); }
});

it('keeps panel identities independent of display text and withholds data under a metadata grant', async () => {
  const f = await mount({ includeValues: false });
  try {
    const data = rows.map((row, i) => ({ ...row, cohort: ['sensitive', 1, '1', 'sensitive'][i]! }));
    f.show({ ...f.all, rows: data });
    await f.grid.update({ ...f.state, hover: ['a4'] });
    expect(f.host.textContent).toContain('sensitive');
    const ids = f.panels()!.map(p => p.id);
    expect(new Set(ids).size).toBe(3);
    expect(JSON.stringify(f.chart())).not.toMatch(/sensitive|a4|domains|"label"|hoveredKeys/);
    expect(f.chart()?.hovered).toBe(1);
    await f.grid.update({ ...f.state, encodings: { ...f.state.encodings, facet: 'id' } });
    expect(f.panels()!.every(p => !ids.includes(p.id))).toBe(true);
    expect(JSON.stringify(f.chart())).not.toContain('a4');
  } finally { await f.close(); }
});

it('drops the previous grant before a pending read and ignores its result after replacement', async () => {
  const f = await mount();
  try {
    await f.grid.update(f.state);
    const ids = f.panels()!.map(p => p.id);
    let finish!: (window: ViewQueryResult) => void;
    f.current.mockReturnValue({
      ...f.source, viewQuery: () => new Promise<ViewQueryResult>(resolve => { finish = resolve; }),
    });
    const pending = f.grid.update(f.state);
    expect(f.chart()).toBeUndefined();
    expect(f.host.textContent).toBe('');
    f.current.mockReturnValue(f.source);
    f.show({ ...f.all, count: 1, rows: [rows[1]!], rowIds: ['a2'] });
    await f.grid.update(f.state);
    expect(f.panels()).toHaveLength(1);
    expect(ids).not.toContain(f.panels()![0]!.id);
    const retained = f.ctx.read();
    finish(f.all);
    await pending;
    expect(f.ctx.read()).toBe(retained);
    f.current.mockImplementation(() => { throw Error('private error'); });
    await f.grid.update(f.state);
    expect(f.chart()?.unavailable).toContain('unavailable');
    expect(f.panels()).toBeUndefined();
    expect(JSON.stringify(f.chart())).not.toContain('private');
  } finally { await f.close(); }
});

it('rejects a grant retired after paint, before publishing panel values', async () => {
  const f = await mount();
  try {
    f.current.mockImplementation(() => f.host.querySelector('figure') ? undefined : f.source);
    await f.grid.update(f.state);
    expect(f.host.querySelector('figure')).toBeNull();
    expect(f.chart()?.unavailable).toContain('changed');
    expect(f.panels()).toBeUndefined();
  } finally { await f.close(); }
});

it('bounds panel labels and counts, and reports unavailable or incomplete pictures explicitly', async () => {
  const f = await mount();
  try {
    const label = 'q'.repeat(160);
    const data = Array.from({ length: MAX_FACETS }, (_, i) => ({
      id: String(i), cohort: i < 2 ? label + 'x'.repeat(i) : String(i), dose: i, response: i,
    }));
    f.show({ ...f.all, rows: data, rowIds: data.map(r => r.id), count: MAX_FACETS });
    await f.grid.update({ ...f.state, size: { width: 900, height: 2200 } });
    expect(f.panels()).toHaveLength(MAX_FACETS);
    expect(f.panels()!.filter(p => p.label === label)).toHaveLength(1);
    expect(f.panels()!.filter(p => !p.label)).toMatchObject([{ partial: true }]);
    const more = [...data, { ...data[0]!, id: 'extra', cohort: 'extra' }];
    f.show({ ...f.all, rows: more, rowIds: more.map(r => r.id), count: more.length });
    await f.grid.update(f.state);
    expect(f.chart()?.unavailable).toContain(String(MAX_FACETS + 1));
    expect(f.panels()).toBeUndefined();
    f.show(f.all);
    await f.grid.update({ ...f.state, size: { width: 1, height: 1 } });
    expect(f.panels()).toMatchObject([{ unavailable: 'Panel unavailable' }, { unavailable: 'Panel unavailable' }]);
    f.show({ ...f.all, count: f.all.count + 1 });
    await f.grid.update(f.state);
    expect(f.chart()?.unavailable).toContain('incomplete');
    expect(f.panels()).toBeUndefined();
  } finally { await f.close(); }
});

it('keeps the grid grant when a seventeenth group replaces the panels with a notice', async () => {
  const f = await mount();
  const control = { viewId: 'control', field: 'cohort', title: 'Control', unit: 'rows' };
  const plain = createVizDashboardAssistant(f.ctx, {
    charts: [control, { ...control, viewId: 'dots' }], revision: () => 'now',
  });
  const grid = createVizDashboardAssistant(f.ctx, {
    charts: [control], facets: ['dots'], revision: () => 'now',
  });
  try {
    await f.grid.update(f.state);
    const first = grid.prepare();
    expect(() => plain.prepare()).toThrow('unavailable');
    const many = Array.from({ length: MAX_FACETS + 1 }, (_, i) => ({
      id: String(i), cohort: 'group-' + i, dose: i, response: i,
    }));
    f.show({ ...f.all, rows: many, rowIds: many.map(row => row.id), count: many.length });
    await f.grid.update(f.state);
    expect(first.current()).toBe(false);
    expect(f.chart()?.unavailable).toContain('17 facet groups');
    expect(() => plain.prepare()).toThrow('unavailable');
    await expect(plain.prepareWithMeasurements()).rejects.toThrow('unavailable');
    expect(grid.prepare().packet).toMatchObject({ charts: [expect.anything(), {
      viewId: 'dots', facets: null, unavailable: expect.stringContaining('17 facet groups'),
    }] });
    f.show(f.all);
    await f.grid.update(f.state);
    expect(grid.prepare().current()).toBe(true);
    expect(() => plain.prepare()).toThrow('unavailable');
  } finally {
    grid.dispose();
    plain.dispose();
    await f.close();
  }
});
