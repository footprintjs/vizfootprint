import { it, expect } from 'vitest';
import { frameDomains } from './domains.js';
import type { FrameLayer } from './types.js';

it('a shared numeric domain retains both extrema when reversing the paint order', () => {
  const layer = (layerId: string, values: number[]): FrameLayer =>
    ({ layerId, chartKind: 'line', channels: { y: { type: 'number', values } } });
  const a = layer('a', [1, 4]);
  const b = layer('b', [-2, 2]);
  expect(frameDomains([a, b]).y).toMatchObject({ domain: [-2, 4] });
  expect(frameDomains([b, a]).y).toEqual(frameDomains([a, b]).y);
});
