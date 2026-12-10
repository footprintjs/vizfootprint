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
 * | known 0                                                           | bar: a zero-height hidden rect; total-only words                      | the muted total alone: no solid part, no hatch; `0 of 4`; `0 of 4 highlighted`                          |
 * | known all                                                         | hidden                                                                | the solid part fills the total; `4 of 4`                                                                |
 * | a fraction (1.5 of 4, 0.1 + 0.2 of 4)                             | hidden                                                                | known: `1.5 of 4`, `0.3 of 4` (a part is written to 12 significant digits)                              |
 * | a part the words print equal to its total (0.1 + 0.2 of 0.3)      | hidden; over the total by one unit in the last place                  | known and FULL: `0.3 of 0.3`, the solid part is the whole total                                         |
 * | a total with a float tail or 13 digits (0.30000000000000004)      | written in full                                                       | written the same, live or not: `0.1 of 0.30000000000000004`                                             |
 * | unknown: absent on this mark while another carries one; `null`    | bar: read as 0, hidden                                                | the muted total under a HATCH (diagonal ink lines over its whole area), no solid part, the same edge as a known zero; `? of 4`; `4, highlighted part not known`; the chart's ACCESSIBLE NAME ends `— highlighted part not known for 1 of 3 bars`, and no such sentence is drawn |
 * | unknown: a string, a boolean                                      | bar: read as 0                                                        | the same                                                                                                |
 * | unknown: NaN, ±Infinity, negative                                 | bar: a hidden rect of NaN or negative height                          | the same; no such rect                                                                                  |
 * | unknown: over the total (5 of 4)                                  | bar: clamped to the total, hidden                                     | the same; never `4 of 4`                                                                                |
 * | EVERY row carries a value that cannot be read (a host that sends strings) | bar: every part read as 0                                     | every mark not known, hatched, and counted: `for 3 of 3 bars`; never an ordinary chart                  |
 * | a TOTAL that is not a finite number beside a live neighbour, chart props (`count: '4'`) | an ordinary bar                                 | not known: hatched, `? of 4`, `4, highlighted part not known`, counted. Through a renderer a string total is the 0 it is on main: an empty mark |
 * | a mark whose total is 0                                           | bar: zero-height bar, label `0`; histogram: no label                  | unchanged: no share element and no share words for it; it still counts as a mark in "of 3 bars"         |
 * | the mark's own state (none, selected, excluded, brushed) × the part (known above 0, known zero, not known) | an outline on the mark             | TWO CHANNELS: the outline is the reader's own state and is the same whatever the part; the fill is the part and is the same whatever the reader's state; so a selected, excluded or brushed mark that is not known still differs from a known zero (by its hatch). The focus ring is a browser state: measured in Chromium, not here |
 * | `N of T` does not fit its slot (narrow bands, many bins, slanted ticks) | the totals main draws                                           | exactly those labels: every mark keeps its total alone; names and tooltips keep the full sentence       |
 * | colour: default brand, `colorOf`, a scale hue                     | —                                                                     | context, its edge and the solid part in the mark's own colour; the level line and the hatch in the theme's ink |
 * | pointer and keyboard                                              | the bar is the button; the bin's hit column                           | unchanged: the same emission from every element; the share's elements are inert and unspoken            |
 * | door: chart props · standalone renderer · layered frame with a second layer | —                                                           | the same result through each                                                                            |
 * | one bar, one bin, unequal bin widths, a share of 1 in 100000      | —                                                                     | the same rule; a part above zero is at least 1 px tall and never taller than its total                  |
 * | 99999 of 100000                                                   | —                                                                     | never looks full: at least 1 px of the muted total stays above the part                                 |
 *
 * THIS FILE: every share state × chart × door, and the geometry. Beside it:
 * `highlightedPart.notLive.test.tsx` (not live, the bar's list, `canHighlight`),
 * `highlightedPart.ownState.test.tsx` (the mark's own state, fit, colour),
 * `highlightedPart.look.test.tsx` (one hatch lattice per chart, thin marks),
 * `highlightedPart.gestures.test.tsx` (pointer and keyboard), and
 * `highlightedPart.linked.test.tsx` (the real path: a `highlight` link between
 * two views and the host's recount). The fixture is
 * `highlightedPart.coverage.helpers.tsx`.
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { VizBar } from '../charts/VizBar.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { CONTEXT_OPACITY } from '../charts/share/index.js';
import { ABSENT, CHARTS, DOORS, NOUN, draw, num, box, read, noteOf, drawnWords, marksWith, wordsOf, expectHatchOver, reset, resetAfterEach } from './highlightedPart.coverage.helpers.js';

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
      // the context IS the mark's own box, muted, with a thin edge in the mark's colour; a known part has no hatch
      expect(box(a.context)).toEqual(box(a.own));
      expect(num(a.context, 'fill-opacity')).toBe(CONTEXT_OPACITY);
      expect(a.context!.getAttribute('stroke')).toBe(a.own.getAttribute('fill'));
      expect(a.context!.hasAttribute('stroke-dasharray')).toBe(false);
      expect(a.hatch).toBeNull();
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
        expect(a.level!.getAttribute('stroke')).toBe('var(--vzf-ink)');
      }
      // PAINT ORDER: context, solid part, level line, then the mark's own outline and target on top
      const share = sent === 0 ? ['vzf-share-context'] : ['vzf-share-context', 'vzf-share-part', 'vzf-share-level'];
      expect(a.order).toEqual(chart === 'bar' ? ['vzf-mark-hit', ...share, 'vzf-barrect', 'vzf-barval', 'vzf-tick'].slice(0, door === 'frame' ? -1 : undefined) : [...share, 'vzf-histbar', 'vzf-barval', 'vzf-hist-hit']);
      // nothing is unknown, so the chart's name gains no sentence
      expect(drawnWords(svg)).toEqual([]);
      expect(svg.getAttribute('aria-label')).not.toContain('highlighted');
    });

    it.each(UNKNOWN)('%s is NOT KNOWN: muted, hatched, no solid part, and said — never a share, never an ordinary mark, never the picture of a known zero', (_name, sent) => {
      // the same mark with a known zero, to hold the picture of "not known" against
      const zero = read(chart, draw(chart, door, marksWith(0)).svg, 0);
      const [zeroShare, zeroOwn] = [zero.share!.outerHTML, zero.own.outerHTML];
      expect(zero.hatch).toBeNull();
      reset();
      const { svg } = draw(chart, door, marksWith(sent));
      const a = read(chart, svg, 0);
      expect(a.label).toBe('? of 4');
      expect(a).toMatchObject(wordsOf(chart, { bar: '4, highlighted part not known', histogram: '4 rows, highlighted part not known' }));
      expect(box(a.context)).toEqual(box(a.own));
      expect(num(a.context, 'fill-opacity')).toBe(CONTEXT_OPACITY);
      expect([a.part, a.level]).toEqual([null, null]);
      expect(num(a.own, 'fill-opacity')).toBe(0);
      // THE SIGN, by what it is in the markup: ink lines at 60° over the mark's whole box
      expectHatchOver(a.hatch, a.own);
      // …it is in the FILL: the outline of the context is the known zero's, with no dash
      expect(a.context!.hasAttribute('stroke-dasharray')).toBe(false);
      expect(a.context!.outerHTML).toBe(zero.context!.outerHTML);
      // …and the not-known mark's markup DIFFERS from the known-zero mark's, by exactly that hatch
      expect(a.share!.outerHTML).not.toBe(zeroShare);
      expect(a.share!.outerHTML.replace(a.hatch!.outerHTML, '')).toBe(zeroShare);
      if (chart === 'histogram') expect(a.own.outerHTML).toBe(zeroOwn);
      // no attribute anywhere in the chart is NaN or negative: the bad number is never drawn
      for (const el of svg.querySelectorAll('rect, line')) for (const attr of ['x', 'y', 'width', 'height', 'y1', 'y2']) if (el.hasAttribute(attr)) expect(num(el, attr), `${el.getAttribute('class')} ${attr}`).toBeGreaterThanOrEqual(0);
      for (const path of svg.querySelectorAll('path')) expect(path.getAttribute('d')).not.toMatch(/NaN|Infinity|-/);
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

    it('EVERY ROW carries a value that cannot be read: every mark is NOT KNOWN and counted — the option is never dropped without a word', () => {
      for (const sent of ['2', 'n/a', true, Number.NaN, -1]) {
        const { svg, canHighlight } = draw(chart, door, [{ name: 'A', total: 4, sent }, { name: 'B', total: 2, sent }, { name: 'C', total: 1, sent }]);
        if (door !== 'props') expect(canHighlight).toBe(true);
        const marks = [0, 1, 2].map((i) => read(chart, svg, i));
        for (const mark of marks) expectHatchOver(mark.hatch, mark.own);
        expect(svg.querySelectorAll('.vzf-share-unknown')).toHaveLength(3);
        expect(svg.querySelectorAll('.vzf-share-part')).toHaveLength(0);
        expect(marks.map((mark) => mark.label)).toEqual(['? of 4', '? of 2', '? of 1']);
        expect(marks[0]).toMatchObject(wordsOf(chart, { bar: '4, highlighted part not known', histogram: '4 rows, highlighted part not known' }));
        expect(svg.getAttribute('aria-label')).toBe(`${chart === 'bar' ? 'count by category' : 'histogram of t'} — highlighted part not known for 3 of 3 ${NOUN[chart]}`);
        reset();
      }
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

  it('99999 of 100000 never looks full: one pixel of the muted total stays above the part, and a part of the whole total fills it', () => {
    for (const door of DOORS) {
      const { svg } = draw(chart, door, [{ name: 'A', total: 100000, sent: 99999 }, { name: 'B', total: 100000, sent: 100000 }]);
      const [a, b] = [read(chart, svg, 0), read(chart, svg, 1)];
      expect(num(a.own, 'height')).toBeGreaterThan(100);
      expect(num(a.part, 'height')).toBe(num(a.own, 'height') - 1);
      expect(num(a.part, 'y')).toBe(num(a.own, 'y') + 1);
      expect(a.name).toContain('99999 of 100000');
      expect(num(b.part, 'height')).toBe(num(b.own, 'height'));
      reset();
    }
  });

  it('ONE READING OF A FLOAT’S TAIL: 0.1 + 0.2 of 0.3 is known and full, in the words and in the picture — never "not known"', () => {
    for (const door of DOORS) {
      const { svg } = draw(chart, door, [{ name: 'A', total: 0.3, sent: 0.1 + 0.2 }, { name: 'B', total: 0.3, sent: 0.1 }]);
      const a = read(chart, svg, 0);
      expect(a.label).toBe('0.3 of 0.3');
      expect(a).toMatchObject(wordsOf(chart, { bar: '0.3 of 0.3 highlighted', histogram: '0.3 of 0.3 rows highlighted' }));
      expect(a.hatch).toBeNull();
      expect(num(a.part, 'height')).toBe(num(a.own, 'height'));
      expect(svg.getAttribute('aria-label')).not.toContain('not known');
      reset();
    }
  });

  it('A TOTAL READS THE SAME, live or not: a float tail and a thirteenth digit stay as the ordinary chart writes them', () => {
    const tail = 0.1 + 0.2;
    for (const [total, text] of [[tail, '0.30000000000000004'], [1234567890123.45, '1234567890123.45']] as const) {
      for (const door of DOORS) {
        const dead = read(chart, draw(chart, door, [{ name: 'A', total, sent: ABSENT }], { width: 900 }).svg, 0);
        expect(dead.label).toBe(text);
        expect(dead.name).toContain(chart === 'bar' ? `(${text})` : `(${text} rows)`);
        reset();
        const live = read(chart, draw(chart, door, [{ name: 'A', total, sent: 0 }], { width: 900 }).svg, 0);
        expect(live.label).toBe(`0 of ${text}`);
        expect(live.name).toContain(`0 of ${text}${chart === 'bar' ? '' : ' rows'} highlighted`);
        reset();
        const unknown = read(chart, draw(chart, door, [{ name: 'A', total, sent: 'x' }], { width: 900 }).svg, 0);
        expect(unknown.label).toBe(`? of ${text}`);
        expect(unknown.name).toContain(`(${text}${chart === 'bar' ? '' : ' rows'}, highlighted part not known)`);
        reset();
      }
    }
  });

  it('A TOTAL THAT IS NOT A NUMBER, beside a live neighbour, at the chart’s own props: not known, hatched and counted — never an ordinary mark that looks fully highlighted', () => {
    const count = '4' as unknown as number; // a host row that breaks the declared type
    const { container } =
      chart === 'bar'
        ? render(<VizBar data={[{ category: 'A', count }, { category: 'B', count: 2 }]} highlight={[{ category: 'A', count: 2 }, { category: 'B', count: 1 }]} width={480} height={340} />)
        : render(<VizHistogram field="t" data={[{ x0: 0, x1: 2, count, highlightCount: 2 }, { x0: 2, x1: 4, count: 2, highlightCount: 1 }]} width={480} height={340} />);
    const svg = container.querySelector('svg')!;
    const [a, b] = [read(chart, svg, 0), read(chart, svg, 1)];
    expect(a.label).toBe('? of 4');
    expect(a).toMatchObject(wordsOf(chart, { bar: '4, highlighted part not known', histogram: '4 rows, highlighted part not known' }));
    expect([a.part, a.level]).toEqual([null, null]);
    expect(num(a.own, 'fill-opacity')).toBe(0);
    // the chart sizes the mark as main does (the string is read as its number), and the hatch covers that box
    expect(num(a.own, 'height')).toBeCloseTo(2 * num(b.own, 'height'), 9);
    expectHatchOver(a.hatch, a.own);
    expect(b.label).toBe('1 of 2');
    expect(svg.getAttribute('aria-label')!.endsWith(` — highlighted part not known for 1 of 2 ${NOUN[chart]}`)).toBe(true);
  });

  it('…and through a renderer a string total is the 0 it is on main: an empty mark, with no share and no share words', () => {
    for (const door of ['renderer', 'frame'] as const) {
      const { svg } = draw(chart, door, [{ name: 'A', total: '4' as unknown as number, sent: 2 }, { name: 'B', total: 2, sent: 1 }]);
      const a = read(chart, svg, 0);
      expect([a.share, a.context, a.hatch]).toEqual([null, null, null]);
      expect(num(a.own, 'height')).toBe(0);
      expect(a.label).toBe(chart === 'bar' ? '0' : null);
      expect(svg.getAttribute('aria-label')).not.toContain('not known');
      reset();
    }
  });

  it('…but a total that IS a number and not a finite one (NaN, ±Infinity) is NOT KNOWN through every door, the renderers included (a bar: not drawn, and counted)', () => {
    for (const door of DOORS) for (const total of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const { svg } = draw(chart, door, [{ name: 'A', total, sent: 2 }, { name: 'B', total: 2, sent: 1 }, { name: 'C', total: 1, sent: 0 }]);
      if (chart === 'bar') {
        // CHANGED ON PURPOSE: a bar whose count is not a finite number is not drawn (it drew a hatched bar of NaN
        // height, labelled "NaN"): no bar, no label, and the chart's name counts it in the doors' words
        expect(svg.querySelectorAll('.vzf-barrect')).toHaveLength(2);
        expect(read(chart, svg, 0).name).toBe('select B (1 of 2 highlighted)');
        expect([...svg.querySelectorAll('.vzf-barval')].map((t) => t.textContent)).not.toContain(String(total));
        expect(svg.getAttribute('aria-label')).toContain(' — 1 row draws nothing: 1 holds a value that cannot be placed as a number');
        reset();
        continue;
      }
      const a = read(chart, svg, 0);
      expect(a.name).toBe(`t 0–2 (${String(total)} rows, highlighted part not known)`);
      expect([a.share === null, a.part]).toEqual([false, null]);
      expect(svg.getAttribute('aria-label')!.endsWith(` — highlighted part not known for 1 of 3 ${NOUN[chart]}`)).toBe(true);
      reset();
    }
  });

  it('A MOUNT WITH NO COLOUR TOKEN (no theme, no stylesheet): every stroke of the share falls back to the text colour around the chart, so not known still differs from known zero', () => {
    for (const door of DOORS) {
      // nothing in this test defines `--vzf-ink` or `--vzf-brand`: the fixture mounts bare
      expect(document.querySelector('.vzf-theme, style, link')).toBeNull();
      const { svg } = draw(chart, door, [{ name: 'A', total: 4, sent: 'n/a' }, { name: 'B', total: 4, sent: 0 }, { name: 'C', total: 4, sent: 1 }]);
      const [unknown, zero, part] = [0, 1, 2].map((i) => read(chart, svg, i)) as [ReturnType<typeof read>, ReturnType<typeof read>, ReturnType<typeof read>];
      for (const mark of [unknown, zero, part]) expect([mark.share!.tagName, mark.share!.getAttribute('stroke')]).toEqual(['g', 'currentColor']);
      // each stroked element is a child of that group, so its own undefined `var()` inherits that colour
      for (const el of [unknown.hatch, unknown.context, zero.context, part.context, part.level]) expect(el!.parentElement).toBe(el!.closest('.vzf-share'));
      expect(part.part!.getAttribute('stroke')).toBe('none');
      // the two marks stand on the same total: their fills differ by the hatch alone
      expect(unknown.share!.innerHTML.replace(unknown.hatch!.outerHTML, '').replace(/ x="[^"]*"/g, '')).toBe(zero.share!.innerHTML.replace(/ x="[^"]*"/g, ''));
      expect(unknown.share!.innerHTML).toContain('<path class="vzf-share-unknown"');
      reset();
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
        expect([z.share, z.context, z.part, z.level, z.hatch]).toEqual([null, null, null, null, null]);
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
