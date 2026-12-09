/**
 * src/data/bins — the host-side equal-width binning helper (v1): numeric +
 * date domains, honest skipping of unusable values, mixed-domain refusal,
 * fixed-edge recounting (the crossfilter recompute), and the edge-precision
 * rule (day-precision ISO edges on UTC midnights so they compare with
 * date-only column values).
 */
import { describe, it, expect } from 'vitest';
import { binLocator, binRange, equalWidthBins, recountBins, type Bins } from './bins.js';
import { clauseMatcher } from './predicate.js';
import type { IntervalClause } from './types.js';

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

describe('equalWidthBins — numeric domain', () => {
  it('divides [min, max] into equal-width buckets and counts right-open (last closed)', () => {
    const r = equalWidthBins([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { buckets: 5 });
    expect(r.domain).toBe('number');
    expect(r.bins.map((b) => [b.x0, b.x1])).toEqual([
      [0, 2],
      [2, 4],
      [4, 6],
      [6, 8],
      [8, 10],
    ]);
    // 0,1 | 2,3 | 4,5 | 6,7 | 8,9,10 — the maximum folds into the CLOSED last bucket
    expect(r.bins.map((b) => b.count)).toEqual([2, 2, 2, 2, 3]);
  });

  it('a value exactly on an interior edge counts in the RIGHT bucket (right-open rule)', () => {
    const r = equalWidthBins([0, 5, 10], { buckets: 2 });
    expect(r.bins.map((b) => b.count)).toEqual([1, 2]); // 5 lands in [5, 10]
  });

  it('defaults to 10 buckets; fractional/low bucket counts clamp to a whole ≥ 1', () => {
    expect(equalWidthBins([0, 10]).bins).toHaveLength(10);
    expect(equalWidthBins([0, 10], { buckets: 2.9 }).bins).toHaveLength(2);
    expect(equalWidthBins([0, 10], { buckets: 0 }).bins).toHaveLength(1);
  });

  it('skips NaN and non-finite numbers — never guessed into a bucket', () => {
    const r = equalWidthBins([0, NaN, 10, Infinity, -Infinity], { buckets: 2 });
    expect(r.bins.map((b) => b.count)).toEqual([1, 1]);
  });

  it('empty (or all-unusable) input → zero buckets, numeric domain', () => {
    expect(equalWidthBins([])).toEqual({ domain: 'number', bins: [] });
    expect(equalWidthBins([NaN, 'not a date'])).toEqual({ domain: 'number', bins: [] });
  });

  it('an all-equal input → ONE degenerate zero-width bucket holding everything', () => {
    const r = equalWidthBins([7, 7, 7], { buckets: 4 });
    expect(r.bins).toEqual([{ x0: 7, x1: 7, count: 3 }]);
  });

  it('the last upper edge is EXACTLY the maximum (no floating drift)', () => {
    const r = equalWidthBins([0.1, 0.7], { buckets: 3 });
    expect(r.bins[r.bins.length - 1]!.x1).toBe(0.7);
  });
});

describe('equalWidthBins — date domain (ISO-8601 strings)', () => {
  it('bins by epoch; whole-day spans yield day-precision edges comparable with date-only values', () => {
    const r = equalWidthBins(['2026-04-01', '2026-04-03', '2026-04-05', '2026-04-09'], { buckets: 2 });
    expect(r.domain).toBe('date');
    // span = 8 days → two 4-day buckets, every edge a UTC midnight → date-only strings
    expect(r.bins.map((b) => [b.x0, b.x1])).toEqual([
      ['2026-04-01', '2026-04-05'],
      ['2026-04-05', '2026-04-09'],
    ]);
    expect(r.bins.map((b) => b.count)).toEqual([2, 2]); // 04-05 lands right (right-open rule)
  });

  it('an edge NOT on a UTC midnight comes back as full ISO (still lexicographically ordered)', () => {
    const r = equalWidthBins(['2026-04-01', '2026-04-02'], { buckets: 2 });
    expect(r.bins[0]!.x1).toBe('2026-04-01T12:00:00.000Z'); // half-day edge
    expect(r.bins[0]!.x0 < (r.bins[0]!.x1 as string)).toBe(true);
    expect(r.bins.map((b) => b.count)).toEqual([1, 1]);
  });

  it('skips unparseable date strings — never guessed', () => {
    const r = equalWidthBins(['2026-04-01', 'not a date', '2026-04-09'], { buckets: 2 });
    expect(r.bins.map((b) => b.count)).toEqual([1, 1]);
  });

  it('a pre-1970 (negative-epoch) midnight still renders day-precision', () => {
    const r = equalWidthBins(['1969-12-01', '1969-12-09'], { buckets: 2 });
    expect(r.bins.map((b) => [b.x0, b.x1])).toEqual([
      ['1969-12-01', '1969-12-05'],
      ['1969-12-05', '1969-12-09'],
    ]);
  });
});

describe('equalWidthBins — mixed domains refuse', () => {
  it('numbers and dates in one call throw (bin one column at a time)', () => {
    expect(() => equalWidthBins([1, '2026-04-01'])).toThrowError(/mixed numeric and date values/);
  });
});

describe('recountBins — the crossfilter recompute (fixed edges, new counts)', () => {
  const all = equalWidthBins([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { buckets: 5 });

  it('refills the SAME edges with the kept values (edges never move)', () => {
    const r = recountBins(all, [0, 9, 10]);
    expect(r.bins.map((b) => [b.x0, b.x1])).toEqual(all.bins.map((b) => [b.x0, b.x1]));
    expect(r.bins.map((b) => b.count)).toEqual([1, 0, 0, 0, 2]);
  });

  it('the upper bound stays closed: the maximum still lands in the last bucket', () => {
    expect(recountBins(all, [10]).bins[4]!.count).toBe(1);
  });

  it('skips values outside the fixed edges (no bucket invented for them)', () => {
    const r = recountBins(all, [-5, 3, 99]);
    expect(r.bins.map((b) => b.count)).toEqual([0, 1, 0, 0, 0]); // only 3 lands; -5/99 skipped
  });

  it('skips other-type and unusable values — the no-cross-type-coercion rule', () => {
    const r = recountBins(all, ['2026-04-01', NaN, 3]);
    expect(r.bins.map((b) => b.count)).toEqual([0, 1, 0, 0, 0]);
  });

  it('date bins recount by epoch; date-only and full-ISO values both land', () => {
    const dates = equalWidthBins(['2026-04-01', '2026-04-09'], { buckets: 2 });
    const r = recountBins(dates, ['2026-04-02', '2026-04-06T06:00:00.000Z', 'junk', 5]);
    expect(r.bins.map((b) => b.count)).toEqual([1, 1]); // junk + the number both skipped
  });

  it('empty bins recount to empty', () => {
    expect(recountBins({ domain: 'number', bins: [] }, [1, 2])).toEqual({ domain: 'number', bins: [] });
  });

  it('a degenerate single zero-width bucket recounts its exact value only', () => {
    const one = equalWidthBins([7, 7], { buckets: 3 });
    expect(recountBins(one, [7, 7, 7, 8]).bins).toEqual([{ x0: 7, x1: 7, count: 3 }]);
  });
});

/**
 * THE EDGE RULE HAS ONE OWNER. `binLocator` says which bin a value falls in; the
 * counts of `equalWidthBins` and `recountBins` are its answers counted. The oracle
 * below is the rule written as a plain loop over the edges as they are written:
 * `x0 <= v < x1`, and `x0 <= v <= x1` for the last bin (d3-array's `bin`).
 */
describe('binLocator — which bin a value falls in', () => {
  /** The rule as a plain loop: the first bin whose edges hold the value, or null. */
  function oracle(bins: ReturnType<typeof equalWidthBins>, v: unknown): number | null {
    const pos = (x: unknown): number | null => {
      if (bins.domain === 'number') return typeof x === 'number' && Number.isFinite(x) ? x : null;
      if (typeof x !== 'string') return null;
      const t = Date.parse(x);
      return Number.isNaN(t) ? null : t;
    };
    const p = pos(v);
    if (p === null) return null;
    const n = bins.bins.length;
    for (let i = 0; i < n; i++) {
      const lo = pos(bins.bins[i]!.x0)!;
      const hi = i === n - 1 ? pos(bins.bins[i]!.x1)! : pos(bins.bins[i + 1]!.x0)!;
      if (p >= lo && (p < hi || (i === n - 1 && p <= hi))) return i;
    }
    return null;
  }


  it('answers the rule for every value, edges and ties included, over 500 seeded number sets', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const rand = seeded(seed);
      const pick = (): number => {
        const r = rand();
        // ties: a few small integers, fractions with float noise, and repeats
        if (r < 0.4) return Math.floor(rand() * 7);
        if (r < 0.7) return Math.round(rand() * 100) / 10;
        return rand() * 3 - 1;
      };
      const values = Array.from({ length: 1 + Math.floor(rand() * 40) }, pick);
      const bins = equalWidthBins(values, { buckets: 1 + Math.floor(rand() * 12) });
      const at = binLocator(bins);
      // every value, every edge, and a few values outside or of the wrong type
      const asked: unknown[] = [...values, ...bins.bins.flatMap((b) => [b.x0, b.x1]), -100, 100, '3', NaN, null, true];
      for (const v of asked) expect(at(v), `seed ${seed}, value ${String(v)}`).toBe(oracle(bins, v));
      // the counts are the locator's answers counted, and every usable value is in exactly one bin
      const counted = bins.bins.map((_, i) => values.filter((v) => oracle(bins, v) === i).length);
      expect(bins.bins.map((b) => b.count), `seed ${seed}`).toEqual(counted);
      expect(recountBins(bins, values).bins.map((b) => b.count), `seed ${seed}`).toEqual(counted);
      expect(counted.reduce((a, b) => a + b, 0)).toBe(values.length);
    }
  });

  it('a date domain: the edges as written, a value of the other type in no bin', () => {
    const bins = equalWidthBins(['2026-04-01', '2026-04-05', '2026-04-09'], { buckets: 2 });
    const at = binLocator(bins);
    expect(at('2026-04-01')).toBe(0);
    expect(at('2026-04-05')).toBe(1); // on the interior edge: the bin that edge opens
    expect(at('2026-04-09')).toBe(1); // the top value: the closed last bin
    expect(at('2026-04-10')).toBeNull();
    expect(at(5)).toBeNull();
    expect(at('junk')).toBeNull();
  });

  it('a value printed on an interior edge is counted in the bin that edge opens (float noise no longer moves it down)', () => {
    // -3 + 0.1 / 2 is printed as -2.95; ((−2.95 − −3) / 0.1) × 2 is 0.99999…, so a count by that formula put
    // the value in the first bin while the edge said the second. Counted by the edges as written, it is the second.
    const bins = equalWidthBins([-3, -2.95, -2.9], { buckets: 2 });
    expect(bins.bins.map((b) => [b.x0, b.x1, b.count])).toEqual([[-3, -2.95, 1], [-2.95, -2.9, 2]]);
  });

  it('no bins: no value falls in one', () => {
    expect(binLocator({ domain: 'number', bins: [] })(1)).toBeNull();
  });

  it('a degenerate single bin [v, v] holds v alone', () => {
    const at = binLocator(equalWidthBins([7, 7]));
    expect([at(7), at(7.0001), at(6.9999)]).toEqual([0, null, null]);
  });
});

