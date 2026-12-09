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
 * ONE TRANSIENT HOVER PER ACTOR. A person points with the pointer or the
 * keyboard; an agent's look can light rows too (`vizfootprint-ui/pointer` ·
 * `OnScreenOptions.hover`). The two are different voices, so `set` takes the
 * actor in the session's own words (`vizfootprint/cause` · `Actor`; absent is
 * `'user'`) and each actor holds its own hover: an actor's `set(null)` ends
 * only its own, and never wipes another's. What every view is drawn under
 * (`get`) is the transient hover set last that still stands, else another
 * that still stands, else the pinned rows. `of(actor)` reads one actor's own
 * hover, whoever is drawn on top: the user's is their transient hover, else
 * the pin (a pin is a person's press); an agent's is the rows it lit. With
 * one voice the store behaves as it did when it held one transient hover.
 *
 * It is ephemeral by law: it never reaches the record. It tells its listeners
 * only on a change (the same rows twice from one actor is no change, and does
 * not put that actor's hover on top), so a pointer moving inside one mark
 * re-renders nothing.
 */
import { useSyncExternalStore } from 'react';
import type { Actor } from 'vizfootprint/cause';
import type { HoverState, TableHover } from '../charts/hover/index.js';

/** A press that keeps rows lit: the text that pinned them (`owner`, any object it holds), its phrase's key, and the rows. */
export interface HoverPin {
  readonly owner: object;
  readonly key: string;
  readonly rows: TableHover;
}

export interface DashboardHover {
  /** The rows every view is drawn under now: the transient hover set last that still stands, else the pinned rows. */
  get(): HoverState;
  /**
   * Set one actor's TRANSIENT hover — what a chart's or a phrase's voice says. `actor` is whose voice it is; absent
   * (or anything that is not an actor's name) is `'user'`. No ids ends that actor's hover and no other: another
   * actor's hover that still stands shows again, else the pin.
   */
  set(next: HoverState, actor?: Actor): void;
  /**
   * One actor's OWN hover, whoever's is drawn on top: its transient hover, and for `'user'` the pinned rows when the
   * person has no transient hover (a pin is a person's press). `null` when that actor points at nothing.
   */
  of(actor: Actor): HoverState;
  /** The pin, or `null`. */
  pinned(): HoverPin | null;
  /** Pin rows (a press), or let the pin go (`null`). The transient hover, if any, stays above it. */
  pin(next: HoverPin | null): void;
  /** Hear each change; answers the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

const same = (a: HoverState, b: HoverState): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

const samePin = (a: HoverPin | null, b: HoverPin | null): boolean => a === b || (a !== null && b !== null && a.owner === b.owner && a.key === b.key && same(a.rows, b.rows));

/** The voice a `set` speaks in: an actor's name as given, and the user's for anything else (a caller that names none). */
const voiceOf = (actor: unknown): Actor => (actor === 'agent' || actor === 'system' ? actor : 'user');

/** One dashboard's hover, starting at nothing. */
export function createDashboardHover(): DashboardHover {
  /** Each actor's transient hover that still stands, in the order they were set: the last one is drawn. */
  const transient = new Map<Actor, TableHover>();
  let pinned: HoverPin | null = null;
  const listeners = new Set<() => void>();
  const tell = (): void => {
    for (const l of [...listeners]) l();
  };
  return {
    get: () => [...transient.values()].at(-1) ?? pinned?.rows ?? null,
    set: (next, actor) => {
      const voice = voiceOf(actor);
      const now = next === null || next.ids.length === 0 ? null : next;
      if (same(now, transient.get(voice) ?? null)) return;
      // taken out first, so a new hover of this actor is the one set last
      transient.delete(voice);
      if (now !== null) transient.set(voice, now);
      tell();
    },
    of: (actor) => transient.get(actor) ?? (actor === 'user' ? pinned?.rows ?? null : null),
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
