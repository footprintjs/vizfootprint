/**
 * THE EDGE TICKS of a bucket axis (`edgeTicks.ts`), shared by the histogram and the heatmap, and the room
 * check's question of them (`edgeLabelsFit`). Stepping spaces stepped labels a label width apart only when
 * the buckets are equally wide on the axis; before, buckets of unequal width put stepped labels on each other.
 *
 * | case                                                             | before                                  | after                                             |
 * |------------------------------------------------------------------|-----------------------------------------|---------------------------------------------------|
 * | buckets of equal width with room for every label                 | every edge labelled                     | the same                                          |
 * | three narrow buckets then a wide one (edges at 0, 4, 8, 12, 400) | labels at 0, 4, 8 and 12 px, on each other | 0 and 400 px: a label crowding the one before goes |
 * | a date axis: its labels are given more room                      | 68 px a label                           | the same                                          |
 * | the room check: two labels or more on buckets with a width       | (no check)                              | readable                                          |
 * | the room check: one label on buckets with a width                | (no check)                              | not readable: one label gives no scale            |
 * | the room check: buckets with no width, or no buckets             | (no check)                              | readable: one label, or nothing, is all there is  |
 */
import { describe, expect, it } from 'vitest';
import { edgeLabelWidth, edgeLabelsFit, edgeTicks, type EdgeSpan } from './edgeTicks.js';

/** Buckets between these edges, placed where they are written. */
const spansOf = (edges: readonly number[]): EdgeSpan[] => edges.slice(1).map((x1, i) => ({ x0: edges[i]!, x1, p0: edges[i]!, p1: x1 }));
const identity = (at: number): number => at;

describe('edgeTicks', () => {
  it('labels every edge of equal buckets that have room for every label', () => {
    expect(edgeTicks(spansOf([0, 100, 200, 300]), identity, 300).map((t) => t.label)).toEqual(['0', '100', '200', '300']);
  });

  it('drops a stepped label that would crowd the one before it, so no two labels stand closer than a label width', () => {
    const ticks = edgeTicks(spansOf([0, 4, 8, 12, 400]), identity, 400);
    expect(ticks.map((t) => t.pos)).toEqual([0, 400]);
    ticks.forEach((t, i) => { if (i > 0) expect(t.pos - ticks[i - 1]!.pos).toBeGreaterThanOrEqual(edgeLabelWidth(spansOf([0, 1]))); });
  });

  it('gives a date label more room than a number', () => {
    expect(edgeLabelWidth([{ x0: '2026-01-01', x1: '2026-02-01', p0: 0, p1: 1 }])).toBe(68);
    expect(edgeLabelWidth(spansOf([0, 1]))).toBe(44);
  });
});

describe('edgeLabelsFit', () => {
  it('reads two labels or more on buckets with a width as readable', () => {
    const spans = spansOf([0, 100, 200]);
    expect(edgeLabelsFit(spans, edgeTicks(spans, identity, 200), identity)).toBe(true);
  });

  it('reads one label on buckets with a width as not readable', () => {
    const spans = spansOf([0, 10, 20]);
    expect(edgeTicks(spans, identity, 20)).toHaveLength(1);
    expect(edgeLabelsFit(spans, edgeTicks(spans, identity, 20), identity)).toBe(false);
  });

  it('reads buckets with no width, and no buckets, as readable', () => {
    const flat = spansOf([5, 5]);
    expect(edgeLabelsFit(flat, edgeTicks(flat, identity, 300), identity)).toBe(true);
    expect(edgeLabelsFit([], [], identity)).toBe(true);
  });
});
