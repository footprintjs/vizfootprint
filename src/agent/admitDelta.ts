/**
 * ADMISSION — may this reply be put together with this held answer?
 *
 * The ordinary door (`applySurfaceDelta` in `./narrow.ts`, called without
 * options) rebuilds an answer only when EVERY part of the result is known to
 * be true at the reply's position. This file owns that rule; `narrow.ts` keeps
 * the overlay. The door never clamps, repairs or guesses: a reply it cannot
 * admit is refused in one sentence per cause, and each sentence says what the
 * caller can do next.
 *
 * Three outcomes:
 *
 *  - `whole`   — the reply is not a delta and omits nothing, so it IS the
 *                answer. The held value is not read.
 *  - `delta`   — the reply holds what moved since the held answer's own
 *                position. `unchanged` names the only parts that may be
 *                carried over from the held answer: the ones the reply
 *                declares `unchanged-since`.
 *  - `refused` — anything else.
 *
 * The small facts at the top (an answer's position, its session, its omitted
 * rows, a row declared unchanged) are also what the budgeted form asks
 * (`./overviewBudget/consume.ts`), so each has one owner. The budgeted form
 * keeps its own coverage checks and its own single sentence.
 */

type Json = Record<string, unknown>;

export type DeltaAdmission =
  | { readonly as: 'whole' }
  | { readonly as: 'delta'; readonly unchanged: ReadonlySet<string> }
  | { readonly as: 'refused'; readonly detail: string };

/** A plain object, or nothing. */
export const record = (value: unknown): Json | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Json : undefined;

/**
 * The position an answer was read at, off its `basis`: `readPosition` when the
 * port gave one (a port opened with a read grant keys `since` by it), else
 * `asOf` (every other port keys `since` by that).
 */
export function positionOf(basis: Json): string | undefined {
  const position = typeof basis['readPosition'] === 'string' ? basis['readPosition'] : basis['asOf'];
  return typeof position === 'string' ? position : undefined;
}

/** Were two answers made by one session of one definition? */
export const sameSession = (one: Json, other: Json): boolean =>
  one['session'] === other['session'] && one['revision'] === other['revision'];

/** The rows an answer lists on `omitted`: none when it has no such key, `undefined` when the key is not a list. */
export function omittedRows(answer: Json): readonly unknown[] | undefined {
  if (!Object.hasOwn(answer, 'omitted')) return [];
  return Array.isArray(answer['omitted']) ? answer['omitted'] : undefined;
}

/** Does this `omitted` row declare its part unchanged since the requested position? */
export const declaredUnchanged = (row: unknown): boolean => record(row)?.['reason'] === 'unchanged-since';

// ── the sentences ────────────────────────────────────────────────────────────

const NOTHING = 'Nothing was applied.';
const ASK_WHOLE = 'Ask again with no arguments and keep that whole answer.';
const ASK_ITS_PORT = 'Ask the port that made the reply again with no arguments and keep that whole answer.';
const quoted = (value: unknown): string => (typeof value === 'string' ? JSON.stringify(value) : 'none');
const counted = (rows: readonly unknown[]): string => `${rows.length} part${rows.length === 1 ? '' : 's'}`;
const refused = (detail: string): DeltaAdmission => ({ as: 'refused', detail });

type Row = { readonly part: string; readonly reason: string };
const isRow = (row: unknown): row is Row => typeof record(row)?.['part'] === 'string' && typeof record(row)?.['reason'] === 'string';

const notOrdinary = (subject: string, advice: string): DeltaAdmission => refused(
  `${subject} carries \`overviewCoverage\`, a field an ordinary port never serves and this door does not read, ` +
  `so this door cannot tell whether it is a whole answer. ${NOTHING} ${advice}`);

const misshapen = (field: string, expected: string): DeltaAdmission => refused(
  `The reply’s \`${field}\` is not what an ordinary port serves (${expected}), so this door cannot tell what the reply covers. ${NOTHING} ${ASK_WHOLE}`);

/**
 * The ordinary door's rule. `held` is consulted only when the reply is a
 * delta, and the reply's own faults are named before the held value's: a
 * reply that leaves a part unknown cannot be applied to anything.
 */
