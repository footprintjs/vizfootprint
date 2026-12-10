/**
 * A column's cells binned whole (`binCells`): the domain the cells decide,
 * where a cell stands on it, and why a cell is in no bin. A table of cases,
 * then a seeded property against an oracle written apart from the code (its
 * own date reading, its own edge rule).
 */
import { describe, expect, it } from 'vitest';
import { binCells, type UnbinnedReason } from './binCells.js';
import { equalWidthBins, type Bins } from './bins.js';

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

describe('binCells — the cases', () => {
  it('a number column: numbers are binned, text and dates are not numbers, a missing cell has no value', () => {
    const { bins, binOf } = binCells([1, 5, 9, '5', '2026-01-05', null, undefined, Number.NaN, Infinity], { buckets: 2 });
    expect(bins).toEqual({ domain: 'number', bins: [{ x0: 1, x1: 5, count: 1 }, { x0: 5, x1: 9, count: 2 }] });
    expect([1, 5, 9, '5', '2026-01-05', null, undefined, Number.NaN, Infinity].map(binOf)).toEqual([0, 1, 1, 'notANumber', 'notANumber', 'noValue', 'noValue', 'notANumber', 'notANumber']);
  });

  it('a date column: text that names a moment and a valid Date are binned; a day that does not exist, an invalid Date and loose text are not dates', () => {
    const cells = ['2026-01-01', new Date('2026-01-03T00:00:00Z'), '2026-01-05', true, '2026-02-30', new Date(Number.NaN), 'Jan 5 2026'];
    const { bins, binOf } = binCells(cells, { buckets: 2 });
    expect(bins).toEqual({ domain: 'date', bins: [{ x0: '2026-01-01', x1: '2026-01-03', count: 1 }, { x0: '2026-01-03', x1: '2026-01-05', count: 2 }] });
    expect(cells.map(binOf)).toEqual([0, 1, 1, 'notANumber', 'notANumber', 'notANumber', 'notANumber']);
  });

  it('a column with nothing to place is a number domain with no bins, and every cell says why', () => {
    const { bins, binOf } = binCells(['a', true, null]);
    expect(bins).toEqual({ domain: 'number', bins: [] });
    expect(['a', true, null].map(binOf)).toEqual(['notANumber', 'notANumber', 'noValue']);
  });

  it('the bucket count is equalWidthBins\' own: 10 when none is asked', () => {
    const values = Array.from({ length: 21 }, (_, i) => i);
    expect(binCells(values).bins).toEqual(equalWidthBins(values));
    expect(binCells(values, { buckets: 3 }).bins).toEqual(equalWidthBins(values, { buckets: 3 }));
  });

  it('fixed edges keep their domain and edges, are recounted over the cells, and a cell past them is outside', () => {
    const edges: Bins = { domain: 'number', bins: [{ x0: 0, x1: 5, count: 99 }, { x0: 5, x1: 10, count: 99 }] };
    const { bins, binOf } = binCells([1, 5, 10, 11, -1, '2026-01-05'], { edges, buckets: 7 });
    expect(bins).toEqual({ domain: 'number', bins: [{ x0: 0, x1: 5, count: 1 }, { x0: 5, x1: 10, count: 2 }] });
    expect([1, 5, 10, 11, -1, '2026-01-05'].map(binOf)).toEqual([0, 1, 1, 'outside', 'outside', 'notANumber']);
  });

  it('one finite number anywhere makes the column numbers; fixed date edges read a number as no date', () => {
    expect(binCells(['2026-01-01', 5]).bins.domain).toBe('number');
    const edges: Bins = { domain: 'date', bins: [{ x0: '2026-01-01', x1: '2026-01-10', count: 0 }] };
    const { bins, binOf } = binCells([3, '2026-01-04'], { edges });
    expect(bins.bins[0]!.count).toBe(1);
    expect([3, '2026-01-04', '2026-02-01'].map(binOf)).toEqual(['notANumber', 0, 'outside']);
  });
});

// ── the property ────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;

/** The oracle's own reading of a date cell: a calendar day `YYYY-MM-DD` that exists, or a `Date` whose time is a number. Midnight UTC, as epoch ms. */
function oracleDate(cell: unknown): number | null {
  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? null : cell.getTime();
  if (typeof cell !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cell);
  if (m === null) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d ? t : null;
}

/** The oracle's edge as a position: a number as is, a date edge (`YYYY-MM-DD` or a full ISO instant) by `Date.parse` of a UTC spelling. */
const edgeAt = (edge: number | string): number => (typeof edge === 'number' ? edge : Date.parse(edge.length === 10 ? `${edge}T00:00:00Z` : edge));

/** The oracle's answer for one cell, given the bins the code made: d3's rule, `[x0, x1)` and the last bin `[x0, x1]`. */
function oracle(bins: Bins, cell: unknown): number | UnbinnedReason {
  if (cell === null || cell === undefined) return 'noValue';
  const at = bins.domain === 'number' ? (typeof cell === 'number' && Number.isFinite(cell) ? cell : null) : oracleDate(cell);
  if (at === null) return 'notANumber';
  const last = bins.bins.length - 1;
  const hit = bins.bins.findIndex((b, i) => at >= edgeAt(b.x0) && (i === last ? at <= edgeAt(b.x1) : at < edgeAt(b.x1)));
  return hit < 0 ? 'outside' : hit;
}

/** One random cell, of every kind a column may hold. */
function cellOf(rand: () => number, dates: boolean): unknown {
  const pick = Math.floor(rand() * 10);
  const day = (): string => new Date(Date.UTC(2020, 0, 1) + Math.floor(rand() * 400) * DAY_MS).toISOString().slice(0, 10);
  switch (pick) {
    case 0: return null;
    case 1: return undefined;
    case 2: return dates ? 'Jan 5 2020' : Number.NaN;
    case 3: return dates ? '2021-02-30' : String(Math.floor(rand() * 10));
    case 4: return dates ? new Date(Date.UTC(2020, 0, 1) + Math.floor(rand() * 400) * DAY_MS) : true;
    case 5: return dates ? new Date(Number.NaN) : Infinity;
    default: return dates ? day() : Math.round((rand() * 200 - 100) * 4) / 4;
  }
}

describe('binCells — the property', () => {
  it('every cell is answered as the oracle answers it, and the counts are the cells each bin holds, over 600 seeded columns', () => {
    for (let seed = 1; seed <= 600; seed += 1) {
      const rand = seeded(seed);
      const dates = seed % 2 === 0;
      const cells = Array.from({ length: 1 + Math.floor(rand() * 40) }, () => cellOf(rand, dates));
      const buckets = 1 + Math.floor(rand() * 8);
      const { bins, binOf } = binCells(cells, { buckets });
      // the domain: numbers when any cell is a finite number, else dates when any cell is one, else numbers
      const anyNumber = cells.some((c) => typeof c === 'number' && Number.isFinite(c));
      const anyDate = cells.some((c) => oracleDate(c) !== null);
      expect(bins.domain, `seed ${seed}`).toBe(anyNumber || !anyDate ? 'number' : 'date');
      const answers = cells.map(binOf);
      expect(answers, `seed ${seed}`).toEqual(cells.map((c) => oracle(bins, c)));
      // equal-width edges over every placed cell: nothing placed is ever outside them
      expect(answers.includes('outside'), `seed ${seed}`).toBe(false);
      const counts = bins.bins.map((_, i) => answers.filter((a) => a === i).length);
      expect(bins.bins.map((b) => b.count), `seed ${seed}`).toEqual(counts);
    }
  });
});
