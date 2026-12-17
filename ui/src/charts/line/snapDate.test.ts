import { expect, it } from 'vitest';
import { linearScale } from '../../primitives/scales.js';
import { lineBrush } from './brush.js';
import { runGeometry, type XPosition } from './geometry.js';
import { snapDate } from './snapDate.js';

it('agrees with a first-wins scan at either end, between dates and on equal epochs', () => {
  const positions = [-3, 0, 0, 4, 8, 8, 8].map((at, i) => ({ at, key: String(i) }));
  expect(snapDate([], 0)).toBeNull();
  for (const epoch of [-9, -3, -1.5, -0.1, 0, 1, 2, 2.1, 4, 6, 7, 8, 20, 1e25, Infinity, -Infinity, NaN]) {
    const first = positions.reduce((best, d) => Math.abs(d.at - epoch) < Math.abs(best.at - epoch) ? d : best);
    expect(snapDate(positions, epoch)).toBe(first);
  }
});

it('uses the same sorted observations for keyboard and pointer date gestures', () => {
  const dates = ['2025-01-05', '2025-01-01', '2025-01-03'];
  const { positions } = runGeometry(dates.map(date => ({ date, value: 1 })));
  const { options } = lineBrush({
    width: 100, height: 100, pad: { l: 0, r: 0, b: 0 }, top: 0, xLabel: 'Day', dateField: 'day',
    titleOf: String, formatDate: String, set: { values: [], exclude: false }, onEmit: () => {},
    kind: 'dates', x: linearScale(positions[0]!.at, positions[2]!.at, 0, 100), positions, slotRows: [], slot: 0,
  });
  expect(options.snap(25, 76)).toEqual([dates[1], dates[0]]);
  expect(options.keys!.valueAt(25).bound).toBe(dates[1]);
  expect(options.keys!.valueAt(76).bound).toBe(dates[0]);
});

it('takes logarithmic reads even with a million tied positions', () => {
  let reads = 0;
  const point = { key: 'first', at: 8 };
  const positions = new Proxy({ length: 1_000_000 }, {
    get: (target, name) => {
      if (name === 'length') return target.length;
      reads++;
      return name === '0' ? point : { key: String(name), at: 8 };
    },
  }) as unknown as readonly XPosition[];
  expect(snapDate(positions, 10)).toBe(point);
  expect(reads).toBeLessThan(50);
});
