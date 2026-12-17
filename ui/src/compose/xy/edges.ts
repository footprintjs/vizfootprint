import type { MarkGeometry, Point } from 'vizfootprint/interaction';
import { withUnit } from '../../primitives/amount.js';
import type { LinearScale } from '../../primitives/scales.js';
import type { Sample } from './model.js';
import type { XYHit } from './types.js';

interface Edge {
  hit: XYHit;
  geometry: MarkGeometry;
  d: string;
  label: string;
}

const to = (p: Point) => p.x + ',' + p.y;

/** Derive the SVG path and the optional search shape from identical vertices.
 * A singleton has an interval whisker. A flat ribbon has no interior. */
export function edges(points: readonly Sample[], x: LinearScale, y: LinearScale, name: string, unit: string) {
  const bands: Edge[] = [], lines: Edge[] = [];
  const at = (p: Sample, value: number) => ({ x: x(p.x), y: y(value) });
  for (const [i, b] of points.entries()) {
    if (!b.join && points[i + 1]?.join) continue;
    const a = b.join ? points[i - 1]! : b;
    const keys = Object.freeze(b.join ? [a.key, b.key] : [b.key]);
    const range = b.join ? a.x + ' to ' + b.x : String(b.x);
    if (b.join) {
      const from = at(a, a.y), end = at(b, b.y);
      lines.push({ hit: Object.freeze({ kind: 'line', keys }),
        label: 'Line from ' + range + ' · ' + withUnit(a.y + ' to ' + b.y, unit),
        geometry: { kind: 'segment', from, to: end, radius: 1 }, d: 'M' + to(from) + 'L' + to(end) });
    }
    if (a.high === a.low && b.high === b.low) continue;
    const left = at(a, a.high), right = at(b, b.low);
    const ring = [left, at(b, b.high), right, at(a, a.low)];
    const interval = (p: Sample) => withUnit(p.low + ' to ' + p.high, unit);
    bands.push({ hit: Object.freeze({ kind: 'ribbon', keys }),
      label: name + ' at ' + range + ' · ' + (b.join ? interval(a) + ', then ' : '') + interval(b),
      geometry: b.join ? { kind: 'area', rings: [ring] } : { kind: 'segment', from: left, to: right, radius: 1 },
      d: b.join ? 'M' + ring.map(to).join('L') + 'Z' : 'M' + to(left) + 'L' + to(right) });
  }
  return [...bands, ...lines];
}
