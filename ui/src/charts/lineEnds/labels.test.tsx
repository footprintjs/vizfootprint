// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { VizLine } from '../VizLine.js';
import { LineEndLabels, lineEndLabels } from './labels.js';

// Case                            | Ordinary line         | endLabels
// Named ends at the right edge    | Tooltip and legend    | Full caption inside the plot if it fits
// Same end or very long name      | Same plotted marks    | Deterministic omission, full name in description
// Isolated point with dots hidden | No drawn point        | Previous drawn run, or no label
// Band gap or resized plot        | Same axes and marks   | Recompute captions from current runs and bounds
const identity = (v: number) => v;
const plot = { left: 0, right: 200, top: 0, bottom: 100 };
const point = (at: number, mean: number) => ({ at, mean });

it('places equal ends in drawing order and withholds a caption that cannot fit', () => {
  const runs = [[point(200, 35)]];
  const input = [{ name: 'East', runs }, { name: 'West', runs }, { name: 'A very long series name that cannot fit', runs }];
  const labels = lineEndLabels(input, true, identity, identity, plot);
  expect(labels.map(label => label.name)).toEqual(input.map(s => s.name));
  expect(labels[0]!.caption!.x + labels[0]!.caption!.width).toBeLessThan(200);
  expect(labels.slice(1).map(label => label.caption)).toEqual([undefined, undefined]);
  expect(lineEndLabels(input.slice().reverse(), true, identity, identity, plot)[1]!.caption).toBeDefined();
});

it('uses the latest drawn run, even when a later isolated point has its marker hidden', () => {
  const first = [point(30, 40), point(80, 40)];
  const last = [point(170, 75)];
  const input = [{ name: 'Kept', runs: [first, last] }, { name: 'Only', runs: [last] },
    { name: 'Empty', runs: [] }, { runs: [first] }, { name: '   ', runs: [first] }];
  expect(lineEndLabels(input, false, identity, identity, plot)).toEqual(
    lineEndLabels([{ name: 'Kept', runs: [first] }], false, identity, identity, plot));
  expect(lineEndLabels(input, true, identity, identity, plot).map(label => label.name)).toEqual(['Kept', 'Only']);
});

it('preserves the ordinary SVG and describes hidden named ends independently of the legend', () => {
  const data = ['North', 'South'].flatMap(series => [1, 2, 3].map(at => ({ series, at, value: at })));
  const draw = (endLabels?: boolean) => renderToStaticMarkup(
    <VizLine data={data} width={190} height={200} legend={['South']} endLabels={endLabels} />);
  expect(draw(false)).toBe(draw());
  const root = document.createElement('div');
  root.innerHTML = draw(true);
  expect(root.querySelector('svg')!.getAttribute('aria-description')).toBe('Series in legend: South. Named line series: North, South');
  expect([...root.querySelectorAll('.vzf-line-end-label')].map(el => el.textContent)).toEqual(['North']);
  const caption = root.querySelector<SVGTextElement>('.vzf-line-end-label')!;
  expect(caption.style.pointerEvents).toBe('none');
  expect(caption.getAttribute('text-anchor')).toBe('middle');
  const group = caption.parentElement!;
  expect(group.getAttribute('pointer-events')).toBe('none');
  expect(group.getAttribute('aria-hidden')).toBe('true');
  expect(root.querySelectorAll('.vzf-line-dot')).toHaveLength(6);
});


it('updates the visible captions and accessible names when the chart or rows change', () => {
  const data = ['A', 'A name longer than the narrow plotting area'].flatMap((series, index) =>
    [1, 2, 3].map(at => ({ series, at, value: index * 5 + at })));
  const draw = (width: number, rows: typeof data) => <VizLine endLabels legend={false} data={rows} width={width} height={200} />;
  const { container, rerender } = render(draw(180, data));
  const names = () => [...container.querySelectorAll('.vzf-line-end-label')].map(el => el.textContent);
  expect(names()).toEqual(['A']);
  expect(container.querySelector('svg')!.getAttribute('aria-description')).toContain(data[3]!.series);
  rerender(draw(520, data));
  expect(names()).toEqual(['A', data[3]!.series]);
  rerender(draw(520, data.filter(p => p.series === 'A')));
  expect(names()).toEqual(['A']);
  expect(container.querySelector('svg')!.getAttribute('aria-description')).toBe('Named line series: A');
  rerender(draw(520, data.map(p => ({ ...p, series: '' }))));
  expect(names()).toEqual([]);
  expect(container.querySelector('svg')!.hasAttribute('aria-description')).toBe(false);
});

it('withholds an entire overhanging glyph and restores it when the measured box fits', () => {
  const placed = [{ name: 'A', caption: { x: 10, y: 30, width: 6 } }];
  const bounds = { x: 0, y: 0, width: 6, height: 12 };
  const view = () => <svg><LineEndLabels labels={placed} plot={plot} /></svg>;
  const { container, rerender } = render(view());
  const text = container.querySelector('text')!;
  expect(text.getAttribute('x')).toBe('13');
  Object.defineProperty(text, 'getBBox', { value: vi.fn(() => bounds) });
  for (const [x, y] of [[-0.5, 0], [195, 0], [0, -0.5], [0, 89], [194, 88]] as const) {
    Object.assign(bounds, { x, y });
    rerender(view());
    expect(text.getAttribute('visibility')).toBe(x === 194 ? 'inherit' : 'hidden');
  }
});
