/**
 * The meaning table as the port holds it: only a table `readMeanings` served,
 * checked once more against the session's own views when the port is made.
 * See `./README.md`.
 */
import { isServedMeanings, type DeclaredMeaning, type Meanings } from '../../meaning/index.js';
import { quote } from '../../name/quote.js';
import { listed } from '../../prose/listed.js';
import type { InteractionSession } from '../../session/index.js';
import { viewActsNow, type ViewActsOwner } from '../../session/viewActs.js';

/** One entry of the `meanings` part: one kind of act on one view, with the app's meaning or marked as not declared. */
export type ViewMeaning =
  | { readonly viewId: string; readonly kind: string; readonly means: string; readonly phrases?: readonly string[]; readonly from: 'app' }
  | { readonly viewId: string; readonly kind: string; readonly declared: false };

/** The app's meaning of an act that just landed, as `viz.dispatch` answers it. */
export interface DeclaredMeaningOfAct {
  readonly means: string;
  readonly from: 'app';
}

/** A view as the part reads it: `overview().views` fits. */
interface ViewKinds {
  readonly viewId: string;
  readonly selectionKinds: readonly string[];
  readonly canProbe?: boolean;
}

/** The table, held by the port. */
export interface DeclaredActs {
  /** The `meanings` part: one entry per (view that can be acted on, kind), in the views' order, then each view's kind order. */
  meaningsOf(views: readonly ViewKinds[]): ViewMeaning[];
  /** The app's meaning of an act on this exact address, or `undefined` when the app declared none. */
  meaningOf(address: string, kind: string): DeclaredMeaningOfAct | undefined;
}

/** How many differences a refusal names before it counts the rest. */
const NAMED_DIFFERENCES = 3;

const pairKey = (viewId: string, kind: string): string => JSON.stringify([viewId, kind]);

/**
 * Check `meanings` against `session`'s views and hold it. Throws a
 * `TypeError` naming `meanings`, as the port throws for any option it cannot
 * take: for a value that is not a table `readMeanings` served (asked before
 * any of its methods is called), for a session the library did not build, for
 * a row about a view whose acts land on its layers, and for a table read
 * against other views (the first three differences named, the rest counted).
 */
export function declaredActs(session: InteractionSession, meanings: Meanings): DeclaredActs {
  if (!isServedMeanings(meanings)) throw new TypeError('meanings must be the table `readMeanings` serves (`vizfootprint/meaning`), from the same copy of the library that made this port');
  if (!(viewActsNow in session)) throw new TypeError('meanings requires a session the library built: it reads the session\'s own views');
  // the library's own frozen table: no caller code runs below
  const rows = meanings.all();
  const views = (session as InteractionSession & ViewActsOwner)[viewActsNow]();

  // a meaning names the exact address an act lands on, and a table names views, not layers (yet)
  const onLayers = views.filter((view) => view.frame !== undefined && rows.some((row) => row.viewId === view.viewId));
  if (onLayers.length > 0) {
    const named = onLayers.map((view) => `${quote(view.viewId)} (its acts land on ${view.frame!.map((address) => quote(address)).join(', ')})`);
    throw new TypeError(`meanings declares a meaning for a view whose acts land on its layers: ${named.join('; ')}. A meaning cannot name a layer yet: remove the row.`);
  }

  // the session's own offer: every kind of every view that can be acted on, as `overview().views` states it
  const offered = new Map<string, { viewId: string; kind: string }>();
  for (const view of views) {
    if (!view.canProbe) continue;
    for (const kind of view.selectionKinds) offered.set(pairKey(view.viewId, kind), { viewId: view.viewId, kind });
  }
  // the table's: what it declares and what it says it does not
  const covered = new Map<string, { viewId: string; kind: string }>();
  for (const pair of [...rows, ...meanings.undeclared()]) covered.set(pairKey(pair.viewId, pair.kind), pair);

  const differences: string[] = [];
  for (const [key, { viewId, kind }] of covered) {
    if (!offered.has(key)) differences.push(`the table covers ${quote(kind)} on ${quote(viewId)}, which this session's views do not offer`);
  }
  for (const [key, { viewId, kind }] of offered) {
    if (!covered.has(key)) differences.push(`the view ${quote(viewId)} offers ${quote(kind)}, which the table was not read against`);
  }
  if (differences.length > 0) {
    throw new TypeError(`meanings was read against other views than this session's: ${listed(differences, '; ', NAMED_DIFFERENCES)}. Read the table against this session's overview().views.`);
  }

  const rowOf = (viewId: string, kind: string): DeclaredMeaning | undefined => meanings.of(viewId, kind);
  return {
    meaningsOf: (live) => live.filter((view) => view.canProbe !== false).flatMap((view) => view.selectionKinds.map((kind): ViewMeaning => {
      const row = rowOf(view.viewId, kind);
      if (row === undefined) return { viewId: view.viewId, kind, declared: false };
      return { viewId: view.viewId, kind, means: row.means, ...(row.phrases === undefined ? {} : { phrases: [...row.phrases] }), from: 'app' };
    })),
    meaningOf: (address, kind) => {
      const row = rowOf(address, kind);
      return row === undefined ? undefined : { means: row.means, from: 'app' };
    },
  };
}
