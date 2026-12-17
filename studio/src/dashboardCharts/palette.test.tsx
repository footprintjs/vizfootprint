// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { buildChart } from 'vizfootprint/dashboard-charts';
import { DashboardChart } from './index.js';

afterEach(cleanup);

const fields = { id: 'wait', title: 'Wait', measure: { field: 'delay' } };
const bar = { ...fields, goal: 'compare', category: { field: 'desk' }, aggregate: 'mean' } as const;
const bins = { ...fields, goal: 'distribution', bins: 1 } as const;
const names = ['H', 'A', 'G', 'B', 'F', 'C', 'E', 'D'];
const rows = names.map((shift, delay) => ({ shift, desk: 'North', delay: delay + 1 }));

it.each([bar, bins])('keeps each $goal group in the same colour across layouts', recipe => {
  const grouped = { ...recipe, group: { field: 'shift' } };
  const data = buildChart(grouped, rows);
  const both = (colorOf?: (name: string) => string) => <>
    <DashboardChart recipe={grouped} data={data} colorOf={colorOf} />
    <DashboardChart recipe={grouped} data={data} layout="plot" width={780} height={420} colorOf={colorOf} />
  </>;
  const { container, rerender } = render(both());
  const comparison = recipe.goal === 'compare';
  const panel = () => [...container.querySelectorAll<HTMLElement>(
    comparison ? 'td [aria-hidden] > div' : 'figure div[title]',
  )].map(mark => mark.style.background);
  const plot = () => names.map(name => comparison
    ? container.querySelector(`.vzf-barrect[aria-label^="North, ${name}:"]`)!.getAttribute('fill')
    : container.querySelector(`.vzf-histstep[data-group="${name}"]`)!.getAttribute('stroke'));

  // The HTML panel can also stand alone, so its matching CSS variable carries a light fallback.
  const themeInks = () => panel().map(ink => ink.replace(/, #[a-f0-9]{6}/, ''));
  expect(themeInks()).toEqual(plot());
  expect(panel()[names.indexOf('D')]).toContain('--vzf-group-yellow');
  expect(panel()[names.indexOf('G')]).toContain('--vzf-group-violet');
  const host = (name: string) => `var(--team-${name})`;
  rerender(both(host));
  expect(panel()).toEqual(names.map(host));
  expect(plot()).toEqual(names.map(host));
  rerender(both());
  expect(themeInks()).toEqual(plot());
  expect(panel()[0]).toContain('--vzf-group-red');
});

it('uses the exact ungrouped bar category and never asks for a category on a plain bin', () => {
  const desk = ' North  East ';
  const colorOf = vi.fn(() => 'teal');
  const { container, rerender } = render(<DashboardChart recipe={bar}
    data={buildChart(bar, [{ desk, delay: 1 }])} colorOf={colorOf} />);
  expect(colorOf).toHaveBeenCalledWith(desk);
  expect(container.querySelector<HTMLElement>('td [aria-hidden] > div')!.style.background).toBe('teal');
  colorOf.mockClear();
  rerender(<DashboardChart recipe={bins} data={buildChart(bins, rows)} colorOf={colorOf} />);
  expect(colorOf).not.toHaveBeenCalled();
  expect(container.querySelector<HTMLElement>('figure div[title]')!.style.background).toContain('--vzf-brand');
});
