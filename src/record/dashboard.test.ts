import { describe, expect, it } from 'vitest';
import type { DashboardDef, DataSourceDef } from '../def/types.js';
import { Dashboard } from './dashboard.js';
import { SessionRecordError } from './types.js';

const ROWS = [{ id: 'a', cups: 2 }, { id: 'b', cups: 5 }];
const dashboardOver = (data: Readonly<Record<string, DataSourceDef>>, more: Partial<DashboardDef> = {}): Dashboard => new Dashboard({ data, actors: { bars: { actor: 'user', label: 'Bars' }, map: { actor: 'user', label: 'Map' } }, ...more });
const columnsOf = (source: DataSourceDef): unknown => {
  const { names, whole } = dashboardOver({ sales: source }).columnsOf('sales');
  return { names: [...names], whole };
};

describe('the columns of a table', () => {
  it('are all known where the definition holds the rows', () => {
    const all = { names: ['id', 'cups'], whole: true };
    expect(columnsOf({ rows: ROWS })).toEqual(all);
    expect(columnsOf({ csv: 'id,cups\na,2\nb,5\n' })).toEqual(all);
    expect(columnsOf({ source: { via: 'inline', format: 'json', at: JSON.stringify(ROWS) } })).toEqual(all);
  });

  it('are the declared ones, and maybe more, where the rows come from somewhere else', () => {
    const some = { names: ['cups'], whole: false };
    expect(columnsOf({ rows: [], columns: { cups: {} } })).toEqual(some);
    expect(columnsOf({ source: { via: 'http', format: 'csv', at: 'https://example.com/sales.csv' }, columns: { cups: {} } })).toEqual(some);
    // what a host calls its rows is a name, also where it looks like rows
    expect(columnsOf({ source: { via: 'host', format: 'json', at: JSON.stringify(ROWS) }, columns: { cups: {} } })).toEqual(some);
    expect(columnsOf({ filledBy: 'cut', columns: { cups: {} } })).toEqual(some);
    // the engine takes a first row that is none for a row without a cell, and a session goes on
    expect(columnsOf({ rows: [null, ...ROWS] as never, columns: { cups: {} } })).toEqual(some);
  });

  it('are not known where nothing names them, where the rows cannot be read, and for a table that is not declared', () => {
    const none = { names: [], whole: false };
    expect(columnsOf({ rows: [] })).toEqual(none);
    expect(columnsOf({ source: { via: 'inline', format: 'json', at: '{ no rows' } })).toEqual(none);
    expect(columnsOf({ rows: 'id,cups' as never })).toEqual(none);
    const { names, whole } = dashboardOver({ sales: { rows: ROWS } }).columnsOf('stock');
    expect({ names: [...names], whole }).toEqual(none);
  });

  it('are read from the definition once', () => {
    const dashboard = dashboardOver({ sales: { rows: ROWS } });
    expect(dashboard.columnsOf('sales')).toBe(dashboard.columnsOf('sales'));
  });
});

describe('the charts of a definition', () => {
  const dashboard = dashboardOver(
    { sales: { rows: ROWS }, shops: { rows: ROWS } },
    { encodings: [{ viewId: 'map', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'dots', table: 'shops', chartKind: 'bar', channels: ['x'] }] }] },
  );

  it('are those it declares, with their layers', () => {
    expect(['bars', 'map', 'map~dots'].map((viewId) => dashboard.holds(viewId))).toEqual([true, true, true]);
    expect(['pie', 'map~lines', 'pie~dots'].map((viewId) => dashboard.holds(viewId))).toEqual([false, false, false]);
  });

  it('show the default table, and a layer shows its own', () => {
    expect(['bars', 'map', 'map~dots', 'pie'].map((viewId) => dashboard.tableAt(viewId))).toEqual(['sales', 'sales', 'shops', 'sales']);
  });

  it('keep a pick to their table only on a layer', () => {
    expect(['bars', 'map', 'map~dots', 'pie'].map((viewId) => dashboard.keepsToItsTable(viewId))).toEqual([false, false, true, false]);
  });
});

describe('the default table', () => {
  const data = { sales: { rows: ROWS }, shops: { rows: ROWS } };

  it('is the one of the session, else the one of the definition, else its first', () => {
    expect(new Dashboard({ data, actors: {}, defaultTable: 'shops' }, 'sales').defaultTable).toBe('sales');
    expect(new Dashboard({ data, actors: {}, defaultTable: 'shops' }).defaultTable).toBe('shops');
    expect(new Dashboard({ data, actors: {} }).defaultTable).toBe('sales');
    expect(new Dashboard({ data: {}, actors: {} }).defaultTable).toBe('');
  });
});

describe('what a record leaves to the definition', () => {
  it('is the relations, the keys and the missing cells of its tables, and the table that the act read', () => {
    const relation = { from: { table: 'sales', column: 'id' }, to: { table: 'shops', column: 'id' } };
    const absence = { field: 'state', states: ['present', 'unknown'], governs: ['cups'] } as const;
    const context = dashboardOver({ sales: { rows: ROWS, key: 'id', absence }, shops: { rows: ROWS } }, { relations: [relation] }).contextOver('sales');
    expect(context).toMatchObject({ reads: 'sales', relations: [relation], keys: { sales: 'id' }, absence: { sales: absence } });
  });
});

describe('something that is no definition', () => {
  it.each([[undefined], [null], ['{}'], [[]], [{}], [{ data: {} }], [{ actors: {} }], [{ data: [], actors: {} }]])('is refused in words: %j', (def) => {
    expect(() => new Dashboard(def as never)).toThrow(new SessionRecordError('a definition has `data` and `actors`, and this one does not'));
  });
});
