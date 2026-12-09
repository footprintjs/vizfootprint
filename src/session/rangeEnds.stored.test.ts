/**
 * A RANGE IS READ AS IT WAS WRITTEN. 4.15.0 admitted ranges the rule for a
 * NEW act now refuses: text on a text column, a low end above the high end,
 * `[null, null]`, a date range in a spelling ISO 8601 does not document. A
 * session saved then must reopen, through every door that reads a record.
 *
 * THE BYTES beside this file (`rangeEnds.stored.test.json`) were written by
 * the code at `715d16e` (4.15.0) itself: `git archive 715d16e` into a scratch
 * folder, its own vitest running a small file that built the dashboard below,
 * opened an ordered history per shape, dispatched one user `filter`, and wrote
 * the log (`serializeLog`) and the checkpoint (`history.checkpoint()`) with the
 * ids 4.15.0 kept in memory. The file says so too (`howMade`). 4.15.0 refused
 * boolean ends on this table (`unaddressable-value`), so that shape has no
 * bytes; a hand-written record of it is read in `../data/rangeEnd.rule.test.ts`.
 *
 * | shape (field)                           | 4.15.0 kept (memory) | kept now, memory = DuckDB | a new act of it |
 * |-----------------------------------------|----------------------|---------------------------|-----------------|
 * | `['apple', 'banana']` (fruit, text)     | r1 r2 r3             | r1 r2 r3 (text)           | refused         |
 * | `[3, 1]` (level)                        | none                 | none                      | refused         |
 * | `[null, null]` (level)                  | all (its SQL: none)  | all, in both engines      | refused         |
 * | `['Jan 5 2020', '2020-12-31']` (when)   | none                 | none (text)               | refused         |
 * | `['Jan 5 2020', 'Jan 9 2020']` (when)   | r6                   | r6 (text)                 | refused         |
 * | ISO moments over five spellings (when)  | r2 r4 (text)         | r2 r3 r5 (moments)        | lands           |
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { ClauseRejectedError, deserializeLog, replayLog, serializeLog } from '../log/index.js';
import { clauseMatcher, executablePredicateSQL } from '../data/predicate.js';
import { duckdbConnection } from '../data/duckdbConnection.js';
import type { IntervalClause } from '../data/types.js';
import type { FilterRange } from './types.js';
import { restoreOrderedHistory } from './orderedHistory/journal.js';

const FIXTURE = new URL('./rangeEnds.stored.test.json', import.meta.url);
/** 4.15.0's bytes: a change here is a change of the evidence, made on purpose. */
const FIXTURE_SHA256 = 'a41138aae8c0b6f361228db206a21563f08d096cfcb4848c757a9bce1d544607';
const BYTES = readFileSync(FIXTURE, 'utf8');

interface Shape {
  readonly name: string;
  readonly field: string;
  readonly range: readonly [unknown, unknown];
  readonly admitted: boolean;
  readonly refusal?: string;
  readonly keptAt4150?: readonly string[];
  readonly log?: string;
  readonly checkpoint?: { readonly body: string; readonly sha256: string };
}
const STORED = JSON.parse(BYTES) as { readonly rows: readonly Record<string, unknown>[]; readonly identity: { stream: string; generation: string; dataRevision: string }; readonly shapes: readonly Shape[] };

/** The same dashboard 4.15.0 wrote them over. */
const def = () => ({
  meta: { title: 'stored ranges' },
  data: { t: { key: 'id', rows: STORED.rows, columns: { id: { role: 'identifier' as const }, fruit: { role: 'dimension' as const }, when: { type: 'date' as const, role: 'dimension' as const } } } },
  actors: { view: { actor: 'user' as const } },
  defaultTable: 't',
});
const create = () => buildDashboard(def()).createSession();
const ids = async (s: ReturnType<typeof create>) => (await s.selectedRows()).map((r) => r['id'] as string).sort();

/** What each stored shape keeps now, by the record law (`../data/rangeEnd.ts` · `readStoredRange`). */
const KEPT_NOW: Readonly<Record<string, readonly string[]>> = {
  'text range on a text column': ['r1', 'r2', 'r3'],
  'low end above the high end': [],
  'no bound on either side': ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'],
  'non-ISO date range': [],
  'non-ISO date range that keeps a cell as text': ['r6'],
  'ISO moments over mixed spellings': ['r2', 'r3', 'r5'],
};
const ADMITTED = STORED.shapes.filter((s) => s.admitted);
const LEGACY = ADMITTED.filter((s) => s.name !== 'ISO moments over mixed spellings');

