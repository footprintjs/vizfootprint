import { RECEIVER_FORMATS, type ReceiverFormat } from '../formatNames.js';

/** The formats each reader door writes. A door names only its own in a refusal. */
export const HISTORY_READER_FORMATS = Object.freeze(['native-match', 'native-undo', 'native-link'] as const);
export const OMISSION_READER_FORMATS = Object.freeze(['value-omission'] as const);

/** A refusal in words is thrown; undefined is no refusal. */
export function refuse(words: string | undefined): void {
  if (words) throw new Error(words);
}

/** Why a door cannot use what it was given as its reader store, or undefined when it has a `transaction` to call. */
export function storeRefusal(store: unknown): string | undefined {
  if (typeof (store as { readonly transaction?: unknown } | null | undefined)?.transaction === 'function') return undefined;
  return 'This door was given no reader store. A reader keeps its position in the host\'s store. ' +
    'Give it an object with a `transaction(key, apply)` method.';
}

/**
 * Why a door cannot write for this receiver, or undefined when the receiver
 * names a format the door writes and the version of it this release writes.
 */
export function receiverRefusal(receiver: unknown, accepts: readonly ReceiverFormat[]): string | undefined {
  const { format, version } = (receiver ?? {}) as { readonly format?: unknown; readonly version?: unknown };
  const named = accepts.find(known => known === format);
  if (named === undefined) {
    const writes = accepts.map(known => `${known} version ${RECEIVER_FORMATS[known]}`).join(', ');
    return `This door does not write the receiver's format. It writes: ${writes}. ` +
      'Name a format from this list in `format`, and its version in `version`.';
  }
  const writes = RECEIVER_FORMATS[named];
  if (version === writes) return undefined;
  return `This door writes ${named} version ${writes}, and the receiver was opened with another version or none. ` +
    `Open it with \`version: ${writes}\` when the receiving consumer decodes ${named} version ${writes}.`;
}
