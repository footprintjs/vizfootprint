/**
 * Which channels a renderer can draw a window on (`./panZoom.ts`).
 *
 * | `canPanZoom`        | channels | a state naming x, y and zoom: undeclared |
 * |---------------------|----------|------------------------------------------|
 * | `true`              | x, y     | none (zoom is the session's to judge)    |
 * | `{ x: true }`       | x        | y                                        |
 * | `{ y: true, x: false }` | y    | x                                        |
 * | `false`, `{}`       | none     | x, y                                     |
 */
import { describe, expect, it } from 'vitest';
import { panZoomChannels, undeclaredChannels } from './panZoom.js';

describe('panZoomChannels / undeclaredChannels', () => {
  it.each([
    [true, ['x', 'y'], []],
    [{ x: true }, ['x'], ['y']],
    [{ y: true, x: false }, ['y'], ['x']],
    [false, [], ['x', 'y']],
    [{}, [], ['x', 'y']],
    [null as never, [], ['x', 'y']],
  ] as const)('%j', (canPanZoom, channels, undeclared) => {
    expect(panZoomChannels(canPanZoom)).toEqual(channels);
    expect(undeclaredChannels(canPanZoom, { x: [0, 1], y: [0, 1], zoom: [1, 2] })).toEqual(undeclared);
    expect(undeclaredChannels(canPanZoom, {})).toEqual([]);
  });
});
