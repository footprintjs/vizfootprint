// @vitest-environment jsdom
/**
 * THE DASHBOARD'S ONE HOVER, ON A NAMED TABLE.
 *
 * | case | before | after |
 * |---|---|---|
 * | a new hover | no shared hover existed | `null` |
 * | set rows on a table | bare ids, no table | read back with the table; listeners told once |
 * | the same rows again | — | no change: nobody is told |
 * | the same ids on ANOTHER table, or other carried rows | one list of ids: no change | a change |
 * | no ids | — | `null` (an empty hover is no hover), told once |
 * | unsubscribe | — | that listener is told nothing more |
 * | a pin, then a transient hover over it | one hover: a chart's hover overwrote the pin, and its leaving cleared it | `get` = the transient while it lasts, then the pinned rows again; `pinned` unchanged |
 * | the same pin again (same owner, key, rows) / a pin with no ids | — | no change / no pin |
 * | another owner, key or rows | — | a change, told once |
 * | `useDashboardPin` | — | re-renders with each pin change |
 * | `useDashboardHover` | — | re-renders with each change |
 * | `hoverOn` | a view read every id, whatever its table | its own ids on its table, the carried ids on a related one, `null` elsewhere or with no table |
 * | `hoverPortOn` | — | reads the ids on its table; says its marks' ids as rows OF that table; no door = says nothing |
 * | `viewTableOf` | — | a view: the default table; a layer: its own; an address not held: `undefined` |
 */
import { describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import type { JSX } from 'react';
import { hoverOn, hoverPortOn, type HoverState } from '../charts/hover/index.js';
import type { SessionViewState } from '../adapter/types.js';
import { createDashboardHover, useDashboardHover, useDashboardPin, type DashboardHover } from './dashboardHover.js';
import { viewTableOf } from './viewTable.js';

const books = (ids: string[]): HoverState => ({ table: 'books', ids });

describe('the pin under the transient hover — one owner', () => {
  const me = {};
  const pin = (ids: string[], owner: object = me, key = 'k') => ({ owner, key, rows: { table: 'books', ids } });

  it('a transient hover shows over the pin while it lasts; when it ends the pinned rows return', () => {
    const hover = createDashboardHover();
    hover.pin(pin(['r1']));
    expect(hover.get()).toEqual(books(['r1']));
    hover.set(books(['r9']));
    expect([hover.get(), hover.pinned()]).toEqual([books(['r9']), pin(['r1'])]);
    hover.set(null);
    expect(hover.get()).toEqual(books(['r1']));
    hover.pin(null);
    expect([hover.get(), hover.pinned()]).toEqual([null, null]);
  });

  it.each([
    ['the same pin again', pin(['r1']), 0],
    ['a pin with no ids', pin([]), 1],
    ['another owner', pin(['r1'], {}), 1],
    ['another key', pin(['r1'], me, 'j'), 1],
    ['other rows', pin(['r2']), 1],
  ] as const)('%s', (_name, next, told) => {
    const hover = createDashboardHover();
    hover.pin(pin(['r1']));
    const heard = vi.fn();
    hover.subscribe(heard);
    hover.pin(next);
    expect(heard).toHaveBeenCalledTimes(told);
    if (next.rows.ids.length === 0) expect(hover.pinned()).toBeNull();
  });

  it('useDashboardPin re-renders with each pin change', () => {
    const hover = createDashboardHover();
    function Probe(): JSX.Element {
      return <span>{useDashboardPin(hover)?.key ?? '-'}</span>;
    }
    const { container } = render(<Probe />);
    act(() => hover.pin(pin(['r1'])));
    expect(container.textContent).toBe('k');
    act(() => hover.pin(null));
    expect(container.textContent).toBe('-');
  });
});

describe('createDashboardHover', () => {
  it('starts at nothing, reads back what was set, and tells each listener once per change', () => {
    const hover = createDashboardHover();
    const heard = vi.fn();
    const off = hover.subscribe(heard);
    expect(hover.get()).toBeNull();
    hover.set(books(['r1', 'r2']));
    expect(hover.get()).toEqual(books(['r1', 'r2']));
    hover.set(books(['r1', 'r2']));
    expect(heard).toHaveBeenCalledTimes(1);
    hover.set(books(['r2', 'r1']));
    expect(heard).toHaveBeenCalledTimes(2);
    hover.set(books([]));
    expect(hover.get()).toBeNull();
    hover.set(null);
    expect(heard).toHaveBeenCalledTimes(3);
    off();
    hover.set(books(['r3']));
    expect(heard).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['the same ids on another table', { table: 'loans', ids: ['1'] }],
    ['other carried rows', { table: 'books', ids: ['1'], related: [{ table: 'loans', ids: ['7'] }] }],
    ['a list of another length', { table: 'books', ids: ['1', '2'] }],
  ] as const)('%s is a change', (_name, next) => {
    const hover = createDashboardHover();
    hover.set({ table: 'books', ids: ['1'] });
    const heard = vi.fn();
    hover.subscribe(heard);
    hover.set(next);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('useDashboardHover re-renders with each change', () => {
    const hover: DashboardHover = createDashboardHover();
    function Keys(): JSX.Element {
      return <span>{JSON.stringify(useDashboardHover(hover))}</span>;
    }
    const { container } = render(<Keys />);
    expect(container.textContent).toBe('null');
    act(() => hover.set(books(['r4'])));
    expect(container.textContent).toBe('{"table":"books","ids":["r4"]}');
  });
});

describe('hoverOn / hoverPortOn — a view reads only the ids on its own table', () => {
  const carried: HoverState = { table: 'books', ids: ['2', '4'], related: [{ table: 'loans', ids: ['1', '3'] }] };
  it.each([
    ['its own table', carried, 'books', ['2', '4']],
    ['a table a relation carried rows to', carried, 'loans', ['1', '3']],
    ['a table nothing carried rows to', carried, 'shelves', null],
    ['a chart’s hover on books, read on loans (ids collide: book 2 is not loan 2)', books(['2']), 'loans', null],
    ['no table known', carried, undefined, null],
    ['nothing hovered', null, 'books', null],
  ] as const)('%s', (_name, hover, table, ids) => {
    expect(hoverOn(hover, table)).toEqual(ids);
  });

  it('a port reads the ids on its table and says its marks as rows of that table', () => {
    const set = vi.fn();
    const port = hoverPortOn(carried, 'loans', set);
    expect([...port.hovered!]).toEqual(['1', '3']);
    port.say!(['3']);
    port.say!(null);
    expect(set.mock.calls).toEqual([[{ table: 'loans', ids: ['3'] }], [null]]);
    expect(hoverPortOn(carried, 'loans').say).toBeUndefined();
  });
});

describe('viewTableOf', () => {
  const state = { defaultTable: 'books', views: [{ viewId: 'shelves' }, { viewId: 'ledger', layers: [{ layerId: 'loans', table: 'loans' }] }] } as unknown as SessionViewState;
  it.each([
    ['a plain view', 'shelves', 'books'],
    ['a layer', 'ledger~loans', 'loans'],
    ['a layer the view does not declare', 'ledger~gone', undefined],
    ['a view the state does not hold', 'gone', undefined],
    ['a view with no layers, asked for one', 'shelves~x', undefined],
  ] as const)('%s', (_name, address, table) => {
    expect(viewTableOf(state, address)).toBe(table);
  });
});
