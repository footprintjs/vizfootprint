/**
 * A STORED RANGE UNDER AN OLDER READING SAYS ITS READING — at every door that
 * puts a range into words: `rangeWords`, a reopened session's history, and
 * the acts an agent reads.
 *
 * A record written before the rule for two ends may hold a range no act door
 * admits today. Both engines read it as it was written (`../data/rangeEnd.ts`
 * · `readStoredRange`): text ends are compared as text, a low end above the
 * high end or a number beside text keeps no row, `[null, null]` keeps every
 * row. The words used to say such a range as an ordinary bound. They state
 * the reading now, so the sentence never claims a comparison the engine does
 * not make.
 *
 * THE BYTES are 4.15.0's (`./rangeEnds.stored.test.json`, the fixture
 * `./rangeEnds.stored.test.ts` reads). Its own shapes are reopened as stored;
 * the rest of the table is its text-range record with the column and the
 * range replaced and the digest recomputed, the way that file writes a
 * malformed record.
 *
 * THE ORACLE for "keeps no row" and "compared as text" is the row test both
 * engines share, asked of the fixture's rows beside the words.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from '../agent/index.js';
import { deserializeLog, serializeLog } from '../log/index.js';
import { clauseMatcher } from '../data/predicate.js';
import { newRangeIssue } from '../data/rangeEnd.js';
import type { IntervalClause } from '../data/types.js';
import type { FilterRange } from './types.js';
import { actSentence, commitWords, openHistoryReader, rangeWords, restoreOrderedHistory, type ReaderState, type ReaderStore } from './index.js';

const FIXTURE = new URL('./rangeEnds.stored.test.json', import.meta.url);
interface Shape {
  readonly name: string;
  readonly field: string;
  readonly range: readonly [unknown, unknown];
  readonly log?: string;
  readonly checkpoint?: { readonly body: string; readonly sha256: string };
}
const STORED = JSON.parse(readFileSync(FIXTURE, 'utf8')) as { readonly rows: readonly Record<string, unknown>[]; readonly identity: { stream: string; generation: string; dataRevision: string }; readonly shapes: readonly Shape[] };

const create = () =>
  buildDashboard({
    meta: { title: 'stored ranges' },
    data: { t: { key: 'id', rows: STORED.rows, columns: { id: { role: 'identifier' as const }, fruit: { role: 'dimension' as const }, when: { type: 'date' as const, role: 'dimension' as const } } } },
    actors: { view: { actor: 'user' as const } },
    defaultTable: 't',
  }).createSession();

interface Row {
  readonly name: string;
  readonly field: string;
  readonly range: readonly [unknown, unknown];
  /** What the words said before, for the record: the plain range words. */
  readonly before: string | undefined;
  /** What they must read. `undefined`: these words cannot say the value, and claim nothing. */
  readonly words: string | undefined;
  /** The rows of the fixture the range keeps (the row test both engines share). */
  readonly keeps: readonly string[];
}

