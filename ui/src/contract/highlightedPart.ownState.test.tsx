// @vitest-environment jsdom
/**
 * THE HIGHLIGHTED PART beside what a chart already does: the mark's own state
 * (selected, excluded, a bin the reader brushed), the fit of the label, and the
 * mark's colour. The case table is at the top of `highlightedPart.test.tsx`.
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { VizBar } from '../charts/VizBar.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { selectionForView } from './selection.js';
import type { RenderSelection } from './types.js';
import { ABSENT, CHARTS, DOORS, draw, num, read, labelsOf, marksWith, expectHatchOver, reset, resetAfterEach, type Chart, type Mark } from './highlightedPart.coverage.helpers.js';

resetAfterEach();

// ── the mark's own state ──────────────────────────────────────────────────────

describe('THE MARK’S OWN STATE is unchanged, and its outline is painted above the solid part', () => {
  const marks: Mark[] = [{ name: 'A', total: 4, sent: 0 }, { name: 'B', total: 2, sent: 1 }, { name: 'C', total: 1, sent: 1 }];
  const own = (kind: 'point' | 'match' | 'interval', value: unknown): RenderSelection => selectionForView([{ viewId: 'v', field: kind === 'interval' ? 't' : 'category', kind, value }], 'v');

  it.each(DOORS)('bar, %s: a SELECTED bar is pressed, outlined on top, and says "0 of 4 highlighted" — two true facts in two words', (door) => {
    const { svg } = draw('bar', door, marks, { selection: own('point', 'A') });
    const [a, b] = [read('bar', svg, 0), read('bar', svg, 1)];
    expect(a.button.getAttribute('class')).toBe('vzf-barrect vzf-selected');
    expect(a.button.getAttribute('aria-pressed')).toBe('true');
    expect(a.name).toBe('select A (0 of 4 highlighted)');
    expect(b.button.getAttribute('aria-pressed')).toBe('false');
    // the outline's carrier follows every share element: nothing of the share is painted over it
    expect(b.order.indexOf('vzf-barrect')).toBeGreaterThan(b.order.indexOf('vzf-share-level'));
    expect(a.order.indexOf('vzf-barrect')).toBeGreaterThan(a.order.indexOf('vzf-share-context'));
  });

  it.each(DOORS)('bar, %s: an EXCLUDED bar keeps its dashed outline class and its "— excluded", after the count', (door) => {
    const { svg } = draw('bar', door, marks, { selection: own('match', { values: ['B'], exclude: true }) });
    const b = read('bar', svg, 1);
    expect(b.button.getAttribute('class')).toBe('vzf-barrect vzf-excluded');
    expect(b.button.getAttribute('aria-pressed')).toBe('false');
    expect(b.name).toBe('select B (1 of 2 highlighted) — excluded');
    expect(b.order.indexOf('vzf-barrect')).toBeGreaterThan(b.order.indexOf('vzf-share-level'));
  });

  it.each(DOORS)('histogram, %s: bins the reader BRUSHED are outlined on top; a bin is pressed, and offers to clear, only when its press would clear', (door) => {
    const { svg } = draw('histogram', door, marks, { selection: own('interval', [0, { exclusive: 4 }]) });
    const [a, b, c] = [0, 1, 2].map((i) => read('histogram', svg, i)) as [ReturnType<typeof read>, ReturnType<typeof read>, ReturnType<typeof read>];
    // a press on either bin lands that bin alone, so neither is pressed
    expect([a, b, c].map((bin) => bin.button.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false']);
    expect([a, b, c].map((bin) => bin.own.getAttribute('class'))).toEqual(['vzf-histbar vzf-selected', 'vzf-histbar vzf-selected', 'vzf-histbar']);
    expect(a.name).toBe('t 0–2 (0 of 4 rows highlighted)');
    expect(b.tips).toEqual(['2–4 · 1 of 2 rows highlighted · click to select']);
    expect(b.order).toEqual(['vzf-share-context', 'vzf-share-part', 'vzf-share-level', 'vzf-histbar', 'vzf-barval', 'vzf-hist-hit']);
    reset();
    // the range a press on the second bin lands: that bin is pressed and its press clears
    const pressed = read('histogram', draw('histogram', door, marks, { selection: own('interval', [2, { exclusive: 4 }]) }).svg, 1);
    expect([pressed.button.getAttribute('aria-pressed'), pressed.own.getAttribute('class')]).toEqual(['true', 'vzf-histbar vzf-selected']);
    expect(pressed.tips).toEqual(['2–4 · 1 of 2 rows highlighted · click to clear']);
  });
});

// ── two channels: the reader's own state × the highlighted part ───────────────

/**
 * | the reader's own state (the OUTLINE, on the chart's own mark) | known above 0          | known zero        | not known                |
 * |---------------------------------------------------------------|------------------------|-------------------|--------------------------|
 * | none                                                          | solid part, level line | the muted total   | the muted total, hatched |
 * | bar SELECTED (`vzf-selected`, pressed)                        | the same fill          | the same fill     | the same fill            |
 * | bar EXCLUDED (`vzf-excluded`, "— excluded")                   | the same fill          | the same fill     | the same fill            |
 * | bin PRESSED (`vzf-selected`, pressed: its press would clear)  | the same fill          | the same fill     | the same fill            |
 *
 * Across a row the outline is one markup; down a column the fill is one markup;
 * the three fills differ from each other in every row. A focused mark is a
 * browser state (the focus ring): measured in Chromium, see the pull request.
 */
