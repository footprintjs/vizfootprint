import { describe, expect, it } from 'vitest';
import { prepareDensePlot, type DenseOptions, type DenseRow } from './index.js';

const line: DenseOptions = { width: 100, height: 60, kind: 'line' };
const rows = (...ys: (number | null)[]) => ys.map((y, x) => ({ id: String(x), x, y }));
const series = (values: DenseRow[], options = line) => prepareDensePlot({ version: 4, rows: values }, options);

describe('one immutable projection', () => {
  it('sorts by x, retains ties and drops extra fields from public detail', () => {
    const source = [{ id: 'c', x: 2, y: 5, secret: 'x' }, { id: 'b', x: 1, y: 5 }, { id: 'a', x: 1, y: 5 }];
    const plot = series(source);
    source[0]!.x = 1;
    expect(plot.points.map(p => p.id)).toEqual(['b', 'a', 'c']);
    expect(plot.starts).toEqual([0]);
    expect(plot.xDomain).toEqual([1, 2]);
    expect(plot.yDomain).toEqual([5, 5]);
    expect(plot.detail('c')).toEqual([{ id: 'c', x: 2, y: 5 }]);
    expect(plot.detail('missing')).toEqual([]);
    expect(plot.nearest({ x: 6, y: 30 })).toEqual(['b', 'a']);
    expect(plot.nearest({ x: 20, y: 30 }, 8)).toEqual([]);
    expect(plot.box({ left: 94, top: 60, right: 6, bottom: 0 })).toEqual(['b', 'a', 'c']);
    for (const item of [plot, plot.summary, plot.points, plot.starts, plot.mark('c'), plot.detail('c')[0]]) {
      expect(Object.isFrozen(item)).toBe(true);
    }
  });

  it('keeps scatter in arrival order, including very large coordinates and missing rows', () => {
    const { MAX_VALUE: huge } = Number;
    const plot = series([
      { id: 'right', x: huge, y: -huge }, { id: 'gap', x: 0, y: NaN },
      { id: 'middle', x: 0, y: 0 }, { id: 'left', x: -huge, y: huge },
    ], { ...line, kind: 'scatter' });
    expect(plot.points).toEqual([
      { id: 'right', x: 94, y: 54 }, { id: 'middle', x: 50, y: 30 }, { id: 'left', x: 6, y: 6 },
    ]);
    expect(plot.starts).toEqual([0]);
    expect(plot.summary.gaps).toBe(1);
    expect(series([]).xDomain).toBeUndefined();
    expect(series(rows(null)).yDomain).toBeUndefined();
  });

  it('rejects unsupported projections, unbounded dimensions, ambiguous ids and invalid coordinates', () => {
    for (const bad of [
      { width: 3 }, { height: 8193 }, { budget: 0 }, { kind: 'scatter', sampling: 'lttb' }, { sampling: 'first' },
    ]) expect(() => series([], { ...line, ...bad } as DenseOptions)).toThrow();
    expect(() => prepareDensePlot({ rows: [], version: -1 }, line)).toThrow();
    for (const bad of [{ id: '0' }, { id: '' }, { id: 1 }, { x: Infinity }, { y: '2' }]) {
      expect(() => series([{ id: '0', x: 0, y: 1 }, { id: 'a', x: 1, y: 2, ...bad } as DenseRow])).toThrow();
    }
  });
});

describe('gap-preserving line reduction', () => {
  it('keeps both signed extrema in source order and each full original bucket', () => {
    const values = rows(0, 1, 9, -4, 0, -6, 8, 0, 2, 0);
    const plot = series(values, { ...line, sampling: 'minmax', budget: 6 });
    expect(plot.points.map(p => p.id)).toEqual(['0', '2', '3', '5', '6', '9']);
    expect(plot.detail('2')).toEqual(values.slice(1, 5));
    expect(plot.detail('3')).toEqual(plot.detail('2'));
    expect(plot.detail('4')).toEqual([]);
    expect(plot.summary.maxBucket).toBe(4);
    expect(series(rows(1, 1, 1, 1, 1), { ...line, sampling: 'minmax', budget: 4 }).points).toHaveLength(3);
  });

  it('keeps the measured low and high even when they coincide vertically on the display', () => {
    const values = rows(-1e300, 3, 8, 1, 4, 1e300);
    const plot = series(values, { ...line, sampling: 'minmax', budget: 4 });
    expect(plot.points.map(p => p.id)).toEqual(['0', '2', '3', '5']);
    expect(plot.mark('2')!.y).toBe(plot.mark('3')!.y);
    expect(plot.detail('2')).toEqual(values.slice(1, 5));
  });

  it.each(['minmax', 'lttb', 'm4'] as const)('partitions the exact inputs across several reduced runs for %s', sampling => {
    const values = Array.from({ length: 1000 }, (_, x) =>
      ({ id: String(x), x, y: x % 227 === 0 ? null : Math.sin(x * 17) }));
    for (const budget of [1, 13, 29, 61, 100, 250, 999, 1000]) {
      const plot = series(values, { ...line, sampling, budget });
      const observed = new Set(plot.points.flatMap(p => plot.detail(p.id).map(r => r.id)));
      expect([...observed]).toEqual(values.filter(v => v.y !== null).map(v => v.id));
      expect(plot.starts.map(i => plot.points[i]!.id)).toEqual(['1', '228', '455', '682', '909']);
      expect(plot.points.length).toBeLessThanOrEqual(Math.max(budget, sampling === 'lttb' ? 15 : 20));
    }
  });

  it('chooses largest triangle area from the prior winner and the average of the next bucket', () => {
    const values = rows(0, 0, 4, 1, 1, 2, -3, 1, 3, 1);
    const plot = series(values, { ...line, sampling: 'lttb', budget: 4 });
    expect(plot.points.map(p => p.id)).toEqual(['0', '2', '6', '9']);
    expect(plot.detail('6')).toEqual(values.slice(5, 9));
    expect(plot.summary).toEqual({ version: 4, input: 10, drawn: 4, gaps: 0, runs: 1, maxBucket: 4, budget: 4, sampling: 'lttb' });
  });

  it.each(['minmax', 'lttb', 'm4', 'none'] as const)('preserves endpoints, breaks and singleton with %s', sampling => {
    const values = rows(null, 0, 1, 8, 0, 9, 1, null, NaN, 3, Infinity, 7, 3, null);
    const plot = series(values, { ...line, sampling, budget: 1 });
    const { points, starts } = plot;
    expect(plot.summary.gaps).toBe(5);
    expect(starts.map(i => points[i]!.id)).toEqual(['1', '9', '11']);
    expect([...starts.slice(1), points.length].map(i => points[i - 1]!.id)).toEqual(['6', '9', '12']);
    const covered = new Set(points.flatMap(p => plot.detail(p.id).map(r => r.id)));
    expect([...covered]).toEqual(['1', '2', '3', '4', '5', '6', '9', '11', '12']);
    if (sampling === 'none') expect(points.length).toBe(9);
  });
});