/** The table, every row, with two more of the same rule: text ends in the wrong order, and dates in the wrong order. */
const TABLE: readonly Row[] = [
  { name: 'text with no high end, on a date column', field: 'when', range: ['Jan 5 2020', null], before: 'at least Jan 5 2020', words: 'at least Jan 5 2020 (compared as text)', keeps: ['r6'] },
  { name: 'two text ends', field: 'fruit', range: ['apple', 'banana'], before: 'apple – banana', words: 'apple – banana (compared as text)', keeps: ['r1', 'r2', 'r3'] },
  { name: 'a text end that leaves its value out', field: 'fruit', range: [{ exclusive: 'apple' }, null], before: 'after apple', words: 'after apple (compared as text)', keeps: ['r2', 'r3', 'r4', 'r5', 'r7'] },
  { name: 'a low number above the high one', field: 'level', range: [3, 1], before: '3 – 1', words: '3 – 1 (keeps no row: the low end is above the high end)', keeps: [] },
  { name: 'a number beside a date', field: 'level', range: [1, '2020-01-05'], before: '1 – 2020-01-05', words: '1 – 2020-01-05 (keeps no row: the ends are of two kinds)', keeps: [] },
  { name: 'boolean ends', field: 'flag', range: [true, false], before: undefined, words: undefined, keeps: [] },
  { name: 'no bound on either side', field: 'level', range: [null, null], before: undefined, words: 'any value (no bound on either side)', keeps: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'] },
  { name: 'text ends in the wrong order', field: 'fruit', range: ['banana', 'apple'], before: 'banana – apple', words: 'banana – apple (compared as text; keeps no row: the low end is above the high end)', keeps: [] },
  { name: 'dates in the wrong order', field: 'when', range: ['2020-12-31', '2020-01-05'], before: '2020-12-31 – 2020-01-05', words: '2020-12-31 – 2020-01-05 00:00 UTC (keeps no row: the low end is above the high end)', keeps: [] },
  { name: 'a number beside text, one end left out', field: 'level', range: [{ exclusive: 1 }, 'x'], before: 'after 1, up to x', words: 'after 1, up to x (keeps no row: the ends are of two kinds)', keeps: [] },
];

const CANNOT_SAY = 'a value these words cannot say';
/** A commit's or an act's words for a row: the column, then the range words. */
const said = (row: Row): string => (row.words === undefined ? `${row.field} (${CANNOT_SAY})` : `${row.field} = ${row.words}`);

/** 4.15.0's text-range checkpoint and log, its one record's column and range replaced, the digest recomputed. */
function storedAs(row: Row): { readonly log: string; readonly body: string; readonly sha256: string } {
  const own = STORED.shapes.find((shape) => shape.log !== undefined && shape.field === row.field && JSON.stringify(shape.range) === JSON.stringify(row.range));
  if (own !== undefined) return { log: own.log!, body: own.checkpoint!.body, sha256: own.checkpoint!.sha256 };
  const base = STORED.shapes.find((shape) => shape.name === 'text range on a text column')!;
  const records = deserializeLog(base.log!).map((record) => ({ ...record, field: row.field, value: row.range }));
  const log = serializeLog(records as never);
  const body = JSON.stringify({ ...(JSON.parse(base.checkpoint!.body) as Record<string, unknown>), log });
  return { log, body, sha256: createHash('sha256').update(body).digest('hex') };
}

/**
 * The checkpoint reopened as a host reopens it.
 */
const reopened = (body: string, sha256: string) => restoreOrderedHistory(create, STORED.identity, body, sha256);

function memoryStore(): ReaderStore {
  let state: ReaderState | undefined;
  return { transaction: (_key, apply) => apply({ read: () => state, write: (next) => { state = next; }, accepted: () => undefined, rememberAcceptance: () => {} }) };
}

describe('the fixture holds the stored shapes of the table as 4.15.0 wrote them', () => {
  it('three rows are its own bytes; the others are its text-range record, edited', () => {
    const own = TABLE.filter((row) => STORED.shapes.some((shape) => shape.log !== undefined && shape.field === row.field && JSON.stringify(shape.range) === JSON.stringify(row.range)));
    expect(own.map((row) => row.name)).toEqual(['two text ends', 'a low number above the high one', 'no bound on either side']);
  });
});

describe.each(TABLE)('$name: $range on "$field"', (row) => {
  it('rangeWords says its reading', () => {
    expect(rangeWords(row.range, String)).toBe(row.words);
    // the plain range words, without the reading, are what it said before
    if (row.words !== undefined && row.before !== undefined) expect(row.words.replace(' 00:00 UTC', '').startsWith(`${row.before} (`)).toBe(true);
  });

  it('the words agree with what the range keeps', () => {
    const test = clauseMatcher({ kind: 'interval', field: row.field, value: row.range as IntervalClause['value'] });
    const kept = STORED.rows.filter((r) => test(r)).map((r) => String(r['id']));
    expect(kept).toEqual(row.keeps);
    expect(row.words?.includes('keeps no row') ?? false).toBe(row.words !== undefined && kept.length === 0);
    if (row.words?.includes('compared as text') === true && kept.length > 0) {
      // compared as text: the kept rows are exactly the cells whose text lies inside
      const [lo, hi] = row.range.map((end) => (end !== null && typeof end === 'object' ? (end as { exclusive: string }).exclusive : end)) as [string | null, string | null];
      const leavesOut = row.range.map((end) => end !== null && typeof end === 'object');
      const asText = STORED.rows.filter((r) => {
        const cell = r[row.field];
        if (typeof cell !== 'string') return false;
        return (lo === null || (leavesOut[0] ? cell > lo : cell >= lo)) && (hi === null || (leavesOut[1] ? cell < hi : cell <= hi));
      });
      expect(asText.map((r) => String(r['id']))).toEqual(row.keeps);
    }
  });

  it('a reopened session says it: the commit\'s chip and the history reader\'s sentence', async () => {
    const { body, sha256 } = storedAs(row);
    const history = await reopened(body, sha256);
    expect(history.session.log.records).toHaveLength(1);
    const record = history.session.log.records[0]!;
    expect(record.value).toEqual(row.range);
    expect(commitWords(record)).toBe(said(row));
    const grant = { session: history.session, reader: 'reader', revision: 'policy', allows: () => true };
    const reader = openHistoryReader(history, memoryStore(), () => grant);
    expect(reader.qualify()).toBe('ready');
    const page = JSON.parse(reader.page(reader.issue()!)) as { readonly status: string; readonly acts: readonly Record<string, unknown>[] };
    expect(page.status).toBe('ready');
    expect(page.acts).toHaveLength(1);
    expect(page.acts[0]).toMatchObject({ kind: 'filter', field: row.field, value: row.range });
    expect(actSentence(page.acts[0] as never)).toBe(`user: ${said(row)}`);
  });

  it('its log replays into a fresh session, which says the same', async () => {
    const session = create();
    expect((await session.replay(storedAs(row).log)).ok).toBe(true);
    expect(commitWords(session.log.records[0]!)).toBe(said(row));
    expect((await session.selectedRows()).map((r) => String(r['id'])).sort()).toEqual([...row.keeps].sort());
  });

  it('an agent reads the act through viz.whats_here, and its sentence says the reading', async () => {
    const { body, sha256 } = storedAs(row);
    const history = await reopened(body, sha256);
    const grant = { session: history.session, reader: 'local-agent', revision: '1', allows: () => true };
    const reader = openHistoryReader(history, memoryStore(), () => grant);
    const port = vizAsTools(history.session, { acts: reader });
    expect(reader.qualify()).toBe('ready');
    const reply = (await port.call('viz.whats_here', { of: ['acts'] }, { toolCallId: 'call-1', historyDeliveryId: reader.issue()! })) as { readonly status: string; readonly acts: readonly Record<string, unknown>[] };
    expect(reply.status).toBe('ready');
    expect(reply.acts.map((act) => actSentence(act as never))).toEqual([`user: ${said(row)}`]);
  });

  it('a new act of it is still refused at the door: only a record holds one', async () => {
    const session = create();
    const result = await session.dispatch({ verb: 'filter', viewId: 'view', field: row.field, range: row.range as unknown as FilterRange, cause: { requestedBy: 'user', computedBy: 'user' } });
    expect(result.ok).toBe(false);
    expect(session.log.records).toHaveLength(0);
  });
});

describe('a range an act door admits says no reading', () => {
  it.each([
    [[20, 30], '20 – 30'],
    [[20, { exclusive: 30 }], 'at least 20, less than 30'],
    [[5, { exclusive: 5 }], 'at least 5, less than 5'], // equal ends, one left out: admitted, keeps nothing, and its words are its own
    [[5, 5], '5 – 5'],
    [[150, null], 'at least 150'],
    [[null, 150], 'up to 150'],
    [['2020-01-05', null], 'at least 2020-01-05'],
    [[null, { exclusive: '2020-01-05' }], 'before 2020-01-05'],
    [['2020-01-05T06:00:00Z', '2020-01-05T23:30:00Z'], '2020-01-05T06:00:00Z – 2020-01-05T23:30:00Z'],
    [['2020-01-05T06:00:00Z', null], 'at least 2020-01-05T06:00:00Z'],
    [[null, '2020-01-05T06:00:00Z'], 'up to 2020-01-05T06:00:00Z'],
  ])('%j reads "%s", and lands', async (range, words) => {
    expect(rangeWords(range, String)).toBe(words);
    const session = create();
    const field = typeof (range.find((end) => end !== null) as unknown) === 'string' || typeof (range.find((end) => end !== null) as { exclusive?: unknown })?.exclusive === 'string' ? 'when' : 'level';
    const result = await session.dispatch({ verb: 'filter', viewId: 'view', field, range: range as unknown as FilterRange, cause: { requestedBy: 'user', computedBy: 'user' } });
    expect(result.ok).toBe(true);
    expect(commitWords(session.log.records[0]!)).toBe(`${field} = ${words}`);
  });
});

describe('the words carry a reading exactly when no act door admits the range', () => {
  // every pair over a pool of ends the words can say: numbers, days, moments with a time, text that is no date, a day
  // that does not exist — each kept or left out — and an absent end
  const VALUES = [1, 3, 5, '2020-01-05', '2020-12-31', '2020-01-05T10:00:00Z', 'apple', 'banana', 'Jan 5 2020', '2020-02-30'] as const;
  const ENDS: readonly unknown[] = [null, ...VALUES, ...VALUES.map((value) => ({ exclusive: value }))];
  const PAIRS = ENDS.flatMap((lo) => ENDS.map((hi) => [lo, hi] as const));
  const READING = / \((compared as text|keeps no row: the low end is above the high end|keeps no row: the ends are of two kinds|compared as text; keeps no row: the low end is above the high end)\)$/;

  it('the pool holds every pair, admitted and refused', () => {
    expect(PAIRS).toHaveLength(21 * 21);
    const admitted = PAIRS.filter((pair) => newRangeIssue(pair) === null);
    expect(admitted.length).toBeGreaterThan(50);
    expect(PAIRS.length - admitted.length).toBeGreaterThan(50);
  });

  it('an admitted range says no reading; a refused one says its reading, or that it has no bound', () => {
    for (const pair of PAIRS) {
      const words = rangeWords(pair, String);
      const label = JSON.stringify(pair);
      expect(words, label).toBeDefined();
      const admitted = newRangeIssue(pair) === null;
      if (pair[0] === null && pair[1] === null) {
        expect(admitted, label).toBe(false);
        expect(words, label).toBe('any value (no bound on either side)');
        continue;
      }
      expect(READING.test(words!), label).toBe(!admitted);
      // "keeps no row" is said exactly when the shared row test keeps none of the pool's own values
      const test = clauseMatcher({ kind: 'interval', field: 'v', value: pair as unknown as IntervalClause['value'] });
      const keepsSome = VALUES.some((v) => test({ v }));
      if (words!.includes('keeps no row')) expect(keepsSome, label).toBe(false);
    }
  });
});
