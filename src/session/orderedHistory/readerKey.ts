import { ACTS_RECORDS, RECEIVER_FORMATS, type ReceiverFormat } from '../formatNames.js';
import type { OrderedHistory } from './journal.js';

/**
 * The key of one reader's records in the host's store. Its first piece is the
 * records' name. Its second piece is `null` for the ordinary partition, or the
 * receiver format with its version for a partition of that format. The version
 * of the records themselves is not in the key: the store declares it once.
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
