import type { SvgBox } from './answer.js';
import { gridFor, type Bounded } from './boundsIndexGrid.js';
import { rectHolds, topmostAt, type SvgPoint } from './press.js';

const MIN_MARKS = 128;
const BUILD_ON = 3;

/** Instantiate once per render, outside the per-question geometry reader.
 * A first lookup reads only the marks it needs. A busy, large chart gets
 * a candidate grid. The exact hit test and reverse paint order still decide. */
export function boundsIndex<T>(
  draw: () => readonly T[],
  bounds: (mark: T) => SvgBox | undefined,
  shape?: (mark: T, at: SvgPoint) => boolean,
): (at: SvgPoint) => T | undefined {
  let drawn: readonly T[] | undefined;
  let questions = 0;
  let lookup: ReturnType<typeof gridFor<T>>;
  const holds = shape ?? ((mark, at) => {
    const box = bounds(mark);
    return box !== undefined && rectHolds(box, at);
  });
  const hit = (entry: Bounded<T>, at: SvgPoint) =>
    rectHolds(entry.bounds, at) && (!shape || shape(entry.mark, at));
  return at => {
    const marks = drawn ??= draw();
    if (marks.length >= MIN_MARKS && ++questions === BUILD_ON) {
      const entries: Bounded<T>[] = [];
      for (const mark of marks) {
        const box = bounds(mark);
        if (box) entries.push({ mark, bounds: box });
      }
      lookup = gridFor(entries);
    }
    if (!lookup) return marks[topmostAt(marks, at, holds)];
    const candidates = lookup(at);
    return candidates[topmostAt(candidates, at, hit)]?.mark;
  };
}

/** Preserve findIndex's first match without rescanning every name on repeated lookups. */
export function categoryIndex<T>(marks: readonly T[], name: (mark: T) => string) {
  let questions = 0;
  let byName: Map<string, number> | undefined;
  return (value: string): number => {
    if (marks.length >= MIN_MARKS && ++questions === BUILD_ON) {
      byName = new Map();
      for (let i = marks.length - 1; i >= 0; i--) byName.set(name(marks[i]!), i);
    }
    return byName ? byName.get(value) ?? -1 : marks.findIndex(mark => name(mark) === value);
  };
}
