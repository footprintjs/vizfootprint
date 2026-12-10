/**
 * THE MARKS DOORS, against oracles written here as plain loops.
 *
 * | case                                         | what is checked                                                          |
 * |----------------------------------------------|---------------------------------------------------------------------------|
 * | each kind on a small table                   | the marks equal a plain loop's, rows listed by id, reasons counted          |
 * | a filter reaching the view                   | its rows are `filtered`; the view's own clause is left off (crossfilter)    |
 * | fixed bins / fixed categories                | a kept row past them is `outside`; empty bins and bars still drawn          |
 * | a column named like an inherited member      | `constructor`, `__proto__`, `toString` read as cells, absent as no value    |
 * | 400 seeded tables (missing, text in numbers, | every row is in exactly one mark or one reason, and the reason is the       |
 * |   ties on bin edges, odd names)              |   oracle's; marks list exactly the drawn rows                               |
 * | the words                                    | one clause per reason, singular and plural, nothing when all is drawn      |
 */
import { describe, expect, it } from 'vitest';
import { equalWidthBins, rowFromEntries } from 'vizfootprint/data';
import { epochDayOf } from 'vizfootprint/def';
import { epochOf } from '../../primitives/scales.js';
import { selectionForView } from '../selection.js';
import type { RenderRow } from '../types.js';
import { barMarks, histogramMarks, lineMarks, pointMarks, tableMarks, undrawnWords, type PreparedMarks, type UndrawnRows } from './index.js';

const NONE: UndrawnRows = { filtered: 0, noValue: 0, notANumber: 0, outside: 0 };

const ROWS: readonly RenderRow[] = [
  { id: 'a', kind: 'cat', w: 1, h: 10, day: '2026-01-01' },
  { id: 'b', kind: 'dog', w: 2, h: 20, day: '2026-01-02' },
  { id: 'c', kind: 'cat', w: 3, h: null, day: '2026-01-01' },
  { id: 'd', kind: null, w: '4', h: 40, day: 'not a day' },
  { id: 'e', kind: 'eel', w: 5, h: 50, day: '2026-01-03' },
  { id: 6, kind: 'dog', w: Number.NaN, h: 60 },
];

describe('barMarks — a bar per category, counting the kept rows', () => {
  it('counts each category in the order the rows first hold it, listing the rows by id', () => {
    const out = barMarks({ rows: ROWS, encodings: { category: 'kind' } });
    // the oracle: a plain loop over the rows
    const order: string[] = [];
    const ids = new Map<string, (string | undefined)[]>();
    for (const r of ROWS) {
      if (r['kind'] == null) continue;
      const k = String(r['kind']);
      if (!ids.has(k)) (order.push(k), ids.set(k, []));
      // a row id: text as written, a finite number as its text (the row 6 is the row '6')
      ids.get(k)!.push(typeof r['id'] === 'string' ? r['id'] : typeof r['id'] === 'number' ? `${r['id']}` : undefined);
    }
    expect(out.marks).toEqual(order.map((k) => ({ category: k, cell: k, count: ids.get(k)!.length, rowIds: ids.get(k) })));
    expect(out.drawn).toBe(5);
    expect(out.undrawn).toEqual({ ...NONE, noValue: 1 });
  });

  it('reads its slots from `x` where the view binds that instead of `category`', () => {
    expect(barMarks({ rows: ROWS, encodings: { x: 'kind', y: 'w' } }).marks.map((m) => m.category)).toEqual(['cat', 'dog', 'eel']);
  });

  it('names a number cell by its text and keeps the cell beside it', () => {
    const out = barMarks({ rows: [{ id: 'a', n: 63 }, { id: 'b', n: true }], encodings: { category: 'n' } });
    expect(out.marks).toEqual([{ category: '63', cell: 63, count: 1, rowIds: ['a'] }, { category: 'true', cell: true, count: 1, rowIds: ['b'] }]);
  });

  it('fixed categories: every listed bar drawn, an unlisted one outside', () => {
    const out = barMarks({ rows: ROWS, encodings: { category: 'kind' }, categories: ['dog', 'cat', 'yak'] });
    expect(out.marks.map((m) => [m.category, m.count])).toEqual([['dog', 2], ['cat', 2], ['yak', 0]]);
    expect(out.undrawn).toEqual({ ...NONE, noValue: 1, outside: 1 });
  });

  it('a category listed twice is one bar', () => {
    const out = barMarks({ rows: ROWS, encodings: { category: 'kind' }, categories: ['dog', 'dog'] });
    expect(out.marks.map((m) => [m.category, m.count])).toEqual([['dog', 2]]);
  });

  it('a filter that reaches the view keeps rows out; the view’s own clause does not', () => {
    const selection = selectionForView([
      { viewId: 'other', field: 'w', kind: 'interval', value: [1, 3] },
      { viewId: 'bars', field: 'kind', kind: 'point', value: 'cat' },
    ], 'bars');
    const out = barMarks({ rows: ROWS, encodings: { category: 'kind' }, selection });
    expect(out.marks.map((m) => [m.category, m.rowIds])).toEqual([['cat', ['a', 'c']], ['dog', ['b']]]);
    expect(out.drawn + out.undrawn.filtered + out.undrawn.noValue).toBe(ROWS.length);
  });
});

