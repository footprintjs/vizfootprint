// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import {
  addResult, createConversationDashboard, type ConversationResult, type ConversationView,
} from 'vizfootprint/conversation';
import { createDashboardContext, DashboardContextProvider, type RenderSelection, type SelectionClauseView } from 'vizfootprint/ui';
import type { MarkFrame, MarkScreen } from 'vizfootprint/ui/binding';
import { ConversationDashboard } from './index.js';

beforeEach(() => {
  // JSDOM has no layout. Give the real ChartFrame a measured flex cell.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(500);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(260);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const comparison: ConversationResult = {
  conversation: 'one', revision: 1, resultId: 'bars', title: 'Wait by desk', subject: 'Queue',
  intent: 'compare', scope: 'Departures', window: 'Monday', grain: 'aggregate',
  statistic: 'Median', unit: 'min', fields: ['desk', 'wait'],
  rows: [{ desk: 7, wait: 12, secret: 'unrelated' }, { desk: 9, wait: 2 }],
};
const trend: ConversationResult = {
  ...comparison, resultId: 'time', title: 'Wait over time', intent: 'trend', fields: ['day', 'wait'],
  rows: [{ day: '2026-04-06', wait: 2 }, { day: '2026-04-13', wait: 4 }],
};
const matrix: ConversationResult = {
  ...comparison, resultId: 'matrix', title: 'Change by shift', intent: 'matrix', fields: ['desk', 'early', 'change'],
  rows: [{ desk: 7, early: true, change: 0 }, { desk: 9, early: true, change: -4 }, { desk: 7, early: false, change: 2 }],
};
const distribution: ConversationResult = {
  ...comparison, resultId: 'bins', title: 'Wait distribution', intent: 'distribution', grain: 'observation',
  statistic: 'Observed', fields: ['wait'], rows: [{ wait: 0 }, { wait: 1 }, { wait: 10 }],
};
const relationship: ConversationResult = {
  ...distribution, resultId: 'pairs', title: 'Traffic and wait', intent: 'relationship', xUnit: 'people',
  fields: ['traffic', 'wait'], rows: [{ traffic: 2, wait: 1 }, { traffic: 3, wait: 5 }],
};
function input(...results: ConversationResult[]) {
  const state = results.reduce(addResult, createConversationDashboard('one'));
  expect(state.panels).toHaveLength(results.length);
  return { state, resolve: ({ resultId }: { resultId: string }) => results.find(result => result.resultId === resultId) };
}

it('draws four native plots and the measured matrix with the actual bindings and units', () => {
  const context = createDashboardContext();
  const props = input(comparison, trend, relationship, distribution, matrix);
  const onSelect = vi.fn();
  const { container, getAllByRole, unmount } = render(<DashboardContextProvider context={context}>
    <ConversationDashboard conversation="one" {...props} onSelect={onSelect} />
  </DashboardContextProvider>);
  expect(getAllByRole('heading').map(node => node.textContent)).toEqual(
    [comparison, trend, relationship, distribution, matrix].map(result => result.title));
  expect(container.querySelectorAll('.vzf-line-dot')).toHaveLength(2);
  expect(container.querySelectorAll('.vzf-dot')).toHaveLength(2);
  expect(container.querySelectorAll('.vzf-hist-hit')).toHaveLength(10);
  expect(container.querySelector('.vzf-bar')!.getAttribute('viewBox')).toBe('0 0 500 260');
  expect(container.textContent).toContain('Departures · Monday');
  expect(container.textContent).toContain('Queue · Median (min)');
  const picture = context.read();
  expect(picture.charts).toHaveLength(5);
  const chart = (kind: string) => picture.charts.find(c => c.kind === kind);
  expect(chart('bar')).toMatchObject({ marks: 2, channels: { x: { field: 'desk' }, y: { field: 'wait', unit: 'min' } } });
  expect(chart('line')).toMatchObject({ marks: 2, channels: { x: { field: 'day', scale: 'date' } } });
  expect(chart('scatter')).toMatchObject({ marks: 2, channels: {
    x: { field: 'traffic', unit: 'people' }, y: { field: 'wait', unit: 'min' },
  } });
  expect(chart('histogram')).toMatchObject({ marks: 10, channels: { x: { field: 'wait', unit: 'min' } } });
  expect(chart('heatmap')).toMatchObject({ marks: 3, details: { missingCells: 1 }, channels: {
    x: { field: 'desk' }, y: { field: 'early' }, color: { field: 'change', unit: 'min' },
  } });
  expect(JSON.stringify(picture)).not.toContain('unrelated');
  const bins = container.querySelectorAll('.vzf-hist-hit');
  fireEvent.keyDown(bins[0]!, { key: 'Enter' });
  expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ resultId: 'bins' }),
    { encoding: { kind: 'interval', field: 'wait' }, rawValue: [0, { exclusive: 1 }] });
  fireEvent.keyDown(bins[9]!, { key: ' ' });
  expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ resultId: 'bins' }),
    { encoding: { kind: 'interval', field: 'wait' }, rawValue: [9, 10] });
  unmount();
  expect(context.read().charts).toHaveLength(0);
});

