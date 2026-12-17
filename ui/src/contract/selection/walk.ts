import { neighbourhoodValueFromWire, type NeighbourhoodValueBody } from 'vizfootprint/data';
import type { RenderSelection, SelectionClauseView } from '../types.js';

/** The consuming view's own live NEIGHBOURHOOD: the question it asked and the answer it recorded. */
export interface SelfSelectedNeighbourhood {
  /** The edges table's two endpoint columns, source side then target side. */
  readonly fields: readonly [string, string];
  /** The node the gesture landed on — what the walk started from. */
  readonly seed: unknown;
  /**
   * How the set was walked, as the commit RECORDED it — the library's own slot
   * ({@link NeighbourhoodValueBody.derivation}), which is typed open for this
   * exact reason: a commit older or newer than this ui build can name a
   * derivation this build does not mint, and it still selects by its recorded
   * `ids`. A consumer that branches on a derivation it knows must keep an
   * honest else.
   */
  readonly derivation: NeighbourhoodValueBody['derivation'];
  /**
   * HOW FAR the walk went, as the commit recorded it — the hops an `'ego'`
   * walk ASKED for, a `'path'`'s length in edges, a `'component'`'s farthest
   * distance ({@link NeighbourhoodValueBody.hops}).
   *
   * `null` is an ANSWER and not an absence: a path that found no path between
   * its two nodes says so. A consumer that draws or writes a distance keeps an
   * honest else for it rather than printing a `1` nobody walked.
   */
  readonly hops: number | null;
  /** The far end a `'path'` walk ran to — present only for a path, the one derivation whose question names a second node. */
  readonly to?: unknown;
  /** The walked set, the seed included — the answer, recorded with its question. */
  readonly ids: readonly unknown[];
}

/**
 * IS THIS ROW A WALK — the ONE reader of that question, for every consumer
 * that forks on it (`walkClause`, `setOf`, a node-link's `withoutWalks`). A
 * walk is a `neighbourhood` clause as its source made it, AND the `match` on
 * the nodes' key it becomes when it travels by its ids (`travelledAt` keeps
 * the source's clause on `via.from`; `src/session/README.md`, "A clause
 * travels a relation"). One owner, so a walk that travelled cannot be a walk
 * to the reader that lights the ego net and a keep-set to the one that
 * outlines a mirrored pick.
 */
export function isWalk(clause: SelectionClauseView): boolean {
  return clause.kind === 'neighbourhood' || clause.via?.from.kind === 'neighbourhood';
}

/**
 * The WALK in force on this frame: the view's own if it has one, else the one
 * that REACHED it.
 *
 * WHY the second half is not a widening of "self": on a node-link the two
 * halves of the act sit on two addresses by construction. The gesture is a
 * node's, but the clause is over the EDGES table (both endpoints in the set),
 * so it is spoken through the edges layer's bundle and lands under the edges
 * address — and the layer that must DRAW the answer is the nodes layer. A
 * reader that only ever looked at its own address would find nothing on the
 * one frame the kind exists for. Arrival is the permission: `selectionForView`
 * has already dropped every clause a `none` or absent link edge blocks.
 *
 * A walk that TRAVELLED to this frame arrives as a `match` on the nodes' key
 * (`travelledAt`; the session travels a walk by its ids — `src/session/README.md`,
 * "A clause travels a relation") and is still the walk: `via.from` carries
 * the clause the source made, and when that is a neighbourhood the row is
 * answered with the SOURCE's `fields` and `value` — the recorded body — so
 * the seed, derivation, hops and ids are read exactly as before it travelled.
 */
function walkClause(selection: RenderSelection): SelectionClauseView | null {
  const own = selection.selfClauseId === null ? undefined : selection.clauses.get(selection.selfClauseId);
  if (own !== undefined && own.kind === 'neighbourhood') return own;
  for (const [viewId, clause] of selection.clauses) {
    if (viewId === selection.selfClauseId || !isWalk(clause)) continue;
    if (clause.kind === 'neighbourhood') return clause;
    // travelled: the row's `fields` and `value` are the source's — the recorded body, read as before it travelled
    const from = clause.via!.from;
    return { ...clause, ...(from.fields !== undefined ? { fields: from.fields } : {}), value: from.value };
  }
  return null;
}

/**
 * The live NEIGHBOURHOOD selection on this frame (protocol 1.3) — or null when
 * there is none (no walk, a cleared walk, or a wire row that lost its endpoint
 * pair or its id list). The graph sibling of {@link selfSelectedValue} /
 * {@link selfSelectedInterval} / {@link selfSelectedCell}: how a node-link
 * lights the ego net a gesture just landed — the SEED as the focus and the
 * walked `ids` as what it touches — from the addressable fold, never from
 * local state.
 *
 * This is why the walked set is carried on the commit at all: the nodes draw
 * the answer the walk RECORDED, so the picture and the record cannot drift,
 * and a reader who travels back in time sees the ego net that walk found
 * rather than the one today's rows would give.
 *
 * Unlike its three siblings it answers for a `selfClauseId` of `null` too: they
 * are about the CONSUMING VIEW's own clause and have nothing to say without
 * one, while this is about the frame — and a whole-dashboard fold has no self
 * to exclude, so the walk in it is still the walk in force.
 */
export function selfSelectedNeighbourhood(selection: RenderSelection): SelfSelectedNeighbourhood | null {
  const walk = walkClause(selection);
  if (walk === null || walk.fields === undefined) return null;
  // the library's own door reads the recorded question — one place answers an absent seed
  // (`null`, UNNAMED), an unreadable derivation and an unreadable hop count, for every consumer
  const body = neighbourhoodValueFromWire(walk.value);
  if (body === null) return null;
  // `to` rides through only when the recorded body has one — an ego reader sees the same object it always did
  return { fields: walk.fields, seed: body.seed, derivation: body.derivation, hops: body.hops, ...('to' in body ? { to: body.to } : {}), ids: body.ids };
}
