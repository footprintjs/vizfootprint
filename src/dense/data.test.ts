import { describe, expect, it } from 'vitest';
import { prepareDenseData, prepareDensePlot, type DenseOptions, type DenseRow } from './index.js';

const line: DenseOptions = { kind: 'line', width: 100, height: 60 };
const rows = () => [
  { id: 'c', x: 3, y: 15, private: 'hidden' }, { id: 'a', x: 1, y: 7 }, { id: 'b', x: 2, y: null },
];

describe('prepared data and geometry identity', () => {
  it('detaches values once and keeps the last plot only, even when the caller mutates options and rows', () => {
    const values = rows();
    let reads = 0;
    const watched = values.map(row => ({ ...row, get x() { reads++; return row.x; } }));
    const snapshot = { rows: watched, version: 2 };
    const data = prepareDenseData(snapshot);
    const options = { ...line, xRange: [0, 4] as [number, number] };
    const first = data.plot(options);
    values[0]!.x = 8;
    watched[0]!.id = 'changed';
    snapshot.version++;
    expect(data.version).toBe(2);
    expect(data.row('c')).toEqual({ id: 'c', x: 3, y: 15 });
    expect(data.row('b')).toEqual({ id: 'b', x: 2, y: null });
    expect(data.row('changed')).toBeUndefined();
    expect(Object.isFrozen(data)).toBe(true);
    expect(Object.isFrozen(data.row('c'))).toBe(true);
    expect(data.plot({ ...line, budget: 100, sampling: 'none', xRange: [0, 4] })).toBe(first);
    expect(first.nearest(first.mark('c')!, 0)).toEqual(['c']);
    options.xRange[1] = 2;
    const zoom = data.plot(options);
    expect(zoom).not.toBe(first);
    expect(zoom.xDomain).toEqual([0, 2]);
    expect(zoom.summary).toMatchObject({ input: 2, drawn: 1, gaps: 1, version: 2 });
    expect(zoom.detail('c')).toEqual([]);
    expect(zoom.mark('c')).toBeUndefined();
    expect(zoom.nearest(first.mark('c')!, 0)).toEqual([]);
    expect(first.xDomain).toEqual([0, 4]);
    expect(first.box({ left: 0, top: 0, right: 100, bottom: 60 })).toEqual(['a', 'c']);
    options.xRange[1] = 4;
    const restored = data.plot(options);
    expect(restored).not.toBe(first);
    expect(restored.points).toEqual(first.points);
    expect(reads).toBe(values.length);
    expect(prepareDenseData(snapshot).row('changed')).toEqual({ id: 'changed', x: 8, y: 15 });
  });

  it('never carries a pick or source row across snapshots, even for identical versions and IDs', () => {
    const values = rows();
    const snapshot = { rows: values, version: 2 };
    const data = prepareDenseData(snapshot), old = data.plot(line);
    values[0]!.y = 0;
    const fresh = prepareDenseData(snapshot).plot(line);
    expect(old.mark('c')!.y).toBe(6);
    expect(fresh.mark('c')!.y).toBe(54);
    expect(old.nearest(old.mark('c')!, 0)).toEqual(['c']);
    expect(fresh.nearest(old.mark('c')!, 0)).toEqual([]);
    expect(fresh.nearest(fresh.mark('c')!, 0)).toEqual(['c']);
    expect(old.detail('c')[0]!.y).toBe(15);
    expect(fresh.detail('c')[0]!.y).toBe(0);
    expect(data.plot(line)).toBe(old);
  });

  it('distinguishes projection settings and retains original scatter order after sorting the line', () => {
    const snapshot = { rows: rows(), version: 1 };
    const data = prepareDenseData(snapshot);
    let prior = data.plot(line);
    for (const settings of [
      { ...line, budget: 1 }, { ...line, budget: 1, sampling: 'm4' },
      { ...line, budget: 1, sampling: 'm4', width: 200 }, { ...line, budget: 1, sampling: 'm4', width: 200, height: 100 },
      { ...line, kind: 'scatter' }, line, { ...line, xRange: [4, 10] }, { ...line, xRange: [3, 10] },
    ] as const) {
      const plot = data.plot(settings);
      expect(plot).not.toBe(prior);
      expect(plot).toBe(data.plot(settings));
      expect(plot.points).toEqual(prepareDensePlot(snapshot, settings).points);
      prior = plot;
    }
    expect(data.plot({ ...line, kind: 'scatter' }).points.map(p => p.id)).toEqual(['c', 'a']);
    const outside = data.plot({ ...line, xRange: [-1, 0] });
    expect(outside.xDomain).toEqual([-1, 0]);
    expect(outside.yDomain).toBeUndefined();
    expect(outside.summary).toMatchObject({ input: 0, gaps: 0, runs: 0, drawn: 0, maxBucket: 0 });
    expect(outside.nearest({ x: 2, y: 3 })).toEqual([]);
  });

  it('checks the complete source, including duplicates outside a requested window and invalid cache inputs', () => {
    const options: DenseOptions = { ...line, xRange: [0, 1] };
    const values: DenseRow[] = [...rows(), { id: 'c', x: 5, y: 5 }];
    expect(() => prepareDensePlot({ rows: values, version: 0 }, options)).toThrow(/unique/);
    const data = prepareDenseData({ rows: rows(), version: 0 });
    const plot = data.plot(options);
    for (const bad of [
      { kind: 'scatter' }, { xRange: null }, { xRange: [1] }, { xRange: [1, 3, 4] },
      { xRange: [NaN, 5] }, { xRange: [1, Infinity] }, { xRange: [4, 2] }, { budget: Number.MAX_VALUE },
      { xRange: undefined, kind: 'scatter', sampling: 'm4' },
    ]) expect(() => data.plot({ ...options, ...bad } as DenseOptions)).toThrow();
    expect(data.plot(options)).toBe(plot);
  });
});
