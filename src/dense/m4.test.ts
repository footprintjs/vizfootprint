import { describe, expect, it } from 'vitest';
import { prepareDenseData, prepareDensePlot, type DenseOptions, type DensePlot } from './index.js';

const line: DenseOptions = { kind: 'line', width: 100, height: 60, sampling: 'm4', budget: 8 };
const rows = (...pairs: [number, number | null][]) => pairs.map(([x, y], i) => ({ id: String(i), x, y }));
const ids = (plot: DensePlot) => plot.points.map(p => p.id);

describe('M4 horizontal buckets', () => {
  it('chooses two endpoints and the first measured extremes per bucket in stable x order', () => {
    // Two equal-width bins with 8 and 5 rows. Tied x values at 50 enter the right bin.
    const values = rows([0, 2], [1, 8], [3, -5], [1, 8], [1, -5], [10, 3], [11, 8], [49, 1],
      [50, 2], [50, -1], [50, 3], [100, 77], [100, 7]);
    const plot = prepareDensePlot({ rows: values, version: 1 }, line);
    expect(ids(plot)).toEqual(['0', '1', '4', '7', '8', '9', '11', '12']);
    expect(plot.summary).toMatchObject({ input: 13, drawn: 8, maxBucket: 8, sampling: 'm4' });
    expect(plot.detail('0').map(r => r.id)).toEqual(['0', '1', '3', '4', '2', '5', '6', '7']);
    expect(plot.detail('7')).toBe(plot.detail('4'));
    expect(plot.detail('11')).toEqual(values.slice(8));
    expect(plot.detail('10')).toEqual([]);
    expect(plot.mark('10')).toBeUndefined();
    expect(plot.nearest(plot.mark('9')!, 0)).toEqual(['9']);
  });

  it('preserves source spikes even at identical projected heights and skips empty buckets', () => {
    const values = rows([-1e308, -1e308], [0, 3], [1, 8], [2, 1], [3, 4], [4, 3], [5, 5],
      [6, 2], [7, 1], [8, 8], [9, 3], [10, 3], [11, 3], [12, 3], [13, 4], [14, 2], [1e308, 1e308]);
    const plot = prepareDensePlot({ rows: values, version: 1 }, { ...line, budget: 16 });
    expect(ids(plot)).toEqual(['0', '1', '2', '3', '15', '16']);
    expect(plot.mark('2')!.y).toBe(plot.mark('3')!.y);
    expect(plot.detail('2')).toEqual(values.slice(1, -1));
    expect(plot.nearest(plot.mark('2')!, 0)).toEqual(['1', '2', '3', '15']);
  });

  it('never repeats a role or splits a tied x across buckets, including a flat run', () => {
    for (const ys of [[4, 4, 4, 4, 4, 4, 4, 4, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1]]) {
      const values = ys.map((y, i) => ({ id: String(i), x: 7, y }));
      const plot = prepareDensePlot({ rows: values, version: 1 }, line);
      expect(ids(plot)).toEqual(['0', '8']);
      expect(plot.detail('8')).toEqual(values);
    }
  });

  it('uses a closed window and never merges two interrupted runs with the same x', () => {
    const values = rows([0, 1], [1, 90], [1, 0], [1, 9], [1, 1], [1, 5], [1, null],
      [1, 7], [1, 5], [1, -9], [1, 3], [1, 99], [1, 0], [2, 3]);
    const data = prepareDenseData({ rows: values, version: 2 });
    const zoom: DenseOptions = { ...line, budget: 1, xRange: [1, 1] };
    const plot = data.plot(zoom);
    expect(plot.summary).toMatchObject({ input: 12, gaps: 1, runs: 2, drawn: 7, maxBucket: 6, budget: 1 });
    expect(plot.starts).toEqual([0, 3]);
    expect(ids(plot)).toEqual(['1', '2', '5', '7', '9', '11', '12']);
    expect(plot.detail('1')).toEqual(values.slice(1, 6));
    expect(plot.detail('11')).toEqual(values.slice(7, -1));
    expect(plot.xDomain).toEqual([1, 1]);
    expect(plot.yDomain).toEqual([-9, 99]);
    expect(data.plot(line).xDomain).toEqual([0, 2]);
    const again = data.plot(zoom);
    expect(again.points).toEqual(plot.points);
    expect(again.detail('9')).toEqual(plot.detail('9'));
    expect(ids(data.plot({ ...zoom, width: 8192, height: 16 }))).toEqual(ids(plot));
  });
});
