import { packTree } from '../../interaction/search/pack.js';
import { automaticStrategy } from '../../interaction/search/choose.js';

/** No row IDs, callbacks, data source or session cross the worker boundary. */
export function buildPoints(xy: Float64Array) {
  return packTree(
    Array.from({ length: xy.length / 2 }, (_, i) => ({
      x: xy[i * 2]!,
      y: xy[i * 2 + 1]!,
    })),
    automaticStrategy(xy.length / 2),
  );
}
