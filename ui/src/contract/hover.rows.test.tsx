// @vitest-environment jsdom
/**
 * A MARK'S HOVER IS COUNTED IN ROWS, through the renderer factories: the cases
 * the review of the first cut found, where a mark read as "all hovered" while
 * some of its rows were not.
 *
 * | case                                                        | before                                   | after                                                     |
 * |-------------------------------------------------------------|------------------------------------------|-----------------------------------------------------------|
 * | line dot over rows {a} {b} {no id}, hover [a b]             | `(3 rows) · all 2 rows hovered`, solid   | `· 2 of 3 rows hovered`, `some` (dashed)                   |
 * | line dot over two rows sharing id a, hover [a]              | `hovered` (one id)                       | `· all 2 rows hovered`, `all`; it says `['a']` once        |
 * | line dot over rows {a} {a} {b}, hover [a]                   | `1 of 2 rows hovered`                    | `· 2 of 3 rows hovered`                                    |
 * | histogram bin of count 14 listing 2 ids, both hovered       | `all 2 rows hovered`, solid              | `at least 2 of 14 rows hovered`, `some`                    |
 * | bar of count 14 listing 2 ids, both hovered                 | `all 2 rows hovered`, solid              | `at least 2 of 14 rows hovered`, `some`                    |
 * | line path, some of its rows hovered                         | widened only — the same as all           | widened AND long-dashed (`some`); its title says K of N    |
 * | line path, every row hovered                                | widened                                  | widened, solid (`all`); its title says all N               |
 * | line series button, hovered                                 | name unchanged                           | `Select series x — 2 of 4 rows hovered`                    |
 * | ids 1 (number) and '1' (string), hover ['1']                | only the '1' row (a later cut)           | both: one reading of a row id, `1` is `'1'`; `'01'` is not |
 * | VizLine used directly, a point listing no rows beside one    | `hovered`, solid (one id counted)        | `at least 1 of 2 rows hovered`, `some`                     |
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { VizLine, hoverPort } from '../charts/index.js';
import { barRenderer, histogramRenderer, lineRenderer, scatterRenderer } from './renderers.js';
import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';
import { mount, spies, stateOf } from './hover.coverage.helpers.js';
import type { RenderRow, Renderer } from './types.js';

polyfillPointerEvent();
afterEach(() => {
  document.body.replaceChildren();
});

const LINE = { x: 't', y: 'v', color: 's' } as const;

function draw(renderer: Renderer, rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, hover: readonly string[]) {
  const callbacks = spies();
  const { el, mounted } = mount(renderer, 'v', callbacks);
  mounted.update(stateOf('v', rows, encodings, hover));
  return { el, callbacks };
}
const line = (rows: readonly RenderRow[], hover: readonly string[]) => draw(lineRenderer({ selectSeries: true, legend: false }), rows, LINE, hover);
const dot = (el: HTMLElement, i = 0) => {
  const d = el.querySelectorAll('circle.vzf-line-dot')[i]!;
  return { look: d.getAttribute('data-hovered'), title: d.querySelector('title')!.textContent! };
};

describe('a mark is "all hovered" only when every one of its rows is', () => {
  it('a line dot over rows {a} {b} {no id}, hover [a b]: 2 of 3, dashed', () => {
    const { el } = line([{ id: 'a', t: 0, v: 1, s: 'x' }, { id: 'b', t: 0, v: 2, s: 'x' }, { t: 0, v: 3, s: 'x' }], ['a', 'b']);
    expect(dot(el)).toEqual({ look: 'some', title: '0 · x · mean v 2 (3 rows) · 2 of 3 rows hovered' });
  });

  it('a line dot over two rows that share id a, hover [a]: all 2 rows; it says a once', () => {
    const { el, callbacks } = line([{ id: 'a', t: 0, v: 1, s: 'x' }, { id: 'a', t: 0, v: 3, s: 'x' }], ['a']);
    expect(dot(el)).toEqual({ look: 'all', title: '0 · x · mean v 2 (2 rows) · all 2 rows hovered' });
    fireEvent.pointerEnter(el.querySelector('circle.vzf-line-dot')!);
    expect(callbacks.hover.mock.calls).toEqual([[['a']]]);
  });

  it('a line dot over rows {a} {a} {b}, hover [a]: 2 of 3', () => {
    const { el } = line([{ id: 'a', t: 0, v: 1, s: 'x' }, { id: 'a', t: 0, v: 2, s: 'x' }, { id: 'b', t: 0, v: 3, s: 'x' }], ['a']);
    expect(dot(el)).toEqual({ look: 'some', title: '0 · x · mean v 2 (3 rows) · 2 of 3 rows hovered' });
  });

  it('a chart used directly: a line point that lists no rows still counts as a row, so its dot is never "all"', () => {
    const { container } = render(<VizLine data={[{ at: 0, value: 1, rowIds: ['a'] }, { at: 0, value: 3 }]} hover={hoverPort(['a'])} />);
    const d = container.querySelector('circle.vzf-line-dot')!;
    expect(d.getAttribute('data-hovered')).toBe('some');
    expect(d.querySelector('title')!.textContent).toMatch(/ · at least 1 of 2 rows hovered$/);
  });

  it.each([
    ['histogram', histogramRenderer(), { x: 't' }, { x0: 0, x1: 2, count: 14, rowIds: ['r1', 'r2'] }, '.vzf-histbar', '.vzf-hist-hit'],
    ['bar', barRenderer(), { category: 'region' }, { region: 'East', count: 14, rowIds: ['r1', 'r2'] }, '.vzf-barrect', '.vzf-barrect'],
  ] as const)('a %s mark of count 14 listing 2 ids, both hovered: it says only what its list shows', (_kind, renderer, encodings, row, drawnAs, namedAs) => {
    const { el } = draw(renderer, [row], encodings, ['r1', 'r2']);
    expect(el.querySelector(drawnAs)!.getAttribute('data-hovered')).toBe('some');
    expect(el.querySelector(namedAs)!.getAttribute('aria-label')).toMatch(/ — at least 2 of 14 rows hovered$/);
  });
});

describe('a partly hovered line path looks and reads different from a fully hovered one', () => {
  const ROWS: readonly RenderRow[] = [
    { id: 'a', t: 0, v: 1, s: 'x' },
    { id: 'b', t: 1, v: 2, s: 'x' },
    { id: 'c', t: 2, v: 3, s: 'x' },
    { t: 3, v: 4, s: 'x' },
    { id: 'd', t: 0, v: 2, s: 'y' },
    { id: 'e', t: 1, v: 1, s: 'y' },
  ];
  const path = (el: HTMLElement, i: number) => el.querySelectorAll('path.vzf-line-path')[i]!;

  it('some: dashed (data-hovered="some"), and its title and its series button say 2 of 4', () => {
    const { el } = line(ROWS, ['a', 'b']);
    expect(path(el, 0).getAttribute('data-hovered')).toBe('some');
    expect(path(el, 0).querySelector('title')!.textContent).toBe('x · 2 of 4 rows hovered');
    expect(el.querySelectorAll('g.vzf-line-series[role="button"]')[0]!.getAttribute('aria-label')).toBe('Select series x — 2 of 4 rows hovered');
    // the other series is untouched: no attribute, no title, its own name
    expect(path(el, 1).getAttribute('data-hovered')).toBeNull();
    expect(path(el, 1).querySelector('title')).toBeNull();
    expect(el.querySelectorAll('g.vzf-line-series[role="button"]')[1]!.getAttribute('aria-label')).toBe('Select series y');
  });

  it('all: solid (data-hovered="all"), and its title and button say all 2 rows', () => {
    const { el } = line(ROWS, ['d', 'e']);
    expect(path(el, 1).getAttribute('data-hovered')).toBe('all');
    expect(path(el, 1).querySelector('title')!.textContent).toBe('y · all 2 rows hovered');
    expect(el.querySelectorAll('g.vzf-line-series[role="button"]')[1]!.getAttribute('aria-label')).toBe('Select series y — all 2 rows hovered');
  });

  it('the stylesheet draws "some" on a path differently from "all": a dash, beside the width both wear', () => {
    const css = readFileSync(process.cwd().endsWith('/ui') ? 'src/styles.css' : 'ui/src/styles.css', 'utf8');
    expect(css).toMatch(/\.vzf-line-path\.vzf-hovered \{\s*outline: none;\s*stroke-width: 3\.5;\s*\}/);
    expect(css).toMatch(/\.vzf-line-path\.vzf-hovered\[data-hovered='some'\] \{\s*stroke-dasharray: 10 4;\s*\}/);
  });
});

describe('row ids 1 and "1" are one row, and "01" another — one reading of a row id (`rowIdText`)', () => {
  it('a scatter: hover ["1"] reaches the number row and the text row; "01" names neither', () => {
    const { el, callbacks } = draw(scatterRenderer(), [{ id: 1, t: 0, v: 1 }, { id: '1', t: 1, v: 2 }, { id: '01', t: 2, v: 3 }], { x: 't', y: 'v' }, ['1']);
    const dots = el.querySelectorAll('circle.vzf-dot');
    expect([...dots].map((d) => d.getAttribute('data-hovered'))).toEqual(['all', 'all', null]);
    fireEvent.pointerEnter(dots[0]!);
    fireEvent.pointerEnter(dots[2]!);
    expect(callbacks.hover.mock.calls).toEqual([[['1']], [['01']]]);
  });

  it('a bar listing [1, "1"]: hover ["1"] is all 2 rows, and it says "1" once', () => {
    const { el, callbacks } = draw(barRenderer(), [{ region: 'East', count: 2, rowIds: [1, '1'] }], { category: 'region' }, ['1']);
    expect(el.querySelector('.vzf-barrect')!.getAttribute('aria-label')).toMatch(/ — all 2 rows hovered$/);
    fireEvent.pointerEnter(el.querySelector('.vzf-barrect')!);
    expect(callbacks.hover.mock.calls).toEqual([[['1']]]);
  });

  it('a host whose hover lists the number 1 lights the row named 1', () => {
    const { el } = draw(scatterRenderer(), [{ id: 1, t: 0, v: 1 }, { id: 2, t: 1, v: 2 }], { x: 't', y: 'v' }, [1] as unknown as string[]);
    expect([...el.querySelectorAll('circle.vzf-dot')].map((d) => d.getAttribute('data-hovered'))).toEqual(['all', null]);
  });
});
