// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import { DashboardContextProvider, createDashboardContext, useChartDescription } from './index.js';
import { describe as project } from './describe.js';
import { VizBar } from '../charts/VizBar.js';
import { type ChartDescriptionInput } from './types.js';

afterEach(cleanup);

it('preserves paired fields, separates partial hover and withholds refusal wording in metadata mode', () => {
  const input: ChartDescriptionInput = {
    viewId: 'a', kind: 'heatmap', channels: {}, unavailable: 'private group A overlaps B',
    hover: { hovered: null, partly: new Set(['private']) },
    selection: { selfClauseId: 'a', resolve: 'intersect', clauses: new Map([['a', {
      kind: 'cell', field: 'City and region', fields: ['city', 'region'], value: ['Paris', 'North'], predicate: () => true,
    }]]) },
  };
  const chart = project(input, { includeValues: false });
  expect(chart).toMatchObject({ unavailable: 'unavailable', hovered: 0, partlyHovered: 1, selections: [{ fields: ['city', 'region'] }] });
  expect(JSON.stringify(chart)).not.toMatch(/private|Paris/);
});

it('can replace one chart without replaying unchanged charts, with a full read on loss or version change', () => {
  const ctx = createDashboardContext();
  const show = (version: number, selected?: string, id = 'one', count = 2) => (
    <DashboardContextProvider context={ctx} cursor={selected ?? null} dataVersion={version}>
      {Array.from({ length: count }, (_, i) => <VizBar key={i} viewId={i === 0 ? id : String(i)} selected={i === 0 ? selected : null}
        data={[{ category: 'A', count: 0 }]} />)}
    </DashboardContextProvider>
  );
  const { rerender } = render(show(1));
  const initial = ctx.read();
  expect(ctx.forTurn()).toMatchObject({ kind: 'full', revision: initial.revision });
  expect(ctx.forTurn(initial)).toMatchObject({ kind: 'delta', changed: [] });
  expect(ctx.forTurn({ ...initial }).kind).toBe('full');
  rerender(show(1, 'A'));
  expect(ctx.forTurn(initial)).toEqual({ kind: 'delta', base: initial.revision, revision: ctx.read().revision,
    cursor: 'A', changed: [{ index: 0, chart: ctx.read().charts[0] }] });
  rerender(show(2, 'A'));
  expect(ctx.forTurn(initial).kind).toBe('full');
  rerender(show(1, 'A', 'new'));
  expect(ctx.forTurn(initial).kind).toBe('full');
  rerender(show(1, 'A', 'one', 1));
  expect(ctx.forTurn(initial).kind).toBe('full');
  const single = ctx.read();
  rerender(show(1, undefined, 'one', 1));
  expect(ctx.forTurn(single).kind).toBe('full');
  rerender(show(1, undefined, 'one', 33));
  const tooMany = ctx.read();
  expect(ctx.forTurn(single).kind).toBe('full');
  rerender(show(1));
  expect(ctx.forTurn(tooMany).kind).toBe('full');
});

it.each(['scatter', 'frame', 'bar'] as const)('never shortens a %s identity into another grant', kind => {
  const ctx = createDashboardContext();
  const prefix = 'x'.repeat(159);
  const exact = prefix + '…';
  const grant = createVizDashboardAssistant(ctx, {
    charts: [{ viewId: exact, field: 'a', title: 'View', unit: 's' }], frames: [exact], revision: () => '1',
  });
  function Slot({ id }: { id: string }) {
    useChartDescription(() => ({ viewId: id, kind, channels: {}, title: id === exact ? 'allowed' : 'hidden' }));
    return null;
  }
  const show = (id: string) => <DashboardContextProvider context={ctx}><Slot id={id} /></DashboardContextProvider>;
  const { rerender } = render(show(exact));
  const first = grant.prepare();
  expect(ctx.read().charts[0]?.viewId).toBe(exact);
  first.acknowledge();
  rerender(show(prefix + '-other'));
  expect(first.current()).toBe(false);
  expect(() => grant.prepare(true)).toThrow('unavailable');
  expect(ctx.read()).toMatchObject({ charts: [], omittedCharts: 1 });
  rerender(show(exact));
  expect(grant.prepare(true).packet).toMatchObject({ kind: 'full', charts: [{ viewId: exact, title: 'allowed' }] });
  grant.dispose();
});
