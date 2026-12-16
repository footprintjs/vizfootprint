// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VizBar, type BarDatum } from './VizBar.js';
import { hoverPort } from './hover/index.js';

afterEach(cleanup);

const measurement: BarDatum = { category: 'East', count: 7312, rowIds: ['a'] };

describe('the value of a bar and the number of rows it represents', () => {
  it('keeps the same plotted measurement and selection while reporting the one hovered row', () => {
    const onEmit = vi.fn();
    const hover = hoverPort(['a']);
    const { container, rerender } = render(<VizBar data={[measurement]} hover={hover} onEmit={onEmit} />);
    const bar = container.querySelector('.vzf-barrect')!;
    const height = bar.getAttribute('height');
    expect(bar.getAttribute('aria-label')).toBe('select East (7,312) — at least 1 of 7,312 rows hovered');
    expect(bar.getAttribute('data-hovered')).toBe('some');
    rerender(<VizBar data={[{ ...measurement, rowCount: 1 }]} hover={hover} onEmit={onEmit} />);
    expect(bar.getAttribute('height')).toBe(height);
    expect(bar.getAttribute('aria-label')).toBe('select East (7,312) — hovered');
    expect(bar.getAttribute('data-hovered')).toBe('all');
    expect(bar.querySelector('title')!.textContent).toBe('click to select East · hovered');
    expect(onEmit).not.toHaveBeenCalled();
    fireEvent.click(bar);
    expect(onEmit).toHaveBeenCalledWith(expect.objectContaining({ rawValue: 'East' }));
  });

  it('distinguishes a grouped measurement with unlisted rows from its counted sibling', () => {
    const data = [{ ...measurement, group: 'A', rowCount: 4 }, { ...measurement, group: 'B', count: 3 }];
    const { container } = render(<VizBar data={data} groupField="period" hover={hoverPort(['a'])} />);
    expect([...container.querySelectorAll('.vzf-barrect')].map(bar => bar.getAttribute('aria-label'))).toEqual([
      'East, A: 7,312 — selects East — at least 1 of 4 rows hovered',
      'East, B: 3 — selects East — at least 1 of 3 rows hovered',
    ]);
  });

  it('never undercounts listed rows, including repeated IDs and rows without an ID', () => {
    const data = [{ ...measurement, rowCount: 0, rowIds: ['a', 'a', undefined] }];
    const { container } = render(<VizBar data={data} hover={hoverPort(['a'])} />);
    expect(container.querySelector('.vzf-barrect')!.getAttribute('aria-label')).toBe('select East (7,312) — 2 of 3 rows hovered');
  });

  it.each([-1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])('keeps ordinary count semantics for invalid rowCount %s', rowCount => {
    const { container } = render(<VizBar data={[{ ...measurement, rowCount }]} hover={hoverPort(['a'])} />);
    expect(container.querySelector('.vzf-barrect')!.getAttribute('aria-label')).toBe('select East (7,312) — at least 1 of 7,312 rows hovered');
  });
});
