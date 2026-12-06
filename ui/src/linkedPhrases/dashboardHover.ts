/**
 * THE DASHBOARD'S HOVER, held in ONE place — the rows every view is drawn
 * under, ON A NAMED TABLE (`TableHover`: a row id names a row only within its
 * table), and the one door every voice sets it through.
 *
 * Before this, no first-party host held a hover across a dashboard: each chart
 * took a port from its host, and nothing shared one. A linked phrase needs the
 * charts and the words beside them to read and set the SAME hover, so a host
 * makes one of these per dashboard and hands it to everything on it — the
 * charts (each on its own table: `hoverPortOn(hover.get(), table, hover.set)`,
 * or `hoverOn` into `RenderState.hover`), the sheet, the notes and the story
 * strip.
 *
 * It is ephemeral by law: it never reaches the record. It tells its listeners
 * only on a change (the same rows twice is no change), so a pointer moving
 * inside one mark re-renders nothing.
 */
import { useSyncExternalStore } from 'react';
import type { HoverState } from '../charts/hover/index.js';

export interface DashboardHover {
  /** The rows every view is drawn under now. */
  get(): HoverState;
  /** Set them — what a chart's or a phrase's voice says. No ids is nothing hovered. */
  set(next: HoverState): void;
  /** Hear each change; answers the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

const same = (a: HoverState, b: HoverState): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** One dashboard's hover, starting at nothing. */
export function createDashboardHover(): DashboardHover {
  let keys: HoverState = null;
  const listeners = new Set<() => void>();
  return {
    get: () => keys,
    set: (next) => {
      const now = next === null || next.ids.length === 0 ? null : next;
      if (same(now, keys)) return;
      keys = now;
      for (const l of [...listeners]) l();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The hover's rows, re-read on every change. */
export function useDashboardHover(hover: DashboardHover): HoverState {
  return useSyncExternalStore(hover.subscribe, hover.get, hover.get);
}
