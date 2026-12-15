// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ReferenceLine } from '../reference/index.js';
import { VizFrame } from './VizFrame.js';

it('places an optional numeric guide in the shared plot, without taking over frame annotations', () => {
  const chart = (end: number) => <VizFrame width={380} height={220}
    domain={{ x: [0, end], y: [0, 100] }} x={{ scale: 'quantitative' }} y={{ scale: 'quantitative' }}
    layers={[{ kind: 'line', layerId: 'actual', render: () => <svg /> }]}
    overlay={{ layerId: 'notes', render: () => <span>Observation</span> }}
    guides={({ width, height, domain }) => <ReferenceLine viewId="goal" axis="x" label="Goal" unit="s"
      value={5} width={width} height={height} domain={domain.x!} />} />;
  const { container, rerender, unmount } = render(chart(10));
  const svg = container.querySelector('.vzf-frame-references')!;
  const rule = svg.querySelector('[data-vzf-reference-rule]')!;
  const width = Number(svg.getAttribute('width'));
  expect(Number(rule.getAttribute('x1'))).toBeCloseTo(width / 2);
  expect(rule.getAttribute('y2')).toBe(svg.getAttribute('height'));
  expect(container.querySelector('.vzf-frame-overlay')!.textContent).toBe('Observation');
  rerender(chart(20));
  expect(Number(rule.getAttribute('x1'))).toBeCloseTo(width / 4);
  rerender(chart(4));
  expect(svg.querySelector('[data-vzf-reference-anchor]')).toBeNull();
  unmount();
});

it('uses the actual log scale and withholds dummy, missing and categorical axes', () => {
  const chart = (x: [number, number], band = false) => <VizFrame width={380} height={220}
    domain={{ x, transform: { x: 'log' } }} x={{ scale: band ? 'categorical' : 'quantitative' }}
    layers={[{ kind: 'line', layerId: 'actual', render: () => <svg /> }]}
    guides={({ width, height, domain }) => domain.x && <ReferenceLine viewId="ten" axis="x"
      label="Ten" unit="s" value={10} width={width} height={height} domain={domain.x} scale={domain.transform?.x} />} />;
  const { container, rerender, unmount } = render(chart([10, 10]));
  const svg = container.querySelector('.vzf-frame-references')!;
  const rule = () => svg.querySelector('[data-vzf-reference-rule]');
  expect(Number(rule()!.getAttribute('x1'))).toBeCloseTo(Number(svg.getAttribute('width')) / 2);
  rerender(chart([0, 100]));
  expect(rule()!.getAttribute('x1')).toBe('0');
  rerender(chart([-20, 0]));
  expect(rule()).toBeNull();
  rerender(chart([1, 100], true));
  expect(rule()).toBeNull();
  unmount();
});
