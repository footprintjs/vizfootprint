/**
 * The served table: every answer computed once, frozen, in view order then
 * the view's kind order, whatever the order of the app's rows.
 */
import type { DeclaredMeaning, Meanings, UndeclaredAct, ViewKindMeaning } from './types.js';

/** A view as the table reads it: its id, its kinds once each in its order, and whether it can be acted on. */
export interface ViewOffer {
  readonly viewId: string;
  readonly kinds: readonly string[];
  readonly actable: boolean;
}

const NOTHING: readonly never[] = Object.freeze([]);

/** Every table this module served. Module-private: only {@link serveMeanings} adds to it. */
const SERVED = new WeakSet<object>();

/**
 * Is this a table `readMeanings` served? Asked of the value itself, never of
 * anything it holds: no method, getter or Proxy trap of the caller's runs.
 * A hand-built object with the same methods, a Proxy over a served table and
 * an object made from one (`Object.create`) are not.
 */
export function isServedMeanings(value: unknown): value is Meanings {
  return typeof value === 'object' && value !== null && SERVED.has(value);
}

/** The lookups over checked rows (`declared`: viewId → kind → row). A view that cannot be acted on offers no kind. */
export function serveMeanings(offers: readonly ViewOffer[], declared: ReadonlyMap<string, ReadonlyMap<string, DeclaredMeaning>>): Meanings {
  const byView = new Map<string, readonly ViewKindMeaning[]>();
  const all: DeclaredMeaning[] = [];
  const undeclared: UndeclaredAct[] = [];
  for (const { viewId, kinds, actable } of offers) {
    if (!actable) continue;
    const rows = declared.get(viewId);
    const entries = kinds.map((kind): ViewKindMeaning => {
      const meaning = rows?.get(kind);
      if (meaning !== undefined) {
        all.push(meaning);
        return Object.freeze({ kind, declared: true as const, meaning });
      }
      undeclared.push(Object.freeze({ viewId, kind }));
      return Object.freeze({ kind, declared: false as const });
    });
    byView.set(viewId, Object.freeze(entries));
  }
  Object.freeze(all);
  Object.freeze(undeclared);
  const served: Meanings = Object.freeze({
    of: (viewId: string, kind: string) => declared.get(viewId)?.get(kind),
    forView: (viewId: string) => byView.get(viewId) ?? NOTHING,
    all: () => all,
    undeclared: () => undeclared,
  });
  SERVED.add(served);
  return served;
}
