import type { Bounds, Point } from '../search/bounds.js';

export function contains(b: Bounds, p: Point): boolean {
  return b.x0 <= p.x && p.x <= b.x1 && b.y0 <= p.y && p.y <= b.y1;
}

export function union(a: Bounds, b: Bounds): Bounds {
  return {
    x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1),
  };
}

interface Entry { readonly bounds: Bounds }
interface Branch extends Entry { readonly children: readonly (Branch | number)[] }
const FANOUT = 8;

/** Bulk-load an immutable R-tree by sorting one axis into tiles, then the other
 * into leaf pages (STR). Repeat on the pages' bounding boxes up to the root. */
function pack<T extends Branch | number>(items: T[], bounds: (item: T) => Bounds): Branch[] {
  const tile = FANOUT * Math.ceil(Math.sqrt(items.length / FANOUT));
  const pages: Branch[] = [];
  items.sort((a, b) => (bounds(a).x0 + bounds(a).x1) - (bounds(b).x0 + bounds(b).x1));
  for (let i = 0; i < items.length; i += tile) {
    const slice = items.slice(i, i + tile);
    slice.sort((a, b) => (bounds(a).y0 + bounds(a).y1) - (bounds(b).y0 + bounds(b).y1));
    for (let j = 0; j < slice.length; j += FANOUT) {
      const children = slice.slice(j, j + FANOUT);
      pages.push({ bounds: children.map(bounds).reduce(union), children });
    }
  }
  return pages;
}

export function tree(entries: readonly Entry[]) {
  let level = pack(entries.map((_, i) => i), i => entries[i]!.bounds);
  while (level.length > 1) level = pack(level, node => node.bounds);
  return function visit(at: Point, accept: (index: number) => void) {
    function walk(node: Branch) {
      if (!contains(node.bounds, at)) return;
      for (const child of node.children) {
        if (typeof child === 'number') accept(child);
        else walk(child);
      }
    }
    if (level.length) walk(level[0]!);
  };
}
