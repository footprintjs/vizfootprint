import type { ActorMeta } from '../../../selection/index.js';
import { metaOf, placeOf, tableOf, type Place } from '../../layers.js';
import type { LiveSession } from '../state.js';

/** The one frozen empty map every "this view binds nothing" answer shares. */
export const EMPTY_BINDINGS: Readonly<Record<string, string>> = Object.freeze({});

/**
 * The current channel→field visual-encoding map for one view, branch-scoped
 * at the cursor.
 *
 * DETACHED by FREEZING, not by copying. This used to hand back the live
 * cached object: mutating it changed what the next read said (`x: 'FORGED'`)
 * with no commit anywhere. A copy per call would also be correct, but this
 * is read several times per view per `overview()` and once per edge in the
 * encoding-link pass, and the fold only ever REPLACES these maps
 * (`set(id, {...current, …})`) — it never writes into one in place. So they
 * are frozen where they are stored, and handing out the object itself is
 * free and safe.
 */
export function viewEncodings(session: LiveSession, address: string): Readonly<Record<string, string>> {
  return session.activeEncodings.get(address) ?? EMPTY_BINDINGS;
}

// ── layers: an address resolved against the map (../../layers.ts) ───────────────
/** The place an address names: its view, and its layer when it is a layer address; undefined for an unknown view or layer. */
export function sessionPlace(session: LiveSession, address: string): Place | undefined {
  return placeOf(session.runtime.views, address);
}

/** True iff the address names a declared view, or a declared layer of one — the guard every `runtime.views.has(viewId)` on an act became. */
export function holdsView(session: LiveSession, address: string): boolean {
  return sessionPlace(session, address) !== undefined;
}

/**
 * The table an act at this address is gated on. WHY: a view declares no
 * table, so its acts are judged against the session's default table as they
 * always were; a layer declares one, and its acts are judged against that —
 * the whole point of a layer (../../../def/README.md, "Layers"). An unknown
 * address answers the default so the door that follows can refuse it by name.
 */
export function tableFor(session: LiveSession, address: string): string {
  const place = sessionPlace(session, address);
  return place === undefined ? session.defaultTable : tableOf(place, session.defaultTable);
}

/**
 * The layer addresses that read for a FRAME — a view whose own address reads
 * no rows (`LinkView.frame`) — or undefined for every address that reads:
 * a plain view, a layered view with its own binding, a layer. Read off the
 * MAP (`runtime.links.views`, the base graph; a `link` edit moves edges,
 * never nodes) so the session never re-derives what the def door decided.
 */
export function frameOf(session: LiveSession, address: string): readonly string[] | undefined {
  return session.runtime.links.views.find((v) => v.viewId === address)?.frame;
}

/** The registry meta a commit at this address lands with — the view's, or the layer's own (a layer is its own source under its address). */
export function metaFor(session: LiveSession, address: string): ActorMeta {
  return metaOf(sessionPlace(session, address)!); // every door judged the address before landing
}