it('preserves numeric epoch positions on both eligible trend charts', () => {
  const context = createDashboardContext();
  const epoch = { ...trend, rows: [{ day: 1775433600000, wait: -4 }, { day: 1776038400000, wait: 3 }] };
  const props = input(epoch, { ...epoch, resultId: 'points', prefer: 'scatter' });
  render(<DashboardContextProvider context={context}><ConversationDashboard conversation="one" {...props} /></DashboardContextProvider>);
  const charts = context.read().charts;
  expect(charts.map(c => c.kind).sort()).toEqual(['line', 'scatter']);
  for (const chart of charts) expect(chart).toMatchObject({
    marks: 2, channels: { x: { field: 'day', unit: 'epoch ms', scale: 'linear' } },
  });
});

it('moves and dismisses only through the controlled state, including after reopening', () => {
  const onChange = vi.fn();
  const { state, resolve } = input(comparison, trend);
  const draw = (value: typeof state) => <ConversationDashboard conversation="one" state={value} resolve={resolve} onChange={onChange} />;
  const view = render(draw(JSON.parse(JSON.stringify(state))));
  const controls = () => within(view.getByRole('article', { name: comparison.title }));
  const earlier = () => controls().getByText('Move earlier') as HTMLButtonElement;
  const later = () => controls().getByText('Move later') as HTMLButtonElement;
  expect(earlier().disabled).toBe(true);
  fireEvent.click(later());
  const moved = onChange.mock.lastCall![0] as typeof state;
  expect(moved.panels).toEqual([...state.panels].reverse());
  expect(view.getAllByRole('article')[0]).toBe(controls().getByText(comparison.title).closest('article'));
  view.rerender(draw(moved));
  expect(later().disabled).toBe(true);
  fireEvent.click(earlier());
  expect(onChange).toHaveBeenLastCalledWith(state);
  fireEvent.click(controls().getByText('Dismiss'));
  const dismissed = onChange.mock.lastCall![0] as typeof state;
  expect(dismissed.panels).toEqual([state.panels[1]]);
  expect(dismissed.dismissed).toEqual([state.panels[0]!.id]);
  view.rerender(draw(dismissed));
  expect(view.queryByText(comparison.title)).toBeNull();
  fireEvent.click(view.getByText('Dismiss'));
  view.rerender(draw(onChange.mock.lastCall![0]));
  expect(view.getByRole('status').textContent).toContain('No charts');
});

it('rechecks a grant at press time and retires DOM, mark readers and context on withdrawal', () => {
  const { state, resolve: grant } = input(comparison, trend);
  const context = createDashboardContext();
  const onSave = vi.fn(), onSelect = vi.fn(), detach = vi.fn();
  let read: () => MarkFrame | undefined;
  const screen: MarkScreen = { attach(next) { read = next; return detach; } };
  const markScreenFor = (view: ConversationView) => view.resultId === 'bars' ? screen : undefined;
  let allowed = true;
  const resolve = (ref: { resultId: string }) => allowed || ref.resultId !== 'bars' ? grant(ref) : undefined;
  const draw = () => <DashboardContextProvider context={context}>
    <ConversationDashboard conversation="one" {...{ state, resolve, onSave, onSelect, markScreenFor }} />
  </DashboardContextProvider>;
  const view = render(draw());
  const first = within(view.getByRole('article', { name: comparison.title }));
  const press = () => fireEvent.click(first.getByText('Save finding'));
  const bar = () => fireEvent.click(view.container.querySelector('.vzf-barrect')!);
  expect(read!()!.marks).toHaveLength(2);
  press();
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
    rows: [{ desk: 7, wait: 12 }, { desk: 9, wait: 2 }],
  }), state.panels[0]);
  bar();
  expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: state.panels[0]!.id }),
    { encoding: { field: 'desk', kind: 'point' }, rawValue: 7 });
  allowed = false;
  press();
  expect(view.container.querySelector('.vzf-bar')).toBeNull();
  expect(context.read().charts.map(c => c.title)).toEqual([trend.title]);
  expect(detach).toHaveBeenCalled();
  expect(read!()).toBeUndefined();
  allowed = true;
  view.rerender(draw());
  allowed = false;
  bar();
  expect(view.container.querySelector('.vzf-bar')).toBeNull();
  expect(onSave).toHaveBeenCalledOnce();
  expect(onSelect).toHaveBeenCalledOnce();
  view.rerender(draw());
  expect(view.container.innerHTML).not.toContain(comparison.title);
  expect(view.container.querySelector('.vzf-bar')).toBeNull();
  expect(view.getByRole('status').textContent).toBe('Result unavailable');
  expect(view.getAllByText('Save finding')).toHaveLength(1);
  expect(context.read().charts.map(c => c.title)).toEqual([trend.title]);
  expect(detach).toHaveBeenCalled();
  expect(read!()).toBeUndefined();
});

