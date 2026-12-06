/**
 * THE DASHBOARD'S HOVER, held in ONE place — the row ids every view is drawn
 * under (`RenderState.hover`) and the one door every voice sets it through.
 *
 * Before this, no first-party host held a hover across a dashboard: each chart
 * took a port from its host, and nothing shared one. A linked phrase needs the
 * charts and the words beside them to read and set the SAME hover, so a host
 * makes one of these per dashboard and hands it to everything on it — the
 * charts (`hoverPort(hover.get(), hover.set)`), the notes and the story strip.
 *
 * It is ephemeral by law: it never reaches the record. It tells its listeners
 * only on a change (the same keys twice is no change), so a pointer moving
 * inside one mark re-renders nothing.
 */
import { useSyncExternalStore } from 'react';

/** The hover's keys: row ids, or `null` when nothing is hovered (an empty list is `null`). */
export type HoverKeys = readonly string[] | null;

export interface DashboardHover {
  /** The keys every view is drawn under now. */
  get(): HoverKeys;
  /** Set them — what a chart's or a phrase's voice says. */
  set(keys: HoverKeys): void;
  /** Hear each change; answers the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

const same = (a: HoverKeys, b: HoverKeys): boolean => a === b || (a !== null && b !== null && a.length === b.length && a.every((k, i) => k === b[i]));

/** One dashboard's hover, starting at nothing. */
export function createDashboardHover(): DashboardHover {
  let keys: HoverKeys = null;
  const listeners = new Set<() => void>();
  return {
    get: () => keys,
    set: (next) => {
      const now = next === null || next.length === 0 ? null : next;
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

/** The hover's keys, re-read on every change. */
export function useDashboardHover(hover: DashboardHover): HoverKeys {
  return useSyncExternalStore(hover.subscribe, hover.get, hover.get);
}
