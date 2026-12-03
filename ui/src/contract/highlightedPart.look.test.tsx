// @vitest-environment jsdom
/**
 * THE LOOK AT EVERY SIZE (`../charts/share` · `hatch.ts`, `ShareMark.tsx`):
 * two marks in the same state look the same, and "none" is never drawn as
 * "all". Beside `highlightedPart.test.tsx` (every state through every door).
 *
 * | case                                                                    | before                                                                              | after                                                                                        |
 * |-------------------------------------------------------------------------|-------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------|
 * | the hatches of one chart (8 bins `40,31,22,37,26,34,29,38`, 7 not known) | at b5512da each mark's lines were placed from its own middle                        | ONE LATTICE: every line of the chart on x + y / √3 = 5k in the svg's coordinates             |
 * | the angle of a line                                                      | at 8528557 45°: one way of meeting the pixel grid along a whole line, so a chart   | 60°: a line meets the grid a different way in every row (pixels: `README.md`, not this file) |
 * |                                                                         | half a pixel down was faint, and one at 0.998 of its size had two strengths         |                                                                                              |
 * | the same over widths, mark counts, both charts, all three doors          | the same                                                                            | the same lattice; a mark shows every multiple of five its box holds                          |
 * | a mark too small for the lattice (width plus height / √3 under 10,       | one line through its middle                                                         | one line of its own through its middle                                                       |
 * |   counted inside the 1 the lines keep from an edge with room)            |                                                                                     |                                                                                              |
 * | rounded bars (`rx` 3) and square bins                                    | —                                                                                   | the same lattice for both                                                                    |
 * | a horizontal layout                                                      | —                                                                                   | neither chart has one                                                                        |
 * | 270, 135, 90 bins of 100 in 300 px, every bin sent 0                     | at b5512da a 1 px edge in the full colour: the whole mark, a solid block            | THIN MARKS (under 3 px wide or tall) have no edge: the muted fill alone                      |
 * | the same, every bin sent 100                                             | a solid block, the same picture as zero                                             | the solid part and its level line: differs from zero in the markup of every mark             |
 * | the same, every bin sent a string                                        | the edge, and a hatch                                                               | the muted fill and the lattice's lines: differs from zero by the hatch alone                 |
 * | a mark 3 px or more each way                                             | the edge                                                                            | unchanged: the edge                                                                          |
 */
import { describe, expect, it } from 'vitest';
import { CHARTS, DOORS, draw, num, read, expectHatchOver, reset, resetAfterEach, type Mark } from './highlightedPart.coverage.helpers.js';

resetAfterEach();

/** How far a line's x + y / √3 is from a multiple of five: the path is written to two decimals, so up to 0.008. */
const offLattice = (s: number): number => Math.abs(s - 5 * Math.round(s / 5));

describe('ONE LATTICE PER CHART — every hatch line lies on x + y / √3 = 5k in the chart’s own coordinates, at 60°, so two marks in one state carry the same hatch', () => {
  it.each(CHARTS)('%s: the reader’s eight marks, seven not known, at 240, 420 and 760 px through every door', (chart) => {
    const totals = [40, 31, 22, 37, 26, 34, 29, 38];
    for (const door of DOORS) for (const width of [240, 420, 760]) {
      const { svg } = draw(chart, door, totals.map((total, i) => ({ name: `c${i}`, total, sent: i === 0 ? 0 : 'n/a' })), { width });
      expect(read(chart, svg, 0).hatch).toBeNull();
      const marks = totals.slice(1).map((_, i) => read(chart, svg, i + 1));
      const hatches = marks.map((mark) => expectHatchOver(mark.hatch, mark.own));
      // every mark is on the lattice (none is small here), and the chart's lines share one offset: 0
      expect(hatches.map((h) => h.small)).toEqual(totals.slice(1).map(() => false));
      for (const s of hatches.flatMap((h) => h.sums)) expect(offLattice(s), `${chart} ${door} ${width}`).toBeLessThanOrEqual(0.008);
      expect(hatches.every((h) => h.sums.length >= 2)).toBe(true);
      reset();
    }
  });

  it.each(CHARTS)('%s: generated over widths and mark counts, through every door — a mark with room shows the lattice, a small one its own line through its middle', (chart) => {
    const seen = { lattice: 0, small: 0, lines: 0 };
    for (const door of DOORS) for (const width of [130, 300, 420, 760]) for (const n of [1, 3, 8, 30, 60]) {
      // totals from 1 to 40: tall marks, short ones, and (in narrow bands) marks small both ways
      const marks: Mark[] = Array.from({ length: n }, (_, i) => ({ name: `c${i}`, total: i % 5 === 4 ? 1 : 22 + ((i * 37) % 19), sent: 'x' }));
      const { svg } = draw(chart, door, marks, { width });
      for (let i = 0; i < n; i++) {
        const mark = read(chart, svg, i);
        const { sums, small } = expectHatchOver(mark.hatch, mark.own);
        if (!small) for (const s of sums) expect(offLattice(s), `${chart} ${door} ${width} ${n} mark ${i}`).toBeLessThanOrEqual(0.008);
        seen[small ? 'small' : 'lattice']++;
        seen.lines += sums.length;
      }
      reset();
    }
    expect(seen.lattice).toBeGreaterThan(600);
    expect(seen.small).toBeGreaterThan(20);
    expect(seen.lines).toBeGreaterThan(5000);
  });
});