describe('histogramMarks — bins that list their rows', () => {
  it('bins the x column over every row by the library’s edges, each bin listing its rows', () => {
    const rows = [{ id: 'a', v: 0 }, { id: 'b', v: 5 }, { id: 'c', v: 10 }, { id: 'd', v: 'x' }, { id: 'e' }];
    const out = histogramMarks({ rows, encodings: { x: 'v' }, buckets: 2 });
    expect(out.marks).toEqual([{ x0: 0, x1: 5, count: 1, rowIds: ['a'] }, { x0: 5, x1: 10, count: 2, rowIds: ['b', 'c'] }]);
    expect(out.undrawn).toEqual({ ...NONE, noValue: 1, notANumber: 1 });
  });

  it('a filter repaints the bins and leaves the edges where all the rows put them', () => {
    const rows = [{ id: 'a', v: 0, k: 'x' }, { id: 'b', v: 5, k: 'y' }, { id: 'c', v: 10, k: 'x' }];
    const selection = selectionForView([{ viewId: 'other', field: 'k', kind: 'point', value: 'x' }], 'hist');
    const out = histogramMarks({ rows, encodings: { x: 'v' }, selection, buckets: 2 });
    expect(out.marks).toEqual([{ x0: 0, x1: 5, count: 1, rowIds: ['a'] }, { x0: 5, x1: 10, count: 1, rowIds: ['c'] }]);
    expect(out.undrawn.filtered).toBe(1);
  });

  it('a date column bins by its text; a number in it cannot be placed', () => {
    const out = histogramMarks({ rows: ROWS, encodings: { x: 'day' }, buckets: 2 });
    expect(out.marks.map((m) => [m.x0, m.x1, m.rowIds])).toEqual([['2026-01-01', '2026-01-02', ['a', 'c']], ['2026-01-02', '2026-01-03', ['b', 'e']]]);
    expect(out.undrawn).toEqual({ ...NONE, noValue: 1, notANumber: 1 });
  });

  it('fixed edges: kept, and a row past them is outside', () => {
    const edges = equalWidthBins([0, 4], { buckets: 2 });
    const out = histogramMarks({ rows: [{ id: 'a', v: 1 }, { id: 'b', v: 9 }], encodings: { x: 'v' }, edges });
    expect(out.marks.map((m) => [m.x0, m.x1, m.count])).toEqual([[0, 2, 1], [2, 4, 0]]);
    expect(out.undrawn).toEqual({ ...NONE, outside: 1 });
  });

  it('a column with nothing to place: no bins, every row counted', () => {
    const out = histogramMarks({ rows: [{ id: 'a', v: 'x' }, { id: 'b' }], encodings: { x: 'v' } });
    expect(out).toEqual({ marks: [], drawn: 0, undrawn: { ...NONE, noValue: 1, notANumber: 1 } });
  });
});