describe('TWO CHANNELS — the outline says the reader’s own state, the fill says the highlighted part, and neither hides the other', () => {
  const picked = (kind: 'point' | 'match' | 'interval', value: unknown): RenderSelection => selectionForView([{ viewId: 'v', field: kind === 'interval' ? 't' : 'category', kind, value }], 'v');
  const OWN: Record<Chart, readonly (readonly [name: string, selection: RenderSelection | undefined, outline: string, pressed: string, said: string])[]> = {
    bar: [
      ['none', undefined, 'vzf-barrect', 'false', ''],
      ['selected', picked('point', 'A'), 'vzf-barrect vzf-selected', 'true', ''],
      ['excluded', picked('match', { values: ['A'], exclude: true }), 'vzf-barrect vzf-excluded', 'false', ' — excluded'],
    ],
    histogram: [
      ['none', undefined, 'vzf-histbar', 'false', ''],
      ['pressed', picked('interval', [0, { exclusive: 2 }]), 'vzf-histbar vzf-selected', 'true', ''],
    ],
  };
  const PARTS = [['known above 0', 1, '1 of 4 highlighted'], ['known zero', 0, '0 of 4 highlighted'], ['not known', 'n/a', '4, highlighted part not known']] as const;

  describe.each(CHARTS)('%s', (chart) => {
    it.each(DOORS)('door %s: every own state × every part', (door) => {
      const fills: Record<string, string[]> = {};
      for (const [ownName, selection, outline, pressed, said] of OWN[chart]) {
        // the outline as the chart draws it with NO highlight at all, in this state
        const plain = read(chart, draw(chart, door, marksWith(ABSENT).map((m) => ({ ...m, sent: ABSENT })), { selection }).svg, 0);
        expect([plain.own.getAttribute('class'), plain.button.getAttribute('aria-pressed'), plain.share]).toEqual([outline, pressed, null]);
        reset();
        for (const [partName, sent, words] of PARTS) {
          const a = read(chart, draw(chart, door, marksWith(sent), { selection }).svg, 0);
          const where = `${ownName} × ${partName}`;
          // THE OUTLINE: the reader's own state, the same whatever the part
          expect([a.own.getAttribute('class'), a.button.getAttribute('aria-pressed')], where).toEqual([outline, pressed]);
          expect(a.name, where).toBe(chart === 'bar' ? `select A (${words})${said}` : `t 0–2 (${words.replace(/^(\S+ of 4|4)/, '$1 rows')})`);
          // …on the chart's own mark, which wears no fill and is painted after every element of the share
          expect(num(a.own, 'fill-opacity'), where).toBe(0);
          expect(a.order.indexOf(chart === 'bar' ? 'vzf-barrect' : 'vzf-histbar'), where).toBeGreaterThan(Math.max(...['vzf-share-context', 'vzf-share-part', 'vzf-share-level', 'vzf-share-unknown'].map((c) => a.order.indexOf(c))));
          // THE FILL: what the part is
          if (partName === 'known above 0') expect([a.part === null, a.level === null, a.hatch], where).toEqual([false, false, null]);
          if (partName === 'known zero') expect([a.part, a.level, a.hatch], where).toEqual([null, null, null]);
          if (partName === 'not known') {
            expect([a.part, a.level], where).toEqual([null, null]);
            expectHatchOver(a.hatch, a.own);
          }
          (fills[partName] ??= []).push(a.share!.outerHTML);
          reset();
        }
      }
      // down a column: one fill, whatever the reader did to the mark
      for (const [partName] of PARTS) expect(new Set(fills[partName]).size, partName).toBe(1);
      // across a row: three different fills, so "not known" is never the picture of "known zero"
      const [above, zero, unknown] = PARTS.map(([partName]) => fills[partName]![0]!) as [string, string, string];
      expect(new Set([above, zero, unknown]).size).toBe(3);
      expect(unknown.startsWith(zero.replace('</g>', ''))).toBe(true);
      expect(unknown).toContain('<path class="vzf-share-unknown"');
      expect(zero).not.toContain('<path');
    });
  });
});

