/**
 * Public names carry no version. The version is a number in its own field.
 *
 * | name before | where it appears | now | stored by a host? |
 * |---|---|---|---|
 * | a receiver format whose name ended in its version (four of them) | `format` of the receiver a host passes to `openHistoryReader`, `openValueOmissionReader` or a dashboard join | `format: 'native-match', version: 1` (and `native-undo`, `native-link`, `value-omission`) | not as an option; it is a piece of the partition's reader key (below) |
 * | the ordinary reader key's first piece, which ended in a number | the key of a reader's position and receipts | `["viz.acts", null, …]`; the version is `readerRecords.version` in the history's checkpoint body | yes: the host's `ReaderStore`, and `readerKey` in column-history and dashboard-join custody |
 * | a format partition's first key piece, which ended in the format's version | the same | `["viz.acts", { "format": "native-match", "version": 1 }, …]` | yes, the same |
 * | the two reply schemas, which ended in a version | `schema` of every recent-acts and selection-changes reply | `"schema": "viz.recent-acts", "version": 1`, `"schema": "viz.selection-changes", "version": 1` | no: a reply, written and never read back by this package |
 * | the bridge refusal code, which ended in a version | `code` of a Vega-Lite bridge refusal | `unsupported-in-bridge` | no |
 *
 * The earlier spellings themselves are in `CHANGELOG.md` and in
 * `orderedHistory/earlierSpelling.fixture.ts`, and nowhere else.
 *
 * | case | outcome |
 * |---|---|
 * | a receiver opened with a format its door writes and `version: 1` | opens; its key names the format and the version in two fields |
 * | a receiver opened under an earlier name, another door's format, a name off `Object.prototype`, or none | refused in words that list the formats THIS door writes; each listed format then opens |
 * | a receiver opened with no version, or another version | refused in words that say which version of that format the door writes |
 * | no reader store at a reader door | refused in words; a store then opens |
 * | a reply body | `schema` is the plain name and `version` is `1` (tests beside each reply's own door) |
 *
 * What a host stored under the earlier keys: `orderedHistory/readerRecords.test.ts`.
 * The check that no quoted name in the repository ends in a version: `publicNames.test.mjs` at the root.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import { openHistoryReader, openOrderedHistory, openValueOmissionReader, type OrderedHistory, type ReaderState, type ReaderStore } from './index.js';
import { ACTS_RECORDS, RECEIVER_FORMATS, RECENT_ACTS, SELECTION_CHANGES } from './formatNames.js';
import { earlierFormat } from './orderedHistory/earlierSpelling.fixture.js';

const identity = { stream: 'names', generation: 'one', dataRevision: 'data' };
const HISTORY_DOOR = ['native-match', 'native-undo', 'native-link'] as const;
const OMISSION_DOOR = ['value-omission'] as const;
type Format = keyof typeof RECEIVER_FORMATS;

function memory() {
  const records = new Map<string, ReaderState>();
  const store: ReaderStore = { transaction: (key, apply) => apply({
    read: () => records.get(key), write: state => { records.set(key, state); },
    accepted: () => undefined, rememberAcceptance: () => {},
  }) };
  return { store, records };
}

const newHistory = (): OrderedHistory => openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(), identity, { nativeUndo: true });

/** Opens through one of the two public reader doors and returns the first two pieces of the keys the host is handed. */
function open(door: 'history' | 'omission', receiver: unknown, store: unknown = memory().store) {
  const history = newHistory();
  const endpoint = {};
  const keys: string[] = [];
  const consumer = receiver === undefined ? undefined : {
    ...(receiver as object), receiver: endpoint, currentReceiver: () => endpoint, hasApplied: () => false, inboxId: 'inbox',
    openPartition(ordinary: string, partition: string) { keys.push(ordinary, partition); return true; },
  };
  const grant = { session: history.session, reader: 'reader', revision: 'policy', proofIdentity: 'attested', allows: () => true,
    decide: () => ({ act: true, value: true, marker: true } as const) };
  if (door === 'omission') openValueOmissionReader(history, store as ReaderStore, () => grant, consumer as never);
  else openHistoryReader(history, store as ReaderStore, () => grant, undefined, consumer as never);
  return keys.map(key => JSON.parse(key).slice(0, 2));
}