describe('pointMarks — one point a row with two numbers', () => {
  it('draws the rows with finite numbers on x and y, with the row and its id', () => {
    const out = pointMarks({ rows: ROWS, encodings: { x: 'w', y: 'h', color: 'kind' } });
    const oracle = ROWS.flatMap((r, i) => (typeof r['w'] === 'number' && Number.isFinite(r['w']) && typeof r['h'] === 'number'
      ? [{ id: String(r['id'] ?? i), x: r['w'], y: r['h'], category: String(r['kind']), row: r, rowIds: [typeof r['id'] === 'string' ? r['id'] : undefined] }]
      : []));
    expect(out.marks).toEqual(oracle);
    expect(out.undrawn).toEqual({ ...NONE, noValue: 1, notANumber: 2 });
  });

  it('a row with no id cell is named by its place and lists no id', () => {
    const out = pointMarks({ rows: [{ x: 1, y: 2 }], encodings: { x: 'x', y: 'y' } });
    expect(out.marks).toEqual([{ id: '0', x: 1, y: 2, row: { x: 1, y: 2 }, rowIds: [undefined] }]);
  });
});

describe('lineMarks — points on a run or a band', () => {
  it('one point a row: a number stays a number, a date its text', () => {
    const rows = [{ id: 'a', t: 2, v: 1 }, { id: 'b', t: '2026-01-01', v: 2 }, { id: 'c', t: 'soon', v: 3 }, { id: 'd', t: 1, v: 'x' }, { id: 'e', t: new Date(Date.UTC(2026, 0, 2)), v: 4 }, { id: 'f', t: new Date(Number.NaN), v: 5 }, { id: 'g', t: true, v: 1 }];
    const out = lineMarks({ rows, encodings: { x: 't', y: 'v' } });
    expect(out.marks).toEqual([
      { at: 2, value: 1, rowIds: ['a'] },
      { date: '2026-01-01', value: 2, rowIds: ['b'] },
      { date: '2026-01-02T00:00:00.000Z', cell: rows[4]!.t, value: 4, rowIds: ['e'] },
    ]);
    expect(out.undrawn).toEqual({ ...NONE, notANumber: 4 });
  });

  it('summed: one point a bucket, numbers in numeric order, listing every row', () => {
    const rows = [{ id: 'a', t: 10, v: 1 }, { id: 'b', t: 9, v: 2 }, { id: 'c', t: 10, v: 3 }, { id: 'd', t: null, v: 3 }];
    const out = lineMarks({ rows, encodings: { x: 't', y: 'v' }, combine: 'sum' });
    expect(out.marks).toEqual([{ at: 9, value: 2, rowIds: ['b'] }, { at: 10, value: 4, rowIds: ['a', 'c'] }]);
    expect(out.undrawn).toEqual({ ...NONE, noValue: 1 });
  });

  it('summed dates order by their text; numbers come before dates', () => {
    const rows = [{ id: 'a', t: '2026-02-01', v: 1 }, { id: 'b', t: '2026-01-01', v: 2 }, { id: 'c', t: 5, v: 1 }, { id: 'd', t: '2026-02-01', v: 1 }];
    expect(lineMarks({ rows, encodings: { x: 't', y: 'v' }, combine: 'sum' }).marks.map((m) => ('at' in m ? m.at : 'date' in m ? m.date : m.category))).toEqual([5, '2026-01-01', '2026-02-01']);
  });

  it('summed dates in two series: each date once per series, in date order either way round', () => {
    const rows = [
      { id: 'a', t: '2026-03-01', v: 1, s: 'x' }, { id: 'b', t: '2026-01-01', v: 2, s: 'y' }, { id: 'c', t: 4, v: 1, s: 'x' },
      { id: 'd', t: '2026-03-01', v: 1, s: 'y' }, { id: 'e', t: '2026-02-01', v: 1, s: 'x' }, { id: 'f', t: 2, v: 1, s: 'y' },
    ];
    const at = (out: ReturnType<typeof lineMarks>): unknown[] => out.marks.map((m) => ('at' in m ? m.at : 'date' in m ? m.date : m.category));
    const want = [2, 4, '2026-01-01', '2026-02-01', '2026-03-01', '2026-03-01'];
    expect(at(lineMarks({ rows, encodings: { x: 't', y: 'v', color: 's' }, combine: 'sum' }))).toEqual(want);
    expect(at(lineMarks({ rows: [...rows].reverse(), encodings: { x: 't', y: 'v', color: 's' }, combine: 'sum' }))).toEqual(want);
  });

  it('a band keeps every cell in its slot, in the order the rows bring them; series split the sums', () => {
    const rows = [{ id: 'a', t: 'b', v: 1, s: 'x' }, { id: 'b', t: 'a', v: 2, s: 'x' }, { id: 'c', t: 'b', v: 3, s: 'y' }, { id: 'd', t: 'b', v: 4, s: 'x' }];
    const out = lineMarks({ rows, encodings: { x: 't', y: 'v', color: 's' }, x: 'band', combine: 'sum' });
    expect(out.marks).toEqual([
      { category: 'b', cell: 'b', value: 5, rowIds: ['a', 'd'], series: 'x', seriesValue: 'x' },
      { category: 'a', cell: 'a', value: 2, rowIds: ['b'], series: 'x', seriesValue: 'x' },
      { category: 'b', cell: 'b', value: 3, rowIds: ['c'], series: 'y', seriesValue: 'y' },
    ]);
    expect(lineMarks({ rows, encodings: { x: 't', y: 'v', color: 's' }, x: 'band' }).marks[0]).toEqual({ category: 'b', cell: 'b', value: 1, rowIds: ['a'], series: 'x', seriesValue: 'x' });
  });
});