describe('the fixture is 4.15.0\'s bytes', () => {
  it('unchanged, and holding the shapes this file reads', () => {
    expect(createHash('sha256').update(BYTES).digest('hex')).toBe(FIXTURE_SHA256);
    expect(ADMITTED.map((s) => s.name).sort()).toEqual(Object.keys(KEPT_NOW).sort());
    expect(STORED.shapes.find((s) => s.name === 'boolean ends')).toMatchObject({ admitted: false });
  });
});

describe.each(ADMITTED)('$name, $range on "$field"', (shape) => {
  const expected = KEPT_NOW[shape.name]!;

  it('a 4.15.0 checkpoint reopens, with its record, keeping the rows the record law says', async () => {
    const restored = await restoreOrderedHistory(create, STORED.identity, shape.checkpoint!.body, shape.checkpoint!.sha256);
    expect(restored.length).toBe(1);
    expect(restored.session.log.records).toHaveLength(1);
    expect(restored.session.log.records[0]!.value).toEqual(shape.range);
    expect(restored.session.gaps()).toEqual([]);
    expect(await ids(restored.session)).toEqual(expected);
  });

  it('its log replays into a fresh session, and `replayLog` lands it, never throwing', async () => {
    const s = create();
    const replay = await s.replay(shape.log!);
    expect(replay.ok).toBe(true);
    expect(s.log.records).toHaveLength(1);
    expect(await ids(s)).toEqual(expected);
    expect(replayLog(shape.log!).records).toHaveLength(1);
  });

  it('the memory engine and a real DuckDB keep the same rows', async () => {
    const clause: IntervalClause = { kind: 'interval', field: shape.field, value: deserializeLog(shape.log!)[0]!.value as IntervalClause['value'] };
    const test = clauseMatcher(clause);
    expect(STORED.rows.filter((r) => test(r)).map((r) => r['id'])).toEqual(expected);
    const connection = await duckdbConnection({ host: 'node' })();
    try {
      const values = STORED.rows.map((r) => `('${String(r['id'])}', '${String(r['fruit'])}', ${String(r['level'])}, '${String(r['when'])}')`).join(', ');
      const got = await connection.query(`SELECT id FROM (VALUES ${values}) t(id, fruit, level, "when") WHERE ${executablePredicateSQL(clause)}`);
      expect(got.map((r) => r['id']).sort()).toEqual(expected);
    } finally {
      await connection.close?.();
    }
  });
});

describe.each(LEGACY)('a NEW act of $name is still refused at the door', (shape) => {
  it(`${JSON.stringify(shape.range)} on "${shape.field}"`, async () => {
    const s = create();
    const r = await s.dispatch({ verb: 'filter', viewId: 'view', field: shape.field, range: shape.range as unknown as FilterRange, cause: { requestedBy: 'user', computedBy: 'user' } });
    expect(r.ok).toBe(false);
    expect(s.log.records).toHaveLength(0);
  });
});

describe('only a clause no door could have written is refused, in words, never thrown', () => {
  /** 4.15.0's text-range checkpoint, its one record edited to a marker with another key, digest recomputed. */
  const malformed = () => {
    const shape = ADMITTED.find((s) => s.name === 'text range on a text column')!;
    const records = deserializeLog(shape.log!).map((r) => ({ ...r, value: ['apple', { exclusive: 'banana', extra: true }] }));
    const data = JSON.parse(shape.checkpoint!.body) as Record<string, unknown>;
    const log = serializeLog(records as never);
    const body = JSON.stringify({ ...data, log });
    return { log, body, sha256: createHash('sha256').update(body).digest('hex') };
  };
  const SENTENCE = 'the high end: an end that leaves its value out is { exclusive: value } with no other key — got a record';

  it('restore fails with the sentence, in the message and as its cause', async () => {
    const { body, sha256 } = malformed();
    const failed = await restoreOrderedHistory(create, STORED.identity, body, sha256).then(() => null, (error: unknown) => error as Error);
    expect(failed?.message).toContain('native replay could not restore this checkpoint: ');
    expect(failed?.message).toContain(SENTENCE);
    expect(String(failed?.cause)).toContain(SENTENCE);
  });

  it('`session.replay` refuses with it; `replayLog` raises its typed rejection with it', async () => {
    const { log } = malformed();
    const s = create();
    const replay = await s.replay(log);
    expect(replay.ok).toBe(false);
    if (!replay.ok) expect(replay.gap.detail).toContain(SENTENCE);
    expect(s.log.records).toHaveLength(0);
    let raised: unknown;
    try {
      replayLog(log);
    } catch (error) {
      raised = error;
    }
    expect(raised).toBeInstanceOf(ClauseRejectedError);
    expect((raised as Error).message).toContain(SENTENCE);
  });
});
