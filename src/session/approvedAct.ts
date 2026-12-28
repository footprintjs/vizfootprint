/**
 * A PERSON'S YES OR NO BESIDE AN ACT, AS THE HOST STATED IT.
 *
 * The library verifies nobody. What it records is exactly this: the HOST
 * stated that this actor approved the act, or declined it.
 *
 * THE YES is an option of the act door (`session.dispatch(action, { approval })`),
 * never a field of the act, so nothing a model writes can state it. It is read
 * here once, as plain data (`../log/approval.ts`), and rides to the commit the
 * act lands (`CommitRecord.approval`). An approval may name the position its
 * approver was shown (`asOf`, the stamp `whats_here` serves): the act then
 * lands only while the session stands there, judged by the session's one
 * position rule at the door and again just before the commit is written
 * (`stale-offer`). The position is judged and never recorded.
 *
 * THE NO lands no commit. It is recorded as something not done: a gap under
 * the code `declined` and, where an ordered history is open, the journal's
 * `refused` side act, which keeps who asked (`by`) and says who declined
 * (`declinedBy`). The door is a symbol ({@link declineAct}), as
 * `./viewActs.ts` is: a session the library built has it, and it is not on the
 * session's public interface. The agent port's prepared call is its one caller.
 */
import type { Actor } from '../cause/index.js';
import type { AgentCallIdentity } from '../log/index.js';
import { LAYOUT_VIEW_PREFIX } from '../branches/index.js';
import { ACTORS, isActor } from '../cause/index.js';
import { identifier, parseApproval, plainKeys, type Approval } from '../log/approval.js';
import { MEANING_MAX_CHARACTERS } from '../meaning/bounds.js';
import { escapeQuote, quoteCharacters } from '../name/quote.js';
import { notedOn, type IsReplaced } from './shownAnalysis.js';
import type { DispatchAction, GapOp, GapRow } from './types.js';

/** An approval as the act door read it: what the commit records, the position to judge and, for an analysis run by its name or an adopted path, whether that is still the one that was shown. */
export interface Approved {
  readonly approval: Approval;
  readonly asOf?: string;
  readonly isReplaced?: IsReplaced;
}

/** Read the act door's `approval` option: `undefined` is none; anything unreadable is a sentence. */
export function readApproved(raw: unknown): { readonly ok: true; readonly approved: Approved | undefined } | { readonly ok: false; readonly detail: string } {
  const parsed = parseApproval(raw, { optional: true, position: true });
  if (!parsed.ok) return parsed;
  if (parsed.approval === undefined) return { ok: true, approved: undefined };
  const isReplaced = notedOn(raw);
  return { ok: true, approved: { approval: parsed.approval, ...(parsed.asOf !== undefined ? { asOf: parsed.asOf } : {}), ...(isReplaced !== undefined ? { isReplaced } : {}) } };
}

/** The key a commit lands with: none when nobody approved, so such a commit keeps the bytes it always had. */
export const approvalOf = (approved: Approved | undefined): { readonly approval?: Approval } =>
  approved === undefined ? {} : { approval: approved.approval };

/** The refusal of an approval beside an act that lands no commit: an approval is never dropped without a word. */
export const NO_COMMIT_TO_APPROVE = (what: string): string =>
  `an approval is recorded on the commit an act lands, and ${what} lands none — send it without one`;

/**
 * What an act that can land no commit is, in words, read from its shape alone; `undefined` for an act that may
 * land one. The act door refuses an approval beside such an act, and a prepared call of one has nothing to
 * approve or to decline (one rule for both).
 */
export function commitFree(action: DispatchAction): string | undefined {
  if (action.verb === 'fork' || action.verb === 'bookmark') return `a ${action.verb}`;
  // a navigate lands a commit only as a layout note, a window or a sort (`session.ts · doNavigate`)
  if (action.verb === 'navigate' && action.window === undefined && action.sort === undefined && !(typeof action.viewId === 'string' && action.viewId.startsWith(LAYOUT_VIEW_PREFIX))) return 'a navigate to a view';
  return undefined;
}