describe('a date is an ISO date that exists', () => {
  const NUMBERS_AS_TEXT = ['1', '5', '12', '13', '3'].map((t, i) => ({ id: `r${String(i)}`, t, v: 1 }));

  it('numbers held as text are not a date column: every row is counted as not placeable', () => {
    const hist = histogramMarks({ rows: NUMBERS_AS_TEXT, encodings: { x: 't' } });
    expect(hist.marks).toEqual([]);
    expect(hist.undrawn).toEqual({ ...NONE, notANumber: 5 });
    const line = lineMarks({ rows: NUMBERS_AS_TEXT, encodings: { x: 't', y: 'v' } });
    expect(line.marks).toEqual([]);
    expect(line.undrawn).toEqual({ ...NONE, notANumber: 5 });
  });

  it('a day that does not exist and text a date reader would guess at are not placed; a real ISO day is', () => {
    const rows = [
      { id: 'a', t: '2026-02-30', v: 1 },
      { id: 'b', t: 'hello 5', v: 1 },
      { id: 'c', t: '-3', v: 1 },
      { id: 'd', t: '2026-01-05', v: 1 },
      { id: 'e', t: '2026-01-07T12:00Z', v: 1 },
    ];
    const hist = histogramMarks({ rows, encodings: { x: 't' }, buckets: 1 });
    expect(hist.marks.map((m) => [m.x0, m.x1, m.rowIds])).toEqual([['2026-01-05', '2026-01-07T12:00:00.000Z', ['d', 'e']]]);
    expect(hist.undrawn).toEqual({ ...NONE, notANumber: 3 });
    const line = lineMarks({ rows, encodings: { x: 't', y: 'v' } });
    expect(line.marks.map((m) => ('date' in m ? m.date : null))).toEqual(['2026-01-05', '2026-01-07T12:00Z']);
    expect(line.undrawn).toEqual({ ...NONE, notANumber: 3 });
  });

  it('a column of Date objects is a date column: both doors place each at its ISO instant', () => {
    const rows = [
      { id: 'a', t: new Date('2026-01-02T00:00:00.000Z'), v: 1 },
      { id: 'b', t: new Date('2026-01-04T00:00:00.000Z'), v: 2 },
    ];
    const hist = histogramMarks({ rows, encodings: { x: 't' }, buckets: 1 });
    expect(hist.marks.map((m) => [m.x0, m.x1, m.rowIds])).toEqual([['2026-01-02', '2026-01-04', ['a', 'b']]]);
    expect(hist.undrawn).toEqual(NONE);
    const line = lineMarks({ rows, encodings: { x: 't', y: 'v' } });
    expect(line.marks.map((m) => ('date' in m ? m.date : null))).toEqual(['2026-01-02T00:00:00.000Z', '2026-01-04T00:00:00.000Z']);
  });

  it('a Date among ISO days is placed; an invalid Date is not, and the words say only that it is no date', () => {
    const rows = [
      { id: 'a', t: '2026-01-01', v: 1 },
      { id: 'b', t: new Date('2026-01-02T00:00:00.000Z'), v: 1 },
      { id: 'c', t: '2026-01-03', v: 1 },
      { id: 'd', t: new Date('not a day'), v: 1 },
    ];
    const hist = histogramMarks({ rows, encodings: { x: 't' }, buckets: 2 });
    // Jan 2 is the inside edge: counted in the bin it opens, the d3-array rule
    expect(hist.marks.map((m) => m.rowIds)).toEqual([['a'], ['b', 'c']]);
    expect(hist.undrawn).toEqual({ ...NONE, notANumber: 1 });
    expect(undrawnWords(hist.undrawn, { takes: 'date' })).toBe('1 row draws nothing: 1 holds a value that cannot be placed as a date');
    const line = lineMarks({ rows, encodings: { x: 't', y: 'v' } });
    expect(line.marks.map((m) => m.rowIds)).toEqual([['a'], ['b'], ['c']]);
    expect(line.undrawn).toEqual({ ...NONE, notANumber: 1 });
  });
});

