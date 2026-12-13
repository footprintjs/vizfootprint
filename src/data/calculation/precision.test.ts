import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { duckdbConnection } from '../duckdbConnection.js';
import { createArrayProfileProvider } from '../profile/memory.js';
import type { SqlConnection } from '../sqlConnection.js';
import { profileMeasureAdapter } from './profile.js';
import { sqlMeasureAdapter } from './sql.js';
import type { MeasureQuery } from './types.js';

const scope: MeasureQuery = {
  source: { id: 'counts', version: '1' }, selectionRef: 'all',
  field: 'v', unit: 'ms', grain: 'sample', statistic: 'mean',
};
const max = Number.MAX_SAFE_INTEGER;

describe('guard the numeric boundary of one measurement', () => {
  it('checks the profile inputs and total before presenting an average', async () => {
    const read = (statistic: MeasureQuery['statistic'], values: number[]) => {
      const query = { ...scope, statistic };
      return profileMeasureAdapter(createArrayProfileProvider({
        source: scope.source, grain: scope.grain, table: 'samples',
        columns: [{ name: 'v', type: 'number', role: 'measure', unit: 'ms', meaning: 'Elapsed' }],
      }, values.map(v => ({ v }))), query).calculate(query);
    };
    await expect(read('mean', [Number.MIN_VALUE, 0])).rejects.toThrow();
    expect((await read('mean', [1,-1])).value).toBe(0);
    await expect(read('value', [max + 1])).rejects.toThrow();
    await expect(read('min', [1, max + 1])).rejects.toThrow();
    await expect(read('max', [-max - 1, 2])).rejects.toThrow();
    await expect(read('sum', [max, 2])).rejects.toThrow();
    await expect(read('mean', [max, 2])).rejects.toThrow();
    expect((await read('sum', [max, 2, -max])).value).toBe(2);
    expect((await read('sum', [1e10, 1e-7, -1e10])).value).toBe(1e-7);
  });

  async function check(db: SqlConnection) {
    let i = 0;
    async function compute(statistic: MeasureQuery['statistic'], ...values: string[]) {
      const table = 'series' + i++;
      await db.query('CREATE VIEW ' + table + ' AS ' + values.map(v => 'SELECT ' + v + ' AS v').join(' UNION ALL '));
      const query = { ...scope, statistic };
      return sqlMeasureAdapter(db, query, table).calculate(query);
    }
    await expect(compute('mean', '5e-324', '0')).rejects.toThrow();
    await expect(compute('value', '9007199254740993')).rejects.toThrow();
    await expect(compute('min', '1','9007199254740993')).rejects.toThrow();
    expect((await compute('value', String(max))).value).toBe(max);
    for (const op of ['sum','mean'] as const) {
      await expect(compute(op, String(max), '2')).rejects.toThrow();
      await expect(compute(op, '1e10', '1e-7', '-1e10')).rejects.toThrow();
      expect((await compute(op, '1.5', '0', '3')).value).toBe(op === 'sum' ? 4.5 : 1.5);
      expect((await compute(op, '1', '-1')).value).toBe(0);
      expect((await compute(op, '1.5', '-1.5')).value).toBe(0);
      expect((await compute(op, '9007199254740991e0','2e0','-9007199254740991e0')).value)
        .toBe(op === 'sum' ? 2 : 2 / 3);
    }
  }
  it('checks SQLite before converting to a JSON number', async () => {
    const db = new DatabaseSync(':memory:');
    try { await check({ query: async sql => db.prepare(sql).all() }); }
    finally { db.close(); }
  });
  it('checks DuckDB before converting to a JSON number', async () => {
    const db = await duckdbConnection()();
    try { await check(db); }
    finally { await db.close?.(); }
  });
});
