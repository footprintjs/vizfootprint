// @vitest-environment jsdom
import { act, within } from '@testing-library/react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { VizFrame, type VizFrameLayer } from '../VizFrame.js';
import { VizHistogram } from '../VizHistogram.js';

const bin = { x0: '1970-01-01T00:00:00.001Z', x1: '1970-01-01T00:00:00.005Z', count: 1 };
const layer = (layerId: string, high: number): VizFrameLayer => ({
  layerId, kind: 'histogram',
  render: ({ width, height }) => <VizHistogram width={width} height={height} data={[bin]} domain={{ x: [0, high] }} />,
});
const frame = (right: number) => <VizFrame layers={[layer('left', 2.25), layer('right', right)]} />;

it.each([2.25, 2.75])('keeps exact dated bounds through hydration and updates from %s ms', async initial => {
  const el = document.createElement('div');
  el.innerHTML = renderToString(frame(initial));
  const marks = [...el.querySelectorAll('.vzf-outside-note')].map(note => note.textContent!);
  expect(marks).toHaveLength(2);
  expect(marks[0]).toContain('2.25 ms');
  expect(marks[1]).toContain(initial + ' ms');
  const charts = [...el.querySelectorAll('.vzf-frame-layer svg.vzf-chart')];
  expect(charts.map((svg, i) => svg.getAttribute('aria-label')?.includes(marks[i]!))).toEqual([true, true]);
  const onRecoverableError = vi.fn();
  let root: Root | undefined;
  function check(right: number) {
    const list = within(el).getByRole('list', { name: 'Chart warnings' });
    const rows = within(list).getAllByRole('listitem').map(row => row.textContent);
    const widths = [...el.querySelectorAll('.vzf-histbar')].map(rect => rect.getAttribute('width'));
    expect(widths).toHaveLength(2);
    expect(widths[0] === widths[1]).toBe(right === 2.25);
    expect(rows).toEqual(right === 2.25
      ? [expect.stringMatching(/left, right .*2\.25 ms/)]
      : [expect.stringMatching(/left .*2\.25 ms/), expect.stringMatching(/right .*2\.75 ms/)]);
  }
  try {
    await act(async () => { root = hydrateRoot(el, frame(initial), { onRecoverableError }); });
    expect(el.querySelector('.vzf-frame-layer svg.vzf-chart')).toBe(charts[0]);
    check(initial);
    for (const right of [2.75, 2.25]) {
      await act(async () => { root!.render(frame(right)); });
      check(right);
    }
    expect(onRecoverableError).not.toHaveBeenCalled();
  } finally { await act(async () => { root?.unmount(); }); }
});
