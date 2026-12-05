/** A caller supplies the child reader and the path it uses in refusals. */
export type Plain = Record<PropertyKey, unknown>;
export type Child<Path> = readonly [value: unknown, path: Path];

interface PlainWalk<Path> {
  readonly seal: boolean;
  /** With a visited set, inspect even a shallow-frozen container once. */
  readonly visited?: WeakSet<object>;
  readonly isContainer: (value: unknown, path: Path) => value is Plain;
  readonly children: (container: Plain, path: Path) => Iterable<Child<Path>>;
  readonly onPath?: (path: Path) => void;
}

/**
 * Traverse without the JavaScript call stack. An iterator can read siblings
 * one at a time, or return the values a caller has already checked in full.
 */
export function walkPlain<Path>(root: unknown, rootPath: Path, walk: PlainWalk<Path>): void {
  const pending: Iterator<Child<Path>>[] = [];
  function enter(value: unknown, path: Path): void {
    walk.onPath?.(path);
    if (!walk.isContainer(value, path)) return;
    if (walk.visited ? walk.visited.has(value) : Object.isFrozen(value)) return;
    walk.visited?.add(value);
    if (walk.seal) Object.freeze(value);
    pending.push(walk.children(value, path)[Symbol.iterator]());
  }

  enter(root, rootPath);
  while (pending.length) {
    const child = pending[pending.length - 1]!.next();
    if (child.done) pending.pop();
    else enter(child.value[0], child.value[1]);
  }
}
