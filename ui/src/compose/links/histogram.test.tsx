// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { VizBar, VizHistogram, histogramMarks, histogramRenderer, emptySelection, bindRenderer, type HistogramBinDatum } from '../../index.js';
import { createRecordLinks } from './index.js';

afterEach(cleanup);

const rows = [{ id: 'r1', cost: 0 }, { id: 'r2', cost: 5 }, { id: 'r3', cost: 10 }];
const { marks } = histogramMarks({ rows, encodings: { x: 'cost' }, buckets: 2 });
const outline = '[data-vzf-preview]';

it('uses prepared bin membership for guides, keyboard and hover without changing the selection', () => {
  const links = createRecordLinks();
  const emit = vi.fn(), say = vi.fn();
  const relation = new Map(rows.map((r, i) => [r.id, i]));
  const view = render(<>
    <VizHistogram data={marks} field="cost" hover={{ hovered: null, say }} onEmit={emit}
      recordRef={bin => links.bindGroup('bins', bin.x0, {
        target: 'orders', members: bin.rowIds?.map(id => id && relation.get(id)), count: bin.count,
      })}/>
    <VizBar data={rows.map(({cost}, i) => ({ category: 'Order ' + i, count: cost }))} selected="Order 0"
      recordRef={row => links.bind('orders', Number(row.category.slice(-1)))}/>
  </>);
  const buttons = view.getAllByRole('button', { name: /Order/ });
  const outlined = () => buttons.map(b => !!b.parentElement!.querySelector(outline));
  const hit = view.container.querySelector('[data-bucket="5"]')!;
  fireEvent.focusIn(hit);
  expect(say.mock.calls.at(-1)).toEqual([['r2', 'r3']]);
  expect(outlined()).toEqual([false, true, true]);
  expect(view.container.querySelector('.vzf-histbar' + outline)?.getAttribute('data-vzf-preview')).toBe('viewer');
  fireEvent.focusOut(hit);
  expect(view.container.querySelector(outline)).toBeNull();
  fireEvent.pointerEnter(hit.parentElement!);
  expect(outlined()).toEqual([false, true, true]);
  fireEvent.pointerLeave(hit.parentElement!);
  expect(links.point('bins', 0)).toBe(true);
  expect(outlined()).toEqual([true, false, false]);
  expect(buttons[0]!.getAttribute('aria-pressed')).toBe('true');
  expect(view.container.innerHTML).not.toContain('r2');
  expect(emit).not.toHaveBeenCalled();
  links.clear();
  fireEvent.keyDown(hit, { key: 'Enter' });
  expect(emit.mock.calls).toEqual([[{ rawValue: [5, 10], encoding: { kind: 'interval', field: 'cost' } }]]);
  links.dispose();
});

it('retires a preview when members or edges change under the same key and count', () => {
  const links = createRecordLinks();
  const recordRef = (bin: HistogramBinDatum) =>
    links.bindGroup('bins', bin.x0, { target: 'rows', members: bin.rowIds, count: bin.count });
  const chart = (rowIds: string[], x1 = 5) => <>
    <VizHistogram data={[{ x0: 0, x1, rowIds, count: 2 }]} recordRef={recordRef}/>
    <VizBar data={rows.map(row => ({ category: row.id, count: 1 }))} recordRef={row => links.bind('rows', row.category)}/>
  </>;
  const view = render(chart(['r1', 'r2']));
  const cues = () => view.container.querySelectorAll(outline);
  expect(links.point('bins', 0)).toBe(true);
  view.rerender(chart(['r1', 'r2']));
  expect(cues()).toHaveLength(3);
  view.rerender(chart(['r1', 'r3']));
  expect(cues()).toHaveLength(0);
  expect(links.point('bins', 0)).toBe(true);
  expect(view.getByRole('button', { name: /r3/ }).parentElement!.querySelector(outline)).toBeTruthy();
  view.rerender(chart(['r1', 'r3'], 6));
  expect(cues()).toHaveLength(0);
  expect(links.point('bins', 0)).toBe(true);
  view.rerender(chart(['r1'], 6));
  expect(cues()).toHaveLength(0);
  expect(links.point('bins', 0)).toBe(false);
  links.dispose();
});

it('passes the renderer’s prepared keys through the same binding and retires them on unmount', () => {
  const links = createRecordLinks();
  const callbacks = { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() };
  const host = document.body.appendChild(document.createElement('div'));
  const target = document.body.appendChild(document.createElement('button'));
  links.bind('rows', 'r1')!(target);
  const bins = histogramRenderer({ rowIdsField: 'ids',
    recordRef: bin => links.bindGroup('bins', bin.x0, {
      target: 'rows', members: bin.rowIds, count: bin.count,
    }),
  });
  const result = bindRenderer(bins, host, { viewId: 'bins', callbacks });
  if (!result.ok) throw Error('bind failed');
  try {
    result.view.update({ rows: [{ x0: 0, x1: 5, count: 1, ids: ['r1'] }],
      encodings: { x: 'cost' }, selection: emptySelection('bins'), hover: null,
      size: { width: 340, height: 260 }, theme: {} });
    expect(links.point('bins', 0)).toBe(true);
    expect(target.dataset.vzfPreview).toBe('guide');
    expect(callbacks.hover).not.toHaveBeenCalled();
    expect(callbacks.emit).not.toHaveBeenCalled();
  } finally {
    result.view.unmount();
    target.remove();
    host.remove();
  }
  expect(links.point('bins', 0)).toBe(false);
  links.dispose();
});

it('retires a focused bin when clipped and never offers empty bins or group outlines', () => {
  const links = createRecordLinks();
  const target = document.body.appendChild(document.createElement('button'));
  links.bind('rows', 'r1')!(target);
  const recordRef = vi.fn((bin: HistogramBinDatum) =>
    links.bindGroup('bins', bin.x0, { target: 'rows', members: bin.rowIds, count: bin.count }));
  const data = [{ x0: 0, x1: 5, count: 1, rowIds: ['r1'] }, { x0: 5, x1: 10, count: 0, rowIds: [] }];
  const view = render(<VizHistogram data={data} recordRef={recordRef}/>);
  try {
    fireEvent.focusIn(view.container.querySelector('[data-bucket="0"]')!);
    expect(target.dataset.vzfPreview).toBe('viewer');
    expect(recordRef).toHaveBeenCalledOnce();
    view.rerender(<VizHistogram data={data} recordRef={recordRef} domain={{ x: [3, 10] }}/>);
    expect(target.dataset.vzfPreview).toBeUndefined();
    expect(links.point('bins', 0)).toBe(false);
    view.rerender(<VizHistogram groupField="team" data={data.map(bin => ({ ...bin, group: 'A' }))} recordRef={recordRef}/>);
    expect(recordRef).toHaveBeenCalledOnce();
  } finally {
    links.dispose();
    target.remove();
  }
});
