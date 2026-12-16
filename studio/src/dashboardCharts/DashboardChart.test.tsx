// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { buildChart, type ChartRecipe } from 'vizfootprint/dashboard-charts';
import { DashboardChart } from './index.js';

afterEach(cleanup);

const measure = { field: 'wait', unit: 'ms', label: 'Wait' };
const group = { field: 'region', label: 'Region' };
const comparison = {
  goal: 'compare', title: 'Wait by desk', id: 'queue', aggregate: 'mean',
  category: { field: 'desk' }, measure,
} as const;
const distribution = {
  goal: 'distribution', title: 'Distribution of wait times', id: 'waitHistogram', bins: 2, measure,
} as const;
const correlation = {
  goal: 'correlation', title: 'Relationship between measures', id: 'pairs',
  fields: [measure, { field: 'staff' }],
} as const;
const source = [
  { desk: 'A', region: 'North', wait: 2, staff: 4 },
  { desk: 'A', region: 'North', wait: 4, staff: 3 },
  { desk: 'A', region: 'South', wait: 6, staff: 2 },
  { desk: 'B', region: 'South', wait: 0, staff: 5 },
  { desk: 'B', region: 'North', wait: null, staff: 2 },
];

describe('DashboardChart · visual and tabular measurements on the same reading', () => {
  it('keeps metrics separate from observation counts and omits missing values entirely', () => {
    const recipe = { ...comparison, group };
    const data = buildChart(recipe, source);
    const before = JSON.stringify(data);
    render(<DashboardChart data={data} recipe={recipe} />);
    const figure = screen.getByRole('figure', { name: recipe.title });
    expect(figure.dataset).toMatchObject({ vzf: 'dashboard-chart', chartId: 'queue', goal: 'compare' });
    expect(screen.getByText('Wait (ms) · Mean by desk · Grouped by Region')).toBeTruthy();
    expect(screen.getByText('4 of 5 rows used · 1 omitted')).toBeTruthy();
    expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['desk / Region', 'Wait (ms)', 'Rows']);
    expect(screen.getAllByRole('rowheader').map(h => h.textContent)).toEqual(['ANorth', 'ASouth', 'BSouth']);
    expect(screen.getAllByRole('cell').map(c => c.textContent)).toEqual(['3', '2', '6', '1', '0', '1']);
    const bars = Array.from(figure.querySelectorAll<HTMLElement>('td [aria-hidden] > div'));
    expect(bars.map(b => b.style.width)).toEqual(['50%', '100%', '0%']);
    expect(bars[0]!.style.background).not.toEqual(bars[1]!.style.background);
    expect(bars[1]!.style.background).toEqual(bars[2]!.style.background);
    expect(screen.queryByRole('button')).toBeNull();
    expect(JSON.stringify(data)).toBe(before);
  });

  it('preserves genuine zeros, literal labels and ungrouped totals', () => {
    const recipe = { ...comparison, aggregate: 'observed' } as const;
    const data = buildChart(recipe, [{ desk: '<img>', wait: 0 }]);
    const { container, rerender } = render(<DashboardChart data={data} recipe={recipe} />);
    expect(screen.getByText('Wait (ms) · Observed by desk')).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: '<img>' })).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector<HTMLElement>('td [aria-hidden] > div')!.style.width).toBe('0%');
    const sum = { ...comparison, aggregate: 'sum' } as const;
    rerender(<DashboardChart data={buildChart(sum, source)} recipe={sum} />);
    expect(screen.getByText('Wait (ms) · Sum by desk')).toBeTruthy();
    expect(screen.getByRole('cell', { name: '12' })).toBeTruthy();
  });

  it('shortens repeating decimals without hiding differences, rounding tiny values to zero or changing widths', () => {
    const recipe = { ...comparison, aggregate: 'observed' } as const;
    const exact = [1240 + 2 / 3, 1.0001, 1.0002, 1, 1 / 3, 1 / 3, Number.MIN_VALUE, 3.4567e-19];
    const rows = exact.map((wait, desk) => ({ desk, wait }));
    const data = buildChart(recipe, rows);
    const { container } = render(<DashboardChart data={data} recipe={recipe} />);
    const cells = [...container.querySelectorAll<HTMLTableCellElement>('td[title]')];
    expect(cells.map(cell => cell.title.replaceAll(',', ''))).toEqual(exact.map(String));
    expect(cells.map(cell => cell.textContent)).toEqual([
      '≈ 1,240.667', '1.0001', '1.0002', '1', '≈ 0.333', '≈ 0.333', '5e-324', '≈ 3.46e-19',
    ]);
    expect(cells[0]!.querySelector<HTMLElement>('[aria-hidden] > div')!.style.width).toBe('100%');
  });

  it('counts in thousands as the charts do, and keeps a bin’s edge, a place, in plain digits', () => {
    const many = Array.from({ length: 2300 }, (_, i) => ({ desk: 'A', wait: i < 1200 ? i + 819 : null, staff: i }));
    const { container, rerender } = render(<DashboardChart data={buildChart(comparison, many)} recipe={comparison} />);
    expect(screen.getByText('1,200 of 2,300 rows used · 1,100 omitted')).toBeTruthy();
    expect(screen.getAllByRole('cell').map(c => c.textContent)).toEqual(['1,418.5', '1,200']);
    const one = { ...distribution, bins: 1 };
    rerender(<DashboardChart data={buildChart(one, many)} recipe={one} />);
    expect(screen.getByText('Rows per bin · Scale 0–1,200')).toBeTruthy();
    expect(container.querySelector<HTMLElement>('[title]')!.title).toMatch(/^\[\d+, \d+\] · 1,200$/);
    fireEvent.click(screen.getByText('Bin counts'));
    expect(screen.getByRole('cell').textContent).toBe('1,200');
    rerender(<DashboardChart data={buildChart(correlation, many)} recipe={correlation} />);
    expect(screen.getAllByText('n = 1,200')).toHaveLength(3);
    expect(screen.getAllByText('1,100 omitted')).toHaveLength(3);
  });

  it('groups histograms on common edges and a common scale', () => {
    const recipe = { ...distribution, group };
    const data = buildChart(recipe, [...source, { desk: 'B', region: 'North', wait: 5, staff: 1 }]);
    const { container } = render(<DashboardChart data={data} recipe={recipe} />);
    expect(screen.getByText('Distribution of Wait (ms) · Grouped by Region')).toBeTruthy();
    expect(screen.getByText('Rows per bin · Scale 0–2')).toBeTruthy();
    expect(screen.getByText('5 of 6 rows used · 1 omitted')).toBeTruthy();
    expect(Array.from(container.querySelectorAll<HTMLElement>('[title]')).map(b => [b.title, b.style.height]))
      .toEqual([['[0, 3) · 1', '50%'], ['[3, 6] · 2', '100%'], ['[0, 3) · 1', '50%'], ['[3, 6] · 1', '50%']]);
    for (const name of ['North', 'South']) {
      fireEvent.click(screen.getByText(`Bin counts for ${name}`));
      const table = screen.getByRole('table', { name });
      expect(table.closest('details')!.open).toBe(true);
      expect(within(table).getAllByRole('rowheader').map(h => h.textContent)).toEqual(['0 to under 3', '3 to and including 6']);
      expect(within(table).getAllByRole('cell').map(c => c.textContent)).toEqual(name === 'North' ? ['1', '2'] : ['1', '1']);
    }
  });

  it('keeps adjacent non-integer bin bounds distinct and exposes zeros on the last inclusive interval', () => {
    const low = 32000.000000000004;
    const high = 32000.000000000007;
    const one = { ...distribution, bins: 1 };
    const data = buildChart(one, [{ wait: low }, { wait: high }]);
    const { rerender } = render(<DashboardChart data={data} recipe={one} />);
    fireEvent.click(screen.getByText('Bin counts'));
    expect(screen.getByRole('table', { name: one.title })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: `${low} to and including ${high}` })).toBeTruthy();
    const split = { ...distribution, group };
    const groups = buildChart(split, [{ wait: -2, region: 'A' }, { wait: 0, region: 'B' }, { wait: 2, region: 'B' }]);
    rerender(<DashboardChart data={groups} recipe={split} />);
    expect(screen.getByTitle('[0, 2] · 0').style.height).toBe('0%');
    expect(screen.getByTitle('[0, 2] · 2').style.height).toBe('100%');
    fireEvent.click(screen.getByText('Bin counts for A'));
    expect(within(screen.getByRole('table', { name: 'A' })).getByRole('cell', { name: '0' })).toBeTruthy();
  });

  it('shows signed Pearson coefficients, pair-specific counts, omissions and a keyboard-scrollable matrix', () => {
    const data = buildChart(correlation, source);
    const { rerender } = render(<DashboardChart data={data} recipe={correlation} />);
    expect(screen.getByText('4 of 5 rows contributed to at least one pair of distinct fields · 1 omitted')).toBeTruthy();
    expect(screen.getByRole('region', { name: correlation.title }).tabIndex).toBe(0);
    expect(screen.getAllByRole('rowheader').map(h => h.textContent)).toEqual(['Wait (ms)', 'staff']);
    expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Field', 'Wait (ms)', 'staff']);
    expect(screen.getAllByText('r = -1')).toHaveLength(2);
    expect(screen.getAllByText('r = +1')).toHaveLength(2);
    expect(screen.getAllByText('n = 4')).toHaveLength(3);
    expect(screen.getAllByText('1 omitted')).toHaveLength(3);
    expect(screen.getByText('n = 5')).toBeTruthy();
    const cells = screen.getAllByRole('cell');
    expect(cells[0]!.style.backgroundColor).not.toBe(cells[1]!.style.backgroundColor);
    const independent = buildChart(correlation, [{ wait: 0, staff: 1 }, { wait: 1, staff: 0 }, { wait: 2, staff: 1 }]);
    rerender(<DashboardChart data={independent} recipe={correlation} />);
    expect(screen.getAllByText('r = 0')).toHaveLength(2);
  });

  it('does not turn undefined correlations into zeros or rounded coefficients into perfect fits', () => {
    const recipe = { ...correlation, fields: [...correlation.fields, { field: 'constant' }, { field: 'wide' }, { field: 'missing' }] };
    const data = buildChart(recipe, [
      { wait: 1, staff: 1, constant: 4, wide: -1e308 },
      { wait: 2, staff: 2, constant: 4, wide: 0 },
      { wait: 3, staff: 3.001, constant: 4, wide: 1e308 },
    ]);
    if (data.goal !== 'correlation') throw new Error('expected a matrix');
    const { rerender } = render(<DashboardChart data={data} recipe={recipe} />);
    const near = String(data.cells[1]!.r);
    expect(screen.getAllByText('r = +' + near)).toHaveLength(2);
    expect(screen.getAllByText('r = +' + near)[0]!.title).toBe(near);
    for (const reason of ['No variation', 'Too few pairs', 'Outside numeric range']) {
      expect(screen.getAllByText(reason).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText('r = 0')).toBeNull();
    const cells = data.cells.map(cell => ({ ...cell, reason: undefined }));
    rerender(<DashboardChart data={{ ...data, cells }} recipe={recipe} />);
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThan(0);
    const measured = buildChart(correlation, [{ wait: 1, staff: 1 }, { wait: 2, staff: 3 }, { wait: 3, staff: 2.5 }]);
    rerender(<DashboardChart data={measured} recipe={correlation} />);
    expect(screen.getAllByText(/^r ≈ [+]/)).toHaveLength(2);
  });

  it('retires a stale result when names, units, group, goal or interpretation changes', () => {
    const data = buildChart(comparison, source);
    const { rerender } = render(<DashboardChart data={data} recipe={comparison} />);
    const mismatched: ChartRecipe[] = [
      { ...comparison, id: 'different' }, { ...comparison, title: 'changed' },
      { ...comparison, measure: { ...measure, unit: 'ns' } }, { ...comparison, measure: { ...measure, label: 'Age' } },
      { ...comparison, group }, { ...comparison, aggregate: 'sum' }, { ...comparison, category: group },
      { ...distribution, id: comparison.id, title: comparison.title }, { ...correlation, id: comparison.id, title: comparison.title },
    ];
    for (const recipe of mismatched) {
      rerender(<DashboardChart data={data} recipe={recipe} />);
      expect(screen.getByRole('status').textContent).toBe('The measurements do not match this chart.');
      expect(screen.queryByRole('figure')).toBeNull();
    }
    const pairs = buildChart(correlation, source);
    rerender(<DashboardChart data={pairs} recipe={{ ...comparison, id: correlation.id, title: correlation.title }} />);
    expect(screen.queryByRole('figure')).toBeNull();
    rerender(<DashboardChart data={pairs} recipe={{ ...correlation, fields: [...correlation.fields].reverse() }} />);
    expect(screen.queryByRole('figure')).toBeNull();
    rerender(<DashboardChart data={pairs} recipe={{ ...correlation, fields: [...correlation.fields, group] }} />);
    expect(screen.queryByRole('figure')).toBeNull();
    const bins = buildChart(distribution, source);
    rerender(<DashboardChart data={bins} recipe={{ ...distribution, bins: 4 }} />);
    expect(screen.queryByRole('figure')).toBeNull();
    rerender(<DashboardChart data={bins} recipe={{ ...comparison, id: distribution.id, title: distribution.title }} />);
    expect(screen.queryByRole('figure')).toBeNull();
  });
});