describe('equalWidthBins never throws on finite values', () => {
  /** Finite, strictly increasing edges where the range is not zero, and counts that add up to the values. */
  function sound(values: readonly number[], buckets: number): void {
    const bins = equalWidthBins(values, { buckets });
    const edges = [...bins.bins.map((b) => b.x0 as number), bins.bins.at(-1)!.x1 as number];
    for (const e of edges) expect(Number.isFinite(e), `edge ${String(e)} of ${JSON.stringify(values)}`).toBe(true);
    // strictly increasing where the range holds at least one number per bin; a range of a few subnormals
    // (`[-5e-324, 0]` in 12 bins) holds fewer numbers than bins, so there the edges only never go down
    const wide = Math.max(...values) / 2 - Math.min(...values) / 2 >= 1;
    for (let i = 1; i < edges.length; i++) {
      if (wide) expect(edges[i]!).toBeGreaterThan(edges[i - 1]!);
      else expect(edges[i]!).toBeGreaterThanOrEqual(edges[i - 1]!);
    }
    expect(bins.bins.reduce((a, b) => a + b.count, 0)).toBe(values.length);
  }

  it('a range wider than any number gives finite edges: [1e308, -1e308] in 2 and [0, 1e308] in 4', () => {
    expect(equalWidthBins([1e308, -1e308], { buckets: 2 }).bins).toEqual([
      { x0: -1e308, x1: 0, count: 1 },
      { x0: 0, x1: 1e308, count: 1 },
    ]);
    sound([0, 1e308], 4);
    sound([-Number.MAX_VALUE, Number.MAX_VALUE], 7);
  });

  it('an ordinary range keeps its exact edges', () => {
    expect(equalWidthBins([0, 1], { buckets: 3 }).bins.map((b) => b.x0)).toEqual([0, 1 / 3, 2 / 3]);
  });

  it('ordinary input keeps the plain form lo + (hi - lo) * i / n exactly, over 2000 seeded sets', () => {
    // the two-ended form (lo * (1 - t) + hi * t) is only for a span that overflows: on ordinary
    // input it rounds many interior edges differently, and every histogram would move
    for (let seed = 1; seed <= 2000; seed++) {
      const rand = seeded(seed);
      const scale = [1, 100, 1e6][Math.floor(rand() * 3)]!;
      const values = Array.from({ length: 2 + Math.floor(rand() * 30) }, () => Math.round((rand() - 0.3) * scale * 100) / 100);
      const n = 1 + Math.floor(rand() * 20);
      const lo = Math.min(...values);
      const hi = Math.max(...values);
      if (lo === hi) continue;
      const bins = equalWidthBins(values, { buckets: n }).bins;
      const edges = [...bins.map((b) => b.x0), bins.at(-1)!.x1];
      expect(edges, `seed ${String(seed)}`).toEqual(Array.from({ length: n + 1 }, (_, i) => (i === n ? hi : lo + ((hi - lo) * i) / n)));
    }
  });

  it('over extreme finite pairs, generated', () => {
    const extremes = [-Number.MAX_VALUE, -1e308, -1e300, -1, -Number.MIN_VALUE, 0, Number.MIN_VALUE, 1, 1e300, 1e308, Number.MAX_VALUE];
    for (const a of extremes) for (const b of extremes) for (const buckets of [1, 2, 3, 4, 7, 12]) sound([a, b, a / 2 + b / 2], buckets);
  });
});

