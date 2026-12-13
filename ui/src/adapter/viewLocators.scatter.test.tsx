// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { VizScatter } from '../charts/VizScatter.js';
import { createViewLocators } from './viewLocators.js';

it('answers a row pick from the mounted scatter layer and retires its old address', () => {
  const ports = createViewLocators(['trend~points', 'second']);
  const data = [1, 2, 3].map(n => ({ id: String(n), x: n, y: n * 2, rowIds: ['r' + n] }));
  const chart = (viewId: string) => (
    <VizScatter viewId={viewId} locate={ports.get(viewId)} data={data} width={500} height={300} />
  );
  const query = (id: string) => ports.get(id)!.locate({ kind: 'mark', mark: { by: 'row', id: 'r2' } });
  const board = render(chart('trend~points'));
  const svg = board.container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 40, top: 20, width: 500, height: 300 }) as DOMRect;
  const dot = svg.querySelectorAll('circle.vzf-dot')[1]!;
  const hit = query('trend~points');
  if (!hit.found || hit.kind !== 'box') throw Error('Expected the plotted row');
  expect(hit.box.left + hit.box.width / 2).toBeCloseTo(40 + Number(dot.getAttribute('cx')));
  expect(hit.box.top + hit.box.height / 2).toBeCloseTo(20 + Number(dot.getAttribute('cy')));
  board.rerender(chart('second'));
  expect(query('trend~points')).toMatchObject({ reason: 'not-mounted' });
  expect(query('second')).toEqual(hit);
  board.unmount();
  expect(query('second')).toMatchObject({ reason: 'not-mounted' });
});
