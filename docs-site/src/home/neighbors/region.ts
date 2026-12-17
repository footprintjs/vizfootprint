import type { Point, SearchBox } from 'vizfootprint/interaction';
import { distance } from './sample.ts';

export const tools = { box: 'Rectangle', radius: 'Radius', lasso: 'Lasso' };
export type Tool = keyof typeof tools;
export interface Region {
  tool: Tool;
  path: readonly Point[];
}

type Outline = { box: SearchBox } | { center: Point, radius: number } | { lasso: readonly Point[] };

// The preview, query and benchmark use exactly the same closed outline.
export function outline({ tool, path }: Region): Outline {
  const from = path[0]!, to = path.at(-1)!;
  if (tool === 'box') return { box: { left: from.x, top: from.y, right: to.x, bottom: to.y } };
  if (tool === 'radius') return { center: from, radius: distance(from, to) };
  // A straight drag has two endpoints. The library accepts a closed segment.
  return { lasso: path.length < 3 ? [from, to, from] : path };
}

export function stroke(tool: Tool, start: Point) {
  let fixed = [start];
  let last: Region | undefined;
  return (end: Point): Region => {
    const prior = last?.path.at(-1);
    if (last && prior?.x === end.x && prior.y === end.y) return last;
    const path = [...fixed, end];
    if (tool === 'lasso' && distance(fixed.at(-1)!, end) >= 2) {
      // Reserve space for the live endpoint. Thin long paths in place on screen
      // so the visible loop always matches the bounded query.
      fixed = path.length < 512 ? path : path.filter((_, i) => i % 2 === 0);
    }
    return last = { tool, path };
  };
}

export function scaled(region: Region, sx: number, sy: number): Region {
  return { tool: region.tool, path: region.path.map(p => ({ x: p.x * sx, y: p.y * sy })) };
}
