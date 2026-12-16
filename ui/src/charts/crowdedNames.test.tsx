// @vitest-environment jsdom
/** BARS TOO NARROW FOR EVERY NAME (`./tickFit.ts` · `namesEvery`): fewer names are written, and no bar loses its own. */
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { VizBar } from './VizBar.js';
import { VizLine } from './VizLine.js';

afterEach(cleanup);
const HOURS = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const namesOf = (root: Element): string[] => [...root.querySelectorAll('text.vzf-tick[transform]')].map((text) => text.lastChild!.textContent!);

it('a bar chart writes every second or third name, and each bar still says its own on hover and to a screen reader', () => {
  const { container } = render(<VizBar data={HOURS.map((category, i) => ({ category, count: i + 1 }))} width={400} height={300} onEmit={() => undefined} />);
  expect(namesOf(container)).toEqual(HOURS.filter((_, i) => i % 2 === 0));
  const bars = [...container.querySelectorAll('[role="button"][aria-label^="select "]')];
  expect(bars.map((bar) => bar.getAttribute('aria-label')!.slice(7, 12))).toEqual(HOURS);
  const tips = [...container.querySelectorAll('title')].map((title) => title.textContent!);
  for (const hour of HOURS) expect(tips.some((tip) => tip.includes(`select ${hour}`)), hour).toBe(true);
});

it('a line over a band leaves the same names out', () => {
  const { container } = render(<VizLine data={HOURS.map((category, i) => ({ category, value: i }))} dateField="category" domain={{ categories: HOURS }} width={400} height={300} />);
  expect(namesOf(container)).toEqual(HOURS.filter((_, i) => i % 2 === 0));
});
