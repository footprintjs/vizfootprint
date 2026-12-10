/**
 * Coverage packet (COV-trace) — closes branches `log.test.ts` /
 * `branch.test.ts` / `viewport-replay.test.ts` never needed:
 *
 *   - `commit()`'s explicit `clientViewIds` (a client id OTHER than the
 *     committing view itself — every other test lets it default to
 *     `[viewId]`, which never exercises the `this.registry.require(id)` arm);
 *   - `commit()`'s explicit `ts` (every other test lets it default to
 *     `this.records.length`);
 *   - `deserializeLog`'s "not an array" guard (a parseable-but-wrong-shape
 *     JSON payload);
 *   - `replayLog` called with an in-memory RECORD ARRAY directly (every other
 *     test always round-trips through `serializeLog` first, so the
 *     `typeof log === 'string' ? … : log` branch never took the `log` arm).
 */

import { describe, expect, it } from 'vitest';
import { CauseSelectionSession, ClauseRejectedError, deserializeLog, replayLog, serializeLog, type CommitRecord } from './log.js';
import { reject } from '../selection/index.js';
import type { Cause } from '../cause/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };

describe('commit() — explicit clientViewIds naming a DIFFERENT view than the committing one', () => {
  it('a client id other than viewId is resolved via registry.require, not defaulted to [source]', () => {
    const s = new CauseSelectionSession();
    // 'B' must be registered before it can be named as a client.
    s.registry.register('B', { actor: 'agent' });
    const { record, clause } = s.commit({
      id: 'c1',
      parent: null,
      viewId: 'A',
      actorMeta: { actor: 'user' },
      kind: 'point',
      field: 'category',
      value: 'Data',
      cause,
      clientViewIds: ['B'], // note: NOT ['A'] (the default) — exercises the else arm
    });
    expect(record.clientViewIds).toEqual(['B']);
    const b = s.registry.require('B');
    // the live clause's `clients` set holds B's identity (resolved via require, not `source`).
    expect(clause.clients.has(b)).toBe(true);
    expect(clause.clients.has(s.registry.require('A'))).toBe(false);
  });

  it('a client list mixing the committing view AND another view resolves each correctly', () => {
    const s = new CauseSelectionSession();
    s.registry.register('B', { actor: 'agent' });
    const { record, clause } = s.commit({
      id: 'c1',
      parent: null,
      viewId: 'A',
      actorMeta: { actor: 'user' },
      kind: 'point',
      field: 'category',
      value: 'Data',
      cause,
      clientViewIds: ['A', 'B'],
    });
    expect(record.clientViewIds).toEqual(['A', 'B']);
    const clients = clause.clients;
    expect(clients.has(s.registry.require('A'))).toBe(true);
    expect(clients.has(s.registry.require('B'))).toBe(true);
    expect(clients.size).toBe(2);
  });
});

describe('commit() — explicit ts overrides the records.length default', () => {
  it('a caller-supplied ts lands verbatim on the record', () => {
    const s = new CauseSelectionSession();
    const { record } = s.commit({
      id: 'c1',
      parent: null,
      viewId: 'A',
      actorMeta: { actor: 'user' },
      kind: 'point',
      field: 'category',
      value: 'Data',
      cause,
      ts: 999,
    });
    expect(record.ts).toBe(999); // NOT records.length (which would be 0)
  });

  it('omitting ts still defaults to records.length (the other arm, for contrast)', () => {
    const s = new CauseSelectionSession();
    s.commit({ id: 'c1', parent: null, viewId: 'A', actorMeta: { actor: 'user' }, kind: 'point', field: 'category', value: 'Data', cause });
    const { record } = s.commit({ id: 'c2', parent: 'c1', viewId: 'A', actorMeta: { actor: 'user' }, kind: 'point', field: 'category', value: 'Ops', cause });
    expect(record.ts).toBe(1); // records.length at the time of this commit
  });
});

describe('deserializeLog — rejects a parseable-but-non-array payload', () => {
  it('throws for a JSON object (valid JSON, wrong shape)', () => {
    expect(() => deserializeLog('{"not":"an array"}')).toThrow('log must be a JSON array');
  });

  it('accepts a genuine JSON array (the non-throwing arm, for contrast)', () => {
    const s = new CauseSelectionSession();
    s.commit({ id: 'c1', parent: null, viewId: 'A', actorMeta: { actor: 'user' }, kind: 'point', field: 'category', value: 'Data', cause });
    const parsed = deserializeLog(serializeLog(s.records));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]!.id).toBe('c1');
  });
});

describe('replayLog — accepts an in-memory record array directly (not just a serialized string)', () => {
  it('replaying the array form (no serializeLog round-trip) produces the same result as replaying its JSON', () => {
    const live = new CauseSelectionSession();
    live.commit({ id: 'c1', parent: null, viewId: 'A', actorMeta: { actor: 'user' }, kind: 'point', field: 'category', value: 'Data', cause });
    live.commit({ id: 'c2', parent: 'c1', viewId: 'B', actorMeta: { actor: 'agent' }, kind: 'interval', field: 'amount', value: [10, 20], cause });

    // the ARRAY arm: `log` is `readonly CommitRecord[]`, never turned into a string.
    const fromArray = replayLog(live.records);
    // the STRING arm, for a byte-identical cross-check.
    const fromString = replayLog(serializeLog(live.records));

    expect(fromArray.records.map((r: CommitRecord) => r.id)).toEqual(fromString.records.map((r) => r.id));
    expect(serializeLog(fromArray.records)).toBe(serializeLog(fromString.records));
    expect(fromArray.records.every((r) => r.cause.replayed === true)).toBe(true);
  });
});

