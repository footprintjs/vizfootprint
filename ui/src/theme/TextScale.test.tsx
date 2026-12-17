// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { VizBar } from '../charts/VizBar.js';
import { namesTicks } from '../charts/tickFit.js';
import { VizTheme } from './VizTheme.js';

it('rechecks category and number widths on a nested scale change, leaving the mark centers alone', () => {
  const data = Array.from({ length: 6 }, (_, i) => ({ category: 'Row' + i, count: 123 + i }));
  const chart = (scale: string) => (
    <VizTheme tokens={{ typography: { scale } }}>
      <VizTheme mode="light">
        <VizBar width={196} height={250} field="zone" data={data} />
      </VizTheme>
    </VizTheme>
  );
  const { container, rerender, unmount } = render(chart('1'));
  const centers = () => Array.from(container.querySelectorAll('.vzf-barrect'), el => el.getAttribute('x'));
  const values = () => container.querySelectorAll('.vzf-barval').length;
  const first = centers();
  expect(first).toHaveLength(6);
  expect(values()).toBe(6);
  rerender(chart('1.25'));
  expect(centers()).toEqual(first);
  expect(values()).toBe(0);
  expect(container.querySelectorAll('.vzf-tick[transform*="rotate"]')).toHaveLength(6);
  expect(container.querySelector('.vzf-barrect')?.getAttribute('aria-label')).toContain('Row0');
  rerender(chart('1'));
  expect(values()).toBe(6);
  unmount();
});

it('fits the text independently of the actual categorical coordinates', () => {
  const row = { band: 36, from: 12, room: 60 };
  const labels = ['City A', 'City B'];
  const ticks = namesTicks(labels, false, row, 1.25);
  expect(ticks.map(t => t.position)).toEqual([30, 66]);
  expect(ticks.map(t => t.title)).toEqual(labels);
});
