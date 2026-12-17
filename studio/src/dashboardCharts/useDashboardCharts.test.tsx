// @vitest-environment jsdom
import { StrictMode, Suspense } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { ChartRecipe } from 'vizfootprint/dashboard-charts';
import { openLibrary } from '../desk/desk.fixture.js';
import { timeTravelOf } from 'vizfootprint/ui';
import { useDashboardCharts, type DashboardChartsOptions } from './index.js';

afterEach(cleanup);
const measure = { field: 'wait', unit: 'min' };
const compare = {
  id: 'desks', title: 'Queue', goal: 'compare', category: { field: 'desk' }, measure, aggregate: 'mean',
} as const;
const bins = { id: 'duration', title: 'Wait times', goal: 'distribution', bins: 2, measure } as const;
const rows = [{ desk: 'A', wait: 3 }, { desk: 'B', wait: 5 }];
function openBoard(cell?: DashboardChartsOptions['cell'], session: DashboardChartsOptions['view'] = 'local', onDecision?: DashboardChartsOptions['onDecision']) {
  let state = { revision: '1', rowsFor: (): typeof rows | undefined => rows };
  let chart!: ReturnType<typeof useDashboardCharts>;
  let pause = false;
  const until = new Promise<void>(() => {});
  function Wait() {
    if (pause) throw until;
    return null;
  }
  const current = vi.fn<DashboardChartsOptions['current']>(() => state);
  function Board({ recipes }: {recipes: readonly ChartRecipe[]}) {
    chart = useDashboardCharts({ view: session, recipes, current, cell, onDecision });
    return <>
      {chart.cells.map(c => <section key={c.id}>{c.caption}{c.render({ width: 460, height: 210 })}</section>)}
      {chart.approval}<Wait />
    </>;
  }
  const tree = (recipes: readonly ChartRecipe[]) => <StrictMode><Suspense fallback="waiting">
    <Board recipes={recipes} />
  </Suspense></StrictMode>;
  const view = render(tree([compare, bins]));
  function request(id = 'desks', remove = false) {
    act(() => {
      const proposal = remove ? chart.propose('viz.remove_chart', { id })
        : chart.propose('viz.add_chart', { goal: id === 'duration' ? 'distribution' : 'compare' });
      expect(proposal.status).toBe('awaiting-viewer');
      expect(proposal).not.toHaveProperty('approve');
    });
  }
  return {
    view, current, state, request, get chart() { return chart; },
    refresh(recipes: readonly ChartRecipe[] = [compare, bins], suspended = false) {
      pause = suspended;
      view.rerender(tree(recipes));
    },
    async press(name: string) {
      await act(async () => { fireEvent.click(view.getByRole('button', { name })); });
    },
  };
}

it('adds a native measured cell only on approval, follows data and supports keep, dismiss and remove', async () => {
  const onEmit = vi.fn();
  const h = openBoard(() => ({ onEmit, caption: 'Same theme', weight: 2, clauseId: 'desk' }));
  const menu = h.chart;
  expect(menu.tools.map(t => t.name)).toEqual(['viz.add_chart']);
  expect(menu.instructions).toContain('viz.add_chart');
  expect(menu.propose('viz.remove_chart', { id: 'fixed' }).status).toBe('refused');
  h.request();
  expect(menu.propose('viz.add_chart', { goal: 'compare' }).status).toBe('refused');
  expect(h.chart.cells).toHaveLength(0);
  await h.press('Dismiss');
  expect(h.view.getByRole('status').textContent).toContain('unchanged');
  h.request();
  await h.press('Add chart');
  expect(menu.propose('viz.add_chart', { goal: 'distribution' }).status).toBe('refused');
  expect(h.chart.cells[0]).toMatchObject({ id: 'desks', label: 'Queue', caption: 'Same theme', weight: 2, clauseId: 'desk' });
  expect(h.view.getByRole('status').textContent).toContain('added');
  const bars = () => h.view.container.querySelectorAll('.vzf-barrect');
  expect(bars()).toHaveLength(2);
  fireEvent.click(bars()[0]!);
  expect(onEmit).toHaveBeenCalledWith(expect.objectContaining({ rawValue: 'A' }));
  h.state.revision = '2';
  h.state.rowsFor = () => rows.slice(1);
  h.refresh();
  expect(bars()).toHaveLength(1);
  h.request('desks', true);
  await h.press('Keep chart');
  expect(bars()).toHaveLength(1);
  h.state.revision = '3';
  h.state.rowsFor = () => undefined;
  h.refresh();
  expect(h.view.getByText(/No current measurements/)).toBeTruthy();
  h.request('desks', true);
  await h.press('Remove chart');
  expect(h.chart.cells).toHaveLength(0);
  expect(h.view.getByRole('status').textContent).toContain('removed');
});

