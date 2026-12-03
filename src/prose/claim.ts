/**
 * A CLAIM on a ref: the number a phrase states, stored beside the ref in the
 * `describe` commit, so the library can read the cited position and say
 * whether the record holds it. The claim is stored; the CHECK is derived at
 * every read and never stored. See ./README.md, "Claims".
 */

/** What a claim may count. `measure` is the discriminant; each measure has one reader (`../session/claims/`). */
export const CLAIM_MEASURES = ['rows'] as const;
export type ClaimMeasure = (typeof CLAIM_MEASURES)[number];

/**
 * A number a phrase states about the position its ref cites.
 *
 * `rows`: the rows selected at the cited position with every filter then in
 * force, of the named table or of the dashboard's only table.
 */
export interface ProseClaim {
  readonly measure: 'rows';
  /** The number the words state: a non-negative safe integer. */
  readonly value: number;
  /** The table counted. Required when the dashboard holds more than one table; absent = the dashboard's only table. */
  readonly table?: string;
}

/** What a read says about one ref. */
export const CHECK_STATUSES = ['holds', 'differs', 'cites', 'not-held', 'off-branch', 'not-checked'] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

/**
 * Why a claim was not checked, one plain word each:
 * - `limit`: more claims than one read checks (`CLAIMS_PER_READ`); this one was past it.
 * - `data-replaced`: the table's rows were replaced since that position (its data version moved).
 * - `version-unknown`: the table's rows can be replaced, and the cited commit did not record which version it was true of.
 * - `computed`: the count would read a table or a column an act computed, which a read does not rebuild at an old position.
 * - `unreadable`: the engine did not answer the count.
 * - `claim-not-read`: the stored claim is not one the door admits ({@link claimFaults}): a log written before
 *   claims had a meaning (3.1.0 stored a ref's `claim` as given) or by hand. It is never read as a number.
 * - `table-missing`: the claim names a table the dashboard does not hold, or names none on a dashboard with several.
 */
export const NOT_CHECKED_REASONS = ['limit', 'data-replaced', 'version-unknown', 'computed', 'unreadable', 'claim-not-read', 'table-missing'] as const;
export type NotCheckedReason = (typeof NOT_CHECKED_REASONS)[number];

/**
 * The CHECK a read serves on a ref, derived at every read, never stored.
 * - `holds`: the count was read from the record at `at` and equals the claim's value.
 * - `differs`: read, and not equal; `recorded` is what the record holds.
 * - `cites`: a ref with no claim whose target is held.
 * - `not-held`: the cited commit, bookmark or saved selection is not held any more.
 * - `off-branch`: the cited position is not on the lineage of the words.
 * - `not-checked`: the count was not read at that position; `reason` says why.
 */
export interface ClaimCheck {
  readonly status: CheckStatus;
  /** The count the record holds at `at` (`holds`, `differs`). */
  readonly recorded?: number;
  /** The commit the ref's position stands at (absent for a saved selection and for a target not held). */
  readonly at?: string;
  /** Why the count was not read (`not-checked` only). */
  readonly reason?: NotCheckedReason;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Does any ref of this record carry a claim? A record with none is served
 * exactly as it was stored. Asked of stored records too, which a replay does
 * not judge, so it reads anything without throwing.
 */
export function carriesClaim(refs: unknown): boolean {
  return Array.isArray(refs) && refs.some((ref) => isObject(ref) && ref.claim !== undefined);
}

/** A part of a claim's SHAPE that is wrong, named by the door rule that refuses it. */
export type ClaimFault = 'claim' | 'claim-measure' | 'claim-value' | 'claim-table';

/**
 * THE SHAPE RULE of a claim, the one both sides ask: the door refuses each
 * fault in its own sentence (`./claimDoor.ts`), and the reader serves a stored
 * claim with any fault as `not-checked` with `claim-not-read`, never reading it
 * (`../session/claims/checkClaims.ts`). A claim is a record whose `measure` is
 * one of {@link CLAIM_MEASURES}, whose `value` is a whole number from 0 to
 * 2^53 − 1, and whose `table`, when present, is a string. Empty = the shape holds.
 */
export function claimFaults(claim: unknown): readonly ClaimFault[] {
  if (!isObject(claim)) return ['claim'];
  const faults: ClaimFault[] = [];
  if (!(CLAIM_MEASURES as readonly unknown[]).includes(claim.measure)) faults.push('claim-measure');
  if (!isWholeValue(claim.value)) faults.push('claim-value');
  if (claim.table !== undefined && typeof claim.table !== 'string') faults.push('claim-table');
  return faults;
}

/** A claim's `value`: a whole number from 0 to 2^53 − 1. */
export const isWholeValue = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** Does this stored value have a claim's shape? The reader's question; the door asks {@link claimFaults} for the sentences. */
export const isProseClaim = (claim: unknown): claim is ProseClaim => claimFaults(claim).length === 0;

/**
 * THE DIGIT RULE: do a span's digits agree with a claim's value? Grouping
 * separators are removed — a `,` or a space with a digit on each side — then,
 * when what is left holds one or more runs of the digits 0–9, one run must
 * equal `value` written in decimal. A span with no digit agrees with any
 * value: the library does not read words ("three orders"), and nothing else
 * in the text is parsed.
 */
export function spanDigitsAgree(span: string, value: number): boolean {
  const joined = span.replace(/(?<=[0-9])[, ](?=[0-9])/g, '');
  const runs = joined.match(/[0-9]+/g);
  return runs === null || runs.includes(String(value));
}
