import type { Actor } from '../../../cause/index.js';
import type { SideAct } from '../../orderedHistory/types.js';
import { GapLedger } from '../../gapLedger.js';
import { PublicationScope } from '../../publicationScope.js';
import type { Asks } from '../../refusalNow.js';
import type { LiveSession } from '../state.js';

/** Thrown where an act would land, on a session that only judges. It is no failure of the act. */
export class WouldLand extends Error {}

/** The scope of an act that may not land: it stops where the judging ends, and at a commit whatever a door does. */
class JudgingScope extends PublicationScope {
  override judged(): never {
    throw new WouldLand('this session only judges: nothing lands');
  }

  override commit(): never {
    return this.judged();
  }
}

/**
 * The library's own doors, wherever the page put another in their place (`session.dispatch = …`). A page's door calls
 * the session that it wraps, so an act judged through it would land there.
 */
function ownDoors(session: LiveSession): Partial<LiveSession> {
  const doors = Object.getPrototypeOf(session) as Record<PropertyKey, unknown>;
  return Object.fromEntries(Reflect.ownKeys(session).filter((name) => typeof doors[name] === 'function').map((name) => [name, doors[name]]));
}

/**
 * This session as it stands, for judging: every read is the session's own, and every act stops where it would land.
 * What a door writes before its act lands goes into copies: the declaration that a person's act brings. `own` says
 * where a refusal is written.
 */
function judging(session: LiveSession, own: Partial<LiveSession>): LiveSession {
  const members: Partial<LiveSession> = {
    ...ownDoors(session),
    openPublication: () => new JudgingScope(session.log, session._cursor),
    localAnalyses: new Map(session.localAnalyses),
    localDeclaredBy: new Map(session.localDeclaredBy),
    broughtBy: new Map([...session.broughtBy].map(([id, brought]) => [id, { ...brought }])), // an act marks its own as ended
    ...own,
  };
  // Defined and not assigned: an assignment stops at a member that the page made read-only on its session.
  return Object.create(session, Object.getOwnPropertyDescriptors(members)) as LiveSession;
}

/** A refusal is written nowhere. */
const unrecorded = (session: LiveSession): LiveSession => judging(session, { gapLedger: new GapLedger(), journal: () => undefined });

/** A refusal is the session's own gap and journal row. The journal finds its session by the object, so the row is handed to the real one. */
const recorded = (session: LiveSession): LiveSession => judging(session, { journal: (actor: Actor | undefined, act: SideAct) => session.journal(actor, act) });

/** The refusal that `asks` meets on this session, or `undefined`: it came to where it lands, it is no refusal, or it threw (its land throws it too). */
async function refusalOn<Answer extends { readonly ok?: unknown }>(session: LiveSession, asks: Asks<Answer>, withYes: boolean): Promise<Answer | undefined> {
  try {
    const answer = await asks(session, withYes);
    return answer.ok === false ? answer : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Judged twice, and the first time leaves no trace: with a person's yes, since that is what is about to be asked for.
 * Only what is refused even then is asked again as the call stands, and that refusal is recorded. The second one also
 * settles what changed meanwhile: an act that could land by then is not refused.
 */
export async function refusalNowOf<Answer extends { readonly ok?: unknown }>(session: LiveSession, asks: Asks<Answer>): Promise<Answer | undefined> {
  return await refusalOn(unrecorded(session), asks, true) === undefined ? undefined : refusalOn(recorded(session), asks, false);
}
