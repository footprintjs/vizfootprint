/**
 * The format, schema and key names of ordered history and its replies, each
 * with the version of its current shape. A name is a plain name. Its version
 * is a number in a field of its own beside the name, never a part of the name,
 * so a later shape changes one number here and no name.
 *
 * Writers and readers of these names take both from this file. Names declared
 * elsewhere in this package follow the same rule in their own files. See
 * `orderedHistory/README.md`, "Names and versions".
 */

/**
 * The reader records stored for a history. The name is the first piece of every
 * reader key, and a checkpoint body carries name and version as `readerRecords`.
 */
export const ACTS_RECORDS = Object.freeze({ name: 'viz.acts', version: 1 } as const);

/** The wire formats a receiving consumer can be opened with, each with the one version this release writes. */
export const RECEIVER_FORMATS = Object.freeze({
  'native-match': 1,
  'native-undo': 1,
  'native-link': 1,
  'value-omission': 1,
} as const);
export type ReceiverFormat = keyof typeof RECEIVER_FORMATS;

/** The first two fields of every recent-acts reply. */
export const RECENT_ACTS = Object.freeze({ schema: 'viz.recent-acts', version: 1 } as const);

/** The first two fields of every selection-changes reply. */
export const SELECTION_CHANGES = Object.freeze({ schema: 'viz.selection-changes', version: 1 } as const);
