import { describe, expect, it } from 'vitest';
import { createExecution, type ExecutionAdapter, type Work } from '../execution/index.js';
import { prepareDenseData, prepareDensePlot, prepareDensePlotAsync, type DenseOptions, type DensePlot } from './index.js';

const line: DenseOptions = { kind: 'line', width: 16, height: 60, sampling: 'm4-pixel' };
const ids = (plot: DensePlot) => plot.points.map(p => p.id);
const group = (tag: string, x: number) => [0, -1, 1, 0].map((y, i) => ({ id: tag + i, x, y }));

// Transfer the caller's disposable buffer and clone the result as a worker would.
const transfer: ExecutionAdapter = {
  async run<I, O>(job: Work<I, O>) {
    const input = structuredClone(job.input, { transfer: [...job.transfer!] });
    return structuredClone(job.compute(input));
  },
};

describe('M4 per drawing column', () => {
  it('retains exactly the four distinct roles of each occupied column across a full or wider domain', () => {
    let seed = 3;
    const rows = Array.from({ length: 20_000 }, (_, x) => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return { id: String(x), x, y: Math.sin(x / 50) + (seed / 2 ** 32 < 0.002 ? 5 : 0) };
    });
    const data = prepareDenseData({ version: 1, rows });
    const budgeted = data.plot({ ...line, width: 640, sampling: 'm4' });
    expect(budgeted.summary.budget).toBe(640);
    expect(data.plot({ ...line, width: 640, sampling: 'm4', budget: 640 })).toBe(budgeted);
    for (const xRange of [undefined, [-80, 20015]] as const) {
      const [left, right] = xRange ?? [0, 19999] as const;
      const columns = new Map<number, typeof rows>();
      for (const row of rows) {
        const px = 6 + 628 * ((row.x - left) / (right - left));
        const column = Math.min(633, Math.floor(px));
        if (!columns.has(column)) columns.set(column, []);
        columns.get(column)!.push(row);
      }
      const expected = new Set<string>();
      for (const points of columns.values()) {
        const low = Math.min(...points.map(p => p.y)), high = Math.max(...points.map(p => p.y));
        expected.add(points[0]!.id);
        expected.add(points.find(p => p.y === low)!.id);
        expected.add(points.find(p => p.y === high)!.id);
        expected.add(points.at(-1)!.id);
      }
      const plot = data.plot({ ...line, width: 640, xRange });
      expect(plot.summary.budget).toBe(2512);
      expect(ids(plot)).toEqual(rows.filter(row => expected.has(row.id)).map(row => row.id));
    }
  });

  it('uses the whole window for short runs, includes the right edge and preserves the budgeted mode', () => {
    const rows = ([[30, 2], [31, 3], [32, 1], [31, 3], [33, 1], [34, 2], [99, 4], [100, 0], [101, 500]] as const)
      .map(([x, y], i) => ({ id: String(i), x, y }));
    const data = prepareDenseData({ version: 2, rows });
    const options: DenseOptions = { ...line, xRange: [0, 100] };
    const plot = data.plot(options);
    expect(ids(plot)).toEqual(['0', '1', '2', '5', '6', '7']);
    expect(plot.detail('1').map(row => row.id)).toEqual(['0', '1', '3', '2', '4', '5']);
    expect(plot.detail('3')).toEqual([]);
    expect(plot.detail('7')).toEqual(rows.slice(6, 8));
    expect(plot.yDomain).toEqual([0, 4]);
    expect(data.plot({ ...options, budget: 16 })).toBe(plot);
    expect(data.plot({ ...options, budget: 15 })).toBe(plot);
    expect(data.plot({ ...options, budget: Number.MAX_SAFE_INTEGER })).toBe(plot);
    expect(() => data.plot({ ...options, budget: 0 })).toThrow(/budget/);
    expect(() => data.plot({ ...line, kind: 'scatter' })).toThrow(/scatter/);
    const old = data.plot({ ...options, sampling: 'm4' });
    expect(ids(old)).toEqual(['0', '1', '3', '2', '4', '5', '6', '7']);
    expect(old.summary.budget).toBe(16);
    expect(data.plot({ ...options, sampling: 'm4', budget: 16 })).toBe(old);
  });

  it('switches between a shared 800-point target and M4 at width 320 without truncating any column', () => {
    const rows = Array.from({ length: 308 }, (_, x) => group(x + '-', x + 0.5)).flat();
    const data = prepareDenseData({ rows, version: 1 });
    const common = { ...line, width: 320, xRange: [0, 308] as const, budget: 800 };
    const limited = data.plot({ ...common, sampling: 'bucket-envelope' });
    expect(limited.summary).toMatchObject({ sampling: 'bucket-envelope', budget: 800 });
    expect(limited.summary.drawn).toBeLessThanOrEqual(800);
    const legacy = data.plot({ ...common, sampling: 'm4' });
    expect(legacy.summary).toEqual({ ...limited.summary, sampling: 'm4' });
    expect(legacy.points).toEqual(limited.points);
    expect(legacy.detail('0-0')).toEqual(limited.detail('0-0'));
    const pixel = data.plot(common);
    expect(pixel.summary).toMatchObject({ sampling: 'm4-pixel', budget: 1232, drawn: 1232 });
    expect(ids(pixel)).toEqual(rows.map(row => row.id));
  });

  it('uses the displayed column even when projection rounds an observation onto a boundary', () => {
    const rows = [1 - Number.EPSILON / 2, 1, 1].map((x, i) => ({ id: String(i), x, y: 5 }));
    const plot = prepareDensePlot({ version: 1, rows }, { ...line, xRange: [0, 4] });
    expect(ids(plot)).toEqual(['0', '2']);
    expect(plot.detail('0')).toEqual(rows);
    expect(plot.nearest({ x: 7, y: 30 }, 0)).toEqual(['0', '2']);
  });

  it.each(['inline', 'sliced', 'worker'] as const)('preserves shared columns and full buckets through %s', async strategy => {
    // Four columns, five full buckets. A gap at x=1 splits that column in two.
    const rows = [...group('e', 3), ...group('a', 0), ...group('b', 1),
      { id: 'gap', x: 1, y: null }, ...group('c', 1), ...group('d', 2)];
    const source = { version: 3, rows };
    const executor = createExecution({ strategy, adapters: { worker: transfer } });
    try {
      for (const xRange of [[0, 4], [1, 1], [-2, -1], [-Number.MAX_VALUE, Number.MAX_VALUE]] as const) {
        const options = { ...line, xRange };
        const sync = prepareDensePlot(source, options);
        const plot = await prepareDensePlotAsync(source, { ...options, budget: 1 }, { executor });
        expect(plot.points).toEqual(sync.points);
        expect(plot.summary).toEqual(sync.summary);
        expect(plot.starts).toEqual(sync.starts);
        expect(plot.xDomain).toEqual(xRange);
        for (const { id } of rows) expect(plot.detail(id)).toEqual(sync.detail(id));
        if (xRange[0] === 0) {
          expect(plot.summary).toMatchObject({ input: 21, gaps: 1, budget: 16, drawn: 20, runs: 2 });
          expect(plot.starts).toEqual([0, 8]);
          expect(plot.mark('e3')).toBe(plot.points[19]);
          expect(plot.detail('b1')).toEqual(group('b', 1));
          expect(plot.detail('c1')).toEqual(group('c', 1));
          expect(plot.nearest(plot.mark('b1')!, 0)).toEqual(['b1', 'c1']);
        }
      }
      await expect(prepareDensePlotAsync(source, { ...line, budget: 0 }, { executor })).rejects.toThrow(/budget/);
    } finally {
      executor.close();
    }
  });
});
