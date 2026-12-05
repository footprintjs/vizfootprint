// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { VizFrame, type VizFrameLayer } from '../VizFrame.js';
import { VizScatter } from '../VizScatter.js';

it('hands the two original server warnings to one mounted list and clears removed evidence', async () => {
  const data = [{ id: 'one', x: 2, y: 4 }];
  const layer = (layerId: string, limit: number): VizFrameLayer => ({
    layerId, kind: 'point', render: draw => <VizScatter {...draw} domain={{y:[0,limit]}} data={data} />
  });
  const initial = <VizFrame layers={[layer('near', 3), layer('far', 3)]} />;
  const el = document.createElement('div');
  el.innerHTML = renderToString(initial);
  const originals = [...el.querySelectorAll('.vzf-outside-note')].map(n => n.textContent);
  expect(originals).toHaveLength(2);
  expect(originals[0]).toMatch(/1 value outside/);
  expect(originals[1]).toBe(originals[0]);
  expect(el.querySelectorAll('svg[aria-label*="1 value outside"]')).toHaveLength(2);
  const svg = el.querySelector('.vzf-scatter');
  const onRecoverableError = vi.fn();
  let root: Root | undefined;
  try {
    await act(async () => { root = hydrateRoot(el, initial, { onRecoverableError }); });
    expect(el.querySelector('.vzf-scatter')).toBe(svg);
    const list = el.querySelector('ul[aria-label="Chart warnings"]')!;
    expect(list.querySelectorAll('li')).toHaveLength(1);
    expect(list.textContent).toBe('near, far — ' + originals[0]);
    expect(el.querySelector('.vzf-outside-note, svg[aria-label*="1 value outside"]')).toBeNull();
    await act(async () => { root!.render(<VizFrame layers={[layer('far', 3)]}/>); });
    expect(el.querySelector('li')?.textContent).toBe('far — ' + originals[0]);
    await act(async () => { root!.render(<VizFrame layers={[layer('far', 5)]}/>); });
    expect(el.querySelector('.vzf-frame-warnings, .vzf-outside-note')).toBeNull();
    expect(el.querySelectorAll('.vzf-dot')).toHaveLength(1);
    expect(onRecoverableError).not.toHaveBeenCalled();
  } finally { await act(async () => { root?.unmount(); }); }
});
