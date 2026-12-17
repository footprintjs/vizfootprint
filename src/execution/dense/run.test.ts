import { describe, expect, it } from 'vitest';
import { denseSteps, runDense, type DenseGeometry } from './index.js';

const options: DenseGeometry = { kind: 'line', width: 100, height: 60, sampling: 'm4', budget: 4 };

describe('numeric dense kernel', () => {
  it('retains stable source positions and stores each shared bucket once', () => {
    const xy = new Float64Array([3, 9, 1, 7, 1, 0, 4, 5, 2, 3, 5, NaN, 6, -9]);
    const result = runDense({ xy, options });
    expect(result.input).toBe(7);
    expect(result.gaps).toBe(1);
    expect(result.xDomain).toEqual([1, 6]);
    expect(result.yDomain).toEqual([-9, 9]);
    expect([...result.starts]).toEqual([0, 4]);
    expect([...result.ordinals]).toEqual([1, 2, 0, 3, 6]);
    expect([...result.members]).toEqual([1, 2, 4, 0, 3]);
    expect([...result.buckets]).toEqual([0, 0, 5, 1, 0, 5, 2, 0, 5, 3, 0, 5]);
    expect(result.xy.length).toBe(10);
    const buffers = [result.starts, result.ordinals, result.xy, result.members, result.buckets].map(a => a.buffer);
    const copy = structuredClone(result, { transfer: buffers });
    expect(result.xy.byteLength).toBe(0);
    expect([...copy.ordinals]).toEqual([1, 2, 0, 3, 6]);
    expect(xy.length).toBe(14);
  });

  it('refuses incomplete coordinates and invalid geometry at the worker boundary', () => {
    for (const xy of [new Float64Array(1), new Float64Array([Infinity, 1]), new Float32Array(2)]) {
      expect(() => runDense({ xy: xy as Float64Array, options })).toThrow(/coordinates/);
    }
    for (const bounds of [{ right: 5 }, { left: 2 }, { left: 5, right: 4 }]) {
      expect(() => runDense({ xy: new Float64Array(), options: { ...options, ...bounds } })).toThrow(/bounds/);
    }
  });
});

describe('sliced preparation', () => {
  it('preserves tie order and all source ranges through full and partial merge passes', () => {
    for (const n of [0, 16, 16_384, 32_768, 51_001]) {
      const xy = new Float64Array(2 * n);
      for (let i = 0; i < n; i++) {
        xy[2 * i] = i * 811 % 1031;
        xy[2 * i + 1] = i % 389 === 0 ? NaN : Math.sin(i / 12);
      }
      const input = { xy, options: { ...options, left: 10, right: 1010, budget: 640 } };
      const iterator = denseSteps(input);
      let count = 0;
      let result = iterator.next();
      while (!result.done) {
        count++;
        result = iterator.next();
      }
      expect(count).toBeGreaterThanOrEqual(n > 50_000 ? 10 : 3);
      expect(result.value).toEqual(runDense(input));
    }
  });

  it('can stop during numeric validation before reaching an invalid tail', () => {
    const xy = new Float64Array(2 * 20_000);
    xy[xy.length - 2] = NaN;
    const iterator = denseSteps({ xy, options });
    expect(iterator.next().done).toBe(false);
    expect(() => iterator.next()).toThrow(/coordinates/);
  });
});
