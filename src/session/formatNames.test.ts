/**
 * Public names carry no version. The version is a number in its own field.
 *
 * | name today | where it appears | after | stored by a host? |
 * |---|---|---|---|
 * | `native-match-v1` | `format` of the receiver a host passes to `openHistoryReader` | `format: 'native-match', version: 1` | not as an option; it is a piece of the partition's reader key (below) |
 * | `native-undo-v1` | same | `format: 'native-undo', version: 1` | same |
 * | `native-link-v1` | same | `format: 'native-link', version: 1` | same |
 * | `value-omission-v1` | `format` of the receiver a host passes to `openValueOmissionReader` and to a dashboard join | `format: 'value-omission', version: 1` | same |
 * | `viz.acts/1` | first piece of the ordinary partition's reader key | `["viz.acts", null, …]`; the version is `holds.version` on the store | yes: the key of the reader's position and receipts in the host's `ReaderStore`; also `readerKey` in column-history and dashboard-join custody |
 * | `viz.acts/native-match-v1`, `…/native-undo-v1`, `…/native-link-v1`, `…/value-omission-v1` | first piece of a format partition's reader key | `["viz.acts", { "format": "native-match", "version": 1 }, …]` | yes, the same store and custody |
 * | `viz.recent-acts/v1` | `schema` of every recent-acts reply | `"schema": "viz.recent-acts", "version": 1` | no: a reply, written and never read back by this package |
 * | `viz.selection-changes/v1` | `schema` of every selection-changes reply | `"schema": "viz.selection-changes", "version": 1` | no, the same |
 * | `unsupported-in-bridge-v1` | `code` of a Vega-Lite bridge refusal | `unsupported-in-bridge` | no |
 *
 * | case | today | after |
 * |---|---|---|
 * | a receiver opened with a format and `version: 1` | (name carried the version) | opens; its key names the format and version in two fields |
 * | a receiver opened with an earlier name such as `native-match-v1` | opens | refused in words that list the formats this reader writes |
 * | a receiver opened with no version, or another version | (no such field) | refused in words that say which version this reader writes |
 * | a store that does not declare `holds` (every host written before this change) | opens | refused in words before the store is read; a stored position is not restarted |
 * | a store that declares another name or version | (no such field) | refused, the same words |
 * | an empty store that declares `holds: { name: 'viz.acts', version: 1 }` | (no such field) | opens and starts from the first act |
 * | a declared store that still keeps a record under an earlier key | — | that record is not read: the host declared what the store holds |
 * | `openDashboardJoin` on a store that does not declare `holds` | opens | rejects with the same words, before custody is read |
 * | a reply body | `schema` ends in `/v1` | `schema` is the plain name and `version` is `1` (tests beside each reply's own door) |
 *
 * The check that no quoted name in the source ends in a version is `publicNames.test.mjs` at the root.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import {
  openDashboardJoin, openHistoryReader, openOrderedHistory, openValueOmissionReader,
  type OrderedHistory, type ReaderState, type ReaderStore,
} from './index.js';
import { RECEIVER_FORMATS } from './formatNames.js';

const identity = { stream: 'names', generation: 'one', dataRevision: 'data' };
const declared = { name: 'viz.acts', version: 1 } as const;

/** A host's store over one map, with a count of the transactions the reader ran on it. */
function memory(holds: unknown, records = new Map<string, ReaderState>()) {
  const counted = { transactions: 0 };
  const store = {
    ...(holds === undefined ? {} : { holds }),
    transaction<T>(key: string, apply: Parameters<ReaderStore['transaction']>[1]): T {
      counted.transactions++;
      return apply({
        read: () => records.get(key), write: state => { records.set(key, state); },
        accepted: () => undefined, rememberAcceptance: () => {},
      }) as T;
    },
  } as unknown as ReaderStore;
  return { store, records, counted };
}

async function historyWithTwoActs(): Promise<OrderedHistory> {
  const history = openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(), identity, { nativeUndo: true });
  for (const value of ['Formal', 'Casual']) {
    const reply = await history.session.dispatch({
      verb: 'select', viewId: 'bar', field: 'category', value, cause: { requestedBy: 'user', computedBy: 'user' },
    });
    expect(reply.ok).toBe(true);
  }
  return history;
}

const grantFor = (history: OrderedHistory) =>
  ({ session: history.session, reader: 'reader', revision: 'policy', proofIdentity: 'attested', allows: () => true });

function firstPage(history: OrderedHistory, store: ReaderStore) {
  const grant = grantFor(history);
  const reader = openHistoryReader(history, store, () => grant);
  expect(reader.qualify()).toBe('ready');
  return JSON.parse(reader.page(reader.issue()!)) as { acts: { value: unknown }[] };
}

