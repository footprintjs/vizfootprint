/**
 * THE NAME OF AN ANSWER — one short string computed from the answer's own
 * content, so that a delta can say which answer it was made from.
 *
 * A position does not always name one answer: without a read grant it names
 * the cursor, and a bookmark or a gap row moves the answer and leaves the
 * cursor where it was. So a delta carries the name of its base on
 * `since.madeFrom`, and the door computes the name of the answer the caller
 * holds and compares the two (`./admitDelta.ts · isMadeFrom`). Nobody issues a
 * name and nobody has to remember one: the port names the base it kept, the
 * door names what it is handed, and equal content gives an equal name
 * whichever port served it.
 *
 * CONTENT is the whole answer without its delivery keys ({@link DELIVERY_KEYS},
 * {@link BASIS_DELIVERY_KEYS}): the keys that say how one reply was delivered
 * and are not the same on every copy of one answer. With them left out, these
 * always carry one name: the whole reply as a port served it (plain, with a
 * read grant, with a byte budget), the base that port keeps for it, and the
 * answer the door rebuilt from an earlier delta. Key order does not matter
 * (`../source/stableJson.ts`).
 *
 * WHAT THE NAME IS: the length of the content's stable text, and the
 * repository's one hash over it (`../source/hash.ts`, FNV-1a, 32 bits), in the
 * words an inline payload's version already uses. It catches a held answer
 * that is the wrong one by mistake, and it does not stop intent: it is a
 * 32-bit check, so two different answers of one length share a name by chance
 * about once in 4.3 billion pairs, and on purpose whenever someone who writes
 * one free text of an answer (a bookmark label, a note) chooses it to
 * (`README.md`, "What the name is").
 *
 * WHAT IT READS: every part of the value, at every depth, by ordinary property
 * reads, as `stableJson` makes them. It is meant for plain data, such as the
 * parsed JSON of an answer.
 */
import { fnv1a } from '../source/hash.js';
import { stableJson } from '../source/stableJson.js';
import { isPlainObject } from './plainObject.js';

/** The prefix a name carries, so a reader can tell it from a position (`o-…`, `r-…`). */
export const ANSWER_NAME_PREFIX = 'a-';

/** Top-level keys that describe one delivery of an answer: its narrowing, and the coverage a budgeted port stamps. */
export const DELIVERY_KEYS: ReadonlySet<string> = new Set(['since', 'omitted', 'overviewCoverage']);

/** Keys of `basis` that describe one delivery: the position a port with a read grant issues, which the base it keeps does not carry. */
export const BASIS_DELIVERY_KEYS: ReadonlySet<string> = new Set(['readPosition']);

const without = (value: Record<string, unknown>, keys: ReadonlySet<string>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.has(key)));

/** The name of an answer: `a-<length>-<hash>` of the stable text of its content. */
export function answerName(answer: Record<string, unknown>): string {
  const content = without(answer, DELIVERY_KEYS);
  const basis = content['basis'];
  if (isPlainObject(basis)) content['basis'] = without(basis, BASIS_DELIVERY_KEYS);
  const text = stableJson(content);
  return `${ANSWER_NAME_PREFIX}${String(text.length)}-${fnv1a(text)}`;
}

/** Is this value a name as {@link answerName} writes one? A length of at most 16 digits, so a long string is not read to its end. */
export const isAnswerName = (value: unknown): value is string =>
  typeof value === 'string' && /^a-[1-9][0-9]{0,15}-[0-9a-f]{8}$/.test(value);
