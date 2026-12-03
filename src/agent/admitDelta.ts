/**
 * ADMISSION — may this reply be put together with this held answer?
 *
 * The ordinary door (`applySurfaceDelta` in `./narrow.ts`, called without
 * options) rebuilds an answer only from a reply and a held answer that it can
 * check against each other. This file owns that rule; `narrow.ts` keeps the
 * overlay. The door never clamps, repairs or guesses: a reply it cannot admit
 * is refused in one sentence per cause, and a sentence gives advice only when
 * following it leads somewhere.
 *
 * Three outcomes:
 *
 *  - `whole`   — the reply is not a delta and omits nothing, so it IS the
 *                answer. The held value is not read.
 *  - `delta`   — the reply holds what moved since the held answer, and names
 *                that answer as the one it was made from. `unchanged` names
 *                the only parts that may be carried over from the held
 *                answer: the ones the reply declares `unchanged-since`.
 *  - `refused` — anything else.
 *
 * POSITION IS NOT IDENTITY, so the last check is on content. A port opened
 * without a read grant names the cursor (`asOf`), and two different answers
 * can be served at one cursor. Every delta therefore names the answer it was
 * made from (`since.madeFrom`, `./answerName.ts`), and {@link isMadeFrom}
 * names the held answer and compares. The checks before it stay, because each
 * gives a better sentence for its own cause.
 *
 * The door decides the rest from a plain copy of each envelope, read once
 * (`./deltaEnvelope.ts`), and prints untrusted text cut and escaped
 * (`./quoted.ts`). Naming reads the held answer itself, every part of it.
 *
 * The small facts at the top (an answer's position, its session, its omitted
 * rows, a row declared unchanged, the name a delta gives its base) each have
 * one owner here. The budgeted form (`./overviewBudget/consume.ts`) asks three
 * of them and runs the same {@link isMadeFrom}; it keeps its own coverage
 * checks, its own position check and its own single sentence.
 */
import { answerName, earlierAnswerName, isAnswerName, isEarlierAnswerName, printedName } from './answerName.js';
import { accessorPathOf, envelopeOf, isOmittedRow, type OmittedRow } from './deltaEnvelope.js';
import { earlierRevisionOf, earlierRevisionSentence } from './earlierRevision.js';
import { asPlainObject } from './plainObject.js';
import { listed, quoted } from './quoted.js';

type Json = Record<string, unknown>;

export type DeltaAdmission =
  | { readonly as: 'whole' }
  | { readonly as: 'delta'; readonly unchanged: ReadonlySet<string> }
  | { readonly as: 'refused'; readonly detail: string };

/**
 * The position an answer was read at, off its `basis`: `readPosition` when the
 * port gave one (a port opened with a read grant keys `since` by it), else
 * `asOf` (every other port keys `since` by that). Each is read once. A
 * `readPosition` that is not a string is no position: `asOf` does not stand
 * in for it.
 */
