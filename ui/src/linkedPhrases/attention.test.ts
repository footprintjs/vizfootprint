/**
 * `attentionOf(hover)`: the dashboard's one hover, as an agent port reads it.
 *
 * | case | the reader answers |
 * |---|---|
 * | nothing hovered | `{}` (no `hover`) |
 * | rows hovered on a table | `{ hover: { table, ids } }`, the ids as the hover holds them |
 * | rows hovered only in part among them | those are left out: only the wholly hovered ids |
 * | rows a relation carried to other tables | not answered: the hover's own table only |
 * | a pin, no transient hover | the pinned rows |
 * | a transient hover over a pin, then ended | the transient rows, then the pinned rows again |
 * | asked twice | read again each time: nothing is kept |
 * | through a real port | `viz.whats_here` carries the rows, then `hover: null`, and the store is unchanged |
 *
 * Made-up rows only.
 */
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { attentionOf } from './attention.js';
import { createDashboardHover } from './dashboardHover.js';

describe('the hover as an agent port reads it', () => {
  it('nothing hovered answers no `hover`', () => {
    expect(attentionOf(createDashboardHover())()).toEqual({});
  });

  it('rows on a table are answered as that table and those ids', () => {
    const hover = createDashboardHover();
    hover.set({ table: 'books', ids: ['b2', 'b5'] });
    expect(attentionOf(hover)()).toEqual({ hover: { table: 'books', ids: ['b2', 'b5'] } });
  });

  it('rows hovered only in part are left out, and rows carried to another table are not answered', () => {
    const hover = createDashboardHover();
    hover.set({ table: 'shelves', ids: ['s1', 's2', 's3'], partly: ['s2'], related: [{ table: 'books', ids: ['b1', 'b2'], partly: ['b2'] }] });
    expect(attentionOf(hover)()).toEqual({ hover: { table: 'shelves', ids: ['s1', 's3'] } });
    hover.set({ table: 'shelves', ids: ['s2'], partly: ['s2'] });
    expect(attentionOf(hover)()).toEqual({ hover: { table: 'shelves', ids: [] } });
  });

  it('a pin is answered while no transient hover lies over it, and again when that one ends', () => {
    const hover = createDashboardHover();
    const read = attentionOf(hover);
    hover.pin({ owner: {}, key: 'coastal', rows: { table: 'books', ids: ['b1'] } });
    expect(read()).toEqual({ hover: { table: 'books', ids: ['b1'] } });
    hover.set({ table: 'books', ids: ['b9'] });
    expect(read()).toEqual({ hover: { table: 'books', ids: ['b9'] } });
    hover.set(null);
    expect(read()).toEqual({ hover: { table: 'books', ids: ['b1'] } });
    hover.pin(null);
    expect(read()).toEqual({});
  });

  it('reads the store at each ask and keeps nothing; it sets nothing and tells no listener', () => {
    const hover = createDashboardHover();
    const get = vi.spyOn(hover, 'get');
    const set = vi.spyOn(hover, 'set');
    const pin = vi.spyOn(hover, 'pin');
    const heard = vi.fn();
    hover.subscribe(heard);
    const read = attentionOf(hover);
    expect(get).not.toHaveBeenCalled();
    read();
    read();
    expect(get).toHaveBeenCalledTimes(2);
    expect(set).not.toHaveBeenCalled();
    expect(pin).not.toHaveBeenCalled();
    expect(heard).not.toHaveBeenCalled();
  });

  it('wired in one line, `viz.whats_here` carries what the person points at now', async () => {
    const session = buildDashboard({
      data: { books: { rows: [{ id: 'b1', shelf: 'north' }, { id: 'b2', shelf: 'south' }, { id: 'b3', shelf: 'south' }] } },
      defaultTable: 'books',
      actors: { shelves: { actor: 'user' } },
      encodings: [{ viewId: 'shelves', chartKind: 'bar', channels: ['x'], initial: { x: 'shelf' } }],
    }).createSession();
    const hover = createDashboardHover();
    const port = vizAsTools(session, { attention: attentionOf(hover) });
    expect((await port.call('viz.whats_here'))['attention']).toEqual({ hover: null });
    const rows = { table: 'books', ids: ['b2', 'b3'] };
    hover.set(rows);
    expect((await port.call('viz.whats_here', { of: [] }))['attention']).toEqual({ hover: { table: 'books', rows: 2, ids: ['b2', 'b3'], more: 0 } });
    expect(hover.get()).toBe(rows);
    hover.set({ table: 'loans', ids: ['l1'] });
    expect((await port.call('viz.whats_here', { of: [] }))['attention']).toMatchObject({ unread: 'unknown-table' });
    hover.set(null);
    expect((await port.call('viz.whats_here', { of: [] }))['attention']).toEqual({ hover: null });
  });
});
