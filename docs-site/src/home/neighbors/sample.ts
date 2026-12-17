import type { Point } from 'vizfootprint/interaction';

export type Distribution = 'uniform' | 'clusters' | 'line' | 'stacks';
export interface Scene {
  count: number;
  distribution: Distribution;
  width: number;
  height: number;
}

// Keep the first pin and the three coincident dots reproducible at every size.
const fixed = [[.47, .49], [.39, .49], [.49, .36], [.55, .55], [.405, .61], [.57, .41],
  [.754, .31], [.754, .31], [.754, .31]] as const;
const centers = [[.19, .34], [.28, .7], [.68, .68], [.77, .28], [.47, .49]] as const;

export function sample({ count, distribution, width, height }: Scene): Point[] {
  let seed = 932;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32);
  const points: Point[] = [];
  for (let i = 0; i < count; i++) {
    const anchor = fixed[i];
    if (!anchor && distribution === 'stacks' && (i - fixed.length) % 8 !== 0) {
      points.push(points[i - 1]!);
      continue;
    }
    let x = 0, y = 0;
    if (anchor) [x, y] = anchor;
    else {
      // Leave the initial pin and overlap target legible in the small example.
      do {
        if (distribution === 'clusters') {
          const center = centers[Math.floor(random() * centers.length)]!;
          x = center[0] + .12 * (random() + random() - 1);
          y = center[1] + .17 * (random() + random() - 1);
        } else {
          x = .04 + .92 * random();
          y = .06 + .88 * random();
        }
      } while (i < 100 && (Math.hypot((x - .47) * 1.6, y - .49) < .21 || Math.hypot(x - .754, y - .31) < .06));
    }
    if (distribution === 'line') y = .85 - .7 * x + (y - .5) * .012;
    points.push({ x: x * width, y: y * height });
  }
  return points;
}

export const id = (index: number) => '#' + String(index + 1).padStart(3, '0');
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const px = (n: number) => n > 0 && n < .05 ? '<0.1 px' : n.toFixed(1) + ' px';
export const fmt = (n: number) => n.toLocaleString('en-US');
