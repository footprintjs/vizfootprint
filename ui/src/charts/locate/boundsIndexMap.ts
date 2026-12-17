import { drawnBox, type MarkAnswer, type SvgBox } from './answer.js';
import { boundsOf, ringsHold } from './press.js';
import { boundsIndex, categoryIndex } from './boundsIndex.js';

type Rings = Parameters<typeof ringsHold>[0];

interface Region {
  readonly name: string;
  readonly rings: Rings;
}

function* vertices(rings: Rings) {
  for (const ring of rings) yield* ring;
}

/** A clipped region retains its name. Only the visible paths can receive a press.
 * Scan vertices once per region, without flattening a large polygon into a copy. */
export function regionIndex(mapped: readonly Region[], visible: readonly Region[]) {
  let cache: Map<Region, SvgBox | undefined> | undefined;
  const bounds = (region: Region) => {
    cache ??= new Map();
    if (!cache.has(region)) cache.set(region, boundsOf(vertices(region.rings)));
    return cache.get(region);
  };
  const named = categoryIndex(mapped, region => region.name);
  const boxOf = (name: string): MarkAnswer => {
    const region = mapped[named(name)];
    if (!region) return { missing: 'no-mark' };
    const box = bounds(region);
    return box === undefined ? { missing: 'not-drawn' } : drawnBox(box);
  };
  const at = boundsIndex(() => visible, bounds, (region, point) => ringsHold(region.rings, point));
  return { at, boxOf };
}
