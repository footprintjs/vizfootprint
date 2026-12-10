/**
 * EQUAL, NOT EQUAL AND ONE OF ON A NUMBER, AND THE UTC DAY ON A DATE.
 *
 * A number compares by value (a point, a match), as text does. A date's equal
 * is the moments of one UTC day, recorded as the half-open range a date bound
 * already is, so a date is never compared as text. Cases, the day's edges in
 * three zones, refusals in words, and a GENERATED check against an
 * independent oracle on both engines (in memory, and SQL on a real DuckDB).
 *
 * THE ORACLE is what each cell and each typed value were drawn from (an index
 * into a pool of numbers; a moment in milliseconds), never a reading of the
 * text: a number cell is equal when its drawn index is the value's, a date
 * cell is on the day when its drawn moment, divided by a day, floors to the
 * drawn day.
 */
import { describe, expect, it } from 'vitest';
import { clauseMatcher, executablePredicateSQL } from '../data/predicate.js';
import { duckdbConnection } from '../data/duckdbConnection.js';
import type { PredicateClause } from '../data/types.js';
import { rangeWords } from './orderedHistory/sentence/commitWords.js';
import { conditionEmission, conditionsFor, conditionWords, type ConditionColumn, type ConditionOperator } from './columnCondition.js';

const PRICE: ConditionColumn = { field: 'price', type: 'number', label: 'Price', unit: 'USD' };
const DAY: ConditionColumn = { field: 'day', type: 'date', label: 'Day' };
const DAY_MS = 86_400_000;

const emit = (column: ConditionColumn, is: ConditionOperator, text: string) => conditionEmission({ column, is, text });

/** The clause the session holds for an emission (the table at the head of `columnCondition.ts`). */
function clauseOf(answer: ReturnType<typeof conditionEmission>): PredicateClause {
  if (!answer.ok) throw new Error(answer.sentence);
  const { rawValue, encoding } = answer.emission as { rawValue: unknown; encoding: { kind: string; field: string } };
  if (encoding.kind === 'point') return { kind: 'point', field: encoding.field, value: rawValue };
  if (encoding.kind === 'match') {
    const body = rawValue as { values: unknown[]; exclude?: boolean };
    return { kind: 'match', field: encoding.field, values: body.values, ...(body.exclude === true ? { exclude: true } : {}) };
  }
  return { kind: 'interval', field: encoding.field, value: rawValue as never };
}

/** The ids a real DuckDB keeps for a clause over `(id, cell)` rows, each cell a SQL literal. */
async function duckKeeps(rows: readonly { readonly id: string; readonly literal: string }[], clause: PredicateClause, field: string): Promise<string[]> {
  const connection = await duckdbConnection({ host: 'node' })();
  try {
    const values = rows.map((r) => `('${r.id}', ${r.literal})`).join(', ');
    const got = await connection.query(`SELECT id FROM (VALUES ${values}) t(id, "${field}") WHERE ${executablePredicateSQL(clause)}`);
    return got.map((r) => String(r['id'])).sort();
  } finally {
    await connection.close?.();
  }
}

describe('what a number and a date are offered', () => {
  it('a number takes the bounds, then equal, not equal and one of; a date the bounds, then its day', () => {
    expect(conditionsFor('number')).toEqual(['at-least', 'at-most', 'more-than', 'less-than', 'between', 'equal', 'not-equal', 'one-of']);
    expect(conditionsFor('date')).toEqual(['at-least', 'at-most', 'more-than', 'less-than', 'between', 'equal']);
    expect(conditionsFor('number').map((is) => conditionWords(is, 'number')).slice(5)).toEqual(['equal to', 'not equal to', 'one of']);
    expect(conditionWords('equal', 'date')).toBe('on the UTC day');
    // the first comparison offered (the control's default) does not move
    expect([conditionsFor('number')[0], conditionsFor('date')[0]]).toEqual(['at-least', 'at-least']);
  });
});

