// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { addResult, createConversationDashboard, type ConversationResult } from 'vizfootprint/conversation';
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint/ui';
import type { MarkFrame, MarkScreen } from 'vizfootprint/ui/binding';
import { ConversationDashboard } from './index.js';

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(500);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(260);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const trend: ConversationResult = {
  conversation: 'queue', revision: 1, resultId: 'waiting', title: 'Queue length', subject: 'Departures',
  intent: 'trend', scope: 'Ticket desk', window: 'First shift', grain: 'aggregate',
  statistic: '95th percentile', unit: 'min', fields: ['day', 'wait'],
  rows: [{ day: '2026-04-06', wait: 41.2378 }, { day: '2026-04-13', wait: 18 }],
};

function chart(result: ConversationResult, context: ReturnType<typeof createDashboardContext>, screen?: MarkScreen) {
  const state = addResult(createConversationDashboard('queue'), result);
  expect(state.panels).toHaveLength(1);
  return <DashboardContextProvider context={context}>
    <ConversationDashboard conversation="queue" state={state} resolve={() => result}
      onSelect={() => {}} markScreenFor={() => screen} />
  </DashboardContextProvider>;
}

it('keeps the producer’s statistic in titles, keyboard controls, screen marks and committed descriptions', () => {
  const context = createDashboardContext();
  let read: () => MarkFrame | undefined;
  const screen: MarkScreen = { attach(next) { read = next; return () => {}; } };
  const ui = render(chart(trend, context, screen));
  for (const statistic of ['95th percentile', 'Observed maximum', 'Median', 'Mean']) {
    ui.rerender(chart({ ...trend, statistic }, context, screen));
    const title = ui.container.querySelector('.vzf-line-dot title')!.textContent!;
    expect(title).toContain(statistic);
    expect(title).toContain('41.2378');
    expect(title).not.toContain('mean ');
    const name = ui.container.querySelector('.vzf-line')!.getAttribute('aria-label')!;
    for (const label of [statistic, trend.unit, trend.scope, trend.window]) expect(name).toContain(label);
    const range = ui.getByRole('button', { name: /Select a range of day/ });
    expect(range.getAttribute('aria-label')).toContain(statistic);
    const frame = read!()!;
    expect(frame.marks).toMatchObject([{ measure: 41.2378 }, { measure: 18 }]);
    expect(frame.marks[0]).not.toHaveProperty('mean');
    expect(context.read().charts[0]).toMatchObject({
      details: { aggregate: statistic, scope: trend.scope, window: trend.window },
      channels: { y: { field: 'wait', unit: 'min' } },
    });
  }
});

it('withholds measured values, scope and window on a values-off context', () => {
  const context = createDashboardContext({ includeValues: false });
  render(chart(trend, context));
  const description = context.read().charts[0]!;
  expect(description.channels.y!.domain).toBeUndefined();
  expect(JSON.stringify(description)).not.toMatch(/41\.2378|Ticket desk|First shift|2026-04-06/);
});

it('shows a signed matrix with named units, a distinct scroll region and zero as the midpoint', () => {
  const context = createDashboardContext();
  const matrix: ConversationResult = {
    ...trend, intent: 'matrix', fields: ['desk', 'day', 'wait'],
    rows: [{ desk: 7, day: 'Monday', wait: -12 }, { desk: 8, day: 'Monday', wait: -4 }],
  };
  const ui = render(chart(matrix, context));
  const table = ui.getByRole('table', { name: /Queue length.*wait.*min/ });
  expect(table.getAttribute('aria-label')).not.toEqual(ui.getByRole('region', { name: /Queue length/ }).getAttribute('aria-label'));
  expect(context.read().charts[0]!.channels.color!.domain).toEqual([-12, 12]);
  expect(table.innerHTML).toContain('var(--vzf-');
  expect(table.innerHTML).not.toContain('rgba(');
  const zero = { ...matrix, rows: matrix.rows.map(row => ({ ...row, wait: 0 })) };
  ui.rerender(chart(zero, context));
  expect(context.read().charts[0]!.channels.color!.domain).toEqual([0, 0]);
  expect(table.innerHTML).not.toMatch(/NaN|Infinity/);
});

it('offers no inert axis controls and remounts the chart when the pinned content changes', () => {
  const context = createDashboardContext();
  const ui = render(chart(trend, context));
  const before = ui.container.querySelector('.vzf-line');
  expect(before).toBeTruthy();
  fireEvent.keyDown(ui.getByRole('button', { name: /Select a range/ }), { key: 'Enter' });
  expect(ui.getAllByRole('slider')).toHaveLength(2);
  ui.rerender(chart({ ...trend, revision: 2, rows: trend.rows.map(row => ({ ...row, wait: 82 })) }, context));
  expect(ui.container.querySelector('.vzf-line')).not.toBe(before);
  expect(ui.queryByRole('slider')).toBeNull();
  for (const result of [trend, { ...trend, intent: 'compare' as const }, {
    ...trend, intent: 'relationship' as const, xUnit: 'people', fields: ['desks', 'wait'],
    rows: [{ desks: 3, wait: 22 }, { desks: 7, wait: 10 }],
  }]) {
    ui.rerender(chart(result, context));
    expect(ui.queryByRole('button', { name: /Encode the/ })).toBeNull();
    expect(ui.container.querySelector('[data-vzf=axis-title]')).toBeTruthy();
    expect(context.read().charts[0]!.details).toMatchObject({ statistic: result.statistic, scope: result.scope, window: result.window });
  }
});
