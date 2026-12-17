import { expect, it, vi } from 'vitest';
import { rectBox, type SvgBox } from './answer.js';
import { boundsIndex, categoryIndex } from './boundsIndex.js';
import { gridFor } from './boundsIndexGrid.js';
import { regionIndex } from './boundsIndexMap.js';
import { rectHolds, topmostAt, type SvgPoint } from './press.js';

const boxes = Array.from({ length: 256 }, (_, i) => rectBox(i % 16 * 10, Math.floor(i / 16) * 10, 5, 5));
const origin = { x: 2, y: 2 };
const asBox = (box: SvgBox | undefined) => box;

it('does no work on mount and preserves the direct path for a handful of marks or questions', () => {
  const read = vi.fn(() => boxes);
  const measure = vi.fn(asBox);
  const at = boundsIndex(read, measure);
  expect(read).not.toHaveBeenCalled();
  for (let i = 0; i < 2; i++) expect(at({ x: 152, y: 152 })).toBe(boxes.at(-1));
  expect(measure).toHaveBeenCalledTimes(2);
  for (let i = 0; i < 50; i++) expect(at(origin)).toBe(boxes[0]);
  expect(read).toHaveBeenCalledTimes(1);
  expect(measure).toHaveBeenCalledTimes(2 + boxes.length);

  const few = boundsIndex(() => [boxes[0], undefined], measure);
  measure.mockClear();
  for (let i = 0; i < 8; i++) expect(few(origin)).toBe(boxes[0]);
  expect(measure).toHaveBeenCalledTimes(16);
});

it('keeps SVG edges inclusive and last drawn first, including a shared corner and empty cells', () => {
  const marks = [...boxes.slice(1), rectBox(-5, -5, 15, 15), rectBox(10, 10, 1, 1), undefined];
  const at = boundsIndex(() => marks, asBox);
  const points = [-6, -5, 0, 4.75, 5, 8, 10, 10.1, 11, 11.5, 14.5, 15, 30, 100, 132, 155, 156];
  for (const x of points) for (const y of points) {
    const hit = topmostAt(marks, { x, y }, (m, p) => !!m && rectHolds(m, p));
    expect(at({ x, y })).toBe(marks[hit]);
  }
  expect(at({ x: 10, y: 10 })).toBe(marks.at(-2));
  const sparse = boundsIndex(() => [...boxes.slice(0, 128), boxes.at(-1)!], asBox);
  for (let i = 0; i < 4; i++) expect(sparse({ x: 10, y: 150 })).toBeUndefined();
});

it('narrows the exact shape checks after warmup, preserving the shape test and all paint order ties', () => {
  const marks = [...boxes, rectBox(0, 0, 5, 5)];
  const exact = vi.fn((b: SvgBox, p: SvgPoint) => b !== marks.at(-1) && rectHolds(b, p));
  const at = boundsIndex(() => marks, asBox, exact);
  expect(at(origin)).toBe(marks[0]);
  expect(exact).toHaveBeenCalledTimes(marks.length);
  expect(at(origin)).toBe(marks[0]);
  exact.mockClear();
  expect(at(origin)).toBe(marks[0]);
  expect(exact).toHaveBeenCalledTimes(2);
  expect(at({ x: 8, y: 8 })).toBeUndefined();
  expect(exact).toHaveBeenCalledTimes(2);
});

it('stops allocating cells on a broad or crowded drawing and scans once per question', () => {
  const broad = Array.from({ length: 10 }, () => rectBox(0, 0, 160, 160));
  const crowded = Array.from({ length: 256 }, () => rectBox(0, 0, 1, 1));
  for (const marks of [crowded, [...broad, ...boxes.slice(10)], [rectBox(0, 0, 0, 1)], [rectBox(0, NaN, 1, 1)]]) {
    expect(gridFor(marks.map(bounds => ({ mark: bounds, bounds })))).toBeUndefined();
    const at = boundsIndex(() => marks, asBox);
    for (let i = 0; i < 5; i++) expect(at(origin)).toBe(marks[topmostAt(marks, origin, rectHolds)]);
  }
});

it('keeps the first occurrence of a name and misses unknown names even after indexing', () => {
  const marks = Array.from({ length: 202 }, (_, i) => 'c' + (i % 200));
  const byName = categoryIndex(marks, name => name);
  for (const value of ['c0', 'c1', 'c0', 'c1', 'c199', 'absent']) expect(byName(value)).toBe(marks.indexOf(value));
});

it('keeps holes, islands and clipped or empty regions distinct from a hit at the same bounds', () => {
  const ring = (x: number, y: number, w: number) => [[x, y], [x + w, y], [x + w, y + w], [x, y + w]] as const;
  const backdrop = boxes.map((b, i) => ({ name: String(i), rings: [ring(b.left, b.top, 5)] }));
  const lake = { name: 'lake', rings: [ring(0, 0, 5), ring(1, 1, 3)] };
  const islands = { name: 'islands', rings: [ring(10, 0, 1), ring(14, 0, 1)] };
  const shown = [...backdrop, lake, islands, { name: 'empty', rings: [] }];
  const index = regionIndex([...shown, { name: 'clipped', rings: [] }], shown);
  for (let i = 0; i < 4; i++) {
    expect(index.at(origin)).toBe(backdrop[0]);
    expect(index.at({ x: 0.5, y: 0.5 })).toBe(lake);
    expect(index.at({ x: 12, y: 0.5 })).toBe(backdrop[1]);
    expect(index.at({ x: 14.5, y: 0.5 })).toBe(islands);
    expect(index.boxOf('islands')).toEqual(rectBox(10, 0, 5, 1));
  }
  expect(index.boxOf('clipped')).toEqual({ missing: 'not-drawn' });
  expect(index.boxOf('absent')).toEqual({ missing: 'no-mark' });
});