/** What an act names, for the gap of an approval or a decline: its view, else its analysis, its link's source, its note's subject. */
export function actTarget(action: DispatchAction): string | undefined {
  const named = action as { readonly viewId?: unknown; readonly analysisId?: unknown; readonly source?: unknown; readonly target?: unknown };
  return [named.viewId, named.analysisId, named.source, named.target].find((name): name is string => typeof name === 'string');
}

/** The longest reason a decline keeps, in characters (code points): the bound of a declared meaning. */
export const DECLINE_REASON_MAX_CHARACTERS = MEANING_MAX_CHARACTERS;

/** The first {@link DECLINE_REASON_MAX_CHARACTERS} characters of a reason. Linear in what it keeps. */
export function cutReason(reason: string): string {
  let cut = 0;
  for (let kept = 0; cut < reason.length && kept < DECLINE_REASON_MAX_CHARACTERS; kept++) cut += reason.codePointAt(cut)! > 0xffff ? 2 : 1;
  return reason.slice(0, cut);
}

/** A declined act, as the prepared call that held it states it. */
export interface DeclinedAct {
  /** The act that was asked for: its verb, and what it named. */
  readonly op: GapOp;
  readonly target?: string;
  /** For a call that is not one act: the tool and how many steps it would have landed (`clear_all, 2 steps`), said in the gap's sentence. */
  readonly what?: string;
  /** Who asked for the act: the side act's `by`, as on every refusal. */
  readonly asked: Actor;
  /** Who declined, in the library's actor words. */
  readonly by: Actor;
  /** The host's own label for whoever declined. */
  readonly approver?: string;
  /** Why, in the decliner's words: inert text, already cut ({@link cutReason}). */
  readonly reason?: string;
  /** The call the act was asked in, when the host named one. */
  readonly agentCall?: AgentCallIdentity;
}

/** A decline as a host states it: who declined, the host's own label for them, and why. */
export interface StatedDecline {
  readonly by: Actor;
  readonly approver?: string;
  readonly reason?: string;
}

const DECLINE_KEYS = (key: string | symbol): key is keyof StatedDecline => key === 'by' || key === 'approver' || key === 'reason';

/** Read a host's decline as plain data, once: the reason comes back cut ({@link cutReason}), an empty one as none. Never throws. */
export function readDecline(raw: unknown): { readonly ok: true; readonly decline: StatedDecline } | { readonly ok: false; readonly detail: string } {
  const plain = plainKeys(raw, 'decline', DECLINE_KEYS, 'that names who declined: { by, approver?, reason? }');
  if (!plain.ok) return plain;
  const { by, approver, reason } = plain.read;
  if (!isActor(by)) return { ok: false, detail: `decline.by must be one of ${ACTORS.join('|')}` };
  if (approver !== undefined && !identifier(approver)) return { ok: false, detail: 'decline.approver, if present, must be text of 1 to 256 characters' };
  if (reason !== undefined && typeof reason !== 'string') return { ok: false, detail: 'decline.reason, if present, must be text' };
  const kept = reason === undefined ? '' : cutReason(reason);
  return { ok: true, decline: { by, ...(approver !== undefined ? { approver } : {}), ...(kept.length > 0 ? { reason: kept } : {}) } };
}

/** What a call that is not one act would have done, for {@link DeclinedAct.what}: the tool's bare name and its steps. */
export const declinedCall = (tool: string, steps: number): string => `${tool}, ${steps} step${steps === 1 ? '' : 's'}`;

/**
 * The one sentence of a declined act: who declined, under the host's label when it gave one, what was declined
 * when it was not one act (the gap's `op` and `target` name one act), and the reason, each quoted once.
 */
export function declinedDetail(declined: Pick<DeclinedAct, 'by' | 'approver' | 'reason' | 'what'>): string {
  const who = declined.approver === undefined ? declined.by : `${declined.by} (${escapeQuote(declined.approver)})`;
  const what = declined.what === undefined ? '' : ` — ${declined.what}`;
  return `declined by ${who}${what}${declined.reason === undefined ? '' : `: ${quoteCharacters(declined.reason, DECLINE_REASON_MAX_CHARACTERS)}`}`;
}

/** Record a declined act: one gap, and its side act where an ordered history is open. Lands no commit. */
export const declineAct = Symbol('record a declined act');

export interface DeclineOwner {
  [declineAct](declined: DeclinedAct): GapRow;
}
