import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { duckdbConnection } from '../duckdbConnection.js';
import type { SqlConnection } from '../sqlConnection.js';
import { sqlMeasureAdapter } from './sql.js';
import type { MeasureQuery } from './types.js';

const scope: MeasureQuery = {
  source: { id: 'events', version: '12' }, selectionRef: 'current', field: 'duration',
  unit: 'ms', grain: 'event', statistic: 'mean', window: { startMs: 10, endMs: 20 },
};
const aggregate = { rows: 2, known: 1, value: 0 };

describe('SQL measures on a host-scoped numeric relation', () => {
  it('asks DuckDB-WASM once for all million rows and receives only the aggregate', async () => {
    const db = await duckdbConnection()();
    try {
      await db.query('CREATE VIEW "all""events" AS SELECT i % 100 AS "du""ration" FROM range(1000000) t(i)');
      const request = { ...scope, field: 'du"ration' };
      const query = vi.fn((sql: string) => db.query(sql));
      const adapter = sqlMeasureAdapter({ query }, request, 'all"events');
      expect(await adapter.calculate(request)).toEqual({ query: request, rows: 1_000_000, known: 1_000_000, value: 49.5 });
      expect(query).toHaveBeenCalledTimes(1);
      expect(query.mock.calls[0]![0]).not.toMatch(/\bLIMIT\b/i);
      expect(await query.mock.results[0]!.value).toEqual([{ rows: 1_000_000, known: 1_000_000, value: 49.5 }]);

      await db.query("CREATE VIEW broken AS SELECT 1 AS duration UNION ALL SELECT 'Infinity'::DOUBLE");
      const min = { ...scope, statistic: 'min' } as const;
      await expect(sqlMeasureAdapter(db, min, 'broken').calculate(min)).rejects.toThrow();
    } finally {
      await db.close?.();
    }
  });

  it('uses the whole SQLite view, counts nulls, and refuses duplicates and text coercions', async () => {
    const db = new DatabaseSync(':memory:');
    try {
      db.exec(`CREATE TABLE events(duration);
        CREATE VIEW first AS SELECT * FROM events WHERE rowid = 1;
        CREATE VIEW missing AS SELECT * FROM events WHERE duration IS NULL;`);
      const connection: SqlConnection = { query: async sql => db.prepare(sql).all() };
      const read = (statistic: MeasureQuery['statistic'], table = 'events', field = scope.field) => {
        const request = { ...scope, statistic, field };
        return sqlMeasureAdapter(connection, request, table).calculate(request);
      };
      expect(await read('mean')).toMatchObject({ rows: 0, known: 0, value: null });
      db.exec('INSERT INTO events VALUES (0), (NULL), (1.5), (-3)');
      expect(await read('sum', 'missing')).toMatchObject({ rows: 1, known: 0, value: null });
      expect(await read('value', 'first')).toMatchObject({ rows: 1, known: 1, value: 0 });
      for (const [stat, value] of [['sum', -1.5], ['mean', -0.5], ['min', -3], ['max', 1.5]] as const) {
        expect(await read(stat)).toMatchObject({ rows: 4, known: 3, value });
      }
      await expect(read('mean', 'events', 'absent')).rejects.toThrow();
      db.exec('DELETE FROM events WHERE rowid > 1; INSERT INTO events VALUES (0)');
      await expect(read('value')).rejects.toThrow(/at most one row/);
      db.exec("INSERT INTO events VALUES ('3')");
      await expect(read('mean')).rejects.toThrow();
    } finally {
      db.close();
    }
  });

  it('binds a detached scope and refuses changed requests before touching the connection', async () => {
    const query = vi.fn(async () => [aggregate]);
    const mutable = { ...scope, source: { ...scope.source } };
    const adapter = sqlMeasureAdapter({ query }, mutable, 'events');
    mutable.source.version = '13';
    await expect(adapter.calculate(mutable)).rejects.toThrow(/scope/);
    await expect(adapter.calculate({ ...scope, window: { startMs: 11, endMs: 20 } })).rejects.toThrow(/scope/);
    expect(() => sqlMeasureAdapter({ query }, scope, 'bad\0name')).toThrow(/UTF-8/);
    expect(() => sqlMeasureAdapter({ query }, { ...scope, field: '\ud800' }, 'events')).toThrow(/UTF-8/);
    expect(query).not.toHaveBeenCalled();
    expect(await adapter.calculate(scope)).toEqual({ query: scope, ...aggregate });
  });

  it('drops cancelled work at both boundaries and leaves the shared database open', async () => {
    const controller = new AbortController();
    const query = vi.fn(async () => { controller.abort(new Error('cancelled')); return [aggregate]; });
    const close = vi.fn(async () => {});
    const adapter = sqlMeasureAdapter({ query, close }, scope, 'events');
    await expect(adapter.calculate(scope, controller.signal)).rejects.toThrow('cancelled');
    await expect(adapter.calculate(scope, controller.signal)).rejects.toThrow('cancelled');
    expect(query).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it('requires exactly one complete finite aggregate and refuses additional fields', async () => {
    for (const malformed of [null, [], [aggregate, aggregate], [{}], [{ ...aggregate, value: Infinity }],
      [{ ...aggregate, known: 3 }], [{ ...aggregate, value: '0' }], [{ ...aggregate, extra: [] }]]) {
      const connection = { query: async () => malformed } as SqlConnection;
      await expect(sqlMeasureAdapter(connection, scope, 'events').calculate(scope)).rejects.toThrow();
    }
  });
});