it('retires revoked definitions without removing a sibling or restoring a previous approval', async () => {
  const h = openBoard();
  h.request();
  await h.press('Add chart');
  h.request('duration');
  await h.press('Add chart');
  expect(h.chart.cells.map(c => c.caption)).toEqual(['Queue (min)', 'Wait times']);
  const before = h.chart;
  h.refresh([bins]);
  expect(h.chart.cells.map(c => c.id)).toEqual(['duration']);
  expect(before.propose('viz.remove_chart', { id: 'duration' }).status).toBe('refused');
  h.refresh();
  expect(h.chart.cells.map(c => c.id)).toEqual(['duration']);
  h.refresh([{ ...bins, bins: 5 }]);
  expect(h.chart.cells).toHaveLength(0);
  h.refresh([]);
  expect(h.chart).toMatchObject({ tools: [], instructions: '', cells: [] });
  expect(h.chart.propose('viz.add_chart', { goal: 'compare' }).status).toBe('refused');
});

it('retires a pending answer on navigation, closes on unavailable data, and checks the last read', async () => {
  const h = openBoard();
  h.request();
  h.state.revision = '2';
  h.refresh();
  expect(h.chart.approval).toBeNull();
  h.request();
  h.current.mockReturnValueOnce(h.state).mockReturnValueOnce(h.state).mockReturnValueOnce(undefined);
  await h.press('Add chart');
  expect(h.view.getByRole('status').textContent).toContain('Refresh');
  expect(h.chart.cells).toHaveLength(0);
  h.current.mockImplementation(() => { throw Error('no access'); });
  h.refresh();
  expect(h.chart.tools).toHaveLength(0);
  h.current.mockReturnValue(undefined);
  h.refresh();
  expect(h.chart.tools).toHaveLength(0);
});

it('keeps the viewer decision available when React temporarily hides the board', async () => {
  const h = openBoard();
  h.request();
  h.refresh(undefined, true);
  expect(h.view.getByText('waiting')).toBeTruthy();
  h.refresh();
  await h.press('Add chart');
  expect(h.chart.cells).toHaveLength(1);
});

it('blocks reentry and a proposal whose host unmounts it during the source read', () => {
  const h = openBoard();
  const call = () => h.chart.propose('viz.add_chart', { goal: 'compare' });
  let nested;
  h.state.rowsFor = () => {
    nested = call().status;
    h.view.unmount();
    return rows;
  };
  expect(call().status).toBe('refused');
  expect(nested).toBe('refused');
  expect(call().status).toBe('refused');
});

it('a prior approval button cannot read a retired data source', () => {
  const h = openBoard();
  const rowsFor = vi.fn(() => rows);
  h.state.rowsFor = rowsFor;
  h.request();
  const previous = render(h.chart.approval);
  const old = previous.container.querySelector('button')!;
  h.refresh([]);
  rowsFor.mockClear();
  fireEvent.click(old);
  expect(rowsFor).not.toHaveBeenCalled();
  expect(h.chart.cells).toHaveLength(0);
});

it('hooks approval into the time bar and reads the actual layout at each seek', async () => {
  const { view } = openLibrary();
  await view.refresh();
  const h = openBoard(undefined, view);
  const rail = () => timeTravelOf(view.getState()).explore;
  expect(rail().coverage.total).toBe(0);
  h.request();
  await h.press('Dismiss');
  expect(rail().coverage.total).toBe(0);
  h.request();
  await h.press('Add chart');
  expect(h.chart.cells.map(c => c.id)).toEqual(['desks']);
  expect(rail().at).toBe(1);
  h.request('desks', true);
  await h.press('Remove chart');
  expect(rail().at).toBe(2);
  expect(h.chart.cells).toEqual([]);
  h.request();
  await act(async () => { await view.stepBack(); });
  expect(h.chart.approval).toBeNull();
  expect(h.chart.cells.map(c => c.id)).toEqual(['desks']);
  expect(rail().at).toBe(1);
  h.refresh([bins]);
  expect(h.chart.cells).toEqual([]);
  expect(h.chart.tools).toEqual([]);
  expect(h.view.getByRole('status').textContent).toMatch(/unavailable/);
  h.refresh();
  await act(async () => { await view.stepForward(); });
  expect(h.chart.cells).toEqual([]);
  expect(rail().coverage.shown).toBe(2);
});