describe('tableMarks — the kept rows', () => {
  it('every kept row is a mark; a filtered one is counted', () => {
    const selection = selectionForView([{ viewId: 'other', field: 'kind', kind: 'point', value: 'dog' }], 'table');
    const out = tableMarks({ rows: ROWS, encodings: {}, selection });
    expect(out.marks).toEqual([{ row: ROWS[1], rowIds: ['b'] }, { row: ROWS[5], rowIds: ['6'] }]);
    expect(out.undrawn).toEqual({ ...NONE, filtered: 4 });
  });
});

describe('a column named like an inherited member', () => {
  const rows = [
    rowFromEntries<unknown>([['id', 'a'], ['constructor', 1], ['__proto__', 'p'], ['toString', 4]]),
    rowFromEntries<unknown>([['id', 'b'], ['constructor', 3], ['__proto__', 'q'], ['toString', 5]]),
    { id: 'c' },
  ];
  it('is read as a cell where the row owns it, and as no value where it does not', () => {
    expect(barMarks({ rows, encodings: { category: '__proto__' } }).marks.map((m) => m.category)).toEqual(['p', 'q']);
    expect(histogramMarks({ rows, encodings: { x: 'constructor' }, buckets: 1 }).marks).toEqual([{ x0: 1, x1: 3, count: 2, rowIds: ['a', 'b'] }]);
    const points = pointMarks({ rows, encodings: { x: 'constructor', y: 'toString' } });
    expect(points.marks.map((m) => [m.x, m.y])).toEqual([[1, 4], [3, 5]]);
    for (const out of [barMarks({ rows, encodings: { category: 'constructor' } }), points]) expect(out.undrawn.noValue).toBe(1);
  });
});

