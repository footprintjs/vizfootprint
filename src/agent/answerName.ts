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
 * answer the door rebuilt from an earlier delta. Key order does not matter.
 *
 * WHAT THE NAME IS: the library's one content name of kind `answer`
 * (`../name/README.md`): `a-sha256:` and 64 lowercase hex, the SHA-256 of
 * the kind and the content's canonical text. Two different answers sharing a
 * name would take a SHA-256 collision, about 2^128 tries, so a party who
 * writes one free text of an answer (a bookmark label, a note) cannot choose
 * it to match another answer's name. A name proves content only to a reader
 * who computes it again: the door does so for the answer it holds, and takes
 * the delta's `madeFrom` on its port's word.
 *
 * AN EARLIER NAME: a library of version 3 wrote `a-<length>-<8 hex>`, a 32-bit
 * check. Such a name is never compared with a name of this form and never
 * read as one: {@link isEarlierAnswerName} knows it, and the door refuses a
 * delta that carries it in {@link earlierAnswerName}'s sentence.
 *
 * WHAT IT READS: every part of the value, at every depth, by ordinary property
 * reads, as `canonicalText` makes them. It is meant for plain data, such as
 * the parsed JSON of an answer; a value that is not (a function, a `Map`, a
 * cycle) is refused with a `TypeError`, which the door turns into a sentence.
 */
import { isRevision } from '../def/revision.js';
import { contentName } from '../name/index.js';
import { isPlainObject } from './plainObject.js';
import { quoted } from './quoted.js';

export { earlierAnswerName, isEarlierAnswerName } from '../earlier/index.js';

/** The prefix a name carries, so a reader can tell it from a position (`o-…`, `r-…`). */
export const ANSWER_NAME_PREFIX = 'a-';

/**
 * Top-level keys that describe one delivery of an answer: its narrowing, the coverage a budgeted port stamps, and
 * where the person's pointer was when it was made (`./attention/README.md`), which a port never keeps in a base.
 */
export const DELIVERY_KEYS: ReadonlySet<string> = new Set(['since', 'omitted', 'overviewCoverage', 'attention']);

/** Keys of `basis` that describe one delivery: the position a port with a read grant issues, which the base it keeps does not carry. */
export const BASIS_DELIVERY_KEYS: ReadonlySet<string> = new Set(['readPosition']);

const without = (value: Record<string, unknown>, keys: ReadonlySet<string>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.has(key)));

/** The name of an answer: the content name of kind `answer` (`a-sha256:<64 hex>`) of its content. */
export function answerName(answer: Record<string, unknown>): string {
  const content = without(answer, DELIVERY_KEYS);
  const basis = content['basis'];
  if (isPlainObject(basis)) content['basis'] = without(basis, BASIS_DELIVERY_KEYS);
  return contentName('answer', content);
}

/** Is this value a name as {@link answerName} writes one? Exactly 73 characters, so a long string is not read to its end. */
export const isAnswerName = (value: unknown): value is string =>
  typeof value === 'string' && /^a-sha256:[0-9a-f]{64}$/.test(value);

/**
 * A name in a sentence. A content name this library writes, an answer's name
 * or a definition's revision, is printed whole: it is 73 characters of
 * `a-sha256:` or `r-sha256:` and hex, longer than the 60 a sentence keeps of
 * untrusted text (`./quoted.ts`), and a name cut short names nothing. Any
 * other value is quoted and cut like all untrusted text.
 */
export const printedName = (value: unknown): string => (isAnswerName(value) || isRevision(value) ? `"${value}"` : quoted(value));
