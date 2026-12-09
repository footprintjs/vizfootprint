// @vitest-environment jsdom
/**
 * THE HIGHLIGHTED PART — NOT LIVE, the bar's list by category, and `canHighlight`.
 * The case table is at the top of `highlightedPart.test.tsx`; these are its rows
 * "not live", "the option is `''`" and the capability each renderer declares.
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { VizBar } from '../charts/VizBar.js';
import { barRenderer, histogramRenderer, layeredRenderer } from './renderers.js';
import { RENDERER_PROTOCOL_VERSION } from './types.js';
import { ABSENT, CHARTS, DOORS, callbacks, state, draw, box, read, shareElements, labelsOf, reset, resetAfterEach, type Mark } from './highlightedPart.coverage.helpers.js';
import { idNames } from '../primitives/idNames.js';

resetAfterEach();

// ── not live ──────────────────────────────────────────────────────────────────

describe('NOT LIVE — no input, no share element, and the labels are the totals', () => {
  const plain: Mark[] = [{ name: 'A', total: 4, sent: ABSENT }, { name: 'B', total: 2, sent: ABSENT }, { name: 'C', total: 0, sent: ABSENT }];
  const allNull = plain.map((m) => ({ ...m, sent: null }));

  it.each(CHARTS)('%s: with no option, a named field no row carries, or every cell null — the same markup, through every door', (chart) => {
    for (const door of DOORS) {
      const ordinary = draw(chart, door, plain, { field: null });
      const html = ordinary.root.innerHTML;
      expect(shareElements(ordinary.root)).toBe(0);
      expect(labelsOf(ordinary.svg)).toEqual(chart === 'bar' ? ['4', '2', '0'] : ['4', '2']);
      const a = read(chart, ordinary.svg, 0);
      expect(a).toMatchObject(chart === 'bar' ? { name: 'select A (4)', tips: ['click to select A', 'click to select A'] } : { name: 't 0–2 (4 rows)', tips: ['0–2 · 4 rows · click to select'] });
      expect(a.own.hasAttribute('fill-opacity')).toBe(false);
      expect(a.own.hasAttribute('stroke')).toBe(false);
      expect(ordinary.svg.getAttribute('aria-label')).toBe(chart === 'bar' ? 'count by category' : 'histogram of t');
      for (const marks of [plain, allNull]) {
        reset();
        expect(idNames(draw(chart, door, marks).root.innerHTML), `${door}`).toBe(idNames(html));
      }
      reset();
    }
  });

  it('bar props: `highlight` absent, empty, or naming no bar of this chart is an ordinary chart', () => {
    const data = [{ category: 'A', count: 4 }, { category: 'B', count: 2 }];
    const ordinary = render(<VizBar data={data} />).container.innerHTML;
    for (const highlight of [undefined, [], [{ category: 'Elsewhere', count: 1 }], [{ category: 'A', count: null as unknown as number }]]) {
      reset();
      expect(render(<VizBar data={data} highlight={highlight} />).container.innerHTML).toBe(ordinary);
    }
  });

  it('an EMPTY option names no field: `canHighlight` is false and the rows are not read, even a row with a key of that name', () => {
    for (const chart of CHARTS) {
      for (const door of ['renderer', 'frame'] as const) {
        const none = draw(chart, door, plain, { field: null });
        const html = none.root.innerHTML;
        reset();
        const empty = draw(chart, door, plain, { field: '' });
        expect(empty.canHighlight, `${chart} ${door}`).toBe(door === 'frame' && chart === 'histogram' ? true : false); // the frame's second layer is a point, which dims
        expect(shareElements(empty.root)).toBe(0);
        expect(idNames(empty.root.innerHTML)).toBe(idNames(html));
        reset();
      }
    }
    // a row that really has a key `''` is still not read: on the bar, the bin, and a layer of either
    const keyed = { bar: state([{ category: 'A', count: 4, '': 1 }], { category: 'category' }), histogram: state([{ x0: 0, x1: 2, count: 4, '': 1 }], { x: 't' }) };
    for (const chart of CHARTS) {
      const el = document.createElement('div');
      const mounted = (chart === 'bar' ? barRenderer : histogramRenderer)({ highlightCountField: '' }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() });
      mounted.update(keyed[chart]);
      expect(labelsOf(el), chart).toEqual(['4']);
      expect(shareElements(el), chart).toBe(0);
    }
  });
});

describe('BAR PROPS — the list by category', () => {
  it('bar props: two entries naming one bar — the FIRST is the one read (the rule `find` gives; the renderer sends one per row)', () => {
    const { container } = render(<VizBar data={[{ category: 'A', count: 4 }]} highlight={[{ category: 'A', count: 1 }, { category: 'A', count: 3 }]} />);
    expect(labelsOf(container)).toEqual(['1 of 4']);
    expect(container.querySelector('.vzf-barrect')!.getAttribute('aria-label')).toBe('select A (1 of 4 highlighted)');
  });
});

// ── capabilities ──────────────────────────────────────────────────────────────

describe('canHighlight — decided from the options, before any row exists', () => {
  const hello = (renderer: ReturnType<typeof barRenderer>) => renderer.mount(document.createElement('div'), { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() }).hello.capabilities.canHighlight;
  it.each([
    ['a named field', 'bright', true],
    ['an empty string', '', false],
    ['nothing', undefined, false],
  ] as const)('%s: bar, histogram, and a frame of either agree', (_name, field, can) => {
    const option = field === undefined ? {} : { highlightCountField: field };
    expect(hello(barRenderer(option))).toBe(can);
    expect(hello(histogramRenderer(option))).toBe(can);
    expect(hello(layeredRenderer({ layers: { a: { kind: 'bar', ...option } } }))).toBe(can);
    expect(hello(layeredRenderer({ layers: { a: { kind: 'histogram', ...option } } }))).toBe(can);
  });
  it('the option on a mark that draws no part promises nothing: a line or a box plot layer naming it stays false', () => {
    expect(hello(layeredRenderer({ layers: { a: { kind: 'line', highlightCountField: 'bright' } } }))).toBe(false);
    expect(hello(layeredRenderer({ layers: { a: { kind: 'boxplot', highlightCountField: 'bright' } } }))).toBe(false);
  });
});
