// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { exportView, readViewExport, VizLine, VizScatter } from '../index.js';

const rows = ['2026-04-01T23:00:00-05:00', '2026-04-02T01:00:00Z', '2026-04-02T05:00:00Z']
  .map((date, n) => ({ date, value: n + 1 }));
const points = [{ id: 'one', x: 1, y: 5 }, { id: 'two', x: 3, y: 12 }];

it.each([true, false])('exports each actual warning once with caption %s', async caption => {
  const session = buildDashboard({ defaultTable: 'points', actors: { plot: { actor: 'user' } },
    data: { points: { rows } } }).createSession();
  const overview = await session.overview();
  const { container, rerender } = render(<VizLine data={rows} width={520} height={340} />);
  const save = () => exportView({ element: container, overview, revision: session.revision, viewId: 'plot' }, { format: 'svg', caption });
  function checkNotice(selector: string) {
    const notice = container.querySelector(selector)!.textContent!;
    const file = save();
    const root = new DOMParser().parseFromString(file, 'image/svg+xml').documentElement;
    expect(readViewExport(file).warnings).toEqual([notice]);
    expect(root.querySelector('svg')!.textContent).not.toContain(notice);
    expect([...root.children].filter(node => node.localName === 'text')
      .slice(caption ? 1 : 0).map(node => node.textContent).join('')).toBe(notice);
  }
  expect(container.querySelector('.vzf-date-order-note')!.textContent).toContain('2 of 3');
  checkNotice('.vzf-date-order-note');
  rerender(<VizLine data={rows.slice(1)} width={520} height={340} />);
  expect(readViewExport(save()).warnings).toEqual([]);
  rerender(<VizScatter data={points} width={420} height={240} domain={{ y: [0, 10] }} />);
  checkNotice('.vzf-outside-note');
});

it('refuses a chart that repaints while a supplied warning is being read', async () => {
  const session = buildDashboard({ defaultTable: 'points', actors: { plot: { actor: 'user' } },
    data: { points: { rows: points } } }).createSession();
  const overview = await session.overview();
  const plot = (max: number) => <VizScatter data={points} width={420} height={240} domain={{ y: [0, max] }} />;
  const { container, rerender } = render(plot(10));
  const view = { element: container, overview, revision: session.revision, viewId: 'plot' };
  expect(() => exportView({ ...view, get warnings() {
    rerender(plot(20));
    return ['One host notice'];
  } }, { format: 'svg' })).toThrow('changed during export');
  expect(readViewExport(exportView(view, { format: 'svg' })).warnings).toEqual([]);
});
