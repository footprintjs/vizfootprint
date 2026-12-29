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
  override readonly onlyJudges = true;

  override judged(): never {
    throw new WouldLand('this session only judges: nothing lands');
  }

  override commit(): never {
    return this.judged();
  }
}

/** The functions of a session as the library wrote them. */
export type Written = Readonly<Record<PropertyKey, unknown>>;

/** Read once from the class (`../../session.ts`), before a page has a session: a page can replace them there too. */
export function functionsOf(type: { readonly prototype: object }): Written {
  const written: Record<PropertyKey, unknown> = {};
  for (let from = type.prototype; from !== Object.prototype; from = Object.getPrototypeOf(from) as object) {
    for (const name of Reflect.ownKeys(from)) {
      const { value } = Object.getOwnPropertyDescriptor(from, name)!; // a getter has none, and is not run
      if (typeof value === 'function' && name !== 'constructor') written[name] ??= value;
    }
  }
  return Object.freeze(written);
}

/** No function of the page stands in the place of one of the library's: what such a door would answer, only the page knows. */
function isAsBuilt(session: LiveSession, written: Written): boolean {
  try {
    return Reflect.ownKeys(written).every((name) => (session as unknown as Written)[name] === written[name]);
  } catch {
    return false; // a function of the library can be read, so what throws there is the page's
  }
}

/**
 * This session as it stands, for judging: every read is the session's own, and every act stops where it would land.
 * Its functions are the ones that the library wrote, whatever a page puts on the session while it is judged. What a
 * door writes before its act lands goes into copies: the declaration that a person's act brings. `own` says where a
 * refusal is written.
 */
function judging(session: LiveSession, written: Written, own: Partial<LiveSession>): LiveSession {
  const members: Partial<LiveSession> = {
    ...written,
    openPublication: () => new JudgingScope(session.log, session._cursor),
    localAnalyses: new Map(session.localAnalyses),
    localDeclaredBy: new Map(session.localDeclaredBy),
    broughtBy: new Map([...session.broughtBy].map(([id, brought]) => [id, { ...brought }])), // an act marks its own as ended
    ...own,
  };
  // defined and not assigned: an assignment stops at what the page made read-only, such as a frozen session
  return Object.create(session, Object.getOwnPropertyDescriptors(members)) as LiveSession;
}

/** A refusal is written nowhere. */
const unrecorded = (session: LiveSession, written: Written): LiveSession => judging(session, written, { gapLedger: new GapLedger(), journal: () => undefined });

/** A refusal is the session's own gap and journal row. The journal finds its session by the object, so the row is handed to the real one. */
const recorded = (session: LiveSession, written: Written): LiveSession => judging(session, written, { journal: (actor: Actor | undefined, act: SideAct) => session.journal(actor, act) });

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
export async function refusalNowOf<Answer extends { readonly ok?: unknown }>(session: LiveSession, written: Written, asks: Asks<Answer>): Promise<Answer | undefined> {
  if (!isAsBuilt(session, written)) return undefined;
  return await refusalOn(unrecorded(session, written), asks, true) === undefined ? undefined : refusalOn(recorded(session, written), asks, false);
}
