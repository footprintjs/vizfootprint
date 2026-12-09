/**
 * THE SQL OF A RANGE OF MOMENTS, WHOLE — one pin per `typeof` arm, and the
 * whole statement they make.
 *
 * Other tests hold the start and the end of this text; a change in its middle
 * passed them. Here every arm is written out whole, the statement is the arms
 * put together with nothing else, and each arm is run on a real DuckDB against
 * a column of its own type: the arm's name is what `typeof` answers for that
 * column, and the arm reads one known cell as the count the calendar gives
 * (`Date.UTC`, never the code under test).
 *
 * Every string below was copied from a run of `resolvePredicateSQL`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { executablePredicateSQL, resolvePredicateSQL } from './predicate.js';
import { duckdbConnection } from './duckdbConnection.js';
import type { SqlConnection } from './sqlConnection.js';
import type { IntervalClause } from './types.js';

/** The one cell every arm reads: 15 April 2026, 12:00 UTC, as each column type holds it. */
const CELL_MS = Date.UTC(2026, 3, 15, 12, 0, 0);
const CELL_MICROS = `${CELL_MS}000`;
const CELL_NANOS = `${CELL_MS}000000`;

interface Arm {
  /** What `typeof` answers for the column: the arm's `WHEN`. */
  readonly type: string;
  /** The arm, whole: what the statement holds after `WHEN '<type>' THEN `. */
  readonly then: string;
  /** The cell as a literal of this column type. */
  readonly cell: string;
}

/** The arms that read a cell in whole microseconds, in the order the statement holds them. */
const MICROSECOND_ARMS: readonly Arm[] = [
  {
    type: 'VARCHAR',
    then:
      "(CASE WHEN regexp_full_match(CAST(\"when\" AS VARCHAR), '^(000[1-9]|00[1-9][0-9]|0[1-9][0-9]{2}|[1-9][0-9]{3})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])(?:[T ]([01][0-9]|2[0-3]):([0-5][0-9])(?::([0-5][0-9])(?:[.]([0-9]{1,6}))?)?(Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])?)?$') THEN epoch_us(TRY_CAST(regexp_replace(CAST(\"when\" AS VARCHAR), '(Z|[+-][0-9]{2}:[0-9]{2})$', '') AS TIMESTAMP)) - (CASE WHEN regexp_full_match(CAST(\"when\" AS VARCHAR), '.*[+-][0-9]{2}:[0-9]{2}') THEN (CASE WHEN substr(CAST(\"when\" AS VARCHAR), -6, 1) = '-' THEN -1 ELSE 1 END) * (CAST(substr(CAST(\"when\" AS VARCHAR), -5, 2) AS BIGINT) * 60 + CAST(substr(CAST(\"when\" AS VARCHAR), -2, 2) AS BIGINT)) * 60000000 ELSE 0 END) END)",
    cell: "'2026-04-15T07:00:00-05:00'",
  },
  { type: 'TIMESTAMP WITH TIME ZONE', then: 'epoch_us(TRY_CAST("when" AS TIMESTAMPTZ))', cell: "TIMESTAMPTZ '2026-04-15 17:30:00+05:30'" },
  { type: 'DATE', then: 'epoch_us(TRY_CAST("when" AS TIMESTAMP))', cell: "DATE '2026-04-15'" },
  { type: 'TIMESTAMP', then: 'epoch_us(TRY_CAST("when" AS TIMESTAMP))', cell: "TIMESTAMP '2026-04-15 12:00:00'" },
  { type: 'TIMESTAMP_S', then: 'epoch_us(TRY_CAST("when" AS TIMESTAMP))', cell: "CAST(TIMESTAMP '2026-04-15 12:00:00' AS TIMESTAMP_S)" },
  { type: 'TIMESTAMP_MS', then: 'epoch_us(TRY_CAST("when" AS TIMESTAMP))', cell: "CAST(TIMESTAMP '2026-04-15 12:00:00' AS TIMESTAMP_MS)" },
];

/** The one arm that reads a cell in nanoseconds: the statement's own `WHEN`, outside the microsecond arms. */
const NANOSECOND_ARM: Arm = { type: 'TIMESTAMP_NS', then: '(CASE WHEN isfinite(TRY_CAST("when" AS TIMESTAMP_NS)) THEN epoch_ns(TRY_CAST("when" AS TIMESTAMP_NS)) END)', cell: "CAST('2026-04-15 12:00:00.000000000' AS TIMESTAMP_NS)" };