it('never resolves a panel copied in from another conversation', () => {
  const { state } = input(comparison);
  const resolve = vi.fn(() => comparison);
  const view = render(<ConversationDashboard conversation="one" state={{ ...state, conversation: 'two' }} resolve={resolve} />);
  expect(resolve).not.toHaveBeenCalled();
  expect(view.getByRole('status').textContent).toBe('Result unavailable');
  expect(view.queryByRole('button')).toBeNull();
  const get = vi.fn(() => 'one');
  const bad = Object.defineProperty({ ...state }, 'conversation', { get });
  view.rerender(<ConversationDashboard conversation="one" state={bad} resolve={resolve} />);
  view.rerender(<ConversationDashboard conversation="one" state={{} as typeof state} resolve={resolve} />);
  expect(get).not.toHaveBeenCalled();
  expect(resolve).not.toHaveBeenCalled();
});

it('outlines only numeric line intervals on the bound timestamp field', () => {
  const props = input({ ...trend, rows: [{ day: 1, wait: 4 }, { day: 2, wait: 8 }] });
  const draw = (field: string) => <ConversationDashboard conversation="one" {...props} selectionFor={() => ({
    selfClauseId: 'plot', resolve: 'intersect', clauses: new Map([
      ['plot', { field, kind: 'interval', value: [1, 2], predicate: () => true }],
    ]),
  })} />;
  const view = render(draw('yesterday'));
  expect(view.container.querySelectorAll('.vzf-line-dot.vzf-selected')).toHaveLength(0);
  view.rerender(draw('day'));
  expect(view.container.querySelectorAll('.vzf-line-dot.vzf-selected')).toHaveLength(2);
});

it('does not clear a stale bar or histogram clause for another field at a reused address', () => {
  const props = input(comparison, distribution, trend);
  const onSelect = vi.fn();
  const draw = (correct: boolean) => {
    function selectionFor(view: ConversationView): RenderSelection {
      const histogram = view.chartKind === 'histogram';
      const field = correct ? view.channels.x! : 'oldField';
      const own: SelectionClauseView = { field, kind: histogram ? 'interval' : 'point',
        value: histogram ? [0, { exclusive: 1 }] : 7, predicate: () => true };
      return { selfClauseId: view.id, resolve: 'intersect', clauses: new Map<string, SelectionClauseView>([
        [view.id, own], ['mirror', { ...own, response: 'mirror' }],
        ['linked', { ...own, response: 'highlight' }],
      ]) };
    }
    return <ConversationDashboard conversation="one" {...props} onSelect={onSelect} selectionFor={selectionFor} />;
  };
  const view = render(draw(false));
  const press = () => {
    fireEvent.click(view.container.querySelector('.vzf-barrect')!);
    fireEvent.keyDown(view.container.querySelector('.vzf-hist-hit')!, { key: 'Enter' });
  };
  press();
  view.rerender(draw(true));
  press();
  expect(onSelect.mock.calls.map(([, selection]) => selection.rawValue)).toEqual([7, [0, { exclusive: 1 }], null, null]);
});

