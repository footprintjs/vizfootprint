/**
 * WHO APPROVED AN ACT, AS THE HOST STATED IT.
 *
 * The library verifies nobody. An approval says exactly this: the HOST stated
 * that this actor approved the act. It enters only beside an act, through a
 * host door (`session.dispatch`'s options, a prepared call's `land`), never
 * from the act itself and never from anything a model wrote.
 *
 * One rule reads it everywhere (a host door, a stored record): plain own data,
 * each key read once from its descriptor, so no getter runs and what is judged
 * is what is kept. A key it does not know is refused.
 */
import { ACTORS, isActor, type Actor } from '../cause/index.js';

/** The approval a commit records: who approved it, and the host's own label for that approver. */
export interface Approval {
  /** Who approved, in the library's actor words. */
  readonly by: Actor;
  /** The host's own label for the approver (1 to 256 characters). The library never reads into it. */
  readonly approver?: string;
}

/**
 * An approval as a host states it beside an act. `asOf` is the position the
 * approver was shown (the stamp `whats_here` serves): the act then lands only
 * while the session stands there. It is judged, never recorded.
 */
export interface StatedApproval extends Approval {
  readonly asOf?: string;
}

/** A host's own opaque label: text of 1 to 256 characters (UTF-16 units). */
export function identifier(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 256;
}

export type ApprovalParseResult =
  | { readonly ok: true; readonly approval: Approval | undefined; readonly asOf?: string }
  | { readonly ok: false; readonly detail: string };

const refused = (detail: string): ApprovalParseResult => ({ ok: false, detail });

/**
 * Read an approval as plain data, once. `optional` reads `undefined` as none;
 * `position` admits the `asOf` a host door takes (a stored approval has none).
 * Never throws: what cannot be read is a refusal with its sentence.
 */
export function parseApproval(raw: unknown, options: { readonly optional?: boolean; readonly position?: boolean } = {}): ApprovalParseResult {
  if (raw === undefined && options.optional === true) return { ok: true, approval: undefined };
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return refused('approval must be an object that names who approved: { by, approver? }');
  const read: { by?: unknown; approver?: unknown; asOf?: unknown } = {};
  try {
    for (const key of Reflect.ownKeys(raw)) {
      if (key !== 'by' && key !== 'approver' && !(options.position === true && key === 'asOf')) return refused('approval carries an unknown key');
      const property = Object.getOwnPropertyDescriptor(raw, key);
      if (property === undefined || !('value' in property)) return refused(`approval.${key} must be plain data, not a getter`);
      read[key] = property.value;
    }
  } catch {
    return refused('approval could not be read as plain data');
  }
  const { by, approver, asOf } = read;
  if (!isActor(by)) return refused(`approval.by must be one of ${ACTORS.join('|')}`);
  if (approver !== undefined && !identifier(approver)) return refused('approval.approver, if present, must be text of 1 to 256 characters');
  if (asOf !== undefined && (typeof asOf !== 'string' || asOf.length === 0)) return refused('approval.asOf, if present, must be the position stamp the approver was shown');
  return {
    ok: true,
    approval: Object.freeze({ by, ...(approver !== undefined ? { approver } : {}) }),
    ...(asOf !== undefined ? { asOf } : {}),
  };
}