describe('a number compares by value', () => {
  it.each([
    ['equal', '150', { rawValue: 150, encoding: { kind: 'point', field: 'price' } }],
    ['equal', ' 1.0 ', { rawValue: 1, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '1e2', { rawValue: 100, encoding: { kind: 'point', field: 'price' } }],
    ['not-equal', '-2.5', { rawValue: { values: [-2.5], exclude: true }, encoding: { kind: 'match', field: 'price' } }],
    ['one-of', '1, 2.50 , 3e0', { rawValue: { values: [1, 2.5, 3] }, encoding: { kind: 'match', field: 'price' } }],
    // each value once, by value, in the order first typed
    ['one-of', '2, 1, 1.0, 2e0, -0, 0', { rawValue: { values: [2, 1, 0] }, encoding: { kind: 'match', field: 'price' } }],
    // hex and binary are the CSV reader's literals too; ordinary decimal rounding is the number the text names
    ['equal', '0x1F', { rawValue: 31, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '0b101', { rawValue: 5, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '0.1', { rawValue: 0.1, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '0e5', { rawValue: 0, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '9007199254740991', { rawValue: 9007199254740991, encoding: { kind: 'point', field: 'price' } }],
    // past the safe range, a whole number a number holds exactly lands, whatever its spelling
    ['equal', '1e20', { rawValue: 1e20, encoding: { kind: 'point', field: 'price' } }],
    // the record prints the number typed (1e+23, 1e+300), and a cell read from the same text is the same double
    ['equal', '1e23', { rawValue: 1e23, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '100000000000000000000000', { rawValue: 1e23, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '1e300', { rawValue: 1e300, encoding: { kind: 'point', field: 'price' } }],
    ['at-most', '1e30', { rawValue: [null, 1e30], encoding: { kind: 'interval', field: 'price' } }],
    ['equal', '100000000000000000000', { rawValue: 1e20, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '-9007199254740992', { rawValue: -9007199254740992, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '9007199254740992.000', { rawValue: 9007199254740992, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '0x1fffffffffffff', { rawValue: 9007199254740991, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '0x20000000000000', { rawValue: 9007199254740992, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '0o400000000000000000', { rawValue: 9007199254740992, encoding: { kind: 'point', field: 'price' } }],
    ['equal', '1.5e16', { rawValue: 15000000000000000, encoding: { kind: 'point', field: 'price' } }],
  ] as const)('%s %j', (is, text, emission) => {
    expect(emit(PRICE, is, text)).toEqual({ ok: true, emission });
  });

  it('-0 is recorded as 0, in a point and in a list', () => {
    const point = emit(PRICE, 'equal', '-0') as { emission: { rawValue: number } };
    expect(Object.is(point.emission.rawValue, 0)).toBe(true);
    const list = emit(PRICE, 'one-of', '-0, -0.0') as { emission: { rawValue: { values: number[] } } };
    expect(list.emission.rawValue.values.every((v) => Object.is(v, 0))).toBe(true);
    const out = emit(PRICE, 'not-equal', '-0') as { emission: { rawValue: { values: number[] } } };
    expect(Object.is(out.emission.rawValue.values[0], 0)).toBe(true);
  });

  it('1 equals 1.0, and 0 equals -0, on both engines', async () => {
    const rows = [
      { id: 'a', price: 1 },
      { id: 'b', price: 1.5 },
      { id: 'c', price: 0 },
      { id: 'd', price: -0 },
      { id: 'e', price: null },
    ];
    const literal = (v: number | null) => (v === null ? 'CAST(NULL AS DOUBLE)' : `CAST(${Object.is(v, -0) ? '-0.0' : v} AS DOUBLE)`);
    for (const [is, text, keeps] of [
      ['equal', '1.0', ['a']],
      ['equal', '-0', ['c', 'd']],
      ['one-of', '0, 1.000', ['a', 'c', 'd']],
      ['not-equal', '0', ['a', 'b']], // a NULL cell is kept by no comparison
    ] as const) {
      const clause = clauseOf(emit(PRICE, is, text));
      const test = clauseMatcher(clause);
      expect(rows.filter((r) => test(r)).map((r) => r.id)).toEqual(keeps);
      expect(await duckKeeps(rows.map((r) => ({ id: r.id, literal: literal(r.price) })), clause, 'price')).toEqual([...keeps].sort());
    }
  });
});

describe('a date equal is the moments of that UTC day, never the day as text', () => {
  it.each([
    ['2026-01-05', ['2026-01-05', { exclusive: '2026-01-06' }]],
    [' 2024-02-28 ', ['2024-02-28', { exclusive: '2024-02-29' }]],
    ['2024-02-29', ['2024-02-29', { exclusive: '2024-03-01' }]],
    ['2025-02-28', ['2025-02-28', { exclusive: '2025-03-01' }]],
    ['2026-12-31', ['2026-12-31', { exclusive: '2027-01-01' }]],
    ['0001-01-01', ['0001-01-01', { exclusive: '0001-01-02' }]],
    ['9998-12-31', ['9998-12-31', { exclusive: '9999-01-01' }]],
    ['9999-12-30', ['9999-12-30', { exclusive: '9999-12-31' }]],
  ] as const)('on %j lands the range %j', (text, range) => {
    expect(emit(DAY, 'equal', text)).toEqual({ ok: true, emission: { rawValue: range, encoding: { kind: 'interval', field: 'day' } } });
  });

  it('the landed act says the day as its range: from the day, before the next', () => {
    const answer = emit(DAY, 'equal', '2026-01-05') as { emission: { rawValue: unknown } };
    expect(rangeWords(answer.emission.rawValue, String)).toBe('from 2026-01-05, before 2026-01-06');
  });

  // the edges of 2026-01-05 (UTC) written in three zones: UTC, India (+05:30) and California in winter (-08:00)
  const EDGES: readonly (readonly [string, boolean])[] = [
    ['2026-01-05', true],
    ['2026-01-04T23:59:59.999Z', false],
    ['2026-01-05T00:00:00Z', true],
    ['2026-01-05T23:59:59.999999Z', true],
    ['2026-01-06T00:00:00Z', false],
    ['2026-01-05T05:29:59.999+05:30', false], // 23:59:59.999 UTC on the 4th
    ['2026-01-05T05:30:00+05:30', true], // 00:00 UTC on the 5th
    ['2026-01-06T05:29:59+05:30', true], // 23:59:59 UTC on the 5th
    ['2026-01-06T05:30:00+05:30', false], // 00:00 UTC on the 6th
    ['2026-01-04T16:00:00-08:00', true], // 00:00 UTC on the 5th
    ['2026-01-04T15:59:59-08:00', false], // 23:59:59 UTC on the 4th
    ['2026-01-05T15:59:59.999-08:00', true], // 23:59:59.999 UTC on the 5th
    ['2026-01-05T16:00:00-08:00', false], // 00:00 UTC on the 6th, though its own wall clock says the 5th
    ['2026-01-05 is a day', false], // text that names no moment
  ];

  it('at the day\'s edges, in three zones: memory and a real DuckDB keep the moments that fall on the UTC day', async () => {
    const rows = EDGES.map(([day], i) => ({ id: `r${i}`, day }));
    const keeps = EDGES.flatMap(([, kept], i) => (kept ? [`r${i}`] : []));
    const clause = clauseOf(emit(DAY, 'equal', '2026-01-05'));
    const test = clauseMatcher(clause);
    expect(rows.filter((r) => test(r)).map((r) => r.id)).toEqual(keeps);
    // a real Date is the moment it holds
    expect([new Date(Date.UTC(2026, 0, 5, 23, 59)), new Date(Date.UTC(2026, 0, 6))].map((day) => test({ day }))).toEqual([true, false]);
    expect(await duckKeeps(rows.map((r) => ({ id: r.id, literal: `'${r.day}'` })), clause, 'day')).toEqual([...keeps].sort());
  });
});

describe('fixed days, on both engines, on text cells and on native DuckDB date and time columns', () => {
  /** A day `k` days from `day`, as ten characters. */
  const plus = (day: string, k: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + k * DAY_MS).toISOString().slice(0, 10);
  // the first day a date names, the day before 1970, a leap day, and the last day whose next day is named
  const DAYS = ['0001-01-01', '1969-12-31', '2024-02-29', '9998-12-31'] as const;

  /** Each cell as a moment the oracle knows (`at`, ms since 1970 UTC) and, per column, the spelling it is written in. */
  function cellsAround(day: string): { readonly at: number; readonly text: string; readonly ts: string; readonly tz: string }[] {
    const start = Date.parse(`${day}T00:00:00Z`);
    const hasBefore = day !== '0001-01-01'; // the day before names no moment
    const moments = [...(hasBefore ? [start - 1, start - DAY_MS / 2] : []), start, start + 1, start + DAY_MS / 2, start + DAY_MS - 1, start + DAY_MS, start + DAY_MS + 1];
    const wall = (ms: number, offsetMin: number) => new Date(ms + offsetMin * 60_000).toISOString().slice(0, 23).replace('T', ' ');
    return moments.map((at) => {
      // the TIMESTAMPTZ cell is written with an offset of its own: east of UTC early in the day, west of it late,
      // so every wall clock stays inside the years 0001 to 9999
      const offset = at < start + DAY_MS / 2 ? 330 : -480;
      const zone = `${offset < 0 ? '-' : '+'}${String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0')}:${String(Math.abs(offset) % 60).padStart(2, '0')}`;
      return { at, text: new Date(at).toISOString(), ts: wall(at, 0), tz: `${wall(at, offset)}${zone}` };
    });
  }

  it.each(DAYS)('on the UTC day %s: text, Date, DATE, TIMESTAMP and TIMESTAMPTZ cells keep the moments of that day', async (day) => {
    const answer = emit(DAY, 'equal', day);
    expect(answer).toEqual({ ok: true, emission: { rawValue: [day, { exclusive: plus(day, 1) }], encoding: { kind: 'interval', field: 'day' } } });
    const clause = clauseOf(answer);
    const test = clauseMatcher(clause);
    const start = Date.parse(`${day}T00:00:00Z`);
    const cells = cellsAround(day);
    const keeps = cells.flatMap((c, i) => (c.at >= start && c.at < start + DAY_MS ? [`c${i}`] : []));
    expect(keeps.length).toBeGreaterThan(0);
    expect(keeps.length).toBeLessThan(cells.length);
    // memory: the ISO text, and a real Date
    expect(cells.flatMap((c, i) => (test({ day: c.text }) ? [`c${i}`] : []))).toEqual(keeps);
    expect(cells.flatMap((c, i) => (test({ day: new Date(c.at) }) ? [`c${i}`] : []))).toEqual(keeps);
    // a real DuckDB: text, TIMESTAMP and TIMESTAMPTZ cells, each the same moments
    expect(await duckKeeps(cells.map((c, i) => ({ id: `c${i}`, literal: `'${c.text}'` })), clause, 'day')).toEqual([...keeps].sort());
    expect(await duckKeeps(cells.map((c, i) => ({ id: `c${i}`, literal: `TIMESTAMP '${c.ts}'` })), clause, 'day')).toEqual([...keeps].sort());
    expect(await duckKeeps(cells.map((c, i) => ({ id: `c${i}`, literal: `TIMESTAMPTZ '${c.tz}'` })), clause, 'day')).toEqual([...keeps].sort());
    // a DATE cell is its day: the day kept, the days either side not
    const dates = [...(day === '0001-01-01' ? [] : [plus(day, -1)]), day, plus(day, 1)];
    expect(await duckKeeps(dates.map((d) => ({ id: d, literal: `DATE '${d}'` })), clause, 'day')).toEqual([day]);
  });
});

describe('refused before anything lands, in a sentence naming the value', () => {
  it.each([
    [PRICE, 'equal', 'lots', '"lots" is not a number, so it cannot be compared with Price (USD)'],
    [PRICE, 'not-equal', '1,5', '"1,5" is not a number, so it cannot be compared with Price (USD)'],
    [PRICE, 'equal', 'NaN', '"NaN" is not a number, so it cannot be compared with Price (USD)'],
    [PRICE, 'equal', 'Infinity', '"Infinity" is not a number, so it cannot be compared with Price (USD)'],
    [PRICE, 'equal', '   ', 'type a value for Price (USD)'],
    // one unreadable value refuses the whole list, and the sentence names it
    [PRICE, 'one-of', '1, two, 3', '"two" is not a number, so it cannot be compared with Price (USD) (one of takes values separated by commas)'],
    [PRICE, 'one-of', '1, , 3', 'type a value for Price (USD) (one of takes values separated by commas)'],
    [DAY, 'equal', '2026-02-30', '"2026-02-30" is not a day written YYYY-MM-DD that exists, so it cannot be compared with Day'],
    [DAY, 'equal', '2026-01-05T10:00Z', '"2026-01-05T10:00Z" is not a day written YYYY-MM-DD that exists, so it cannot be compared with Day'],
    [DAY, 'equal', '01/05/2026', '"01/05/2026" is not a day written YYYY-MM-DD that exists, so it cannot be compared with Day'],
    // year 0000 is a day, but it names no moment, so it would be compared as text: refused in its own words, as a day and as a bound
    [DAY, 'equal', '0000-01-01', '"0000-01-01" is before 0001-01-01, the first day a moment can name, so it cannot be compared with Day'],
    [DAY, 'equal', '0000-12-31', '"0000-12-31" is before 0001-01-01, the first day a moment can name, so it cannot be compared with Day'],
    [DAY, 'at-least', '0000-06-01', '"0000-06-01" is before 0001-01-01, the first day a moment can name, so it cannot bound Day'],
    [DAY, 'between', '0000-01-01', '2026-01-01', '"0000-01-01" is before 0001-01-01, the first day a moment can name, so it cannot bound Day'],
    // the last day a date names has no day after it to bound it by
    [DAY, 'equal', '9999-12-31', 'the day after "9999-12-31" cannot be named, so that day cannot be bounded on Day'],
    // a number literal that would land as another number is refused, naming it
    [PRICE, 'equal', '1e-400', '"1e-400" is too close to 0 to be held as a number (it reads as 0), so it cannot be compared with Price (USD)'],
    [PRICE, 'at-least', '-2.5e-999', '"-2.5e-999" is too close to 0 to be held as a number (it reads as 0), so it cannot bound Price (USD)'],
    // a whole number no number holds exactly is refused, decided by exactness, whatever its spelling
    [PRICE, 'equal', '9007199254740993', '"9007199254740993" is a whole number a number cannot hold exactly (it would read as 9007199254740992), so it cannot be compared with Price (USD)'],
    [PRICE, 'equal', '9007199254740993.0', '"9007199254740993.0" is a whole number a number cannot hold exactly (it would read as 9007199254740992), so it cannot be compared with Price (USD)'],
    [PRICE, 'equal', '9.007199254740993e15', '"9.007199254740993e15" is a whole number a number cannot hold exactly (it would read as 9007199254740992), so it cannot be compared with Price (USD)'],
    [PRICE, 'at-most', '9007199254740993e0', '"9007199254740993e0" is a whole number a number cannot hold exactly (it would read as 9007199254740992), so it cannot bound Price (USD)'],
    [PRICE, 'less-than', '-9007199254740993', '"-9007199254740993" is a whole number a number cannot hold exactly (it would read as -9007199254740992), so it cannot bound Price (USD)'],
    [PRICE, 'equal', '90071992547409930000e-4', '"90071992547409930000e-4" is a whole number a number cannot hold exactly (it would read as 9007199254740992), so it cannot be compared with Price (USD)'],
    // past the safe range no double holds a fraction: each would print as a whole number
    [PRICE, 'equal', '9007199254740993.5', '"9007199254740993.5" is a fraction a number cannot hold exactly (it would read as 9007199254740994), so it cannot be compared with Price (USD)'],
    [PRICE, 'at-most', '9007199254740992.5', '"9007199254740992.5" is a fraction a number cannot hold exactly (it would read as 9007199254740992), so it cannot bound Price (USD)'],
    [PRICE, 'equal', '9007199254740993.00000000000000000001', '"9007199254740993.00000000000000000001" is a fraction a number cannot hold exactly (it would read as 9007199254740994), so it cannot be compared with Price (USD)'],
    // the record would print another number: 10^24 + 1 prints as 1e+24
    [PRICE, 'equal', '1000000000000000000000001', '"1000000000000000000000001" is a whole number a number cannot hold exactly (it would read as 1e+24), so it cannot be compared with Price (USD)'],
    [PRICE, 'equal', '0x20000000000001', '"0x20000000000001" is a whole number a number cannot hold exactly (it would read as 9007199254740992), so it cannot be compared with Price (USD)'],
    [PRICE, 'equal', '0b100000000000000000000000000000000000000000000000000001', '"0b10000000000000000000000000000000000000"… (56 characters) is a whole number a number cannot hold exactly (it would read as 9007199254740992), so it cannot be compared with Price (USD)'],
    [PRICE, 'one-of', '1, 1e-400', '"1e-400" is too close to 0 to be held as a number (it reads as 0), so it cannot be compared with Price (USD) (one of takes values separated by commas)'],
    // a date is not offered a list or a day left out: a match would compare its text
    [DAY, 'not-equal', '2026-01-05', 'Day is not offered “not equal to”: its type is date'],
    [DAY, 'one-of', '2026-01-05, 2026-01-06', 'Day is not offered “one of”: its type is date'],
  ] as const)('%o %s %j', (column, is, text, toOrSentence, sentence?: string) => {
    const asked = sentence === undefined ? { column, is, text } : { column, is, text, to: toOrSentence };
    expect(conditionEmission(asked)).toEqual({ ok: false, sentence: sentence ?? toOrSentence });
  });

  it('a bound still says it cannot bound the column', () => {
    expect(emit(PRICE, 'at-least', 'lots')).toEqual({ ok: false, sentence: '"lots" is not a number, so it cannot bound Price (USD)' });
  });
});

// ── generated ────────────────────────────────────────────────────────────────

function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

/** The numbers drawn from: quarters from -2 to 2, so 0, halves and decimals are all there. */
const POOL = Array.from({ length: 17 }, (_, k) => (k - 8) / 4);

/** One spelling of a pool number, drawn at random: plain, with trailing zeros, in exponent form, signed, padded. */
function spellNumber(v: number, pick: (n: number) => number): string {
  // every form is exact for a quarter: trailing zeros added, never digits rounded away
  const zeros = `${v}${String(v).includes('.') ? '00' : '.00'}`;
  const forms = [String(v), v.toFixed(3), `${v * 10}e-1`, v >= 0 ? `+${v}` : String(v), ` ${v} `, v === 0 ? '-0' : String(v), v === 0 ? '-0.000' : zeros];
  return forms[pick(forms.length)]!;
}

interface Drawn {
  readonly is: ConditionOperator;
  readonly text: string;
  readonly rows: readonly { readonly id: string; readonly cell: number | null }[];
  readonly keeps: readonly string[];
}

/** A number condition and the rows it keeps, by the drawn indices alone. */
function drawNumber(seed: number): Drawn {
  const pick = seeded(seed);
  const is = (['equal', 'not-equal', 'one-of'] as const)[pick(3)]!;
  const asked = Array.from({ length: is === 'one-of' ? 1 + pick(3) : 1 }, () => pick(POOL.length));
  const text = asked.map((k) => spellNumber(POOL[k]!, pick)).join(',');
  const rows = Array.from({ length: 4 + pick(12) }, (_, i) => {
    const k = pick(6) === 0 ? null : pick(POOL.length);
    return { id: `n${i}`, k, cell: k === null ? null : POOL[k]! };
  });
  const keeps = rows.filter((r) => r.k !== null && (is === 'not-equal' ? r.k !== asked[0] : asked.includes(r.k))).map((r) => r.id);
  return { is, text, rows, keeps };
}

/** One moment spelled at random in a documented form: a day alone at a UTC midnight, or a date-time in one of several zones. */
function spellMoment(ms: number, pick: (n: number) => number): string {
  const pad = (n: number, w: number) => String(n).padStart(w, '0');
  const offset = [0, 330, -480, 840, -720][pick(5)]!;
  const wall = new Date(ms + offset * 60_000);
  const date = `${pad(wall.getUTCFullYear(), 4)}-${pad(wall.getUTCMonth() + 1, 2)}-${pad(wall.getUTCDate(), 2)}`;
  if (offset === 0 && ms % DAY_MS === 0 && pick(2) === 0) return date;
  const zone = offset === 0 ? 'Z' : `${offset < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offset) / 60), 2)}:${pad(Math.abs(offset) % 60, 2)}`;
  return `${date}T${pad(wall.getUTCHours(), 2)}:${pad(wall.getUTCMinutes(), 2)}:${pad(wall.getUTCSeconds(), 2)}.${pad(wall.getUTCMilliseconds(), 3)}${zone}`;
}

/** A date's day and the rows it keeps, by the drawn moments alone. */
function drawDate(seed: number): { readonly text: string; readonly rows: readonly { readonly id: string; readonly when: string }[]; readonly keeps: readonly string[] } {
  const pick = seeded(seed);
  const first = Date.UTC(2024, 1, 27) / DAY_MS; // around a leap day, so a month's end is drawn too
  const day = first + pick(5);
  const text = new Date(day * DAY_MS).toISOString().slice(0, 10);
  // the day's edges, the middle and anywhere within a day either side
  const within = [0, 1, DAY_MS - 1, DAY_MS / 2, pick(DAY_MS)];
  const rows = Array.from({ length: 6 + pick(12) }, (_, i) => {
    const ms = (day + pick(3) - 1) * DAY_MS + within[pick(within.length)]!;
    return { id: `d${i}`, ms, when: spellMoment(ms, pick) };
  });
  const keeps = rows.filter((r) => Math.floor(r.ms / DAY_MS) === day).map((r) => r.id);
  return { text, rows, keeps };
}

const SEEDS = Array.from({ length: 40 }, (_, i) => 3 + i * 6007);

describe('generated: each comparison keeps the oracle\'s rows', () => {
  it('the draws reach every arm: each number comparison, -0, kept and left-out rows, NULL cells, every zone', () => {
    const numbers = SEEDS.map(drawNumber);
    expect(new Set(numbers.map((d) => d.is))).toEqual(new Set(['equal', 'not-equal', 'one-of']));
    expect(numbers.some((d) => d.text.includes('-0'))).toBe(true);
    expect(numbers.some((d) => d.rows.some((r) => r.cell === null))).toBe(true);
    expect(numbers.some((d) => d.keeps.length > 0 && d.keeps.length < d.rows.length)).toBe(true);
    const dates = SEEDS.map(drawDate);
    const zones = new Set(dates.flatMap((d) => d.rows.map(({ when: w }) => /(Z|[+-]\d\d:\d\d)$/.exec(w)?.[1] ?? 'day')));
    expect(zones).toEqual(new Set(['day', 'Z', '+05:30', '-08:00', '+14:00', '-12:00']));
    expect(dates.some((d) => d.keeps.length > 0 && d.keeps.length < d.rows.length)).toBe(true);
  });

  it.each(SEEDS)('seed %i, a number: memory and a real DuckDB keep the oracle\'s rows', async (seed) => {
    const { is, text, rows, keeps } = drawNumber(seed);
    const clause = clauseOf(emit(PRICE, is, text));
    const test = clauseMatcher(clause);
    expect(rows.filter((r) => test({ price: r.cell })).map((r) => r.id)).toEqual(keeps);
    const literal = (v: number | null) => (v === null ? 'CAST(NULL AS DOUBLE)' : `CAST(${v} AS DOUBLE)`);
    expect(await duckKeeps(rows.map((r) => ({ id: r.id, literal: literal(r.cell) })), clause, 'price')).toEqual([...keeps].sort());
  });

  it.each(SEEDS)('seed %i, a date: memory and a real DuckDB keep the moments on the UTC day', async (seed) => {
    const { text, rows, keeps } = drawDate(seed);
    const clause = clauseOf(emit(DAY, 'equal', text));
    const test = clauseMatcher(clause);
    expect(rows.filter((r) => test({ day: r.when })).map((r) => r.id)).toEqual(keeps);
    expect(await duckKeeps(rows.map((r) => ({ id: r.id, literal: `'${r.when}'` })), clause, 'day')).toEqual([...keeps].sort());
  });
});