it('distinguishes a numeric desk from a new string desk with the same spelling', () => {
  const asText = { ...comparison, revision: 2, rows: [{ desk: '7', wait: 4 }, { desk: '9', wait: 2 }] };
  const props = input(asText);
  const onSelect = vi.fn();
  function draw(kind: 'point' | 'match', value: unknown, mirror = false) {
    const id = props.state.panels[0]!.id;
    const selection: RenderSelection = {
      selfClauseId: id, resolve: 'intersect',
      clauses: new Map([[mirror ? 'linked' : id, {
        field: 'desk', kind, value, predicate: () => true, response: mirror ? 'mirror' : undefined,
      }]]),
    };
    return <ConversationDashboard conversation="one" {...props} onSelect={onSelect} selectionFor={() => selection} />;
  }
  const view = render(draw('point', 7));
  const bars = () => [...view.container.querySelectorAll('.vzf-barrect')];
  const selected = () => bars().map(bar => bar.classList.contains('vzf-selected'));
  expect(selected()).toEqual([false, false]);
  fireEvent.click(bars()[0]!);
  expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ revision: 2 }),
    { encoding: { kind: 'point', field: 'desk' }, rawValue: '7' });
  view.rerender(draw('point', 7, true));
  expect(selected()).toEqual([false, false]);
  const mixed = Object.freeze({ values: Object.freeze([7, '9']) });
  view.rerender(draw('match', mixed));
  expect(selected()).toEqual([false, true]);
  view.rerender(draw('match', mixed, true));
  expect(selected()).toEqual([false, true]);
  view.rerender(draw('match', { values: [7, '9', 'outside'] }));
  fireEvent.click(bars()[0]!, { shiftKey: true });
  expect(onSelect).toHaveBeenLastCalledWith(expect.anything(), {
    encoding: { kind: 'match', field: 'desk' }, rawValue: { values: ['9', 'outside', '7'] },
  });
  view.rerender(draw('match', { values: [7], exclude: true }));
  expect(view.container.querySelector('.vzf-excluded')).toBeNull();
  view.rerender(draw('match', null));
  expect(selected()).toEqual([false, false]);
  view.rerender(draw('point', '7'));
  expect(selected()).toEqual([true, false]);
  fireEvent.click(bars()[0]!);
  expect(onSelect).toHaveBeenLastCalledWith(expect.anything(), { encoding: { kind: 'point', field: 'desk' }, rawValue: null });
});

it('leaves missing pairs unselectable and clears only the exact committed typed cell', () => {
  const props = input(matrix);
  const onSelect = vi.fn();
  const draw = (selection?: RenderSelection) =>
    <ConversationDashboard conversation="one" {...props} onSelect={onSelect} selectionFor={() => selection} />;
  const view = render(draw());
  expect(view.getByText('No measurement').closest('td')!.querySelector('button')).toBeNull();
  const button = () => view.getByRole('button', { name: 'desk 7, early true, change 0 min' });
  expect(button().textContent).toBe('0');
  expect(view.getByText('-4')).toBeTruthy();
  fireEvent.click(button());
  const encoding = { kind: 'cell', fields: ['desk', 'early'] };
  expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ chartKind: 'heatmap' }), { encoding, rawValue: [7, true] });
  expect(button().getAttribute('aria-pressed')).toBe('false');
  const clause = (fields: readonly [string, string], value: unknown): RenderSelection => ({
    selfClauseId: 'matrix', resolve: 'intersect',
    clauses: new Map([['matrix', { field: 'desk × early', fields, kind: 'cell', value, predicate: () => true }]]),
  });
  for (const other of [clause(['other', 'early'], [7, true]), clause(['desk', 'other'], [7, true]),
    clause(['desk', 'early'], ['7', true])]) {
    view.rerender(draw(other));
    expect(button().getAttribute('aria-pressed')).toBe('false');
  }
  view.rerender(draw(clause(['desk', 'early'], [7, true])));
  expect(button().getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(button());
  expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ chartKind: 'heatmap' }), { encoding, rawValue: null });
});

it('keeps a zero-only matrix readable without a selection callback', () => {
  const context = createDashboardContext({ includeValues: false });
  const zero = { ...matrix, rows: matrix.rows.map(row => ({ ...row, change: 0 })) };
  const view = render(<DashboardContextProvider context={context}><ConversationDashboard conversation="one" {...input(zero)} /></DashboardContextProvider>);
  expect(view.queryByRole('button')).toBeNull();
  expect(view.getAllByText('0')).toHaveLength(3);
  const chart = context.read().charts[0]!;
  expect(chart.channels.color!.domain).toBeUndefined();
  expect(chart.actions).toEqual([]);
});
