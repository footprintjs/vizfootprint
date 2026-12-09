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

/**
 * Read the own keys of a host's statement as plain data, each once, from its
 * descriptor: no getter runs, and a key `known` does not name is refused.
 * `name` is what the statement is called in the refusal. Never throws.
 */
export function plainKeys<K extends string>(raw: unknown, name: string, known: (key: string | symbol) => key is K, shape: string): { readonly ok: true; readonly read: { readonly [key in K]?: unknown } } | { readonly ok: false; readonly detail: string } {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, detail: `${name} must be an object ${shape}` };
  const read: { [key in K]?: unknown } = {};
  try {
    for (const key of Reflect.ownKeys(raw)) {
      if (!known(key)) return { ok: false, detail: `${name} carries an unknown key` };
      const property = Object.getOwnPropertyDescriptor(raw, key);
      if (property === undefined || !('value' in property)) return { ok: false, detail: `${name}.${key} must be plain data, not a getter` };
      read[key] = property.value;
    }
  } catch {
    return { ok: false, detail: `${name} could not be read as plain data` };
  }
  return { ok: true, read };
}

/**
 * Read an approval as plain data, once. `optional` reads `undefined` as none;
 * `position` admits the `asOf` a host door takes (a stored approval has none).
 * Never throws: what cannot be read is a refusal with its sentence.
 */
export function parseApproval(raw: unknown, options: { readonly optional?: boolean; readonly position?: boolean } = {}): ApprovalParseResult {
  if (raw === undefined && options.optional === true) return { ok: true, approval: undefined };
  const plain = plainKeys(raw, 'approval', (key): key is 'by' | 'approver' | 'asOf' => key === 'by' || key === 'approver' || (options.position === true && key === 'asOf'), 'that names who approved: { by, approver? }');
  if (!plain.ok) return plain;
  const { by, approver, asOf } = plain.read;
  if (!isActor(by)) return { ok: false, detail: `approval.by must be one of ${ACTORS.join('|')}` };
  if (approver !== undefined && !identifier(approver)) return { ok: false, detail: 'approval.approver, if present, must be text of 1 to 256 characters' };
  if (asOf !== undefined && (typeof asOf !== 'string' || asOf.length === 0)) return { ok: false, detail: 'approval.asOf, if present, must be the position stamp the approver was shown' };
  return {
    ok: true,
    approval: Object.freeze({ by, ...(approver !== undefined ? { approver } : {}) }),
    ...(asOf !== undefined ? { asOf } : {}),
  };
}
