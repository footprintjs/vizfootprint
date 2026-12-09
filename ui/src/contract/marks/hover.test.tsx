// @vitest-environment jsdom
/**
 * THE SHARED HOVER WORKS FROM THE DOOR'S OUTPUT, with no second pass: each mark
 * lists its rows, so a chart mounted directly and a renderer handed the marks
 * as rows draw the hover and say it by the same rule (`../../charts/hover`).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { VizBar, VizHistogram, VizScatter, hoverPort } from '../../charts/index.js';
import { barRenderer, histogramRenderer } from '../renderers.js';
import { polyfillPointerEvent } from '../pointerEvent.coverage.helpers.js';
import { mount, spies, stateOf } from '../hover.coverage.helpers.js';
import { barMarks, barRows, histogramMarks, histogramRows, pointMarks } from './index.js';

polyfillPointerEvent();
afterEach(() => {
  document.body.replaceChildren();
});

const ROWS = [
  { id: 'a', kind: 'cat', w: 1, h: 10 },
  { id: 'b', kind: 'dog', w: 2, h: 20 },
  { id: 'c', kind: 'cat', w: 9, h: 30 },
];

describe('hover from the rows each mark lists', () => {
  it('a bar mounted directly: one of its two rows hovered is "some"', () => {
    const { marks } = barMarks({ rows: ROWS, encodings: { category: 'kind' } });
    const { container } = render(<VizBar data={marks} field="kind" hover={hoverPort(['a'])} />);
    const bars = [...container.querySelectorAll('.vzf-barrect')];
    expect(bars.map((b) => b.getAttribute('data-hovered'))).toEqual(['some', null]);
    expect(bars[0]!.getAttribute('aria-label')).toMatch(/ — 1 of 2 rows hovered$/);
  });

  it('the bar renderer handed `barRows`: the same look, and the pointer says the bar’s rows', () => {
    const callbacks = spies();
    const { el, mounted } = mount(barRenderer(), 'v', callbacks);
    const encodings = { category: 'kind' };
    mounted.update(stateOf('v', barRows(barMarks({ rows: ROWS, encodings }).marks, encodings), encodings, ['a', 'c']));
    const bar = el.querySelector('.vzf-barrect')!;
    expect(bar.getAttribute('data-hovered')).toBe('all');
    fireEvent.pointerEnter(el.querySelector('.vzf-barrect')!);
    expect(callbacks.hover.mock.calls.at(-1)).toEqual([['a', 'c']]);
  });

  it('a histogram’s bins, typed as rows, are its renderer’s rows', () => {
    const callbacks = spies();
    const { el, mounted } = mount(histogramRenderer(), 'v', callbacks);
    const encodings = { x: 'w' };
    mounted.update(stateOf('v', histogramRows(histogramMarks({ rows: ROWS, encodings, buckets: 2 }).marks), encodings, ['c']));
    expect([...el.querySelectorAll('.vzf-histbar')].map((b) => b.getAttribute('data-hovered'))).toEqual([null, 'all']);
    const direct = render(<VizHistogram data={histogramMarks({ rows: ROWS, encodings, buckets: 2 }).marks} field="w" hover={hoverPort(['a'])} />);
    expect([...direct.container.querySelectorAll('.vzf-histbar')].map((b) => b.getAttribute('data-hovered'))).toEqual(['some', null]);
  });

  it('a scatter point lists its one row', () => {
    const { marks } = pointMarks({ rows: ROWS, encodings: { x: 'w', y: 'h' } });
    const { container } = render(<VizScatter data={marks} xField="w" yField="h" hover={hoverPort(['b'])} />);
    expect([...container.querySelectorAll('[data-hovered]')].length).toBe(1);
  });
});
