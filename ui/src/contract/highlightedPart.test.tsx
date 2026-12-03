// @vitest-environment jsdom
/**
 * THE HIGHLIGHTED PART OF A MARK — one rule, one wording, one look, on a bar
 * chart and a histogram, through every door (`../charts/share`, the one owner).
 *
 * "Sent" is what the host sent for one mark as its highlighted count. A chart is
 * LIVE when at least one of its marks carries one (present, not `null`).
 *
 * | case                                                              | today (main 58fd7c1)                                                  | after                                                                                                   |
 * |-------------------------------------------------------------------|-----------------------------------------------------------------------|---------------------------------------------------------------------------------------------------------|
 * | not live: no option; a named field no row carries; every cell `null`; `highlight` absent, `[]`, or naming no bar of the chart | totals | the markup of main without the input: no share element; labels, names and tooltips are the totals |
 * | the option is `''`                                                | bar: `canHighlight: true`, reads the row key `''`; histogram: ignored | both: `canHighlight: false`, the rows are not read                                                      |
 * | known part (1 of 4), bar                                          | the part is drawn BEHIND the opaque bar; label `4`; name `(4)`        | muted total in its outline, solid part a quarter of its height on the same scale, ending at a level line; label `1 of 4`; name `select A (1 of 4 highlighted)`; tooltip `click to select A · 1 of 4 highlighted` |
 * | known part, histogram                                             | nothing drawn; `canHighlight: false`; a layer's option accepted, inert | the same look; label `1 of 4`; name `t 0–2 (1 of 4 rows highlighted)`; tooltip `0–2 · 1 of 4 rows highlighted · click to select` |
 * | known 0                                                           | bar: a zero-height hidden rect; total-only words                      | muted total, solid outline, no solid part; `0 of 4`; `0 of 4 highlighted`                               |
 * | known all                                                         | hidden                                                                | the solid part fills the total; `4 of 4`                                                                |
 * | a fraction (1.5 of 4, 0.1 + 0.2 of 4)                             | hidden                                                                | known: `1.5 of 4`, `0.3 of 4` (no float tail)                                                           |
 * | unknown: absent on this mark while another carries one; `null`    | bar: read as 0, hidden                                                | muted total, DASHED outline, no solid part; `? of 4`; `4, highlighted part not known`; the chart's ACCESSIBLE NAME ends `— highlighted part not known for 1 of 3 bars`, and no such sentence is drawn |
 * | unknown: a string, a boolean                                      | bar: read as 0                                                        | the same                                                                                                |
 * | unknown: NaN, ±Infinity, negative                                 | bar: a hidden rect of NaN or negative height                          | the same; no such rect                                                                                  |
 * | unknown: over the total (5 of 4)                                  | bar: clamped to the total, hidden                                     | the same; never `4 of 4`                                                                                |
 * | a mark whose total is 0                                           | bar: zero-height bar, label `0`; histogram: no label                  | unchanged: no share element and no share words for it; it still counts as a mark in "of 3 bars"         |
 * | the mark's own state: bar selected, bar excluded, bin brushed     | an outline on the mark                                                | unchanged and painted ABOVE the solid part; `aria-pressed` and "— excluded" unchanged                   |
 * | `N of T` does not fit its slot (narrow bands, many bins, slanted ticks) | the totals main draws                                           | exactly those labels: every mark keeps its total alone; names and tooltips keep the full sentence       |
 * | colour: default brand, `colorOf`, a scale hue                     | —                                                                     | context, outline and solid part in the mark's own colour; the level line in the theme's ink             |
 * | pointer and keyboard                                              | the bar is the button; the bin's hit column                           | unchanged: the same emission from every element; the share's elements are inert and unspoken            |
 * | door: chart props · standalone renderer · layered frame with a second layer | —                                                           | the same result through each                                                                            |
 * | one bar, one bin, unequal bin widths, a share of 1 in 100000      | —                                                                     | the same rule; a part above zero is at least 1 px tall and never taller than its total                  |
 *
 * THIS FILE: every share state × chart × door, and the geometry. Beside it:
 * `highlightedPart.notLive.test.tsx` (not live, the bar's list, `canHighlight`),
 * `highlightedPart.ownState.test.tsx` (the mark's own state, fit, colour),
 * `highlightedPart.gestures.test.tsx` (pointer and keyboard), and
 * `highlightedPart.linked.test.tsx` (the real path: a `highlight` link between
 * two views and the host's recount). The fixture is
 * `highlightedPart.coverage.helpers.tsx`.
 */
import { describe, expect, it } from 'vitest';
import { CONTEXT_OPACITY, LEVEL_INK, UNKNOWN_DASH } from '../charts/share/index.js';
import { ABSENT, CHARTS, DOORS, NOUN, state, draw, num, box, read, noteOf, drawnWords, marksWith, wordsOf, reset, resetAfterEach } from './highlightedPart.coverage.helpers.js';

resetAfterEach();

// ── every share state × chart × door ──────────────────────────────────────────

