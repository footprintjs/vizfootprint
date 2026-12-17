import { expect, it } from 'vitest';
import { createPointIndex } from '../pointIndex.js';

it('agrees with a scan when a sparse start is followed by taps and regions inside a cluster', () => {
  let seed = 11;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const points = Array.from({ length: 200_000 }, (_, i) => i % 4
    ? { x: 0.2 + random() * 0.02, y: 0.2 + random() * 0.02 }
    : { x: random(), y: random() });
  const auto = createPointIndex(points);
  const scan = createPointIndex(points, { strategy: 'scan' });
  for (const xy of [0.5, 0.6, 0.21, 0.2111, 0.2001]) {
    const at = { x: xy, y: xy };
    const box = { left: xy, top: xy, right: xy + 0.001, bottom: xy + 0.001 };
    const triangle = [at, { x: xy, y: box.bottom }, { x: box.right, y: xy }];
    expect(auto.nearest(at)).toEqual(scan.nearest(at));
    expect(auto.lastStrategy).toBe('kd-tree');
    if (xy >= 0.5) continue;
    expect(auto.nearest(at, { k: 20 })).toEqual(scan.nearest(at, { k: 20 }));
    expect(auto.box(box)).toEqual(scan.box(box));
    expect(auto.radius(at, 0.0005)).toEqual(scan.radius(at, 0.0005));
    expect(auto.lasso(triangle)).toEqual(scan.lasso(triangle));
    expect(auto.lastStrategy).toBe('kd-tree');
  }
});
