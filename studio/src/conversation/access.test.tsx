// @vitest-environment jsdom
import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint/ui';
import { addResult, createConversationDashboard, type ConversationResult } from 'vizfootprint/conversation';
import { ConversationDashboard } from './index.js';

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(500);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(260);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const a: ConversationResult = {
  conversation: 'A', resultId: 'wait', revision: 1, intent: 'compare', title: 'First private chart',
  scope: 'Departures', subject: 'Delay', window: 'Morning', unit: 'min', statistic: 'Median',
  fields: ['desk', 'wait'], grain: 'aggregate', rows: [{ desk: 'Red', wait: 5 }],
};
const empty = createConversationDashboard('A');
const state = addResult(empty, a);
const saved = JSON.parse(JSON.stringify(state));

it('compares the trusted chat before resolving on the server, during hydration and on switch', async () => {
  const resolve = vi.fn(() => a);
  const draw = (conversation: string) => <ConversationDashboard conversation={conversation} state={saved} resolve={resolve} />;
  const container = document.createElement('div');
  container.innerHTML = renderToString(draw('B'));
  expect(container.textContent).not.toContain(a.title);
  const root = await act(() => hydrateRoot(container, draw('B')));
  expect(resolve).not.toHaveBeenCalled();
  act(() => root.render(draw('A')));
  expect(container.textContent).toContain(a.title);
  resolve.mockClear();
  act(() => root.render(draw('B')));
  expect(container.textContent).not.toContain(a.title);
  expect(resolve).not.toHaveBeenCalled();
  act(() => root.unmount());
});

it('says there are no charts yet before the first dashboard, and only then', () => {
  const read = (saved: unknown) => renderToString(<ConversationDashboard conversation="A" state={saved as typeof state} resolve={() => a} />);
  for (const none of [null, undefined, empty]) expect(read(none)).toContain('No charts in this conversation.');
  for (const broken of [{}, 'null', { ...state, format: 1 }]) expect(read(broken)).toContain('Result unavailable');
});

it('says once how many results have no chart', () => {
  const lost = (resultId: string) => ({ ...a, resultId, rows: [] });
  const ui = render(<ConversationDashboard conversation="A" state={addResult(state, lost('one'))} resolve={() => a} />);
  expect(ui.getByRole('status').textContent).toBe('Latest result unavailable');
  for (const names of [['one', 'two'], ['one', 'two', 'three']]) {
    ui.rerender(<ConversationDashboard conversation="A" state={names.map(lost).reduce(addResult, state)} resolve={() => a} />);
    expect(ui.getByRole('status').textContent).toBe(`${names.length} latest results unavailable`);
  }
  expect(ui.getByText(a.title)).toBeTruthy();
});

it('clears the registered marks on a failed action and only rechecks on host refresh', () => {
  const context = createDashboardContext();
  const resolve = vi.fn((): ConversationResult | 'denied' => a);
  const onSave = vi.fn();
  const draw = () => <DashboardContextProvider context={context}>
    <ConversationDashboard conversation="A" state={state} resolve={resolve} onSave={onSave}/>
  </DashboardContextProvider>;
  const ui = render(draw());
  expect(context.read().charts).toHaveLength(1);
  resolve.mockReturnValueOnce('denied');
  fireEvent.click(ui.getByText('Save finding'));
  expect(ui.queryByText(a.title)).toBeNull();
  expect(context.read().charts).toHaveLength(0);
  expect(onSave).not.toHaveBeenCalled();
  ui.rerender(draw());
  expect(ui.queryByText(a.title)).toBeTruthy();
});

it('holds old slots unavailable, remounts a recovered panel and excludes historical comparisons from live context', () => {
  const context = createDashboardContext();
  const newer = { ...a, revision: 3, title: 'New value' };
  const later = { ...a, revision: 4, window: 'Evening', title: 'Later' };
  const failed = { ...a, revision: 2, rows: [] };
  const resolve = vi.fn(({ revision }: { revision: number }) => [a, newer, later].find(r => r.revision === revision));
  const draw = (input: typeof state) => <DashboardContextProvider context={context}>
    <ConversationDashboard conversation="A" state={input} resolve={resolve} onSave={vi.fn()}/>
  </DashboardContextProvider>;
  const ui = render(draw(state));
  const recovered = addResult(state, newer);
  const bar = ui.container.querySelector('.vzf-barrect')!;
  expect(bar).toBeTruthy();
  ui.rerender(draw(recovered));
  expect(ui.container.querySelector('.vzf-barrect')).not.toBe(bar);
  ui.rerender(draw(addResult(recovered, later)));
  expect(ui.getByText(/Historical result/)).toBeTruthy();
  expect(ui.getAllByText('Save finding')).toHaveLength(1);
  expect(context.read().charts.map(c => c.title)).toEqual(['Later']);
  resolve.mockClear();
  for (const previous of [state, empty]) {
    ui.rerender(draw(addResult(previous, failed)));
    expect(ui.getByRole('status').textContent).toContain('Latest result unavailable');
    expect(context.read().charts).toHaveLength(0);
  }
  expect(resolve).not.toHaveBeenCalled();
  ui.rerender(draw(recovered));
  expect(ui.getByText(newer.title)).toBeTruthy();
});

it('shows an actionable reason only when the authorized resolver provides it', () => {
  const ui = render(<ConversationDashboard conversation="A" state={state} resolve={() => 'expired'} />);
  expect(ui.getByText('Result expired')).toBeTruthy();
  ui.rerender(<ConversationDashboard conversation="A" state={state} resolve={() => ({ ...a, title: 'wrong' })}/>);
  expect(ui.getByText(/Result changed/)).toBeTruthy();
  expect(ui.queryByText('wrong')).toBeNull();
});

it('shows a dashboard saved by an earlier page load as unavailable until its result is delivered again', () => {
  const earlier = JSON.parse(JSON.stringify(state).replace(/local-[0-9a-f]{16}/g, 'local-0123456789abcdef'));
  const draw = (shown: typeof state) => <ConversationDashboard conversation="A" state={shown} resolve={() => a} />;
  const ui = render(draw(earlier));
  expect(ui.getByRole('status').textContent).toBe('Result unavailable');
  ui.rerender(draw(addResult(earlier, a)));
  expect(ui.getByText(a.title)).toBeTruthy();
  expect(ui.queryByText('Result unavailable')).toBeNull();
});
