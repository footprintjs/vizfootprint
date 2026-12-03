import { ACTS_RECORDS, RECEIVER_FORMATS, type ReceiverFormat } from '../formatNames.js';
import type { OrderedHistory } from './journal.js';
import { STORED_KEYS_RECIPE } from './readerRecords.js';

/**
 * The key of one reader's records in the host's store. Its first piece is the
 * records' name. Its second piece is `null` for the ordinary partition, or the
 * receiver format with its version for a partition of that format. The version
 * of the records themselves is not in the key: the checkpoint of the history
 * names it once, in `readerRecords` (see `readerRecords.ts`).
 */
export function historyReaderKey(history: Pick<OrderedHistory, 'session' | 'identity' | 'lineage'>, reader: string, revision: string,
  filterRevision?: string, format?: ReceiverFormat): string {
  const { stream, generation, dataRevision } = history.identity;
  const partition = format === undefined ? null : { format, version: RECEIVER_FORMATS[format] };
  return JSON.stringify([ACTS_RECORDS.name, partition, stream, generation, history.lineage, history.session.revision,
    dataRevision, reader, revision, filterRevision ?? null]);
}

/** The pieces of an ordinary partition's key. Undefined for a key of any other partition or shape. */
export function readOrdinaryKey(key: string) {
  const pieces: unknown = JSON.parse(key);
  if (!Array.isArray(pieces) || pieces.length !== 10 || pieces[0] !== ACTS_RECORDS.name || pieces[1] !== null) return undefined;
  const [, , stream, generation, lineage, dashboardRevision, dataRevision, reader, revision, filterRevision] = pieces as unknown[];
  return { stream, generation, lineage, dashboardRevision, dataRevision, reader, revision, filterRevision };
}

/** Whether a stored key is spelled as this release spells a reader key, for the ordinary partition or a format it writes. */
export function isReaderKey(key: unknown): boolean {
  let pieces: unknown;
  try { pieces = JSON.parse(key as string); } catch { return false; }
  if (!Array.isArray(pieces) || pieces.length !== 10 || pieces[0] !== ACTS_RECORDS.name) return false;
  const partition = pieces[1] as { readonly format?: unknown; readonly version?: unknown } | null;
  if (partition === null) return true;
  return typeof partition === 'object' && typeof partition.format === 'string' && Object.hasOwn(RECEIVER_FORMATS, partition.format) &&
    partition.version === RECEIVER_FORMATS[partition.format as ReceiverFormat];
}

/**
 * Why a stored acceptance cannot be matched to the reader of `key`: the key it names is in a spelling this
 * release does not write. Undefined for the reader's own key and for any other key of this release.
 */
export function acceptanceKeyRefusal(stored: unknown, key: string): string | undefined {
  if (typeof stored !== 'string' || stored === key || isReaderKey(stored)) return undefined;
  return 'The stored acceptance of this delivery names a reader key that is not spelled as this release spells reader keys, ' +
    `so it cannot be matched to this reader, and nothing was accepted. Respell \`key\` inside each stored acceptance as ${STORED_KEYS_RECIPE} says.`;
}
