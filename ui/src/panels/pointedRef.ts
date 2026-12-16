/**
 * THE ONE REF A TEXT POINTS AT — what a host hears through `onPoint`, kept
 * for all the phrases of one text together, so the host is never told a
 * phrase let go while another is still held.
 *
 * The rule: the phrase under the pointer wins; when the pointer leaves, the
 * focused phrase (if any) is told again; `null` only when no phrase of this
 * text is pointed or focused. A phrase that turns into plain words or leaves
 * the text stops counting, and the rule is applied again. The host is told
 * only on a change: never the same ref twice in a row (same content, however
 * many reads rebuilt it), never `null` twice; a new read that changes what the
 * pointed phrase cites tells the new ref. The latest `onPoint` is the one
 * called. Telling is never acting: nothing here moves a cursor.
 */
import { useEffect, useRef } from 'react';
import type { ProseRefView } from '../adapter/types.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

/** The four DOM handlers one phrase carries for the text that owns its pointing. */
export interface PointingHandlers {
  readonly onPointerEnter: () => void;
  readonly onPointerLeave: () => void;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
}

/** Where the pointer and the focus are, by the phrase's key; `null` for nowhere in this text. */
export interface PointedAt {
  readonly pointer: number | null;
  readonly focus: number | null;
}

/** The ref the text points at: the phrase under the pointer, else the focused one, else `null`. Only phrases still in `linked` count. */
export function pointedRef(at: PointedAt, linked: ReadonlyMap<number, ProseRefView>): ProseRefView | null {
  return (at.pointer !== null ? linked.get(at.pointer) : undefined) ?? (at.focus !== null ? linked.get(at.focus) : undefined) ?? null;
}

/** Two refs are the same when they say the same thing: span, target, label and check. A read that rebuilds an equal ref is not a change. */
export function sameRef(a: ProseRefView | null, b: ProseRefView | null): boolean {
  if (a === null || b === null) return a === b;
  const words = (r: ProseRefView) => [r.span[0], r.span[1], r.commit, r.bookmark, r.saved, r.label, r.check?.status, r.check?.recorded, r.check?.at, r.check?.reason];
  const x = words(a);
  const y = words(b);
  return x.every((v, i) => v === y[i]);
}

/**
 * Keep the pointing of one text. `linked` is this render's phrases that are
 * controls, by key; the result hands each phrase its handlers.
 */
export function usePointedRef(linked: ReadonlyMap<number, ProseRefView>, onPoint: ((ref: ProseRefView | null) => void) | undefined): (key: number) => PointingHandlers {
  const state = useRef<{ pointer: number | null; focus: number | null; told: ProseRefView | null; linked: ReadonlyMap<number, ProseRefView> }>({ pointer: null, focus: null, told: null, linked });
  const tell = useRef(onPoint);
  const settle = (): void => {
    const s = state.current;
    if (s.pointer !== null && !s.linked.has(s.pointer)) s.pointer = null; // a phrase gone, or plain words now, holds nothing
    if (s.focus !== null && !s.linked.has(s.focus)) s.focus = null;
    const now = pointedRef(s, s.linked);
    if (sameRef(now, s.told)) return;
    s.told = now;
    tell.current?.(now);
  };
  // after every render: the latest host and phrases, then the rule again (a read may have changed or removed the pointed phrase)
  useIsomorphicLayoutEffect(() => {
    tell.current = onPoint;
    state.current.linked = linked;
    settle();
  });
  useEffect(
    () => () => {
      // the text leaves: whatever it pointed at is let go, once
      const s = state.current;
      s.pointer = null;
      s.focus = null;
      if (s.told === null) return;
      s.told = null;
      tell.current?.(null);
    },
    [],
  );
  return (key) => ({
    onPointerEnter: () => {
      state.current.pointer = key;
      settle();
    },
    onPointerLeave: () => {
      if (state.current.pointer !== key) return;
      state.current.pointer = null;
      settle();
    },
    onFocus: () => {
      state.current.focus = key;
      settle();
    },
    onBlur: () => {
      if (state.current.focus !== key) return;
      state.current.focus = null;
      settle();
    },
  });
}