export function positionOf(basis: Json): string | undefined {
  const given = basis['readPosition'];
  const position = given === undefined ? basis['asOf'] : given;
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
export const declaredUnchanged = (row: unknown): boolean => asPlainObject(row)?.['reason'] === 'unchanged-since';

/** The name a delta gives the answer it was made from (`since.madeFrom`), when it gives one. */
export function namedBase(since: Json): string | undefined {
  const name = since['madeFrom'];
  return isAnswerName(name) ? name : undefined;
}

/**
 * THE NAME CHECK, the one both forms of the door run: was this delta made from
 * this held answer? The delta names its base; the held answer is named here,
 * from its content. A delta that names no base was made from nothing this
 * door can check, so the answer is no.
 */
export const isMadeFrom = (held: Json, since: Json): boolean => namedBase(since) === answerName(held);

// ── the sentences ────────────────────────────────────────────────────────────

const NOTHING = 'Nothing was applied.';
const ASK_WHOLE = 'Ask again with no arguments and keep that whole answer.';
const ASK_ITS_PORT = 'Ask the port that made the reply again with no arguments and keep that whole answer.';
const PLAIN_DATA = 'Hand this door plain data, such as the parsed JSON of each answer.';
const counted = (items: readonly unknown[]): string => `${items.length} part${items.length === 1 ? '' : 's'}`;
const refused = (detail: string): DeltaAdmission => ({ as: 'refused', detail });
const named = (rows: readonly OmittedRow[]): string => listed(rows.map((row) => `${quoted(row.part)} (${quoted(row.reason)})`));

/** The two values of `overviewCoverage` the budgeted form rebuilds from. Any other value is a partial reply to both forms. */
const BUDGETED = new Set<unknown>(['complete', 'delta']);

const misshapen = (field: string, expected: string): DeltaAdmission => refused(
  `The reply’s \`${field}\` is not what this door reads (${expected}), so this door cannot tell what the reply covers. ${NOTHING} ${ASK_WHOLE}`);

/**
 * The sentence for a value the door could not read at all: a getter where data
 * belongs, a read that threw, or a held answer no name can be made of (a value
 * that is not plain data, or one nested too deep). The thrown value is never
 * read: it can be a Proxy, and anything asked of it would run its own trap.
 */
export function unreadable(thrown: unknown): string {
  const path = accessorPathOf(thrown);
  return path !== undefined
    ? `A field this door reads, \`${path}\`, is a getter here and not data, and this door runs no getter. ${NOTHING} ${PLAIN_DATA}`
    : `This door stopped on an error while it read the reply and the answer you hold: a read that threw, a value that is not plain data (such as a function or a \`Map\`), ` +
      `or data nested too deep to walk. ${NOTHING} ${PLAIN_DATA}`;
}

/**
 * The ordinary door's rule. `held` is consulted only when the reply is a
 * delta, and the reply's own faults are named before the held value's: a
 * reply that leaves a part unknown cannot be applied to anything.
 */
export function admitDelta(heldValue: unknown, replyValue: unknown): DeltaAdmission {
  const reply = envelopeOf(replyValue);
  if (reply?.['ok'] !== true) {
    return refused(`The reply is not an answer: its \`ok\` is not \`true\` (a port’s refusal carries \`ok: false\`). ${NOTHING} Keep the answer you hold.`);
  }
  if (Object.hasOwn(reply, 'overviewCoverage')) {
    const coverage = `The reply carries \`overviewCoverage\`: ${quoted(reply['overviewCoverage'])}`;
    return refused(BUDGETED.has(reply['overviewCoverage'])
      ? `${coverage}, which a port opened with \`overviewMaxBytes\` serves and this form of the door does not read. ${NOTHING} ` +
        'The form that reads it is `applySurfaceDelta(held, reply, { budgetedOverview: true })`.'
      : `${coverage}. A reply with that value is read as it is: neither form of this door makes a whole answer from it. ${NOTHING}`);
  }
  const rows = omittedRows(reply);
  if (rows === undefined || !rows.every(isOmittedRow)) return misshapen('omitted', 'a list of `{ part, reason }` rows');
  const since = asPlainObject(reply['since']);
  const isDelta = since?.['served'] === 'delta';
  const unknown = rows.filter((row) => !(isDelta && declaredUnchanged(row)));
  if (unknown.length > 0) {
    return refused(
      `The reply leaves out ${counted(unknown)} whose value at its position is not known: ${named(unknown)}. ` +
      `Only a part that a delta declares \`unchanged-since\` is carried over from the held answer. ${NOTHING} ` +
      'Ask again without `of` to rebuild the whole answer; a reader that wants only some parts asks with `of` and without `since`, and reads them off that reply.');
  }
  if (!isDelta) return { as: 'whole' };

  const requested = since['requested'];
  if (typeof requested !== 'string') return misshapen('since.requested', 'the position the delta was asked from, as a string');
  const base = namedBase(since);
  if (isEarlierAnswerName(since['madeFrom'])) return refused(`${earlierAnswerName(since['madeFrom'])} ${NOTHING} ${ASK_WHOLE}`);
  if (base === undefined) {
    return refused(
      `The reply is a delta, and its \`since.madeFrom\` is ${quoted(since['madeFrom'])}: not the name of the answer it was made from, ` +
      'which a port of this release puts there on every delta (`a-sha256:` and 64 lowercase hex). Without that name this door cannot tell which answer the reply applies to. ' +
      `${NOTHING} ${ASK_WHOLE}`);
  }
  const made = asPlainObject(reply['basis']);
  if (typeof made?.['session'] !== 'string' || typeof made['revision'] !== 'string') {
    return misshapen('basis', 'the session and the definition revision that made it, each a string');
  }

  const held = envelopeOf(heldValue);
  if (held?.['ok'] !== true) {
    return refused(
      `The reply holds only what moved since position ${quoted(requested)}, and the value you hold is not an answer ` +
      `(its \`ok\` is not \`true\`), so there is nothing to lay the reply over. ${NOTHING} ${ASK_WHOLE}`);
  }
  if (Object.hasOwn(held, 'overviewCoverage')) {
    return refused(
      'The answer you hold carries `overviewCoverage`, which this form of the door does not read, so it cannot tell whether that answer is whole. ' +
      `${NOTHING} ${ASK_ITS_PORT}`);
  }
  if (asPlainObject(held['since'])?.['served'] === 'delta') {
    return refused(
      'The value you hold is itself a delta that was never applied (its `since.served` is "delta"), so another delta cannot be laid over it. ' +
      `${NOTHING} Apply it to the answer it was asked from first, or ask again with no arguments and keep that whole answer.`);
  }
  const heldRows = omittedRows(held);
  if (heldRows === undefined || heldRows.length > 0) {
    const why = heldRows?.every(isOmittedRow)
      ? `it leaves out ${counted(heldRows)}: ${named(heldRows)}`
      : 'its `omitted` is not a list of `{ part, reason }` rows';
    return refused(`The answer you hold is not whole (${why}), so the reply cannot be laid over it. ${NOTHING} ${ASK_WHOLE}`);
  }
  const from = asPlainObject(held['basis']) ?? {};
  const earlier = earlierRevisionOf(made, from);
  if (earlier !== undefined) return refused(`${earlierRevisionSentence(earlier)} ${NOTHING} ${ASK_WHOLE}`);
  if (!sameSession(from, made)) {
    return refused(
      `The reply was made by session ${quoted(made['session'])}, revision ${printedName(made['revision'])}, and the answer you hold ` +
      `names session ${quoted(from['session'])}, revision ${printedName(from['revision'])}. A delta applies only to an answer of the session that made it. ` +
      `${NOTHING} ${ASK_ITS_PORT}`);
  }
  const position = positionOf(from);
  if (position === undefined) {
    return refused(
      `The reply holds what moved since position ${quoted(requested)}, and the answer you hold names no position: what its \`basis\` gives ` +
      `(\`readPosition\` when it has one, else \`asOf\`) is not a string. So it cannot be shown to be the answer the reply was asked from. ${NOTHING} ${ASK_WHOLE}`);
  }
  if (position !== requested) {
    return refused(
      `The reply holds what moved since position ${quoted(requested)}, and the answer you hold was read at position ${quoted(position)}. ${NOTHING} ` +
      `Apply the reply to the answer read at ${quoted(requested)}, or ask again with \`since\` set to ${quoted(position)} and no \`of\`.`);
  }
  const unchanged = new Set(rows.map((row) => row.part));
  const missing = [...unchanged].filter((part) => !Object.hasOwn(heldValue as object, part));
  if (missing.length > 0) {
    return refused(
      `The reply calls ${counted(missing)} unchanged since position ${quoted(requested)} (${listed(missing.map(quoted))}), and the answer you hold ` +
      `does not carry ${missing.length === 1 ? 'it' : 'them'}, so the rebuilt answer would lack ${missing.length === 1 ? 'it' : 'them'}. ${NOTHING} ${ASK_WHOLE}`);
  }
  if (!isMadeFrom(heldValue as Json, since)) {
    return refused(
      `The reply holds what moved since position ${quoted(requested)} and names the answer it was made from, ${printedName(base)}. ` +
      `The answer you hold names that position too, but its content gives another name, so it is not that answer. ${NOTHING} ` +
      'Apply the reply to the answer it was made from, or ask the port that made the reply again with no arguments and keep that whole answer.');
  }
  return { as: 'delta', unchanged };
}