// ── fit ───────────────────────────────────────────────────────────────────────

describe('FIT — `N of T` or the total alone, all or nothing, and never fewer labels than without a highlight', () => {
  const live = (totals: readonly number[]): Mark[] => totals.map((total, i) => ({ name: `c${i}`, total, sent: i % 3 === 2 ? 'x' : Math.floor(total / 2) }));
  const dead = (totals: readonly number[]): Mark[] => totals.map((total, i) => ({ name: `c${i}`, total, sent: ABSENT }));

  it('bar: a band wide enough for the total and not for `33 of 99` keeps main’s labels, and the names keep the whole sentence', () => {
    const totals = [99, 3];
    const without = labelsOf(draw('bar', 'props', dead(totals), { width: 130 }).svg);
    expect(without).toEqual(['99', '3']);
    reset();
    const { svg } = draw('bar', 'props', [{ name: 'c0', total: 99, sent: 33 }, { name: 'c1', total: 3, sent: 1 }], { width: 130 });
    expect(labelsOf(svg)).toEqual(without);
    expect(read('bar', svg, 0).name).toBe('select c0 (33 of 99 highlighted)');
    expect(read('bar', svg, 0).tips[0]).toBe('click to select c0 · 33 of 99 highlighted');
    // the picture still shows the part: fit is about the words alone
    expect(num(read('bar', svg, 0).part, 'height')).toBeCloseTo(num(read('bar', svg, 0).own, 'height') / 3, 9);
  });

  it('bar: where even the totals do not fit, there are no labels with or without a highlight (main’s all-or-nothing)', () => {
    const totals = [1000, 2000, 3000, 4000, 5000, 6000];
    expect(labelsOf(draw('bar', 'props', dead(totals), { width: 130 }).svg)).toEqual([]);
    reset();
    expect(labelsOf(draw('bar', 'props', live(totals), { width: 130 }).svg)).toEqual([]);
  });

  it('bar: sixty crowded bars with slanted ticks — the same labels as without a highlight, and every part still drawn', () => {
    const totals = Array.from({ length: 60 }, (_, i) => 5 + (i % 7));
    const without = draw('bar', 'renderer', dead(totals), { width: 600 });
    const ticksWithout = [...without.svg.querySelectorAll('.vzf-tick')].map((t) => t.getAttribute('transform'));
    expect(ticksWithout.every((t) => t !== null && t.startsWith('rotate('))).toBe(true);
    const labels = labelsOf(without.svg);
    reset();
    const { svg } = draw('bar', 'renderer', live(totals), { width: 600 });
    expect(labelsOf(svg)).toEqual(labels);
    expect(svg.querySelectorAll('.vzf-share-context')).toHaveLength(60);
    expect(svg.querySelectorAll('.vzf-share-unknown')).toHaveLength(20);
    expect(svg.getAttribute('aria-label')).toContain('highlighted part not known for 20 of 60 bars');
  });

  it('histogram: ten bins at the default width keep their totals (`12 of 300` is wider than a 36px bin), where main draws them', () => {
    const totals = Array.from({ length: 10 }, (_, i) => 300 + i);
    const marks = totals.map((total, i) => ({ name: `b${i}`, total, sent: 12 }));
    const without = labelsOf(draw('histogram', 'props', dead(totals), { width: 420 }).svg);
    expect(without).toEqual(totals.map(String));
    reset();
    const { svg } = draw('histogram', 'props', marks, { width: 420 });
    expect(labelsOf(svg)).toEqual(without);
    expect(read('histogram', svg, 0).name).toBe('t 0–2 (12 of 300 rows highlighted)');
    expect(read('histogram', svg, 0).tips).toEqual(['0–2 · 12 of 300 rows highlighted · click to select']);
  });

  it('histogram: each label is measured against its OWN bin, so one narrow bin sends every bin back to its total', () => {
    const wide = [{ x0: 0, x1: 50, count: 30, highlightCount: 3 }, { x0: 50, x1: 100, count: 20, highlightCount: 2 }];
    expect(labelsOf(render(<VizHistogram data={wide} width={420} />).container)).toEqual(['3 of 30', '2 of 20']);
    reset();
    // unequal widths: the last bin is 36px wide, and `2 of 20` needs 46
    const unequal = [{ x0: 0, x1: 90, count: 30, highlightCount: 3 }, { x0: 90, x1: 100, count: 20, highlightCount: 2 }];
    const { container } = render(<VizHistogram data={unequal} width={420} />);
    expect(labelsOf(container)).toEqual(['30', '20']);
    // …and each part is as wide as its own total, whatever the bin's width
    const parts = [...container.querySelectorAll('.vzf-share-part')];
    const bars = [...container.querySelectorAll('.vzf-histbar')];
    expect(parts.map((p) => [num(p, 'x'), num(p, 'width')])).toEqual(bars.map((b) => [num(b, 'x'), num(b, 'width')]));
    expect(num(bars[0], 'width')).toBeGreaterThan(8 * num(bars[1], 'width'));
  });

  it.each(CHARTS)('%s, generated: at every width and count, a live chart draws the labels the ordinary chart draws, each as its total or as its share', (chart) => {
    // 104 px, the narrowest here, is the least width a histogram's edge labels fit (`charts/refusal/plotRoom.ts`); at
    // the 90 px this test drew once its two edge labels stood on each other, which is now refused in words
    for (const width of [104, 140, 220, 360, 600, 900]) {
      for (const count of [1, 2, 3, 6, 12, 30]) {
        for (const scale of [1, 40, 5000]) {
          const totals = Array.from({ length: count }, (_, i) => (i + 1) * scale);
          const without = labelsOf(draw(chart, 'props', dead(totals), { width }).svg);
          reset();
          const with_ = labelsOf(draw(chart, 'props', live(totals), { width }).svg);
          reset();
          expect(with_.length, `${width}px ${count} marks ×${scale}`).toBe(without.length);
          const shares = with_.filter((label) => label!.includes(' of '));
          // all or nothing: every label is a share, or every label is main's total
          expect(shares.length === 0 || shares.length === with_.length, `${width}px ${count} marks ×${scale}: ${with_.join('|')}`).toBe(true);
          if (shares.length === 0) expect(with_).toEqual(without);
        }
      }
    }
  });
});

