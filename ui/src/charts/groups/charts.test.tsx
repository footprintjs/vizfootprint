// @vitest-environment jsdom
/**
 * The grouped bar and the overlaid histogram used as React charts by
 * themselves, with no renderer or frame around them: an empty band, an
 * exclude-set, notes drawn in the chart's own margin, bins without row ids.
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { selectionForView } from '../../contract/selection.js';
import { VizBar } from '../VizBar.js';
import { VizHistogram } from '../VizHistogram.js';

const BARS = [
  { category: 'East', group: '2023', count: 5 },
  { category: 'East', group: '2024', count: 12 },
];

describe('a grouped bar chart by itself', () => {
  it('leaves a band its frame names and no row fills empty: no bar and no pointer target', () => {
    const { container } = render(<VizBar data={BARS} groupField="year" domain={{ categories: ['East', 'South'] }} />);
    expect(container.querySelectorAll('rect.vzf-mark-hit')).toHaveLength(1);
    expect(container.querySelectorAll('rect.vzf-barrect')).toHaveLength(2);
    expect([...container.querySelectorAll('text.vzf-tick')].map((t) => t.textContent)).toContain('South');
  });

  it('says every bar of an excluded category is excluded', () => {
    const excluded = selectionForView([{ viewId: 'bar', field: 'category', kind: 'match', value: { values: ['East'], exclude: true } }], 'bar');
    const { container } = render(<VizBar viewId="bar" data={BARS} field="category" groupField="year" selection={excluded} />);
    expect([...container.querySelectorAll('rect.vzf-barrect')].map((bar) => bar.getAttribute('aria-label'))).toEqual(['East, 2023: 5 — selects East — excluded', 'East, 2024: 12 — selects East — excluded']);
  });

  it('draws the rows it cannot draw as a note in its own margin, and says it in its name, with no warning list above it', () => {
    const { container } = render(<VizBar data={[...BARS, { category: 'East', group: null, count: 1 }]} groupField="year" />);
    expect(container.querySelector('text.vzf-group-note')!.textContent).toBe('1 bar has no value in "year" and is not drawn.');
    expect(container.querySelector('svg.vzf-bar')!.getAttribute('aria-label')).toBe('count by category, grouped by year: 2023 and 2024 — 1 bar has no value in "year" and is not drawn.');
  });
});

describe('an overlaid histogram by itself', () => {
  it('draws bins handed with no row ids, which no hover reaches', () => {
    const { container } = render(<VizHistogram data={[{ x0: 0, x1: 1, count: 2, group: 'a' }, { x0: 0, x1: 1, count: 3, group: 'b' }]} groupField="kind" />);
    expect(container.querySelectorAll('path.vzf-histstep')).toHaveLength(2);
    expect(container.querySelector('rect.vzf-hist-hit')!.getAttribute('aria-label')).toBe('value 0–1 (a: 2 rows, b: 3 rows)');
  });
});
