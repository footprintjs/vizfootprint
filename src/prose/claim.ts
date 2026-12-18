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
 * A number a phrase states about the COMMIT its ref cites — never a
 * bookmark, a name that can move, nor a saved selection, which has no
 * position.
 *
 * `rows`: the rows selected at the cited commit with every filter then in
 * force, of the named table or of the dashboard's only table — the
 * whole-dashboard count (`selectedRows`), not one chart's: a filter on a
 * column the table lacks is dropped, as on the screen, and a filter that
 * reaches the table only by travelling a relation is not applied (a chart on
 * that table the relation reaches does apply it).
 */
export interface ProseClaim {
  /** One of {@link CLAIM_MEASURES}: the type follows the list, so a second measure is one word there, not an edit here. */
  readonly measure: ClaimMeasure;
  /** The number the words state: a non-negative safe integer. */
  readonly value: number;
  /** The table counted. Required when the dashboard holds more than one table; absent = the dashboard's only table. */
  readonly table?: string;
}

/** What a read says about one ref. */
export const CHECK_STATUSES = ['holds', 'differs', 'cites', 'not-held', 'off-branch', 'not-checked'] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

/** Reasons a position's recorded rows cannot be compared to the table held now. */
export const DATA_VERSION_REASONS = ['data-replaced', 'version-unknown', 'version-incomparable'] as const;

/**
 * Why a claim was not checked, one plain word each:
 * - `limit`: more claims than one read checks (`CLAIMS_PER_READ`); this one was past it.
 * - `data-replaced`: the table's rows were replaced since that position (its data version moved).
 * - `version-incomparable`: a version was named with the 3.x check.
 * - `version-unknown`: the table's rows can be replaced, and the cited commit did not record which version it was true of.
 * - `computed`: the count would read a table or a column an act computed, which a read does not rebuild at an old position.
 * - `unreadable`: the engine did not answer the count.
 * - `claim-not-read`: the stored ref or its claim is not one the door admits ({@link storedClaimReadable}: the
 *   span, a commit as the one target, the shape, the digit rule): a log written before claims had a meaning
 *   (3.1.0 stored a ref's `claim` as given), by another build (a claim on a bookmark) or by hand. It is never
 *   read as a number.
 * - `table-missing`: the claim names a table the dashboard does not hold, or names none on a dashboard with several.
 * - `relation-filter`: a filter in force at the cited commit reaches the table across a declared relation (its
 *   source's table is joined to this one, and this table lacks a column it names). A chart on the table applies
 *   it and the count does not, so no count is served.
 */
export const NOT_CHECKED_REASONS = ['limit', ...DATA_VERSION_REASONS, 'computed', 'unreadable', 'claim-not-read', 'table-missing', 'relation-filter'] as const;
export type NotCheckedReason = (typeof NOT_CHECKED_REASONS)[number];

/**
 * The CHECK a read serves on a ref, derived at every read, never stored.
 * - `holds`: the count was read from the record at `at` and equals the claim's value.
 * - `differs`: read, and not equal; `recorded` is what the record holds.
 * - `cites`: a ref with no claim whose target is held.
 * - `not-held`: the cited commit, bookmark or saved selection is not held any more (a bookmark or a saved
 *   selection only on a ref with no claim).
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

/** A stored ref whose claim {@link storedClaimReadable} admits: it cites a commit, and its claim has the shape. */
export interface ReadableClaimRef {
  readonly commit: string;
  readonly claim: ProseClaim;
}

/**
 * THE DOOR'S WHOLE RULE, asked of a STORED ref that carries a claim (a replay
 * does not run the door, and a log from another build or written by hand can
 * hold anything): the span is inside the text, the ref names exactly one
 * target and it is a `commit` (never a bookmark or a saved selection), a
 * `label` is a string, the claim has the shape ({@link claimFaults}), and the
 * span's digits agree with its value ({@link spanDigitsAgree}). The door
 * refuses each of these in its own sentence (`./validate.ts`,
 * `./claimDoor.ts`); the reader serves a ref that fails any of them
 * `not-checked` with `claim-not-read` and reads nothing. The shared rule the
 * reader judges apart is the table, which can be cut on one branch and not
 * another (`table-missing`).
 */
