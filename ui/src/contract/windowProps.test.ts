/**
 * What a plain view and a layer hand their chart for the window (`./windowProps.ts`).
 *
 * | draw                  | window        | onWindow                                 |
 * |-----------------------|---------------|------------------------------------------|
 * | a plain view, a window | the window (and its note) | records through `callbacks.navigate` |
 * | a plain view, none    | absent        | records through `callbacks.navigate`     |
 * | a layer of a frame    | absent        | absent: a layer has no window of its own |
 */
import { describe, expect, it, vi } from 'vitest';
import type { MarkDraw } from './markDraw.js';
import { windowProps } from './windowProps.js';

const draw = (over: Partial<MarkDraw>) => {
  const navigate = vi.fn();
  return { navigate, d: { callbacks: { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate }, ...over } as unknown as MarkDraw };
};

describe('windowProps', () => {
  it('a plain view gets its window and records the next one through navigate', () => {
    const { d, navigate } = draw({ window: { x: [1, 2] }, windowNote: 'a note' });
    const props = windowProps(d);
    expect(props.window).toEqual({ x: [1, 2] });
    expect(props.windowNote).toBe('a note');
    props.onWindow!({ y: [3, 4] });
    props.onWindow!({});
    expect(navigate.mock.calls).toEqual([[{ y: [3, 4] }], [{}]]);
  });

  it('what the host\'s navigate answers goes back to the chart, so a promise can hold a gesture\'s picture', () => {
    const { d, navigate } = draw({});
    const answer = Promise.resolve({ ok: true });
    navigate.mockReturnValue(answer);
    expect(windowProps(d).onWindow!({ x: [1, 2] })).toBe(answer);
  });

  it('a plain view with no window gets no window key, and can still record one', () => {
    const props = windowProps(draw({}).d);
    expect('window' in props).toBe(false);
    expect('windowNote' in props).toBe(false);
    expect(typeof props.onWindow).toBe('function');
  });

  it('a layer gets neither', () => {
    expect(windowProps(draw({ layerId: 'dots', window: { x: [1, 2] }, windowNote: 'a note' }).d)).toEqual({});
  });
});