describe('the store says which reader records it holds', () => {
  const sentence = "This reader reads and writes viz.acts version 1 records, and its store does not declare `holds: { name: 'viz.acts', version: 1 }`.";

  it('refuses a store written before the rename in words, without reading it, and never restarts its position', async () => {
    const history = await historyWithTwoActs();
    const grant = grantFor(history);
    // What a host of the release before this change holds: the reader drained both acts, under the earlier key.
    const earlierKey = JSON.stringify(['viz.acts/1', identity.stream, identity.generation, history.lineage,
      history.session.revision, identity.dataRevision, grant.reader, grant.revision, null]);
    const drained: ReaderState = { position: 2, anchor: history.witness(2)! };
    const before = memory(undefined, new Map([[earlierKey, drained]]));

    expect(() => openHistoryReader(history, before.store, () => grant)).toThrow(sentence);
    expect(() => openHistoryReader(history, before.store, () => grant))
      .toThrow('Give the reader an empty store that declares `holds: { name: \'viz.acts\', version: 1 }`');
    expect(before.counted.transactions).toBe(0);
    expect([...before.records]).toEqual([[earlierKey, drained]]);

    // Following the advice opens, and the start from the first act is the one the host asked for.
    const fresh = memory(declared);
    expect(firstPage(history, fresh.store).acts.map(act => act.value)).toEqual(['Formal', 'Casual']);
    expect(JSON.parse([...fresh.records.keys()][0]!).slice(0, 2)).toEqual(['viz.acts', null]);
  });

  it.each([
    ['another version', { name: 'viz.acts', version: 2 }],
    ['no version', { name: 'viz.acts' }],
    ['another name', { name: 'viz.acts/1', version: 1 }],
    ['a bare name', 'viz.acts'],
    ['null', null],
  ])('refuses a store that declares %s', async (_case, holds) => {
    const history = await historyWithTwoActs();
    const { store, counted } = memory(holds);
    expect(() => openHistoryReader(history, store, () => grantFor(history))).toThrow(sentence);
    expect(counted.transactions).toBe(0);
  });

  it('reads a declared store only under the new key: an earlier record left in it is not continued', async () => {
    const history = await historyWithTwoActs();
    const grant = grantFor(history);
    const earlierKey = JSON.stringify(['viz.acts/1', identity.stream, identity.generation, history.lineage,
      history.session.revision, identity.dataRevision, grant.reader, grant.revision, null]);
    const kept = memory(declared, new Map([[earlierKey, { position: 2, anchor: history.witness(2)! }]]));
    expect(firstPage(history, kept.store).acts).toHaveLength(2);
    expect(kept.records.get(earlierKey)).toEqual({ position: 2, anchor: history.witness(2) });
  });

  it('rejects a dashboard join on an undeclared store with the same words, before custody is read', async () => {
    let custodyReads = 0;
    const host = { store: memory(undefined).store, readCustody: () => { custodyReads++; } };
    await expect(openDashboardJoin({ host, definition: makeDashboardDef(), mode: 'reopen-source', identity } as never))
      .rejects.toThrow(sentence);
    expect(custodyReads).toBe(0);
  });
});

describe('a receiver names its format and, beside it, the version it decodes', () => {
  const formats = Object.keys(RECEIVER_FORMATS) as (keyof typeof RECEIVER_FORMATS)[];

  /** Opens through the public door of the format and returns the two keys the host is handed. */
  function open(history: OrderedHistory, receiver: object) {
    const { store } = memory(declared);
    const endpoint = {};
    const keys: string[] = [];
    const consumer = {
      ...receiver, receiver: endpoint, currentReceiver: () => endpoint, hasApplied: () => false, inboxId: 'inbox',
      openPartition(ordinary: string, partition: string) { keys.push(ordinary, partition); return true; },
    } as never;
    const grant = grantFor(history);
    if ((receiver as { format?: unknown }).format === 'value-omission') {
      const omissionGrant = { ...grant, decide: () => ({ act: true, value: true, marker: true } as const) };
      openValueOmissionReader(history, store, () => omissionGrant, consumer);
    } else openHistoryReader(history, store, () => grant, undefined, consumer);
    return keys.map(key => JSON.parse(key).slice(0, 2));
  }

  it('declares exactly these formats, each at version 1', () => {
    expect(RECEIVER_FORMATS).toEqual({ 'native-match': 1, 'native-undo': 1, 'native-link': 1, 'value-omission': 1 });
  });

  it.each(formats)('%s opens with version 1, and its key names the format and the version in two fields', async format => {
    const history = await historyWithTwoActs();
    expect(open(history, { format, version: 1 })).toEqual([['viz.acts', null], ['viz.acts', { format, version: 1 }]]);
  });

  it.each(formats)('%s under its earlier name is refused in words that list what this reader writes', async format => {
    const history = await historyWithTwoActs();
    const refusal = "This reader does not write the receiver's format. It writes native-match version 1, native-undo version 1, " +
      'native-link version 1, value-omission version 1. Open the reader with one of these names in `format` and the version beside it in `version`.';
    expect(() => open(history, { format: `${format}-v1` })).toThrow(refusal);
    expect(() => open(history, { format: `${format}-v1`, version: 1 })).toThrow(refusal);
    expect(() => open(history, { version: 1 })).toThrow(refusal);
    // Following the advice opens.
    expect(open(history, { format, version: 1 })).toHaveLength(2);
  });

  it.each(formats)('%s with no version, or one this reader does not write, is refused in words that say which it writes', async format => {
    const history = await historyWithTwoActs();
    const refusal = `This reader writes ${format} version 1, and the receiver was opened with another version or none. ` +
      `Open it with \`version: 1\` when the receiving consumer decodes ${format} version 1.`;
    for (const version of [undefined, 2, '1']) expect(() => open(history, { format, version })).toThrow(refusal);
    expect(open(history, { format, version: 1 })).toHaveLength(2);
  });

  it('keeps the value-omission door to its own format', async () => {
    const history = await historyWithTwoActs();
    const { store } = memory(declared);
    expect(() => openValueOmissionReader(history, store, () => undefined, { format: 'native-match', version: 1 } as never))
      .toThrow('value omission receiver format unavailable');
  });
});