export function storedClaimReadable(ref: Record<string, unknown>, text: unknown): ref is Record<string, unknown> & ReadableClaimRef {
  const span = ref.span;
  if (!Array.isArray(span) || span.length !== 2 || !span.every((n) => Number.isInteger(n) && (n as number) >= 0)) return false;
  const [start, end] = span as [number, number];
  const length = typeof text === 'string' ? text.length : 0;
  if (!(start < end && end <= length)) return false;
  if (typeof ref.commit !== 'string' || typeof ref.bookmark === 'string' || typeof ref.saved === 'string') return false;
  if (ref.label !== undefined && typeof ref.label !== 'string') return false;
  return isProseClaim(ref.claim) && spanDigitsAgree((text as string).slice(start, end), ref.claim.value);
}

/**
 * THE GROUPING SEPARATORS, a closed list of six: the only characters that
 * join two runs of digits into one number, and only between a digit and a
 * run of EXACTLY three digits. Nothing else groups: a period does not, so
 * `1.204` is 1 and 204. The narrow no-break space is what
 * `Intl.NumberFormat('fr-FR')` writes, the Arabic thousands separator what
 * `ar-EG` writes.
 */
export const GROUPING_SEPARATORS = Object.freeze([
  { char: ',', code: 'U+002C', name: 'comma' },
  { char: ' ', code: 'U+0020', name: 'space' },
  { char: '\u00A0', code: 'U+00A0', name: 'no-break space' },
  { char: '\u2009', code: 'U+2009', name: 'thin space' },
  { char: '\u202F', code: 'U+202F', name: 'narrow no-break space' },
  { char: '\u066C', code: 'U+066C', name: 'Arabic thousands separator' },
] as const);

/** A separator of {@link GROUPING_SEPARATORS} between a digit and a run of exactly three digits. */
const GROUPING = new RegExp(`(?<=\\p{Nd})[${GROUPING_SEPARATORS.map((s) => s.char).join('')}](?=\\p{Nd}{3}(?!\\p{Nd}))`, 'gu');

/**
 * THE DIGIT RULE: do a span's digits agree with a claim's value? A digit is
 * any Unicode decimal digit (`\p{Nd}`: 0–9, Arabic-Indic, Persian,
 * full-width, Devanagari …), read by its numeric value. One of the six
 * {@link GROUPING_SEPARATORS} joins two digit runs only when it stands
 * between a digit and a run of EXACTLY three digits (`1,204` and `1 204` are
 * 1204); anywhere else it ends the run (`8 9` is 8 and 9), and every other
 * character ends it too (`1.204` is 1 and 204). When the span then holds one
 * or more runs, one must equal `value`; a span with no digit agrees with any
 * value: the library does not read words ("three orders"), and nothing else
 * in the text is parsed.
 */
export function spanDigitsAgree(span: string, value: number): boolean {
  const runs = digitRuns(span);
  return runs.length === 0 || runs.some((run) => run === BigInt(value));
}

/** The numbers a span's digit runs read as, under the grouping rule of {@link spanDigitsAgree}. */
export function digitRuns(span: string): readonly bigint[] {
  const joined = span.replace(GROUPING, '');
  return (joined.match(/\p{Nd}+/gu) ?? []).map((run) => BigInt([...run].map(digitValue).join('')));
}

/**
 * The value of one decimal digit. Unicode encodes every set of decimal digits
 * as a contiguous run of code points from its 0 to its 9, and neighbouring
 * sets (the mathematical digits) follow one another whole — so a digit's value
 * is its distance from the start of the unbroken stretch of digits it stands
 * in, modulo 10.
 */
function digitValue(digit: string): number {
  const code = digit.codePointAt(0)!;
  let start = code;
  while (start > 0 && /^\p{Nd}$/u.test(String.fromCodePoint(start - 1))) start--;
  return (code - start) % 10;
}
