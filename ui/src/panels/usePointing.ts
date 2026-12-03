/**
 * POINTING AT A CONTROL, TOLD TO A HOST — the pointer and the focus counted
 * apart, so the host hears `target` when the first of them arrives and `null`
 * only when the last of them has gone.
 *
 * Leaving with the pointer while the focus stays (or the reverse) says
 * nothing. A control that stops being one while pointed — it unmounts, or
 * `live` turns false (a phrase whose target is no longer held becomes plain
 * words) — says `null` once, because no leave event will ever come from a
 * node that is gone. Telling is never acting: nothing here moves a cursor.
 */
import { useEffect, useRef } from 'react';

export interface PointingHandlers {
  readonly onPointerEnter: () => void;
  readonly onPointerLeave: () => void;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
}

type Way = 'pointer' | 'focus';

export function usePointing<T>(target: T, live: boolean, onPoint: ((target: T | null) => void) | undefined): PointingHandlers {
  const on = useRef({ pointer: false, focus: false });
  const tell = useRef(onPoint);
  useEffect(() => {
    tell.current = onPoint;
  });
  useEffect(() => {
    if (!live) return undefined;
    const state = on.current;
    return () => {
      if (!state.pointer && !state.focus) return;
      state.pointer = false;
      state.focus = false;
      tell.current?.(null);
    };
  }, [live]);
  const arrive = (way: Way) => (): void => {
    const state = on.current;
    const pointed = state.pointer || state.focus;
    state[way] = true;
    if (!pointed) onPoint?.(target);
  };
  const leave = (way: Way) => (): void => {
    const state = on.current;
    if (!state[way]) return;
    state[way] = false;
    if (!state.pointer && !state.focus) onPoint?.(null);
  };
  return { onPointerEnter: arrive('pointer'), onPointerLeave: leave('pointer'), onFocus: arrive('focus'), onBlur: leave('focus') };
}