/** mulberry32: a seeded generator, so a failure names the seed that made it. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('every row is in exactly one mark or exactly one reason (400 seeded tables)', () => {
  const NAMES = ['v', 'constructor', '__proto__', 'toString', 'hasOwnProperty'];
  /** A cell of many kinds: ties on small integers (bin edges), missing, text, NaN, dates. */
  function cellFrom(rand: () => number): unknown {
    const r = rand();
    if (r < 0.35) return Math.floor(rand() * 5) * 2.5;
    if (r < 0.5) return rand() * 10;
    if (r < 0.6) return null;
    if (r < 0.68) return undefined; // absent: the row is built without it
    if (r < 0.75) return 'word';
    if (r < 0.8) return Number.NaN;
    if (r < 0.85) return String(Math.floor(rand() * 3));
    // text that is a date, a day that does not exist, and numbers held as text that are not dates
    if (r < 0.9) return ['2026-01-05', '2026-02-28T12:00Z', '2026-02-30', '13', '-3', 'hello 5'][Math.floor(rand() * 6)];
    return Math.floor(rand() * 3);
  }

  /** The library's date rule, read independently of the doors: an ISO date that exists, at the instant the charts place it. */
  const isDate = (cell: unknown): cell is string => typeof cell === 'string' && epochDayOf(cell) !== null && epochOf(cell) !== null;

  /** Why a row draws nothing on a numeric channel, by the oracle's own reading; null when it draws. */
  const numberReason = (cell: unknown): keyof UndrawnRows | null => (cell === null || cell === undefined ? 'noValue' : typeof cell === 'number' && Number.isFinite(cell) ? null : 'notANumber');

  /** Every listed id across the marks, and the drawn count, agree with the rows; the reasons agree with the oracle. */
  function expectAccounted(seed: number, rows: readonly RenderRow[], out: PreparedMarks<{ readonly rowIds?: readonly (string | undefined)[] }>, reasonOf: (row: RenderRow, kept: boolean) => keyof UndrawnRows | null, kept: (row: RenderRow) => boolean): void {
    const listed = out.marks.flatMap((m) => m.rowIds ?? []);
    const expected = { ...NONE };
    const drawnIds: string[] = [];
    for (const row of rows) {
      const reason = reasonOf(row, kept(row));
      if (reason === null) drawnIds.push(row['id'] as string);
      else expected[reason] += 1;
    }
    expect(out.undrawn, `seed ${seed}`).toEqual(expected);
    expect(out.drawn, `seed ${seed}`).toBe(drawnIds.length);
    expect([...listed].sort(), `seed ${seed}`).toEqual([...drawnIds].sort());
    expect(out.drawn + Object.values(out.undrawn).reduce((a, b) => a + b, 0), `seed ${seed}`).toBe(rows.length);
  }

  it('bar, histogram, point, line and table', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const rand = seeded(seed);
      const x = NAMES[Math.floor(rand() * NAMES.length)]!;
      const y = NAMES[Math.floor(rand() * NAMES.length)]!;
      const rows: RenderRow[] = Array.from({ length: Math.floor(rand() * 30) }, (_, i) => {
        const entries: [string, unknown][] = [['id', `r${String(i)}`], ['k', rand() < 0.5 ? 'in' : 'out']];
        for (const name of new Set([x, y])) {
          const cell = cellFrom(rand);
          if (cell !== undefined) entries.push([name, cell]);
        }
        return rowFromEntries(entries);
      });
      const own = (row: RenderRow, name: string): unknown => (Object.hasOwn(row, name) ? row[name] : undefined);
      const filtering = rand() < 0.5;
      const selection = filtering ? selectionForView([{ viewId: 'other', field: 'k', kind: 'point', value: 'in' }], 'me') : undefined;
      const kept = (row: RenderRow): boolean => !filtering || row['k'] === 'in';
      const base = { rows, selection };

      expectAccounted(seed, rows, barMarks({ ...base, encodings: { category: x } }), (row, k) => (!k ? 'filtered' : own(row, x) == null ? 'noValue' : null), kept);
      expectAccounted(seed, rows, pointMarks({ ...base, encodings: { x, y } }), (row, k) => {
        if (!k) return 'filtered';
        const rx = numberReason(own(row, x));
        const ry = numberReason(own(row, y));
        return rx === 'noValue' || ry === 'noValue' ? 'noValue' : rx ?? ry;
      }, kept);
      expectAccounted(seed, rows, tableMarks({ ...base, encodings: {} }), (_row, k) => (k ? null : 'filtered'), kept);
      for (const combine of [undefined, 'sum'] as const) {
        expectAccounted(seed, rows, lineMarks({ ...base, encodings: { x, y }, ...(combine === undefined ? {} : { combine }) }), (row, k) => {
          if (!k) return 'filtered';
          const cx = own(row, x);
          const cy = own(row, y);
          if (cx == null || cy == null) return 'noValue';
          const placed = (typeof cx === 'number' && Number.isFinite(cx)) || isDate(cx);
          return placed && typeof cy === 'number' && Number.isFinite(cy) ? null : 'notANumber';
        }, kept);
      }
      // the histogram: a number column (some cell is a finite number) or else a date column; the edges over every row
      const hist = histogramMarks({ ...base, encodings: { x }, buckets: 1 + Math.floor(rand() * 6) });
      const numeric = rows.some((row) => typeof own(row, x) === 'number' && Number.isFinite(own(row, x)));
      const placeable = (cell: unknown): boolean => (numeric ? typeof cell === 'number' && Number.isFinite(cell) : isDate(cell));
      expectAccounted(seed, rows, hist, (row, k) => (!k ? 'filtered' : own(row, x) == null ? 'noValue' : placeable(own(row, x)) ? null : 'notANumber'), kept);
      // and each listed row is in the bin whose edges hold it (the oracle's loop over the edges as written)
      const n = hist.marks.length;
      hist.marks.forEach((bin, i) => {
        for (const id of bin.rowIds ?? []) {
          const v = own(rows.find((r) => r['id'] === id)!, x) as number | string;
          const pos = (e: number | string): number => (typeof e === 'number' ? e : epochOf(e)!);
          const p = pos(v);
          expect(p >= pos(bin.x0) && (p < pos(bin.x1) || (i === n - 1 && p <= pos(bin.x1))), `seed ${seed}: ${String(v)} in [${String(bin.x0)}, ${String(bin.x1)}]`).toBe(true);
        }
      });
    }
  });
});

