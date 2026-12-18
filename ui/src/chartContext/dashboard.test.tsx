// @vitest-environment jsdom
import { StrictMode, Suspense, startTransition, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { VizBar } from '../charts/VizBar.js';
import { VizTable } from '../charts/VizTable.js';
import type { RenderSelection, SelectionClauseView } from '../contract/types.js';
import { createDashboardContext, DashboardContextProvider, type DashboardContext, type DashboardSnapshot } from './index.js';
import { useChartDescription } from './useChartDescription.js';
import type { ChartDescriptionInput } from './types.js';
import { describe as project } from './describe.js';

afterEach(cleanup);

const input: ChartDescriptionInput = { viewId: 'sales', kind: 'bar', channels: {} };

function clause(value: unknown, kind: SelectionClauseView['kind'] = 'point'): SelectionClauseView {
  return { field: 'item', value, kind, predicate: () => { throw Error('This read must not run a row predicate'); } };
}
function fold(entries: Record<string, SelectionClauseView>): RenderSelection {
  return { clauses: new Map(Object.entries(entries)), selfClauseId: input.viewId, resolve: 'intersect' };
}

describe('one local snapshot of committed charts', () => {
  it('renders without binding for a foreign reader and enrolls when given the local context', () => {
    const local = createDashboardContext();
    const chart = (context: DashboardContext) => (
      <DashboardContextProvider context={context} cursor={3}>
        <VizBar viewId="north" data={[{ category: 'N', count: 2 }]} />
      </DashboardContextProvider>
    );
    const { container, rerender } = render(chart({ ...local }));
    expect(container.querySelector('svg')).toBeTruthy();
    expect(local.read()).toEqual({ revision: 0, charts: [], omittedCharts: 0 });
    rerender(chart(local));
    expect(local.read()).toMatchObject({ cursor: 3, charts: [{ viewId: 'north' }] });
    rerender(chart({ ...local }));
    expect(local.read().charts).toEqual([]);
  });

  it('batches a multi-chart commit, preserves identity for a repaint and removes detached views', async () => {
    const ctx = createDashboardContext();
    const before = ctx.read();
    expect(before).toEqual({ revision: 0, charts: [], omittedCharts: 0 });
    const seen: DashboardSnapshot[] = [];
    const stop = ctx.subscribe(() => seen.push(ctx.read()));
    const other = vi.fn();
    const stopOther = ctx.subscribe(other);
    const view = (cursor: number | null, dataVersion: string, count = 2) => (
      <StrictMode>
        <DashboardContextProvider context={ctx} cursor={cursor} dataVersion={dataVersion}>
          <VizBar viewId="north" data={[{ category: 'N', count }]} />
          <VizBar viewId="south" data={[{ category: 'S', count }]} />
        </DashboardContextProvider>
      </StrictMode>
    );
    const { rerender, unmount } = render(view(null, 'a'));
    expect(seen).toHaveLength(0);
    const first = ctx.read();
    expect(first).toMatchObject({ revision: 1, cursor: null, dataVersion: 'a' });
    expect(first.charts.map(c => c.viewId)).toEqual(['north', 'south']);
    expect(before.charts).toHaveLength(0);
    await Promise.resolve();
    expect(seen).toEqual([first]);
    expect(other).toHaveBeenCalledTimes(1);
    stopOther();
    rerender(view(null, 'a'));
    await Promise.resolve();
    expect(ctx.read()).toBe(first);
    expect(seen).toHaveLength(1);
    rerender(view(0, 'a'));
    await Promise.resolve();
    expect(ctx.read()).toMatchObject({ revision: 2, cursor: 0 });
    rerender(view(0, 'b'));
    await Promise.resolve();
    expect(ctx.read()).toMatchObject({ revision: 3, dataVersion: 'b' });
    rerender(view(0, 'b', 9));
    await Promise.resolve();
    expect(ctx.read().revision).toBe(4);
    expect(first.charts[0]?.channels.y?.domain).toEqual([0, 2]);
    expect(ctx.read().charts[0]?.channels.y?.domain).toEqual([0, 9]);
    expect(other).toHaveBeenCalledTimes(1);
    stop();
    unmount();
    await Promise.resolve();
    expect(seen).toHaveLength(4);
    expect(ctx.read()).toEqual({ revision: 5, charts: [], omittedCharts: 0 });
  });

  it('ignores uncommitted transitions even when a sibling suspends after the chart rendered', async () => {
    const ctx = createDashboardContext();
    const never = new Promise<never>(() => {});
    const tried = vi.fn();
    function Gate({ pending }: { pending: boolean }) {
      if (pending) { tried(); throw never; }
      return null;
    }
    let update!: (next: string) => void;
    function Host() {
      const [field, set] = useState('site');
      update = set;
      return <Suspense fallback={<p>Waiting</p>}>
        <DashboardContextProvider context={ctx} cursor={field}>
          <VizBar data={[{ category: 'A', count: 3 }]} field={field} />
          <Gate pending={field === 'pending'} />
        </DashboardContextProvider>
      </Suspense>;
    }
    const { container } = render(<Host />);
    const initial = ctx.read();
    const markup = container.innerHTML;
    await act(async () => { startTransition(() => update('pending')); });
    expect(tried).toHaveBeenCalled();
    expect(container.innerHTML).toBe(markup);
    expect(ctx.read()).toBe(initial);
    await act(async () => { update('other'); });
    expect(ctx.read()).toMatchObject({ cursor: 'other', charts: [{ channels: { x: { field: 'other' } } }] });
    expect(initial.charts[0]?.channels.x?.field).toBe('site');
  });

  it('opts in once per dashboard and does no description work outside that scope', () => {
    const a = createDashboardContext(), b = createDashboardContext();
    const generate = vi.fn(() => input);
    function Reader() { useChartDescription(generate); return null; }
    const scope = (context: DashboardContext | null) => <DashboardContextProvider context={context} cursor={5}>
      <Reader />
      <DashboardContextProvider context={null}><Reader /></DashboardContextProvider>
    </DashboardContextProvider>;
    const { rerender } = render(<Reader />);
    expect(generate).not.toHaveBeenCalled();
    rerender(scope(a));
    expect(generate).toHaveBeenCalledTimes(1);
    expect(a.read().charts).toHaveLength(1);
    rerender(scope(b));
    expect(a.read()).toMatchObject({ charts: [] });
    expect(a.read().cursor).toBeUndefined();
    expect(b.read()).toMatchObject({ charts: [{ viewId: input.viewId }], cursor: 5 });
    rerender(scope(null));
    expect(b.read().charts).toHaveLength(0);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('copies values at render time, freezes nested output and leaves host data mutable', () => {
    const ctx = createDashboardContext({ hoverKeys: true });
    const span = [0, 12], ids = ['A', 'B'];
    const selection = fold({ sales: clause({ values: ids }, 'match') });
    function Probe() {
      useChartDescription(() => ({ ...input, channels: { x: { domain: span } }, selection, hover: { hovered: new Set(ids) } }));
      return null;
    }
    render(<DashboardContextProvider context={ctx}><Probe /></DashboardContextProvider>);
    span[1] = 30;
    ids[0] = 'changed';
    const retained = ctx.read();
    const chart = retained.charts[0]!;
    expect(chart.channels.x?.domain).toEqual([0, 12]);
    expect(chart.hoveredKeys).toEqual(['A', 'B']);
    expect(chart.selections[0]?.value).toEqual({ values: ['A', 'B'], exclude: false });
    for (const object of [retained, retained.charts, chart, chart.channels.x?.domain, chart.hoveredKeys, chart.selections[0]?.value]) {
      expect(Object.isFrozen(object)).toBe(true);
    }
    expect(() => (chart.channels.x!.domain as number[]).push(999)).toThrow();
  });

  it('reports the dashboard cap and promotes a previously omitted chart when room opens up', () => {
    const ctx = createDashboardContext();
    function Panel({ id }: { id: number }) { useChartDescription(() => ({ ...input, viewId: String(id) })); return null; }
    const views = Array.from({ length: 34 }, (_, id) => <Panel key={id} id={id} />);
    const { rerender } = render(<DashboardContextProvider context={ctx}>{views}</DashboardContextProvider>);
    expect(ctx.read().charts).toHaveLength(32);
    expect(ctx.read().omittedCharts).toBe(2);
    rerender(<DashboardContextProvider context={ctx}>{views.slice(1)}</DashboardContextProvider>);
    expect(ctx.read().charts.at(-1)?.viewId).toBe('32');
    expect(ctx.read().omittedCharts).toBe(1);
  });
});

describe('bounded chart facts', () => {
  it('fills in derived quantities but ignores stale channel declarations when a binding changes', () => {
    const chart = project({
      ...input, channels: {
        x: { field: 'region', label: 'Region' }, y: { label: 'count' }, weight: { field: 'mass' },
        size: { field: 'amount', unit: 'm' }, color: undefined,
      },
      fieldLabels: [{ field: 'region', unit: 'district' }],
      columns: [{ field: 'region', unit: 'original' }, { field: 'mass', unit: 'kg' }],
    }, { metadata: { sales: { title: 'Store totals', channels: {
      x: { field: 'date', label: 'Old axis', unit: 'days' },
      y: { field: 'qty', label: 'Sold', unit: 'units' },
      size: { field: 'amount', unit: 'ft' },
    } } } });
    expect(chart.title).toBe('Store totals');
    expect(chart.channels).toMatchObject({
      x: { field: 'region', label: 'Region', unit: 'district' }, y: { field: 'qty', label: 'Sold', unit: 'units' },
      weight: { field: 'mass', unit: 'kg' }, size: { field: 'amount', unit: 'm' },
    });
    expect(chart.channels).not.toHaveProperty('color');
    expect(project({ ...input, viewId: 'inherited' }, { metadata: Object.create({ inherited: { title: 'surprise' } }) }).title).toBeUndefined();
  });

  it('keeps the declared effects separate and copies the literal predicates, including exclusive interval ends', () => {
    const selection = fold({
      sales: clause(false),
      other: clause({ values: [null, 1, '2'], exclude: true }, 'match'),
      filter: { ...clause([2, { exclusive: 4 }], 'interval'), response: 'highlight' },
      mirror: { ...clause({ values: [1] }, 'match'), response: 'mirror' },
      chart: { ...clause([null, { exclusive: 'June' }], 'interval'), response: 'navigate' },
      region: { ...clause('A'), narrowed: { column: 'state', reason: 'absent column' } },
      walk: clause({ ids: [1, 2], unshared: 'detail' }, 'neighbourhood'),
      grid: clause([[0, 1], 'B'], 'cell'),
    });
    const chart = project({ ...input, selection }, {});
    expect(JSON.parse(JSON.stringify(chart.selections)).map((s: { effect: string; value: unknown }) => [s.effect, s.value])).toEqual([
      ['self', false], ['filter', { values: [null, 1, '2'], exclude: true }], ['highlight', [2, { exclusive: 4 }]],
      ['mirror', { values: [1], exclude: false }], ['navigate', [null, { exclusive: 'June' }]],
      ['not-applied', 'A'], ['filter', { ids: [1, 2] }], ['filter', [[0, 1], 'B']],
    ]);
    expect(chart.resolve).toBe('intersect');
    expect(chart.partial).toBeUndefined();
  });

  it('keeps hover ids private by default and respects the stronger no-values setting even with hover keys enabled', () => {
    const facts = {
      ...input, channels: { x: { field: 'item', domain: ['private band'] } },
      hover: { hovered: new Set(['private key']) }, selection: fold({ sales: clause('private pick') }),
      outline: { values: ['private pick'], exclude: false },
    };
    const standard = project(facts, {});
    expect(standard.hovered).toBe(1);
    expect(standard.hoveredKeys).toBeUndefined();
    const hidden = project(facts, { hoverKeys: true, includeValues: false });
    expect(JSON.stringify(hidden)).not.toContain('private');
    expect(hidden).toMatchObject({ hovered: 1, selections: [{ kind: 'point', field: 'item', effect: 'self' }] });
    expect(hidden.outline).toBeUndefined();
    expect(project(input, { hoverKeys: true }).hovered).toBe(0);
  });

  it('caps long fields, channel lists, domains, actions, hover keys and clauses with an explicit partial flag', () => {
    const keys = Array.from({ length: 18 }, (_, i) => String(i));
    const channels = Object.fromEntries(keys.map(key => [key, { domain: keys }]));
    const selection = fold(Object.fromEntries(keys.map(key => [key, clause(key)])));
    const chart = project({
      ...input, title: 'V'.repeat(161), channels, selection, actions: keys,
      details: { message: 'a'.repeat(161), empty: undefined, count: 0 }, hover: { hovered: new Set(keys) },
    }, { hoverKeys: true });
    expect(chart.partial).toBe(true);
    expect(chart.title).toBe('V'.repeat(159) + '…');
    expect(chart.details).toEqual({ message: 'a'.repeat(159) + '…', count: 0 });
    expect(Object.keys(chart.channels)).toHaveLength(16);
    expect(chart.channels['0']?.domain).toEqual(keys.slice(0, 12));
    expect(chart.actions).toEqual(keys.slice(0, 12));
    expect(chart.hovered).toBe(18);
    expect(chart.hoveredKeys).toEqual(keys.slice(0, 12));
    expect(chart.selections).toHaveLength(8);
  });

  it('withholds a malformed range or oversized category while preserving the other axis', () => {
    for (const domain of [[0, Infinity], ['valid', 'x'.repeat(161)]]) {
      const chart = project({ ...input, channels: { x: { domain }, y: { domain: [2, 3] } } }, {});
      expect(chart.partial).toBe(true);
      expect(chart.channels.x?.domain).toBeUndefined();
      expect(chart.channels.y?.domain).toEqual([2, 3]);
    }
  });

  it('never turns a refused or indeterminate selection value into a null bound after JSON transport', () => {
    const fail = vi.fn(() => { throw Error('Do not stringify host objects'); });
    for (const bad of [
      [3, { toString: fail, toJSON: fail }], [3, { exclusive: Infinity }], [3, { exclusive: false }],
      [3, { exclusive: 'x'.repeat(161) }], [[['x']]], 'x'.repeat(161), Infinity, Array(13).fill(3),
    ]) {
      const chart = project({ ...input, selection: fold({ x: clause(bad, 'interval') }) }, {});
      expect(chart.partial).toBe(true);
      expect(JSON.parse(JSON.stringify(chart.selections))[0]).not.toHaveProperty('value');
    }
    const invalid = project({ ...input, outline: { values: [undefined], exclude: false } }, {});
    expect(invalid.partial).toBe(true);
    expect(invalid.outline).toBeUndefined();
    expect(fail).not.toHaveBeenCalled();
  });
});

it('never evaluates a selection getter or serializes an unchecked replacement cell', () => {
  const read = vi.fn(() => { throw Error('untrusted getter'); });
  const serialize = vi.fn(() => 'unapproved');
  let reads = 0;
  const moving = { get exclusive() { return ++reads <= 2 ? 'n' : { toJSON: serialize }; } };
  const accessor = (name: string) => Object.defineProperty({}, name, { get: read });
  const unreadable = Proxy.revocable({}, {});
  unreadable.revoke();
  for (const item of [
    clause([1, moving], 'interval'), clause([1, accessor('exclusive')], 'interval'),
    clause([1, Object.create({ exclusive: 4 })], 'interval'), clause(accessor('values'), 'match'),
    clause(accessor('ids'), 'neighbourhood'), clause({ values: [1], get exclude() { return read(); } }, 'match'),
    clause(Object.defineProperty([1, 2], '1', { get: read }), 'interval'), clause(new Array(2), 'interval'),
    clause(unreadable.proxy), clause({ ids: 'bad' }, 'neighbourhood'), clause({ values: [Infinity] }, 'match'),
    Object.defineProperty(clause(1), 'value', { get: read }),
  ]) {
    const chart = project({ ...input, selection: fold({ x: item }) }, {});
    const serialized = JSON.stringify(chart);
    expect(chart.partial).toBe(true);
    expect(JSON.parse(serialized).selections[0]).not.toHaveProperty('value');
  }
  expect(reads).toBe(0);
  expect(serialize).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
});

it('copies only own data cells, including domains and outlines, without calling host array methods', () => {
  const fail = vi.fn(() => { throw Error('array method or getter'); });
  const items = Object.assign(['A', 'B'], { map: fail, slice: fail, toJSON: fail });
  const hidden = Object.defineProperty([1], '0', { get: fail });
  const chart = project({ ...input, channels: { x: { domain: items }, y: { domain: hidden } },
    selection: fold({ a: clause({ values: items }, 'match') }), outline: { values: items, get exclude() { return fail(); } },
  }, {});
  expect(chart.partial).toBe(true);
  expect(chart.outline).toBeUndefined();
  expect(chart.channels.y?.domain).toBeUndefined();
  expect(JSON.parse(JSON.stringify(chart)).channels.x.domain).toEqual(['A', 'B']);
  expect(chart.selections[0]?.value).toEqual({ values: ['A', 'B'], exclude: false });
  expect(fail).not.toHaveBeenCalled();
});

it('keeps a table refusal visible locally while withholding the detailed reason from metadata', () => {
  const ctx = createDashboardContext({ includeValues: false });
  const { getByRole } = render(<DashboardContextProvider context={ctx}>
    <VizTable viewId="table" columns={['field']} data={[{ id: 'one', field: 3 }]} sortNotice="private sort detail" />
  </DashboardContextProvider>);
  expect(getByRole('status').textContent).toBe('private sort detail');
  expect(JSON.stringify(ctx.read())).not.toContain('private sort detail');
  expect(ctx.read().charts[0]?.details?.sortNotice).toBe('unavailable');
});
