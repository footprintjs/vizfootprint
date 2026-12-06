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
 * or `renderHoverOn` into `RenderState.hover` / `hoverPartly`), the sheet, the notes and the story
 * strip.
 *
 * TWO LAYERS, ONE OWNER. A PIN (`pin`: a press on a phrase that keeps its
 * rows lit — a tap on touch, Enter or Space) lies under the TRANSIENT hover
 * (`set`: a chart's or a phrase's voice, while the pointer or focus lasts).
 * What every view is drawn under (`get`) is the transient hover while there is
 * one, else the pinned rows: a chart mark entered over a pin shows its own rows
 * while it lasts, and when it ends the pinned rows return. Only the pin's own
 * owner lets it go (`pin(null)`: a second press, Escape, the phrase undrawn —
 * a seek — or its text unmounted), so `aria-pressed` read from `pinned()` is
 * always the truth.
 *
 * It is ephemeral by law: it never reaches the record. It tells its listeners
 * only on a change (the same rows twice is no change), so a pointer moving
 * inside one mark re-renders nothing.
 */
import { useSyncExternalStore } from 'react';
import type { HoverState, TableHover } from '../charts/hover/index.js';

/** A press that keeps rows lit: the text that pinned them (`owner`, any object it holds), its phrase's key, and the rows. */
export interface HoverPin {
  readonly owner: object;
  readonly key: string;
  readonly rows: TableHover;
}

export interface DashboardHover {
  /** The rows every view is drawn under now: the transient hover while there is one, else the pinned rows. */
  get(): HoverState;
  /** Set the TRANSIENT hover — what a chart's or a phrase's voice says. No ids ends it, and a pin shows again. */
  set(next: HoverState): void;
  /** The pin, or `null`. */
  pinned(): HoverPin | null;
  /** Pin rows (a press), or let the pin go (`null`). The transient hover, if any, stays above it. */
  pin(next: HoverPin | null): void;
  /** Hear each change; answers the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

const same = (a: HoverState, b: HoverState): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

const samePin = (a: HoverPin | null, b: HoverPin | null): boolean => a === b || (a !== null && b !== null && a.owner === b.owner && a.key === b.key && same(a.rows, b.rows));

/** One dashboard's hover, starting at nothing. */
export function createDashboardHover(): DashboardHover {
  let transient: HoverState = null;
  let pinned: HoverPin | null = null;
  const listeners = new Set<() => void>();
  const tell = (): void => {
    for (const l of [...listeners]) l();
  };
  return {
    get: () => transient ?? pinned?.rows ?? null,
    set: (next) => {
      const now = next === null || next.ids.length === 0 ? null : next;
      if (same(now, transient)) return;
      transient = now;
      tell();
    },
    pinned: () => pinned,
    pin: (next) => {
      const now = next === null || next.rows.ids.length === 0 ? null : next;
      if (samePin(now, pinned)) return;
      pinned = now;
      tell();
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

/** The pin, re-read on every change. */
export function useDashboardPin(hover: DashboardHover): HoverPin | null {
  return useSyncExternalStore(hover.subscribe, hover.pinned, hover.pinned);
}