const KNOWN: readonly (readonly [string, number, string])[] = [
  ['known 0', 0, '0 of 4'],
  ['known part', 1, '1 of 4'],
  ['known all', 4, '4 of 4'],
  ['a fraction', 1.5, '1.5 of 4'],
  ['a sum with a float tail', 0.1 + 0.2, '0.3 of 4'],
];
const UNKNOWN: readonly (readonly [string, unknown])[] = [
  ['absent on this mark', ABSENT],
  ['null', null],
  ['a string of digits', '1'],
  ['a boolean', true],
  ['NaN', Number.NaN],
  ['Infinity', Number.POSITIVE_INFINITY],
  ['-Infinity', Number.NEGATIVE_INFINITY],
  ['negative', -1],
  ['over the total', 5],
];

describe.each(CHARTS)('%s — every share state through every door', (chart) => {
  describe.each(DOORS)('door: %s', (door) => {
    it.each(KNOWN)('%s (%s of 4) is KNOWN: the words, the solid part on the shared scale, the paint order', (_name, sent, label) => {
      const { svg } = draw(chart, door, marksWith(sent));
      const a = read(chart, svg, 0);
      expect(a.label).toBe(label);
      expect(a).toMatchObject(wordsOf(chart, { bar: `${label} highlighted`, histogram: `${label} rows highlighted` }));
      // the context IS the mark's own box, muted, in a solid outline of the mark's colour
      expect(box(a.context)).toEqual(box(a.own));
      expect(num(a.context, 'fill-opacity')).toBe(CONTEXT_OPACITY);
      expect(a.context!.getAttribute('stroke')).toBe(a.own.getAttribute('fill'));
      expect(a.context!.hasAttribute('stroke-dasharray')).toBe(false);
      // …and the chart's own mark wears no fill over it, in the same place it always stood
      expect(num(a.own, 'fill-opacity')).toBe(0);
      const [x, y, width, height] = box(a.own) as [number, number, number, number];
      if (sent === 0) {
        expect([a.part, a.level]).toEqual([null, null]);
      } else {
        // the same width, the part's fraction of the total's height, standing on the total's baseline
        expect(num(a.part, 'x')).toBe(x);
        expect(num(a.part, 'width')).toBe(width);
        expect(num(a.part, 'height')).toBeCloseTo((height * sent) / 4, 9);
        expect(num(a.part, 'y') + num(a.part, 'height')).toBeCloseTo(y + height, 9);
        expect(a.part!.getAttribute('fill')).toBe(a.own.getAttribute('fill'));
        expect(a.part!.hasAttribute('fill-opacity')).toBe(false);
        expect([num(a.level, 'x1'), num(a.level, 'x2'), num(a.level, 'y1'), num(a.level, 'y2')]).toEqual([x, x + width, num(a.part, 'y'), num(a.part, 'y')]);
        expect(a.level!.getAttribute('stroke')).toBe(LEVEL_INK);
      }
      // PAINT ORDER: context, solid part, level line, then the mark's own outline and target on top
      const share = sent === 0 ? ['vzf-share-context'] : ['vzf-share-context', 'vzf-share-part', 'vzf-share-level'];
      expect(a.order).toEqual(chart === 'bar' ? ['vzf-mark-hit', ...share, 'vzf-barrect', 'vzf-barval', 'vzf-tick'].slice(0, door === 'frame' ? -1 : undefined) : [...share, 'vzf-histbar', 'vzf-barval', 'vzf-hist-hit']);
      // nothing is unknown, so the chart's name gains no sentence
      expect(drawnWords(svg)).toEqual([]);
      expect(svg.getAttribute('aria-label')).not.toContain('highlighted');
    });

    it.each(UNKNOWN)('%s is UNKNOWN: muted, dashed, no solid part, and said — never a share, never an ordinary mark', (_name, sent) => {
      const { svg } = draw(chart, door, marksWith(sent));
      const a = read(chart, svg, 0);
      expect(a.label).toBe('? of 4');
      expect(a).toMatchObject(wordsOf(chart, { bar: '4, highlighted part not known', histogram: '4 rows, highlighted part not known' }));
      expect(box(a.context)).toEqual(box(a.own));
      expect(a.context!.getAttribute('stroke-dasharray')).toBe(UNKNOWN_DASH);
      expect(num(a.context, 'fill-opacity')).toBe(CONTEXT_OPACITY);
      expect([a.part, a.level]).toEqual([null, null]);
      expect(num(a.own, 'fill-opacity')).toBe(0);
      // no attribute anywhere in the chart is NaN or negative: the bad number is never drawn
      for (const el of svg.querySelectorAll('rect, line')) for (const attr of ['x', 'y', 'width', 'height', 'y1', 'y2']) if (el.hasAttribute(attr)) expect(num(el, attr), `${el.getAttribute('class')} ${attr}`).toBeGreaterThanOrEqual(0);
      // the other two marks are still known, and the chart counts the one that is not, in its name
      expect([read(chart, svg, 1).label, read(chart, svg, 2).label]).toEqual(['1 of 2', '0 of 1']);
      expect(svg.getAttribute('aria-label')!.endsWith(` — highlighted part not known for 1 of 3 ${NOUN[chart]}`)).toBe(true);
    });

    it('NO VISIBLE NOTE for unknown marks: the accessible label carries the count, and the picture says it mark by mark', () => {
      const { svg } = draw(chart, door, [{ name: 'A', total: 4, sent: 'x' }, { name: 'B', total: 2, sent: 9 }, { name: 'C', total: 1, sent: 0 }]);
      expect(svg.getAttribute('aria-label')).toBe(`${chart === 'bar' ? 'count by category' : 'histogram of t'} — highlighted part not known for 2 of 3 ${NOUN[chart]}`);
      // not as a note, and not as any other drawn text: nothing visible but the marks' own labels speaks of it
      expect(noteOf(svg)).toEqual([]);
      expect(drawnWords(svg)).toEqual([]);
      expect([0, 1, 2].map((i) => read(chart, svg, i).label)).toEqual(['? of 4', '? of 2', '0 of 1']);
      expect(svg.querySelectorAll('.vzf-share-unknown')).toHaveLength(2);
    });
  });

  it('THE SHARED SCALE: one unit of a part is as tall as one unit of any total, on every bar of the chart', () => {
    for (const door of DOORS) {
      const { svg } = draw(chart, door, [{ name: 'A', total: 4, sent: 1 }, { name: 'B', total: 2, sent: 1 }, { name: 'C', total: 1, sent: 1 }]);
      const [a, b, c] = [0, 1, 2].map((i) => read(chart, svg, i)) as [ReturnType<typeof read>, ReturnType<typeof read>, ReturnType<typeof read>];
      const unit = num(a.own, 'height') / 4;
      expect(unit).toBeGreaterThan(10);
      for (const mark of [a, b, c]) expect(num(mark.part, 'height'), door).toBeCloseTo(unit, 9);
      // …so C's part is its whole total, B's is half of it, and each stands on the one baseline
      expect(num(c.part, 'height')).toBeCloseTo(num(c.own, 'height'), 9);
      expect(num(b.part, 'height')).toBeCloseTo(num(b.own, 'height') / 2, 9);
      const base = num(a.own, 'y') + num(a.own, 'height');
      for (const mark of [a, b, c]) expect(num(mark.part, 'y') + num(mark.part, 'height')).toBeCloseTo(base, 9);
    }
  });

  it('a share of 1 in 100000 is one pixel tall, and a part is never taller than its total', () => {
    for (const door of DOORS) {
      const { svg } = draw(chart, door, [{ name: 'A', total: 100000, sent: 1 }, { name: 'B', total: 150, sent: 1 }]);
      const [a, b] = [read(chart, svg, 0), read(chart, svg, 1)];
      expect(num(a.part, 'height')).toBe(1);
      expect(a.label === '1 of 100000' || a.label === '100000').toBe(true);
      expect(a.name).toContain('1 of 100000');
      // B's whole total is under a pixel tall: its part is the total's height, not a pixel standing above it
      expect(num(b.own, 'height')).toBeGreaterThan(0);
      expect(num(b.own, 'height')).toBeLessThan(1);
      expect(num(b.part, 'height')).toBe(num(b.own, 'height'));
      expect(num(b.part, 'y')).toBe(num(b.own, 'y'));
    }
  });

  it('ONE mark: drawn by the same rule', () => {
    for (const door of DOORS) {
      const known = read(chart, draw(chart, door, [{ name: 'A', total: 4, sent: 1 }]).svg, 0);
      expect(known.label).toBe('1 of 4');
      expect(num(known.part, 'height')).toBeCloseTo(num(known.own, 'height') / 4, 9);
      reset();
      const lone = draw(chart, door, [{ name: 'A', total: 4, sent: 9 }]);
      expect(read(chart, lone.svg, 0).label).toBe('? of 4');
      expect(lone.svg.getAttribute('aria-label')!.endsWith(` — highlighted part not known for 1 of 1 ${chart === 'bar' ? 'bar' : 'bin'}`)).toBe(true);
    }
  });

  it('A TOTAL OF ZERO has no share and no share words, whatever was sent for it; it is still one of the chart’s marks', () => {
    for (const door of DOORS) {
      for (const sent of [0, 1, 'x', ABSENT]) {
        const { svg } = draw(chart, door, [{ name: 'A', total: 4, sent: 1 }, { name: 'Z', total: 0, sent }, { name: 'C', total: 1, sent: 7 }]);
        const z = read(chart, svg, 1);
        expect([z.context, z.part, z.level]).toEqual([null, null, null]);
        expect(z.own.hasAttribute('fill-opacity')).toBe(false);
        // what main says for an empty mark, to the letter: a bar is labelled 0, an empty bin has no label
        expect(z.label).toBe(chart === 'bar' ? '0' : null);
        expect(z).toMatchObject(chart === 'bar' ? { name: 'select Z (0)', tips: ['click to select Z', 'click to select Z'] } : { name: 't 2–4 (0 rows)', tips: ['2–4 · 0 rows · click to select'] });
        expect(svg.getAttribute('aria-label')!.endsWith(` — highlighted part not known for 1 of 3 ${NOUN[chart]}`)).toBe(true);
        reset();
      }
    }
  });
});
