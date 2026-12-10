/**
 * A SQL ENGINE'S TEMPORAL CELLS, AS THE ONE READER OF A DATE CELL READS THEM —
 * against a real DuckDB-WASM in Node.
 *
 * DuckDB hands back every native temporal value as a NUMBER of epoch
 * milliseconds (fractional below a millisecond), whatever its type. The DuckDB
 * provider reads each column's type once (`DESCRIBE`) and answers a `DATE` as
 * its day and every `TIMESTAMP` precision, with or without a zone, as its UTC
 * instant, at the row boundary (`wasmProvider.ts` · `withoutRowOrder`). So a
 * row it answers carries text `momentOf` reads, at the moment the engine
 * holds; a plain number column stays a number. Decided by the column's type,
 * never by guessing from a number.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { duckdbConnection } from './duckdbConnection.js';
import { isRejection, momentOf, wasmProvider } from './index.js';
import type { SqlConnection } from './sqlConnection.js';
import { ROW_ORDER_COLUMN } from './sqlWindow.js';

let connection: SqlConnection & { close?: () => Promise<void> };
beforeAll(async () => {
  connection = await duckdbConnection()();
  await connection.query(
    `CREATE TABLE moments AS SELECT 0 AS ${ROW_ORDER_COLUMN}, DATE '2020-01-05' AS d, TIMESTAMP '2020-01-05 10:30:00.123' AS ts, TIMESTAMP_S '2020-01-05 10:30:00' AS tsec, ` +
      `TIMESTAMP_MS '2020-01-05 10:30:00.123' AS tms, TIMESTAMP_NS '2020-01-05 10:30:00.123' AS tns, TIMESTAMPTZ '2020-01-05 10:30:00+00' AS tz, 1578220200123::BIGINT AS n`,
  );
}, 60_000);
afterAll(async () => {
  await connection.close?.();
});

describe('the DuckDB provider answers a native temporal cell as text the one reader reads', () => {
  it('the raw rows are epoch milliseconds for every temporal type (what a host taking rows straight from the engine would hold)', async () => {
    const [raw] = await connection.query('SELECT * EXCLUDE (n) FROM moments');
    expect(Object.values(raw!).slice(1).map((v) => typeof v)).toEqual(['number', 'number', 'number', 'number', 'number', 'number']);
  });

  it('read through the provider, each is its moment, read by `momentOf`; the BIGINT column stays a number', async () => {
    const answer = await wasmProvider({ connection, sources: ['moments'] }).evaluate('moments', null);
    if (isRejection(answer) || answer.rows === undefined) throw new Error(JSON.stringify(answer));
    const [row] = answer.rows;
    const at = Date.UTC(2020, 0, 5, 10, 30, 0, 123);
    expect(row).toMatchObject({ d: '2020-01-05', ts: '2020-01-05T10:30:00.123Z', tms: '2020-01-05T10:30:00.123Z', tns: '2020-01-05T10:30:00.123Z', tsec: '2020-01-05T10:30:00.000Z', tz: '2020-01-05T10:30:00.000Z', n: at });
    expect(['d', 'ts', 'tsec', 'tms', 'tns', 'tz', 'n'].map((name) => momentOf(row![name]))).toEqual([Date.UTC(2020, 0, 5), at, at - 123, at, at, at - 123, null]);
  });
});
