/**
 * WHERE THE PERSON'S POINTER IS NOW, read from the host. The host hands the
 * port one function (`VizToolsOptions.attention`); this file asks it once and
 * reads what it answers as data, through the owner the tool arguments use
 * (`../toolArguments`): own data properties only, so no getter and no `get`
 * trap of the answer runs.
 *
 * It is a fact about the moment, not a decision. Nothing here writes: not to
 * the session, the record, a journal or a gap ledger. See `./README.md`.
 */
import { isPlainObject } from '../plainObject.js';
import { admit } from '../toolArguments/admit.js';
import { admitStrings } from '../toolArguments/strings.js';

/** The most ids one read takes from the host's answer. Past it no count is stated, only "at least". */
export const ATTENTION_READ_LIMIT = 10_000;
/** The most ids one answer lists. */
export const ATTENTION_IDS_LISTED = 20;
/** The longest id an answer lists, in UTF-16 code units. A longer one is counted, not listed. */
export const ATTENTION_ID_CHARACTERS = 200;

/**
 * The host's reader: the rows under the person's pointer now, as ids of one
 * table of the session, or no `hover` (or `undefined`) when nothing is
 * hovered. Exactly these names, as plain data; it answers at once (no promise).
 */
export type VizAttentionReader = () => { readonly hover?: { readonly table: string; readonly ids: readonly string[] } } | undefined;

/**
 * The rows under the pointer. `rows` counts the distinct ids read and `more`
 * those not listed in `ids`; when the host's list is longer than
 * {@link ATTENTION_READ_LIMIT} both are words (`"at least 10000"`), never a
 * number that was not counted.
 */
export interface VizAttentionHover {
  readonly table: string;
  readonly rows: number | string;
  readonly ids: readonly string[];
  readonly more: number | string;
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
  malformed: 'The reader the host gave for attention did not answer { hover?: { table, ids } } as plain data with text ids, so the pointer was not read.',
  'unknown-table': 'The reader the host gave for attention named a table this session does not hold, so the pointer was not read.',
  'over-budget': 'What the pointer is on did not fit the byte budget of this reply.',
};

/** The part that says the pointer was not read, and which cause it was. */
export const unread = (why: VizAttentionUnread): VizAttention => ({ unread: why, note: NOTES[why] });

/** The names the host's answer may hold, at each depth: what `admit` holds it to. */
const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    hover: { type: 'object', properties: { table: { type: 'string' }, ids: { type: 'array' } }, additionalProperties: false },
  },
  additionalProperties: false,
};

const atLeast = (count: number): string => `at least ${count}`;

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
  const admitted = admit(ANSWER_SCHEMA, answered);
  if ('refused' in admitted) return unread('malformed');
  const hover = admitted.args['hover'];
  if (hover === undefined) return { hover: null };
  // an object here is the plain copy `admit` made of the names above; anything else is a wrong type
  if (!isPlainObject(hover)) return unread('malformed');
  const { table, ids } = hover;
  if (typeof table !== 'string') return unread('malformed');
  const read = admitStrings(ids, ATTENTION_READ_LIMIT);
  if ('refused' in read) return unread('malformed');
  if (!tables().includes(table)) return unread('unknown-table');
  // the same id twice is one row
  const distinct = [...new Set(read.strings)];
  const listed = distinct.slice(0, ATTENTION_IDS_LISTED).filter((id) => id.length <= ATTENTION_ID_CHARACTERS);
  const rows = distinct.length;
  const more = rows - listed.length;
  return { hover: read.whole ? { table, rows, ids: listed, more } : { table, rows: atLeast(rows), ids: listed, more: atLeast(more) } };
}