const lists = (formats: readonly Format[]) => "This door does not write the receiver's format. It writes: " +
  formats.map(format => `${format} version 1`).join(', ') + '. Name a format from this list in `format`, and its version in `version`.';

describe('each name is declared once, with its version beside it', () => {
  it('declares the reader records, the four receiver formats and the two reply schemas', () => {
    expect(ACTS_RECORDS).toEqual({ name: 'viz.acts', version: 1 });
    expect(RECEIVER_FORMATS).toEqual({ 'native-match': 1, 'native-undo': 1, 'native-link': 1, 'value-omission': 1 });
    expect(RECENT_ACTS).toEqual({ schema: 'viz.recent-acts', version: 1 });
    expect(SELECTION_CHANGES).toEqual({ schema: 'viz.selection-changes', version: 1 });
  });
});

describe.each([
  ['history', HISTORY_DOOR, OMISSION_DOOR],
  ['omission', OMISSION_DOOR, HISTORY_DOOR],
] as const)('the %s reader door names only the formats it writes', (door, writes, others) => {
  it.each(writes)('%s opens with version 1, and its key names the format and the version in two fields', format => {
    expect(open(door, { format, version: 1 })).toEqual([['viz.acts', null], ['viz.acts', { format, version: 1 }]]);
  });

  const unserved: readonly (readonly [string, object])[] = [
    ...writes.map(format => [`${format} under its earlier name`, { format: earlierFormat(format), version: 1 }] as const),
    ...writes.map(format => [`${format} under its earlier name and no version`, { format: earlierFormat(format) }] as const),
    ...others.map(format => [`${format}, which the other door writes`, { format, version: 1 }] as const),
    ['a name every object answers to', { format: 'constructor', version: 1 }],
    ['another name every object answers to', { format: 'toString', version: 1 }],
    ['no format', { version: 1 }],
    ['a format that is not text', { format: 1, version: 1 }],
  ];
  it.each(unserved)('refuses %s in words that list its own formats', (_case, receiver) => {
    expect(() => open(door, receiver)).toThrow(lists(writes));
    // Following the advice: every format the sentence lists opens at this door.
    for (const format of writes) expect(open(door, { format, version: RECEIVER_FORMATS[format] })).toHaveLength(2);
  });

  it.each(writes)('refuses %s with no version, or one it does not write, in words that say which it writes', format => {
    const refusal = `This door writes ${format} version 1, and the receiver was opened with another version or none. ` +
      `Open it with \`version: 1\` when the receiving consumer decodes ${format} version 1.`;
    for (const version of [undefined, 2, '1', null, 1.5]) expect(() => open(door, { format, version })).toThrow(refusal);
    expect(open(door, { format, version: 1 })).toHaveLength(2);
  });

  it('refuses a missing reader store in words, and opens once it is given one', () => {
    const refusal = "This door was given no reader store. A reader keeps its position in the host's store. " +
      'Give it an object with a `transaction(key, apply)` method.';
    const receiver = { format: writes[0], version: 1 };
    for (const store of [null, {}, { transaction: 'none' }]) expect(() => open(door, receiver, store)).toThrow(refusal);
    expect(open(door, receiver, memory().store)).toHaveLength(2);
  });
});

describe('the two doors differ in whether a receiver is needed', () => {
  it('opens the history door with no receiver, and refuses the omission door without one in words', () => {
    expect(open('history', undefined)).toEqual([]);
    expect(() => open('omission', undefined)).toThrow(lists(OMISSION_DOOR));
  });
});
