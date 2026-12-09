/**
 * `attentionOf(hover)`: the dashboard's one hover, as an agent port reads it.
 *
 * | case | the reader answers |
 * |---|---|
 * | nothing hovered | `{ hover: null }` |
 * | rows hovered on a table | `{ hover: { table, ids } }`, the ids as the hover holds them |
 * | rows hovered only in part among them | every row the hover touches in `ids`, those in part named in `partly` |
 * | a hover whose rows are all in part | the rows, all named in `partly`: never no rows |
 * | rows a relation carried to other tables | not answered: the hover's own table only |
 * | a pin, no transient hover | the pinned rows |
 * | a transient hover over a pin, then ended | the transient rows, then the pinned rows again |
 * | rows an agent's look lit, over the person's hover, a pin or nothing | the person's hover, the pinned rows, `{ hover: null }`: never the agent's rows |
 * | asked twice | read again each time: nothing is kept |
 * | through a real port | `viz.whats_here` carries the rows, then `hover: null`, and the store is unchanged |
 * | through a real port, a mark hovered only in part | `rows` counts it and `partly` says so: never `rows: 0` |
 *
 * Made-up rows only.
 */
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { attentionOf } from './attention.js';
import { createDashboardHover } from './dashboardHover.js';

describe('the hover as an agent port reads it', () => {
  it('nothing hovered answers `hover: null`', () => {
    expect(attentionOf(createDashboardHover())()).toEqual({ hover: null });
  });

  it('rows on a table are answered as that table and those ids', () => {
    const hover = createDashboardHover();
    hover.set({ table: 'books', ids: ['b2', 'b5'] });
    expect(attentionOf(hover)()).toEqual({ hover: { table: 'books', ids: ['b2', 'b5'] } });
  });

  it('rows hovered only in part are rows under the pointer: all in `ids`, named in `partly`; carried rows are not answered', () => {
    const hover = createDashboardHover();
    hover.set({ table: 'shelves', ids: ['s1', 's2', 's3'], partly: ['s2'], related: [{ table: 'books', ids: ['b1', 'b2'], partly: ['b2'] }] });
    expect(attentionOf(hover)()).toEqual({ hover: { table: 'shelves', ids: ['s1', 's2', 's3'], partly: ['s2'] } });
    // a mark whose rows are all hovered in part is still a mark under the pointer
    hover.set({ table: 'shelves', ids: ['s2'], partly: ['s2'] });
    expect(attentionOf(hover)()).toEqual({ hover: { table: 'shelves', ids: ['s2'], partly: ['s2'] } });
  });

  it('rows an agent\'s look lit are never answered: the person\'s own hover is, whoever is drawn on top', () => {
    const hover = createDashboardHover();
    const read = attentionOf(hover);
    // over nothing
    hover.set({ table: 'books', ids: ['b7'] }, 'agent');
    expect(hover.get()).toEqual({ table: 'books', ids: ['b7'] });
    expect(read()).toEqual({ hover: null });
    // over the person's hover
    hover.set({ table: 'books', ids: ['b2'] });
    hover.set({ table: 'books', ids: ['b8'] }, 'agent');
    expect(hover.get()).toEqual({ table: 'books', ids: ['b8'] });
    expect(read()).toEqual({ hover: { table: 'books', ids: ['b2'] } });
    // over a pin
    hover.set(null);
    hover.pin({ owner: {}, key: 'coastal', rows: { table: 'books', ids: ['b1'] } });
    expect(hover.get()).toEqual({ table: 'books', ids: ['b8'] });
    expect(read()).toEqual({ hover: { table: 'books', ids: ['b1'] } });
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
    expect(read()).toEqual({ hover: null });
  });

  it('reads the store at each ask and keeps nothing; it sets nothing and tells no listener', () => {
    const hover = createDashboardHover();
    const of = vi.spyOn(hover, 'of');
    const get = vi.spyOn(hover, 'get');
    const set = vi.spyOn(hover, 'set');
    const pin = vi.spyOn(hover, 'pin');
    const heard = vi.fn();
    hover.subscribe(heard);
    const read = attentionOf(hover);
    expect(of).not.toHaveBeenCalled();
    read();
    read();
    expect(of.mock.calls).toEqual([['user'], ['user']]);
    expect(get).not.toHaveBeenCalled();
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
    // a mark whose rows are all hovered only in part: rows under the pointer, never `rows: 0`
    hover.set({ table: 'books', ids: ['b2', 'b3'], partly: ['b2', 'b3'] });
    expect((await port.call('viz.whats_here', { of: [] }))['attention']).toEqual({ hover: { table: 'books', rows: 2, ids: ['b2', 'b3'], more: 0, partly: 2 } });
    hover.set({ table: 'books', ids: ['b1', 'b2', 'b3'], partly: ['b3'] });
    expect((await port.call('viz.whats_here', { of: [] }))['attention']).toEqual({ hover: { table: 'books', rows: 3, ids: ['b1', 'b2', 'b3'], more: 0, partly: 1 } });
    // rows the agent's own look lit are not the person's pointer
    hover.set(null);
    hover.set({ table: 'books', ids: ['b1'] }, 'agent');
    expect((await port.call('viz.whats_here', { of: [] }))['attention']).toEqual({ hover: null });
  });
});
