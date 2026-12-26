import type { LiveSession } from '../state.js';
import { columnsGoneAt, derivedAt, tablesCutAt } from '../read/derived.js';

/**
 * The act a derived column NAME asks about. `why({ kind: 'column' })` names a
 * column the way a person does, and two branches may both have computed one
 * by that name, so the name alone is not always an answer.
 *
 * The cursor's branch decides when it can: the `risk` in front of you is the
 * one you ask about. Off every such branch the name still answers IF exactly
 * one act in this session ever produced it — which is what keeps `why()`
 * working after the branch that made the column is archived or switched away
 * from (TL-1: parking a path must not destroy the statistics). Only when
 * SEVERAL acts made that name and none is on this branch is there no answer,
 * because any one of them would be a guess — and a guess is precisely the
 * failure this whole area exists to remove.
 *
 * Where several tables have a column of the name, the first of them is meant. An act
 * that a replay could not make again made that name too, and its answer is not here: so
 * where the name on the first table is that act's, no other table answers in its place.
 */
export function slotForColumn(session: LiveSession, column: string): string | undefined {
  for (const table of [...session.runtime.tables, ...tablesCutAt(session)]) {
    const hit = derivedAt(session, table).get(column);
    if (hit) return hit.physical;
    if (columnsGoneAt(session, table).has(column)) return undefined;
  }
  if (session.notMade.some(({ kind, name }) => kind === 'column' && name === column)) return undefined;
  const made = session.whyColumnSlots.get(column);
  return made?.length === 1 ? made[0] : undefined;
}