export function admitDelta(heldValue: unknown, replyValue: unknown): DeltaAdmission {
  const reply = record(replyValue);
  if (reply?.['ok'] !== true) {
    return refused(`The reply is not an answer: its \`ok\` is not \`true\` (a port’s refusal carries \`ok: false\`). ${NOTHING} Keep the answer you hold.`);
  }
  if (Object.hasOwn(reply, 'overviewCoverage')) {
    return notOrdinary('The reply', 'The form that reads that field is `applySurfaceDelta(held, reply, { budgetedOverview: true })`.');
  }
  const rows = omittedRows(reply);
  if (rows === undefined || !rows.every(isRow)) return misshapen('omitted', 'a list of `{ part, reason }` rows');
  const since = record(reply['since']);
  const isDelta = since?.['served'] === 'delta';
  const unknown = rows.filter((row) => !(isDelta && declaredUnchanged(row)));
  if (unknown.length > 0) {
    return refused(
      `The reply leaves out ${counted(unknown)} whose value at its position is not known: ` +
      `${unknown.map((row) => `${row.part} (${row.reason})`).join(', ')}. ` +
      `Only a part that a delta declares \`unchanged-since\` is carried over from the held answer. ${NOTHING} ` +
      'Ask again without `of` to rebuild the whole answer; a reader that wants only some parts asks with `of` and without `since`, and reads them off that reply.');
  }
  if (!isDelta) return { as: 'whole' };

  const requested = since['requested'];
  if (typeof requested !== 'string') return misshapen('since.requested', 'the position the delta was asked from, as a string');
  const made = record(reply['basis']);
  if (typeof made?.['session'] !== 'string' || typeof made['revision'] !== 'string') {
    return misshapen('basis', 'the session and the definition revision that made it');
  }

  const held = record(heldValue);
  if (held?.['ok'] !== true) {
    return refused(
      `The reply holds only what moved since position ${quoted(requested)}, and the value you hold is not an answer ` +
      `(its \`ok\` is not \`true\`), so there is nothing to lay the reply over. ${NOTHING} ${ASK_WHOLE}`);
  }
  if (Object.hasOwn(held, 'overviewCoverage')) return notOrdinary('The answer you hold', ASK_ITS_PORT);
  if (record(held['since'])?.['served'] === 'delta') {
    return refused(
      'The value you hold is itself a delta that was never applied (its `since.served` is "delta"), so another delta cannot be laid over it. ' +
      `${NOTHING} Apply it to the answer it was asked from first, or ask again with no arguments and keep that whole answer.`);
  }
  const heldRows = omittedRows(held);
  if (heldRows === undefined || heldRows.length > 0) {
    const why = heldRows === undefined
      ? 'its `omitted` is not a list'
      : `it leaves out ${counted(heldRows)}: ${heldRows.map((row) => (isRow(row) ? `${row.part} (${row.reason})` : 'a row with no name')).join(', ')}`;
    return refused(`The answer you hold is not whole (${why}), so the reply cannot be laid over it. ${NOTHING} ${ASK_WHOLE}`);
  }
  const from = record(held['basis']) ?? {};
  if (!sameSession(from, made)) {
    return refused(
      `The reply was made by session ${quoted(made['session'])}, revision ${quoted(made['revision'])}, and the answer you hold ` +
      `names session ${quoted(from['session'])}, revision ${quoted(from['revision'])}. A delta applies only to an answer of the session that made it. ` +
      `${NOTHING} ${ASK_ITS_PORT}`);
  }
  const position = positionOf(from);
  if (position === undefined) {
    return refused(
      `The reply holds what moved since position ${quoted(requested)}, and the answer you hold names no position ` +
      `(its \`basis\` carries neither \`readPosition\` nor \`asOf\`), so it cannot be shown to be the answer the reply was asked from. ${NOTHING} ${ASK_WHOLE}`);
  }
  if (position !== requested) {
    return refused(
      `The reply holds what moved since position ${quoted(requested)}, and the answer you hold was read at position ${quoted(position)}. ${NOTHING} ` +
      `Apply the reply to the answer read at ${quoted(requested)}, or ask again with \`since\` set to ${quoted(position)} and no \`of\`.`);
  }
  const unchanged = new Set(rows.map((row) => row.part));
  const missing = [...unchanged].filter((part) => !Object.hasOwn(held, part));
  if (missing.length > 0) {
    return refused(
      `The reply calls ${counted(missing)} unchanged since position ${quoted(requested)} (${missing.join(', ')}), and the answer you hold ` +
      `does not carry ${missing.length === 1 ? 'it' : 'them'}, so the rebuilt answer would lack ${missing.length === 1 ? 'it' : 'them'}. ${NOTHING} ${ASK_WHOLE}`);
  }
  return { as: 'delta', unchanged };
}
