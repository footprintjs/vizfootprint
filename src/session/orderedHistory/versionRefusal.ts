import { ACTS_RECORDS, RECEIVER_FORMATS, type ReceiverFormat } from '../formatNames.js';

const records = `${ACTS_RECORDS.name} version ${ACTS_RECORDS.version}`;
const declaration = `holds: { name: '${ACTS_RECORDS.name}', version: ${ACTS_RECORDS.version} }`;
const formats = Object.entries(RECEIVER_FORMATS).map(([format, version]) => `${format} version ${version}`).join(', ');

/**
 * Why a reader cannot use this store, or undefined when the store declares the
 * records this release reads. A key is found only under its exact spelling, so
 * a store written under another name or version would look empty and its
 * reader would start again from the first act. The reader asks first.
 */
export function storeRefusal(store: { readonly holds?: unknown }): string | undefined {
  const holds = store.holds as { readonly name?: unknown; readonly version?: unknown } | null | undefined;
  if (holds?.name === ACTS_RECORDS.name && holds.version === ACTS_RECORDS.version) return undefined;
  return `This reader reads and writes ${records} records, and its store does not declare \`${declaration}\`. ` +
    'Records written under another name or version are not read, so a position stored under them is not continued. ' +
    `Give the reader an empty store that declares \`${declaration}\`: nothing delivered before is remembered there, ` +
    'so whatever received its acts must start empty as well. Or keep the release that wrote the stored records.';
}

/** Why a reader cannot write for this receiver, or undefined when it names a format and the version this release writes. */
export function receiverRefusal(receiver: { readonly format?: unknown; readonly version?: unknown }): string | undefined {
  const { format, version } = receiver;
  if (typeof format !== 'string' || !Object.hasOwn(RECEIVER_FORMATS, format)) {
    return `This reader does not write the receiver's format. It writes ${formats}. ` +
      'Open the reader with one of these names in `format` and the version beside it in `version`.';
  }
  const writes = RECEIVER_FORMATS[format as ReceiverFormat];
  if (version === writes) return undefined;
  return `This reader writes ${format} version ${writes}, and the receiver was opened with another version or none. ` +
    `Open it with \`version: ${writes}\` when the receiving consumer decodes ${format} version ${writes}.`;
}