describe('binRange — a press on bins selects exactly the rows those bins count', () => {
  type Press = (bins: Bins['bins'], first: number, last: number) => unknown;
  const pressed: Press = (bins, first, last) => binRange(bins, first, last);
  /** The press this replaced: the closed range `[x0, x1]` of the bins it covers. */
  const closed: Press = (bins, first, last) => [bins[first]!.x0, bins[last]!.x1];

  /** Numbers: integers that land on edges, repeats, one value alone, fractions, and the far ends of the doubles. */
  const numbers = (rand: () => number): number[] => {
    const pick = (): number => {
      const r = rand();
      if (r < 0.45) return Math.floor(rand() * 21) - 5;
      if (r < 0.75) return Math.round(rand() * 100) / 10;
      if (r < 0.8) return rand() < 0.5 ? -1e308 : 1e308;
      return rand() * 50 - 20;
    };
    const values = Array.from({ length: 1 + Math.floor(rand() * 30) }, pick);
    return rand() < 0.1 ? values.slice(0, 1) : values;
  };
  const DAY = 86_400_000;
  const START = Date.UTC(2026, 0, 1);
  /** Dates written as days, `YYYY-MM-DD`, repeats included. */
  const days = (rand: () => number): string[] =>
    Array.from({ length: 1 + Math.floor(rand() * 30) }, () => new Date(START + Math.floor(rand() * 60) * DAY).toISOString().slice(0, 10));
  /** Dates written as UTC instants (`toISOString()`), repeats included. */
  const instants = (rand: () => number): string[] => {
    const pool = Array.from({ length: 1 + Math.floor(rand() * 30) }, () => new Date(START + Math.floor(rand() * 60 * DAY)).toISOString());
    return pool.map((v) => (rand() < 0.3 ? pool[0]! : v));
  };

  /** The first case where `press` selects other rows than the bins count, over the seeds; null when none. */
  function firstMiss(press: Press, values: (rand: () => number) => (number | string)[], seeds: number): string | null {
    for (let seed = 1; seed <= seeds; seed++) {
      const rand = seeded(seed);
      const given = values(rand);
      const bins = equalWidthBins(given, { buckets: 1 + Math.floor(rand() * 20) });
      const at = binLocator(bins);
      const n = bins.bins.length;
      // every value, and every edge as a value of its own
      const asked = [...given, ...bins.bins.flatMap((b) => [b.x0, b.x1])];
      for (let first = 0; first < n; first++) {
        for (const last of [first, first + Math.floor(rand() * (n - first))]) {
          const test = clauseMatcher({ kind: 'interval', field: 'v', value: press(bins.bins, first, last) as IntervalClause['value'] });
          for (const v of asked) {
            const counted = at(v);
            const inSpan = counted !== null && counted >= first && counted <= last;
            if (test({ v }) !== inSpan) return `seed ${seed}: bins ${first}..${last} of ${n}, value ${String(v)} — selected ${String(!inSpan)}, counted ${String(inSpan)}`;
          }
        }
      }
    }
    return null;
  }

  it('numbers: for every bin and a span from it, over 500 seeded sets of 1 to 20 bins', () => {
    expect(firstMiss(pressed, numbers, 500)).toBeNull();
  });

  it('dates written as days, and as UTC instants', () => {
    expect(firstMiss(pressed, days, 300)).toBeNull();
    expect(firstMiss(pressed, instants, 300)).toBeNull();
  });

  it('the closed press it replaced fails the same check, on the first seed that has an interior edge', () => {
    expect(firstMiss(closed, numbers, 500)).toBe('seed 1: bins 0..0 of 9, value -8.888888888888889e+307 — selected true, counted false');
  });

  it('every bin but the last leaves its upper edge out; the last, and a single bin, keep it', () => {
    const bins = equalWidthBins([0, 5, 10], { buckets: 2 }).bins;
    expect(binRange(bins, 0)).toEqual([0, { exclusive: 5 }]);
    expect(binRange(bins, 1)).toEqual([5, 10]);
    expect(binRange(bins, 0, 1)).toEqual([0, 10]);
    expect(binRange(equalWidthBins([7, 7]).bins, 0)).toEqual([7, 7]);
    expect(binRange(equalWidthBins(['2026-01-01', '2026-01-03'], { buckets: 2 }).bins, 0)).toEqual(['2026-01-01', { exclusive: '2026-01-02' }]);
  });

  it('an index that names no bin, or a span that runs backwards, is refused', () => {
    const bins = equalWidthBins([0, 5, 10], { buckets: 2 }).bins;
    expect(() => binRange(bins, 2)).toThrow('binRange: there are no bins 2 to 2 among 2');
    expect(() => binRange(bins, 1, 0)).toThrow(RangeError);
    expect(() => binRange(bins, 0.5)).toThrow(RangeError);
  });

  it('KNOWN LIMIT: date text whose order is not its instants\' order — a bin counts by instant, a range selects by text', () => {
    // `2026-04-01T23:00:00-05:00` is the instant 2026-04-02T04:00Z, so the bins count it in the upper bin; as text it
    // sorts before `2026-04-02…`, so the upper bin's range does not select it. Bins are not changed here.
    const given = ['2026-04-02T00:00:00.000Z', '2026-04-01T23:00:00-05:00', '2026-04-02T08:00:00.000Z'];
    const bins = equalWidthBins(given, { buckets: 2 });
    expect(bins.bins.map((b) => b.count)).toEqual([1, 2]);
    const upper = clauseMatcher({ kind: 'interval', field: 'v', value: binRange(bins.bins, 1) as IntervalClause['value'] });
    expect(given.filter((v) => upper({ v }))).toEqual(['2026-04-02T08:00:00.000Z']);
  });

  it('KNOWN LIMIT: UTC text spelled otherwise than the edges are written — a maximum on midnight, or no milliseconds', () => {
    // an edge is written as `toISOString()` writes it, or as the bare day on a UTC midnight. A maximum ON midnight
    // makes the last edge `2026-01-03`, and its full text sorts after that day; an instant written without
    // milliseconds (`…08:00:00Z`) sorts after the edge `…08:00:00.000Z` that is the same instant
    const midnight = ['2026-01-01T00:00:00.000Z', '2026-01-03T00:00:00.000Z'];
    const byDay = equalWidthBins(midnight, { buckets: 2 });
    expect(byDay.bins.map((b) => [b.x0, b.x1, b.count])).toEqual([['2026-01-01', '2026-01-02', 1], ['2026-01-02', '2026-01-03', 1]]);
    const last = clauseMatcher({ kind: 'interval', field: 'v', value: binRange(byDay.bins, 1) as IntervalClause['value'] });
    expect(midnight.filter((v) => last({ v }))).toEqual([]);
    const short = ['2026-04-02T00:00:00Z', '2026-04-02T08:00:00Z'];
    const top = clauseMatcher({ kind: 'interval', field: 'v', value: binRange(equalWidthBins(short, { buckets: 1 }).bins, 0) as IntervalClause['value'] });
    expect(short.filter((v) => top({ v }))).toEqual(['2026-04-02T00:00:00Z']);
  });

});