// ── colour ────────────────────────────────────────────────────────────────────

describe('COLOUR — the mark’s own on the context, its edge and the solid part; the theme’s ink on the level line and the hatch', () => {
  const data = [{ category: 'A', count: 4 }, { category: 'B', count: 2 }];
  const highlight = [{ category: 'A', count: 1 }, { category: 'B', count: 9 }];
  const paints = (container: ParentNode) => [...container.querySelectorAll('.vzf-share-context')].map((c) => [c.getAttribute('fill'), c.getAttribute('stroke')]);

  it('bar: the default brand, a host `colorOf` palette, and a two-scale frame’s hue', () => {
    const brand = render(<VizBar data={data} highlight={highlight} />).container;
    expect(paints(brand)).toEqual([['var(--vzf-brand)', 'var(--vzf-brand)'], ['var(--vzf-brand)', 'var(--vzf-brand)']]);
    expect(brand.querySelector('.vzf-share-part')!.getAttribute('fill')).toBe('var(--vzf-brand)');
    reset();
    const palette: Record<string, string> = { A: '#ffd400', B: '#101826' };
    const host = render(<VizBar data={data} highlight={highlight} colorOf={(c) => palette[c]!} />).container;
    expect(paints(host)).toEqual([['#ffd400', '#ffd400'], ['#101826', '#101826']]);
    expect(host.querySelector('.vzf-share-part')!.getAttribute('fill')).toBe('#ffd400');
    expect(host.querySelector('.vzf-share-level')!.getAttribute('stroke')).toBe('var(--vzf-ink)');
    // B's count is over its total: not known, and its hatch is the ink, not the host's near-black
    expect(host.querySelector('.vzf-share-unknown')!.getAttribute('stroke')).toBe('var(--vzf-ink)');
    reset();
    const hued = render(<VizBar data={data} highlight={highlight} scaleHue="var(--vzf-scale-left)" axes="y" />).container;
    expect(paints(hued)).toEqual([['var(--vzf-scale-left)', 'var(--vzf-scale-left)'], ['var(--vzf-scale-left)', 'var(--vzf-scale-left)']]);
  });

  it('histogram: the brand, as its bars always were', () => {
    const { container } = render(<VizHistogram data={[{ x0: 0, x1: 2, count: 2, highlightCount: 1 }]} />);
    expect(paints(container)).toEqual([['var(--vzf-brand)', 'var(--vzf-brand)']]);
    expect(container.querySelector('.vzf-share-part')!.getAttribute('fill')).toBe(container.querySelector('.vzf-histbar')!.getAttribute('fill'));
  });
});
