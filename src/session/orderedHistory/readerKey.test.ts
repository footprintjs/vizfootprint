/**
 * Which stored keys this release takes for a reader key of its own. The
 * dashboard join asks before it trusts a custody record's keys.
 *
 * | stored key | a reader key of this release |
 * |---|---|
 * | the ordinary reader's key, as the real door hands it to the host | yes |
 * | a receiver's key of each format, as the real door hands it to the host | yes |
 * | each of those in its earlier spelling | no |
 * | ten pieces under another records name | no |
 * | a partition naming a format this release does not write, or a name every object inherits | no |
 * | a partition with another version, or none | no |
 * | a partition that is text, a number or a list | no |
 * | nine or eleven pieces | no |
 * | text that is not JSON, JSON that is not a list, a value that is not text | no |
 *
 * A stored acceptance names the key of its reader. When a reader recovers one:
 *
 * | the acceptance names | the reader |
 * |---|---|
 * | the reader's own key | says nothing (the acceptance is then checked as before) |
 * | another key of this release, or no key | says nothing (the acceptance is not this reader's: `unavailable`, as before) |
 * | a key in its earlier spelling | says in words that the key inside stored acceptances was not respelled |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../../def/index.js';
import { makeDashboardDef } from '../dashboard.fixture.js';
import { openHistoryReader, openOrderedHistory, openValueOmissionReader, type ReaderStore } from '../index.js';
import { earlierKey } from './earlierSpelling.fixture.js';
import { acceptanceKeyRefusal, isReaderKey } from './readerKey.js';

const FORMATS = ['native-match', 'native-undo', 'native-link', 'value-omission'] as const;

/** The ordinary key and the partition key the door hands to a receiver's host. */
function keysFromTheDoor(format: (typeof FORMATS)[number]) {
  const history = openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(),
    { stream: 'keys', generation: 'one', dataRevision: 'data' }, { nativeUndo: true });
  const store: ReaderStore = { transaction: (_key, apply) => apply({
    read: () => undefined, write: () => {}, accepted: () => undefined, rememberAcceptance: () => {} }) };
  const grant = { session: history.session, reader: 'reader', revision: 'policy', proofIdentity: 'attested', allows: () => true,
    decide: () => ({ act: true, value: true, marker: true } as const) };
  const endpoint = {};
  const handed: string[] = [];
  const consumer = { format, version: 1, receiver: endpoint, currentReceiver: () => endpoint, hasApplied: () => false, inboxId: 'inbox',
    openPartition(ordinary: string, partition: string) { handed.push(ordinary, partition); return true; } } as never;
  if (format === 'value-omission') openValueOmissionReader(history, store, () => grant, consumer);
  else openHistoryReader(history, store, () => grant, undefined, consumer);
  expect(handed).toHaveLength(2);
  const [ordinary, partition] = handed as [string, string];
  return { ordinary, partition };
}

/** The same key with one piece replaced. */
function withPiece(key: string, index: number, piece: unknown) {
  const pieces = JSON.parse(key) as unknown[];
  pieces[index] = piece;
  return JSON.stringify(pieces);
}

describe('a reader key of this release', () => {
  it.each(FORMATS)('is what the %s door hands to its host, and is not the same key in its earlier spelling', format => {
    const { ordinary, partition } = keysFromTheDoor(format);
    expect(JSON.parse(ordinary).slice(0, 2)).toEqual(['viz.acts', null]);
    expect(JSON.parse(partition).slice(0, 2)).toEqual(['viz.acts', { format, version: 1 }]);
    expect([isReaderKey(ordinary), isReaderKey(partition)]).toEqual([true, true]);
    expect([isReaderKey(earlierKey(ordinary)), isReaderKey(earlierKey(partition))]).toEqual([false, false]);
  });

  it.each([
    ['ten pieces under another records name', (key: string) => withPiece(key, 0, 'viz.records')],
    ['a format this release does not write', (key: string) => withPiece(key, 1, { format: 'native-other', version: 1 })],
    ['a format this release does not write, with no version', (key: string) => withPiece(key, 1, { format: 'native-other' })],
    ['a name every object inherits', (key: string) => withPiece(key, 1, { format: 'constructor', version: 1 })],
    ['another version', (key: string) => withPiece(key, 1, { format: 'native-match', version: 2 })],
    ['no version', (key: string) => withPiece(key, 1, { format: 'native-match' })],
    ['a format that is not text', (key: string) => withPiece(key, 1, { format: 1, version: 1 })],
    ['a partition that is text', (key: string) => withPiece(key, 1, 'native-match')],
    ['a partition that is a number', (key: string) => withPiece(key, 1, 1)],
    ['a partition that is a list', (key: string) => withPiece(key, 1, ['native-match', 1])],
    ['nine pieces', (key: string) => JSON.stringify((JSON.parse(key) as unknown[]).slice(0, 9))],
    ['eleven pieces', (key: string) => JSON.stringify([...(JSON.parse(key) as unknown[]), null])],
    ['text that is not JSON', () => '["viz.acts",null'],
    ['JSON that is not a list', () => '{"0":"viz.acts","length":10}'],
  ])('is not %s', (_what, change) => {
    const { partition } = keysFromTheDoor('native-match');
    expect(isReaderKey(partition)).toBe(true);
    expect(isReaderKey(change(partition))).toBe(false);
  });

  it.each([[undefined], [null], [10], [{}]])('is not the value %j, which is not text', value => {
    expect(isReaderKey(value)).toBe(false);
  });
});

describe('the key inside a stored acceptance', () => {
  it.each(FORMATS)('is refused in words in its earlier spelling, and passes as the %s reader\'s own key or another key of this release', format => {
    const { ordinary, partition } = keysFromTheDoor(format);
    const words = 'The stored acceptance of this delivery names a reader key that is not spelled as this release spells reader keys, ' +
      'so it cannot be matched to this reader, and nothing was accepted. ' +
      'Respell `key` inside each stored acceptance as the table "Stored reader keys" in CHANGELOG.md of this package says.';
    for (const key of [ordinary, partition]) {
      expect(acceptanceKeyRefusal(earlierKey(key), key)).toBe(words);
      expect(acceptanceKeyRefusal(key, key)).toBeUndefined();
    }
    expect(acceptanceKeyRefusal(ordinary, partition)).toBeUndefined();
    expect(acceptanceKeyRefusal(undefined, partition)).toBeUndefined();
    expect(acceptanceKeyRefusal(7, partition)).toBeUndefined();
  });
});