describe('undrawnWords — what the picture leaves out', () => {
  it('one clause per reason, in order, singular and plural', () => {
    expect(undrawnWords({ filtered: 2, noValue: 1, notANumber: 0, outside: 3 })).toBe('6 rows draw nothing: 2 are kept out by a selection, 1 has no value to draw, 3 lie outside the axis');
    expect(undrawnWords({ ...NONE, notANumber: 2, noValue: 2 }, { takes: 'number or date' })).toBe('4 rows draw nothing: 2 have no value to draw, 2 hold a value that cannot be placed as a number or a date');
    expect(undrawnWords({ ...NONE, filtered: 1, outside: 1 })).toBe('2 rows draw nothing: 1 is kept out by a selection, 1 lies outside the axis');
  });

  it('nothing when every row is drawn, or when only a left-out reason counted', () => {
    expect(undrawnWords(NONE)).toBeUndefined();
    expect(undrawnWords({ ...NONE, filtered: 4 }, { without: ['filtered'] })).toBeUndefined();
    expect(undrawnWords({ ...NONE, filtered: 4, outside: 1 }, { without: ['filtered'] })).toBe('1 row draws nothing: 1 lies outside the axis');
  });

  it('the notANumber clause names only the kinds the axis takes, and none when not told', () => {
    const one = { ...NONE, notANumber: 1 };
    expect(undrawnWords(one, { takes: 'number' })).toBe('1 row draws nothing: 1 holds a value that cannot be placed as a number');
    expect(undrawnWords(one, { takes: 'date' })).toBe('1 row draws nothing: 1 holds a value that cannot be placed as a date');
    expect(undrawnWords(one, { takes: 'number or date' })).toBe('1 row draws nothing: 1 holds a value that cannot be placed as a number or a date');
    expect(undrawnWords(one)).toBe('1 row draws nothing: 1 holds a value that cannot be placed on the axis');
  });

  it("a scatter's sentence never says 'date': its door places numbers only", () => {
    const { undrawn } = pointMarks({ rows: [{ id: 'a', x: '2026-01-05', y: 1 }, { id: 'b', x: 1, y: 2 }], encodings: { x: 'x', y: 'y' } });
    expect(undrawn.notANumber).toBe(1);
    expect(undrawnWords(undrawn, { takes: 'number' })).toBe('1 row draws nothing: 1 holds a value that cannot be placed as a number');
  });
});
