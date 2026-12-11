// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { RecordedFinding } from 'vizfootprint/session';
import { ChartFindings } from './ChartFindings.js';
import { VizScatter } from '../charts/VizScatter.js';
import { VizTable } from '../charts/VizTable.js';
import { layTable } from '../charts/locate/tableLayout.fixture.js';
import { placeFinding } from './geometry.js';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('redraws a table finding as its actual cell enters and leaves the visible rows', () => {
  let measure: () => void;
  vi.stubGlobal('ResizeObserver', class { constructor(read: () => void) { measure = read; } observe() {} disconnect() {} });
  const f: RecordedFinding = { kind: 'marks', rowIds: ['r'], id: 'one', actor: 'agent', label: 'Review' };
  const data = [{ id: 'r' }, { id: 's' }, { id: 't' }];
  const { container } = render(<ChartFindings findings={[f]}><VizTable data={data} columns={['id']}/></ChartFindings>);
  const frame = layTable(container, [80]);
  act(() => measure());
  const marks = () => Array.from(container.querySelectorAll('[data-annotation-id] rect'));
  expect(marks().map(r => [r.getAttribute('x'),r.getAttribute('y'),r.getAttribute('width')])).toEqual([['10','44','80']]);
  frame.scrollTop = 36;
  act(() => frame.dispatchEvent(new Event('scroll')));
  // The row still intersects the viewport, but the sticky header cell covers it.
  expect(frame.querySelector('thead')!.getBoundingClientRect().top).toBe(-16);
  expect(frame.querySelector('th')!.getBoundingClientRect()).toMatchObject({ top: 20, height: 24 });
  expect(frame.querySelector('tbody tr')!.getBoundingClientRect()).toMatchObject({ top: 8, height: 30 });
  expect(marks()).toHaveLength(0);
  expect(container.textContent).toContain('No placement on this chart.');
});

it('reports that a mark on an unlaid chart cannot yet be placed', () => {
  const f: RecordedFinding = { kind: 'marks', rowIds: ['r'], id: 'one', actor: 'agent', label: 'Review' };
  const { container } = render(<ChartFindings findings={[f]}><VizScatter data={[{x: 1, y: 2, id:'r'}]}/></ChartFindings>);
  expect(container.querySelectorAll('[data-annotation-id] ellipse')).toHaveLength(0);
  expect(container.textContent).toContain('No placement on this chart.');
});

it('leaves a shape without a mark reader unplaced', () => {
  const f = { kind: 'marks', rowIds: ['r'], label: 'One' } as const;
  expect(placeFinding(f, { plot: { left: 0, right: 1, top: 0, bottom: 1 } }, (x,y) => ({x,y})).boxes).toEqual([]);
});