describe('THIN MARKS — under 3 px wide or tall the muted total has no edge, so a known zero is never drawn as a full part', () => {
  it.each(CHARTS)('%s: 270, 135 and 90 marks of 100 in 300 px — all sent 0, all sent 100, all not known', (chart) => {
    for (const door of DOORS) for (const n of [270, 135, 90]) {
      const all = (sent: unknown): Mark[] => Array.from({ length: n }, (_, i) => ({ name: `c${i}`, total: 100, sent }));
      const shot = (sent: unknown) => {
        const { svg } = draw(chart, door, all(sent), { width: 300 });
        const marks = [0, Math.floor(n / 2), n - 1].map((i) => read(chart, svg, i));
        const read3 = marks.map((mark) => ({ width: num(mark.own, 'width'), edge: mark.context!.getAttribute('stroke'), fill: [mark.context!.getAttribute('fill'), mark.context!.getAttribute('fill-opacity')], part: mark.part === null ? null : num(mark.part, 'height') / num(mark.own, 'height'), level: mark.level !== null, hatch: mark.hatch, own: mark.own, share: mark.share!.innerHTML.replace(/ (x|x1|x2)="[^"]*"/g, '') }));
        return { read3, edges: [...new Set([...svg.querySelectorAll('.vzf-share-context')].map((c) => c.getAttribute('stroke')))], contexts: svg.querySelectorAll('.vzf-share-context').length };
      };
      const zero = shot(0);
      // every mark is thin, and none has an edge: the muted fill is all a known zero draws
      expect(zero.contexts).toBe(n);
      expect(zero.edges).toEqual(['none']);
      for (const mark of zero.read3) {
        expect(mark.width).toBeLessThan(3);
        expect([mark.fill[1], mark.part, mark.level, mark.hatch]).toEqual(['0.2', null, false, null]);
        expect(mark.share).toMatch(/^<rect class="vzf-share-context"[^>]* fill-opacity="0.2" stroke="none"[^>]*><\/rect>$/);
      }
      reset();
      const full = shot(100);
      expect(full.edges).toEqual(['none']);
      for (const [i, mark] of full.read3.entries()) {
        expect([mark.part, mark.level, mark.hatch]).toEqual([1, true, null]);
        expect(mark.share).not.toBe(zero.read3[i]!.share); // a full part is not the picture of none
      }
      reset();
      const unknown = shot('x');
      expect(unknown.edges).toEqual(['none']);
      for (const [i, mark] of unknown.read3.entries()) {
        expect([mark.part, mark.level]).toEqual([null, false]);
        expectHatchOver(mark.hatch, mark.own);
        expect(mark.share.replace(mark.hatch!.outerHTML, '')).toBe(zero.read3[i]!.share); // …and differs from zero by its hatch alone
      }
      reset();
    }
  });

  it.each(CHARTS)('%s: a mark with room keeps its edge, in its own colour', (chart) => {
    for (const door of DOORS) {
      const { svg } = draw(chart, door, [{ name: 'A', total: 4, sent: 0 }, { name: 'B', total: 4, sent: 'x' }]);
      for (const i of [0, 1]) {
        const mark = read(chart, svg, i);
        expect(Math.min(num(mark.own, 'width'), num(mark.own, 'height'))).toBeGreaterThanOrEqual(3);
        expect([mark.context!.getAttribute('stroke'), mark.context!.getAttribute('stroke-width')]).toEqual([mark.own.getAttribute('fill'), '1']);
      }
      reset();
    }
  });
});
