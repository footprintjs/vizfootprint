import type { Point } from './search/index.js';

export function isCoordinate(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value) <= 1e9;
}

export function coordinate(value: number): number {
  if (!isCoordinate(value)) throw new RangeError('Expected a finite plot coordinate within ±1 billion');
  return value;
}

export function copy(p: Point): Point {
  return { x: coordinate(p.x), y: coordinate(p.y) };
}
