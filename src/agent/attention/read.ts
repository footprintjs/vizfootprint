/**
 * WHERE THE PERSON'S POINTER IS NOW, read from the host. The host hands the
 * port one function (`VizToolsOptions.attention`); this file asks it once and
 * reads what it answers as data, through the owner the tool arguments use
 * (`../toolArguments`): own data properties only, each from its descriptor,
 * so no getter of the answer runs and no `get`, `has` or `apply` hook of a
 * Proxy is asked. Telling a plain property from a getter does ask a Proxy for
 * its prototype, its keys and its descriptors, a bounded number of times, and
 * what it answers there is the host's data, as any answer of this reader is.
 * Every own name is read, enumerable or not: a name the answer holds is never
 * passed by and read as "nothing hovered".
 *
 * It is a fact about the moment, not a decision. Nothing here writes: not to
 * the session, the record, a journal or a gap ledger. See `./README.md`.
 */
import { isPlainObject } from '../plainObject.js';
import { admit } from '../toolArguments/admit.js';
import { admitIds } from '../toolArguments/strings.js';

/** The most ids one read takes from the host's answer. Past it no count is stated, only "at least". */
export const ATTENTION_READ_LIMIT = 10_000;
/** The most ids one answer lists. */
export const ATTENTION_IDS_LISTED = 20;
/** The longest id an answer lists, in UTF-16 code units. A longer one is counted, not listed. */
export const ATTENTION_ID_CHARACTERS = 200;

/**
 * The host's reader: the rows under the person's pointer now, as ids of one
 * table of the session. An id is read by the one reading of a row id
 * (`vizfootprint/data` · `rowIdText`): text as written, a number no further than
 * 2^53 - 1 from zero as its shortest decimal (`1` is the row `'1'`), a bigint as
 * its decimal; a number past that may be two ids made one, and names no row.
 * `ids` is every row the pointer touches on that table;
 * `partly` names those of them hovered only in part (a row that stands for
 * more than the mark under the pointer covers). Nothing hovered is no `hover`,
 * `hover: null` or `undefined`. Exactly these names, as plain data; it answers
 * at once (no promise).
 */
export type VizAttentionReader = () => {
  readonly hover?: { readonly table: string; readonly ids: readonly (string | number | bigint)[]; readonly partly?: readonly (string | number | bigint)[] } | null;
} | undefined;

/**
 * The rows under the pointer. `rows` counts the distinct ids read and `more`
 * those not listed in `ids`. `partly` counts the rows of `rows` hovered only
 * in part, and is present only when there are any. When a list of the host is
 * longer than {@link ATTENTION_READ_LIMIT} a count is words
 * (`"at least 10000"`), never a number that was not counted.
 */
export interface VizAttentionHover {
  readonly table: string;
  readonly rows: number | string;
  readonly ids: readonly string[];
  readonly more: number | string;
  readonly partly?: number | string;
}

/** Why the pointer was not read. `over-budget` is only said on a port with `overviewMaxBytes`. */
export type VizAttentionUnread = 'reader-threw' | 'malformed' | 'unknown-table' | 'over-budget';

/** What `viz.whats_here` carries under `attention`: the hover (`null`: nothing is hovered), or why it was not read. */
export type VizAttention =
  | { readonly hover: VizAttentionHover | null }
  | { readonly unread: VizAttentionUnread; readonly note: string };

/** The notes, one per cause: authored constants, never the host's own text. */
const NOTES: Readonly<Record<VizAttentionUnread, string>> = {
  'reader-threw': 'The reader the host gave for attention threw, so the pointer was not read.',
  malformed: 'The reader the host gave for attention did not answer { hover?: { table, ids, partly? } } as plain data with ids of text, bigints or numbers no further than 9007199254740991 from zero, so the pointer was not read.',
  'unknown-table': 'The reader the host gave for attention named a table this session does not hold, so the pointer was not read.',
  'over-budget': 'What the pointer is on did not fit the byte budget of this reply.',
};

/** The part that says the pointer was not read, and which cause it was. */
export const unread = (why: VizAttentionUnread): VizAttention => ({ unread: why, note: NOTES[why] });

/** The names the host's answer may hold, at each depth: what `admit` holds it to. `hover` may be `null`: nothing is hovered. */
const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    hover: {
      type: ['object', 'null'],
      properties: { table: { type: 'string' }, ids: { type: 'array' }, partly: { type: 'array' } },
      additionalProperties: false,
    },
  },
  additionalProperties: false,
};

const atLeast = (count: number): string => `at least ${count}`;
/** No row is hovered in part: what a `hover` without `partly` says. */
const NONE = { strings: [] as readonly string[], whole: true };

/**
 * Ask the host once and read its answer. `tables` is the session's own list
 * at the cursor. Never throws: a reader that throws, an answer that is not
 * the shape above and a table the session does not hold each come back as
 * `unread`, with the cause.
 */
export function readAttention(reader: VizAttentionReader, tables: () => readonly string[]): VizAttention {
  let answered: unknown;
  try {
    answered = reader();
  } catch {
    return unread('reader-threw');
  }
  // every own name, enumerable or not: a `hover` the answer holds is never passed by
  const admitted = admit(ANSWER_SCHEMA, answered, 'own');
  if ('refused' in admitted) return unread('malformed');
  const hover = admitted.args['hover'];
  if (hover === undefined || hover === null) return { hover: null };
  // an object here is the plain copy `admit` made of the names above; anything else is a wrong type
  if (!isPlainObject(hover)) return unread('malformed');
  const { table, ids, partly } = hover;
  if (typeof table !== 'string') return unread('malformed');
  // each id read once by the one reading of a row id (`rowIdText`): the number 1 and the text '1' are one row
  const read = admitIds(ids, ATTENTION_READ_LIMIT);
  if ('refused' in read) return unread('malformed');
  const inPart = partly === undefined ? NONE : admitIds(partly, ATTENTION_READ_LIMIT);
  if ('refused' in inPart) return unread('malformed');
  if (!tables().includes(table)) return unread('unknown-table');
  // the same id twice is one row
  const touched = new Set(read.strings);
  const distinct = [...touched];
  const listed = distinct.slice(0, ATTENTION_IDS_LISTED).filter((id) => id.length <= ATTENTION_ID_CHARACTERS);
  const rows = distinct.length;
  const more = rows - listed.length;
  // a row is hovered in part only when it is a row the hover touches: an id that is not among those read is not counted
  const partial = new Set(inPart.strings.filter((id) => touched.has(id))).size;
  const counted = read.whole && inPart.whole;
  return {
    hover: {
      table,
      rows: read.whole ? rows : atLeast(rows),
      ids: listed,
      more: read.whole ? more : atLeast(more),
      // past the bound an id not read may be one hovered in part, so the host naming any is told as "at least"
      ...(counted ? partial > 0 && { partly: partial } : inPart.strings.length > 0 && { partly: atLeast(partial) }),
    },
  };
}