it('holds the menu while an accepted change is being confirmed', async () => {
  const { view } = openLibrary();
  await view.refresh();
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  const write = view.setLayoutNote.bind(view);
  vi.spyOn(view, 'setLayoutNote').mockImplementation(async (...args) => {
    await wait;
    return write(...args);
  });
  const h = openBoard(undefined, view);
  h.request();
  await h.press('Add chart');
  await h.press('Dismiss');
  expect(h.chart.propose('viz.add_chart', { goal: 'distribution' }).status).toBe('refused');
  await act(async () => release());
  expect(h.chart.cells.map(c => c.id)).toEqual(['desks']);
  expect(view.getState().commits).toHaveLength(1);
});

it('keeps stable host controls, emits decisions exactly once and retires stale callbacks', async () => {
  const decisions = vi.fn();
  const h = openBoard(undefined, 'local', decisions);
  h.request();
  const { approval, pending } = h.chart;
  h.refresh();
  expect(h.chart.approval).toBe(approval);
  expect(h.chart.pending).toBe(pending);
  expect(h.view.getByRole('button', { name: 'Add chart' }).getAttribute('style')).toContain('--vzf-ink');
  h.state.revision = '2';
  h.refresh();
  expect(h.chart.pending).toBeNull();
  await pending!.approve();
  h.request();
  const next = h.chart.pending!;
  await act(async () => {
    await next.approve();
    await next.decline();
  });
  h.request('desks', true);
  await h.press('Keep chart');
  expect(decisions.mock.calls.map(([d]) => [d.id, d.action, d.status])).toEqual([
    ['desks', 'add', 'awaiting-viewer'], ['desks', 'add', 'expired'],
    ['desks', 'add', 'awaiting-viewer'], ['desks', 'add', 'applied'],
    ['desks', 'remove', 'awaiting-viewer'], ['desks', 'remove', 'declined'],
  ]);
});

it('reports a missing acknowledgement once, without promoting it to a decline', async () => {
  const { view } = openLibrary();
  await view.refresh();
  const decisions = vi.fn(() => { throw Error('observer failed'); });
  const h = openBoard(undefined, view, decisions);
  vi.spyOn(view, 'setLayoutNote').mockRejectedValueOnce(Error('lost ack'));
  h.request();
  await h.press('Add chart');
  expect(h.view.getByRole('status').textContent).toContain('check the outcome');
  expect(decisions).toHaveBeenLastCalledWith({ id: 'desks', action: 'add', status: 'unknown' });
  expect(h.chart.cells).toEqual([]);
  h.request();
  await h.press('Add chart');
  expect(decisions).toHaveBeenLastCalledWith({ id: 'desks', action: 'add', status: 'applied' });
  expect(decisions).toHaveBeenCalledTimes(4);
});

it('announces expiry on a refusal at write time', async () => {
  const statuses: string[] = [];
  const h = openBoard(undefined, 'local', d => statuses.push(d.status));
  h.request();
  h.state.revision = '3';
  await h.press('Add chart');
  expect(statuses).toEqual(['awaiting-viewer', 'expired']);
});

it('a revision change during a write cannot replace a lost acknowledgement with expiry', async () => {
  const { view } = openLibrary();
  await view.refresh();
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  vi.spyOn(view, 'setLayoutNote').mockImplementation(async () => {
    await wait;
    throw Error('lost acknowledgement');
  });
  const statuses: string[] = [];
  const h = openBoard(undefined, view, d => statuses.push(d.status));
  h.request();
  await h.press('Add chart');
  h.state.revision = '2';
  h.refresh();
  expect(h.chart.pending).toBeNull();
  expect(statuses).toEqual(['awaiting-viewer']);
  await act(async () => release());
  expect(statuses).toEqual(['awaiting-viewer', 'unknown']);
});