/** The cell in whole microseconds, as the statement holds it: the microsecond arms and nothing else. */
const MICROSECONDS = `(CASE typeof("when") ${MICROSECOND_ARMS.map((arm) => `WHEN '${arm.type}' THEN ${arm.then}`).join(' ')} END)`;

const interval = (value: unknown): IntervalClause => ({ kind: 'interval', field: 'when', value } as IntervalClause);

/** April 2026: its first and last day as ends, in microseconds and in nanoseconds. */
const LOW = `${Date.UTC(2026, 3, 1)}000`;
const HIGH = `${Date.UTC(2026, 3, 30)}000`;

describe('the SQL of a range of moments, whole', () => {
  it('two kept ends: the statement, every character', () => {
    expect(resolvePredicateSQL(interval(['2026-04-01', '2026-04-30']))).toBe(
      "(CASE typeof(\"when\") WHEN 'TIMESTAMP_NS' THEN ((CASE WHEN isfinite(TRY_CAST(\"when\" AS TIMESTAMP_NS)) THEN epoch_ns(TRY_CAST(\"when\" AS TIMESTAMP_NS)) END) BETWEEN 1775001600000000000 AND 1777507200000000000) ELSE ((CASE typeof(\"when\") WHEN 'VARCHAR' THEN (CASE WHEN regexp_full_match(CAST(\"when\" AS VARCHAR), '^(000[1-9]|00[1-9][0-9]|0[1-9][0-9]{2}|[1-9][0-9]{3})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])(?:[T ]([01][0-9]|2[0-3]):([0-5][0-9])(?::([0-5][0-9])(?:[.]([0-9]{1,6}))?)?(Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])?)?$') THEN epoch_us(TRY_CAST(regexp_replace(CAST(\"when\" AS VARCHAR), '(Z|[+-][0-9]{2}:[0-9]{2})$', '') AS TIMESTAMP)) - (CASE WHEN regexp_full_match(CAST(\"when\" AS VARCHAR), '.*[+-][0-9]{2}:[0-9]{2}') THEN (CASE WHEN substr(CAST(\"when\" AS VARCHAR), -6, 1) = '-' THEN -1 ELSE 1 END) * (CAST(substr(CAST(\"when\" AS VARCHAR), -5, 2) AS BIGINT) * 60 + CAST(substr(CAST(\"when\" AS VARCHAR), -2, 2) AS BIGINT)) * 60000000 ELSE 0 END) END) WHEN 'TIMESTAMP WITH TIME ZONE' THEN epoch_us(TRY_CAST(\"when\" AS TIMESTAMPTZ)) WHEN 'DATE' THEN epoch_us(TRY_CAST(\"when\" AS TIMESTAMP)) WHEN 'TIMESTAMP' THEN epoch_us(TRY_CAST(\"when\" AS TIMESTAMP)) WHEN 'TIMESTAMP_S' THEN epoch_us(TRY_CAST(\"when\" AS TIMESTAMP)) WHEN 'TIMESTAMP_MS' THEN epoch_us(TRY_CAST(\"when\" AS TIMESTAMP)) END) BETWEEN 1775001600000000 AND 1777507200000000) END)",
    );
  });

  it('the statement is its arms and nothing else, for every form of two ends', () => {
    expect([LOW, HIGH]).toEqual(['1775001600000000', '1777507200000000']);
    const nanos = NANOSECOND_ARM.then;
    const whole = (inNanos: string, inMicros: string): string => `(CASE typeof("when") WHEN '${NANOSECOND_ARM.type}' THEN ${inNanos} ELSE ${inMicros} END)`;
    const forms: readonly (readonly [unknown, string])[] = [
      [['2026-04-01', '2026-04-30'], whole(`(${nanos} BETWEEN ${LOW}000 AND ${HIGH}000)`, `(${MICROSECONDS} BETWEEN ${LOW} AND ${HIGH})`)],
      [['2026-04-01', null], whole(`(${nanos} >= ${LOW}000)`, `(${MICROSECONDS} >= ${LOW})`)],
      [[{ exclusive: '2026-04-01' }, null], whole(`(${nanos} > ${LOW}000)`, `(${MICROSECONDS} > ${LOW})`)],
      [[null, '2026-04-30'], whole(`(${nanos} <= ${HIGH}000)`, `(${MICROSECONDS} <= ${HIGH})`)],
      [[null, { exclusive: '2026-04-30' }], whole(`(${nanos} < ${HIGH}000)`, `(${MICROSECONDS} < ${HIGH})`)],
      [
        [{ exclusive: '2026-04-01' }, { exclusive: '2026-04-30' }],
        whole(`((${nanos} > ${LOW}000) AND (${nanos} < ${HIGH}000))`, `((${MICROSECONDS} > ${LOW}) AND (${MICROSECONDS} < ${HIGH}))`),
      ],
      [['2026-04-01', { exclusive: '2026-04-30' }], whole(`((${nanos} >= ${LOW}000) AND (${nanos} < ${HIGH}000))`, `((${MICROSECONDS} >= ${LOW}) AND (${MICROSECONDS} < ${HIGH}))`)],
      [[{ exclusive: '2026-04-01' }, '2026-04-30'], whole(`((${nanos} > ${LOW}000) AND (${nanos} <= ${HIGH}000))`, `((${MICROSECONDS} > ${LOW}) AND (${MICROSECONDS} <= ${HIGH}))`)],
    ];
    for (const [range, sql] of forms) {
      expect(resolvePredicateSQL(interval(range))).toBe(sql);
      // the statement an engine runs is the same text: an end is written as whole digits by both writers
      expect(executablePredicateSQL(interval(range))).toBe(sql);
    }
  });

  it('seven arms, each type once: no column type is read by two of them', () => {
    const types = [NANOSECOND_ARM, ...MICROSECOND_ARMS].map((arm) => arm.type);
    expect(types).toEqual(['TIMESTAMP_NS', 'VARCHAR', 'TIMESTAMP WITH TIME ZONE', 'DATE', 'TIMESTAMP', 'TIMESTAMP_S', 'TIMESTAMP_MS']);
    expect(new Set(types).size).toBe(7);
    const sql = resolvePredicateSQL(interval(['2026-04-01', '2026-04-30']));
    for (const type of types) expect(sql.split(`WHEN '${type}' THEN `)).toHaveLength(2);
  });

  describe('each arm on a real DuckDB, against a column of its own type', () => {
    let connection: SqlConnection;
    beforeAll(async () => {
      connection = await duckdbConnection({ host: 'node' })();
    });
    afterAll(async () => {
      await connection.close?.();
    });

    it.each(MICROSECOND_ARMS)('WHEN \'$type\': the arm reads the cell as its microseconds', async (arm) => {
      const got = await connection.query(`SELECT typeof("when") AS type, CAST(${arm.then} AS VARCHAR) AS at, CAST(${MICROSECONDS} AS VARCHAR) AS through FROM (SELECT ${arm.cell} AS "when")`);
      const day = arm.type === 'DATE' ? `${Date.UTC(2026, 3, 15)}000` : CELL_MICROS;
      expect(got).toEqual([{ type: arm.type, at: day, through: day }]);
    });

    it('WHEN \'TIMESTAMP_NS\': the arm reads the cell as its nanoseconds, and the microsecond arms do not read it', async () => {
      const got = await connection.query(`SELECT typeof("when") AS type, CAST(${NANOSECOND_ARM.then} AS VARCHAR) AS at, CAST(${MICROSECONDS} AS VARCHAR) AS through FROM (SELECT ${NANOSECOND_ARM.cell} AS "when")`);
      expect(got).toEqual([{ type: 'TIMESTAMP_NS', at: CELL_NANOS, through: null }]);
    });

    it.each([NANOSECOND_ARM, ...MICROSECOND_ARMS])('a column of $type: April keeps the cell, and a range that ends before it does not', async (arm) => {
      const kept = async (range: unknown): Promise<number> =>
        (await connection.query(`SELECT 1 AS one FROM (SELECT ${arm.cell} AS "when") WHERE ${executablePredicateSQL(interval(range))}`)).length;
      expect(await kept(['2026-04-01', '2026-04-30'])).toBe(1);
      expect(await kept([null, '2026-04-14'])).toBe(0);
      // the cell stands at noon (a DATE cell at the start of that day): an end at noon that leaves its value out keeps neither
      expect(await kept([{ exclusive: '2026-04-15T12:00:00Z' }, null])).toBe(0);
      expect(await kept(['2026-04-15T12:00:00Z', null])).toBe(arm.type === 'DATE' ? 0 : 1);
    });

    it('a column of any other type holds no moment: no arm reads it and no range keeps it', async () => {
      for (const cell of ['20260415', 'TRUE', '[1, 2]', "TIME '12:00:00'", "INTERVAL 1 DAY", '1.5']) {
        const got = await connection.query(`SELECT 1 AS one FROM (SELECT ${cell} AS "when") WHERE ${executablePredicateSQL(interval(['0001-01-01', '9999-12-31']))}`);
        expect({ cell, kept: got.length }).toEqual({ cell, kept: 0 });
      }
    });
  });
});