describe('commit() — a clear of several selections (`clears`)', () => {
  const select = (id: string, parent: string | null, viewId: string, value: unknown) =>
    ({ id, parent, viewId, actorMeta: { actor: 'user' }, kind: 'point', field: 'category', value, cause }) as const;
  const clearAll = { id: 'c3', parent: 'c2', viewId: 'selections:clear', actorMeta: { actor: 'system' }, kind: 'point', field: '*', value: null, cause,
    clears: [{ viewId: 'A', kind: 'point', field: 'category' }, { viewId: 'B', kind: 'point', field: 'category' }] } as const;

  it('mints one cleared clause per entry, answered beside the record, and keeps the list frozen on it', () => {
    const s = new CauseSelectionSession();
    s.commit(select('c1', null, 'A', 'Data'));
    s.commit(select('c2', 'c1', 'B', 'Ops'));
    const { record, cleared } = s.commit(clearAll);
    expect(cleared!.map((c) => [c.value, c.source])).toEqual([[null, s.registry.require('A')], [null, s.registry.require('B')]]);
    expect(record.clears).toEqual(clearAll.clears);
    expect(record.clears).not.toBe(clearAll.clears);
    expect(Object.isFrozen(record.clears)).toBe(true);
    // a commit with no `clears` answers none
    expect('cleared' in s.commit(select('c4', 'c3', 'A', 'Data'))).toBe(false);
  });

  it('a malformed list is refused before anything lands, in the judge\'s words', () => {
    const s = new CauseSelectionSession();
    s.commit(select('c1', null, 'A', 'Data'));
    expect(() => s.commit({ ...clearAll, parent: 'c1', clears: [] as never })).toThrow('vizfootprint log: clears, if present, must be a non-empty list of the selections the commit cleared');
    expect(s.records).toHaveLength(1);
  });

  it('`clears` on any other shape is refused before anything lands — an ordinary selection cannot carry it', () => {
    const s = new CauseSelectionSession();
    s.commit(select('c1', null, 'A', 'Data'));
    s.commit(select('c2', 'c1', 'B', 'Ops'));
    const shape = 'vizfootprint log: clears is carried only by the one commit of a clear of several selections: viewId "selections:clear", kind point, field "*", value null';
    expect(() => s.commit({ ...select('c3', 'c2', 'B', 'Data'), clears: clearAll.clears })).toThrow(shape);
    expect(() => s.commit({ ...clearAll, value: 'Data' as never })).toThrow(shape);
    expect(s.records.map((r) => r.id)).toEqual(['c1', 'c2']);
  });

  it('a cleared clause the port refuses is a ClauseRejectedError, and nothing lands', () => {
    const s = new CauseSelectionSession();
    s.commit(select('c1', null, 'A', 'Data'));
    s.commit(select('c2', 'c1', 'B', 'Ops'));
    const real = s.port.clause.bind(s.port);
    let seen = 0;
    s.port.clause = ((spec: Parameters<typeof real>[0]) => (++seen === 2 ? reject('builtin', 'clause', 'unsupported-shape') : real(spec))) as typeof s.port.clause;
    expect(() => s.commit(clearAll)).toThrow(ClauseRejectedError);
    expect(s.records.map((r) => r.id)).toEqual(['c1', 'c2']);
  });

  it('a listener that throws on every cleared clause is reported ONCE for the record, with the first error, and every clause is still pushed', () => {
    const s = new CauseSelectionSession();
    s.commit(select('c1', null, 'A', 'Data'));
    s.commit(select('c2', 'c1', 'B', 'Ops'));
    const reported: string[] = [];
    s.onSelectionUpdateFailed = (error, record) => reported.push(`${record.id}: ${(error as Error).message}`);
    let heard = 0;
    s.port.listen(() => { throw new Error(`a chart blew up (${++heard})`); });
    s.commit(clearAll);
    expect(heard).toBe(3); // its own clause, then one cleared clause per view
    expect(reported).toEqual(['c3: a chart blew up (1)']);
    // no hook: the first error is rethrown once every clause was pushed, and the record stands
    const bare = new CauseSelectionSession();
    bare.commit(select('c1', null, 'A', 'Data'));
    bare.commit(select('c2', 'c1', 'B', 'Ops'));
    let tries = 0;
    bare.port.listen(() => { throw new Error(`blew up (${++tries})`); });
    expect(() => bare.commit(clearAll)).toThrow('blew up (1)');
    expect(tries).toBe(3);
    expect(bare.records.map((r) => r.id)).toEqual(['c1', 'c2', 'c3']);
  });

  it('a pair kind is cleared on its pair', () => {
    const s = new CauseSelectionSession();
    s.commit({ id: 'c1', parent: null, viewId: 'H', actorMeta: { actor: 'user' }, kind: 'cell', field: 'price × category', fields: ['price', 'category'], value: [[1, 2], 'Data'], cause });
    s.commit(select('c2', 'c1', 'A', 'Data'));
    const { cleared } = s.commit({ ...clearAll, clears: [{ viewId: 'H', kind: 'cell', field: 'price × category', fields: ['price', 'category'] }, { viewId: 'A', kind: 'point', field: 'category' }] });
    expect(cleared!.map((c) => c.kind)).toEqual(['cell', 'point']);
  });
});
