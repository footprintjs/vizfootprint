import { expect, it } from 'vitest';
import { createTimeIndex } from 'vizfootprint/interaction';

it('returns every nearest timestamp, including equidistant groups and duplicate dates', () => {
  const start = Date.parse('2026-11-01T01:30:00-05:00');
  const later = Date.parse('2026-11-01T01:30:00-06:00');
  const hour = later - start;
  const times = [start, start, later, later, later];
  const index = createTimeIndex(times);
  times.pop();
  expect(index.size).toBe(5);
  expect(index.nearest(start, 0)).toEqual([0, 1]);
  expect(index.nearest(start + hour / 2)).toEqual([0, 1, 2, 3, 4]);
  expect(index.nearest(start + hour / 2, hour / 2 - 1)).toEqual([]);
  expect(index.nearest(later - 1, 1)).toEqual([2, 3, 4]);
  expect(index.range(later, start + 1)).toEqual([2, 3, 4]);
  expect(index.range(start + 1, later - 1)).toEqual([]);
  expect(index.nearest(start - 1000)).toEqual([0, 1]);
  expect(index.nearest(later + 1000)).toEqual([2, 3, 4]);
  expect(createTimeIndex([]).nearest(3)).toEqual([]);
  const far = createTimeIndex([-8640000000000000]);
  expect(far.nearest(8639999999999997, 17279999999999996)).toEqual([]);
});

it('matches direct nearest and inclusive range scans across irregularly spaced dates', () => {
  const times = Array.from({ length: 9000 }, (_, i) => Math.floor(i * 0.8) ** 2);
  const index = createTimeIndex(times);
  for (let t = -1; t <= 6e7; t += 632357) {
    const distances = times.map(time => Math.abs(time - t));
    const nearest = Math.min(...distances);
    expect(index.nearest(t)).toEqual(distances.flatMap((d, i) => d === nearest ? [i] : []));
    expect(index.range(t, t + 12000)).toEqual(times.flatMap((v, i) => t <= v && v <= t + 12000 ? [i] : []));
  }
});

it('refuses out-of-order inputs and invalid timestamps or distances', () => {
  expect(() => createTimeIndex([1, 0])).toThrow(RangeError);
  expect(() => createTimeIndex([8.64e15 + 1])).toThrow(RangeError);
  expect(() => createTimeIndex([]).nearest(NaN)).toThrow(RangeError);
  expect(() => createTimeIndex([]).range(1, 0.5)).toThrow(RangeError);
  for (const d of [-1, NaN, '1' as never]) expect(() => createTimeIndex([]).nearest(0, d)).toThrow(RangeError);
});
