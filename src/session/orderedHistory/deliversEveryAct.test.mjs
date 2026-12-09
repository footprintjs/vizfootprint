/**
 * THE READER DELIVERS EVERY ACT THE SESSION CAN RECORD.
 *
 * A cell selection (a range or a point on each of two columns) is carried as
 * what it is, with its pair of columns. A value the reader cannot carry is
 * delivered as a NAMED OMISSION in its place — where it was (the act's id),
 * what kind, and why — and reading goes on. Every delivered act is said by the
 * one sentence owner.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { actSentence, openHistoryReader, openOrderedHistory } from 'vizfootprint/session';
import { registerRecordIndex } from '../../log/recordIndex.js';
import { makeDashboardDef } from '../dashboard.fixture.js';
import { memoryStore } from './undo/public.fixture.mjs';
import { nativeEntries } from './nativeEntries.js';
import { nameHistory } from './readerRecords.js';

const identity = { stream: 'every-act', generation: 'one', dataRevision: 'rows' };
function heatmapSession() {
  const base = makeDashboardDef();
  return buildDashboard({
    ...base,
    actors: { ...base.actors, heatmap: { actor: 'user', label: 'Price × category' } },
    capabilities: [...(base.capabilities ?? []), { viewId: 'heatmap', canProbe: true, encodings: ['cell'] }],
  }).createSession();
}
const cause = (actor) => ({ requestedBy: actor, computedBy: actor });

/** Every act the reader delivers, page after page, until it has delivered the whole history. */
function drain(history) {
  const store = memoryStore();
  const grant = { session: history.session, reader: 'reader', revision: 'policy', allows: () => true };
  const reader = openHistoryReader(history, store, () => grant);
  const acts = [];
  for (let round = 0; acts.length < history.length && round < history.length; round++) {
    expect(reader.qualify()).toBe('ready');
    const id = reader.issue();
    const page = JSON.parse(reader.page(id));
    expect(page.status).toBe('ready');
    acts.push(...page.acts);
    expect(reader.accept(id)).toBe('accepted');
  }
  return acts;
}

describe('a session with a cell selection followed by more acts', () => {
  it('delivers all of them, in order, the cell as a range and a point on its two columns', async () => {
    const history = openOrderedHistory(heatmapSession(), identity);
    const { session } = history;
    const land = async (action, actor = 'user') => expect((await session.dispatch({ ...action, cause: cause(actor) }, { as: actor })).ok).toBe(true);
    await land({ verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: [[100, 150], 'Formal'] });
    await land({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work' }, 'agent');
    await land({ verb: 'analyze', analysisId: 'groupby' }, 'agent');
    await land({ verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: null });
    expect(session.seek(history.at(0).id, 'user').ok).toBe(true);
    await land({ verb: 'select', viewId: 'bar', field: 'category', value: 'x'.repeat(9000) });

    const acts = drain(history);
    expect(acts.map((act) => act.kind)).toEqual(['select', 'select', 'analyze', 'clear', 'seek', 'select']);
    expect(acts[0]).toMatchObject({ viewId: 'heatmap', field: 'price × category', fields: ['price', 'category'], value: [[100, 150], 'Formal'] });
    expect(acts[2]).toMatchObject({ omitted: { value: 'unsupported-value' } });
    expect(acts[2]).not.toHaveProperty('value');
    expect(acts[5]).toMatchObject({ omitted: { value: 'too-large' } });
    expect(acts.map(actSentence)).toEqual([
      'user: price 100 – 150 and category = Formal',
      'agent: category = Work',
      'agent (computed by system): analysis groupby (its value is not shown: a kind of value this reader does not carry)',
      'user: (cleared)',
      `user: moved to step ${acts[0].id}`,
      'user: category (its value is not shown: too large to deliver)',
    ]);
  });
});

describe('carrying the two-column values, checked shape by shape', () => {
  /** A hand-built history over one indexed record, as the reader tests build one, so malformed shapes can be served. */
  function deliver(record, act = {}) {
    const log = {};
    registerRecordIndex(log, new Map([[record.id, record]]));
    const session = { revision: 'r', log };
    const row = { id: record.id, kind: 'select', by: 'user', fields: record.fields, value: record.value, ...act };
    const history = { session, identity, lineage: 'lineage', complete: true, length: 1, at: () => row,
      witness: (i) => (i <= 1 ? 'anchor-' + i : undefined) };
    nameHistory(session, history.lineage, false);
    nativeEntries.set(history, [{ kind: 'commit', id: record.id }]);
    return drain(history)[0];
  }
  const cell = (value) => ({ id: 's1', kind: 'cell', fields: ['price', 'category'], value });
  const walk = (value) => ({ id: 's1', kind: 'neighbourhood', fields: ['source', 'target'], value });

  it('carries every cell side a cell can hold, built fresh', () => {
    const value = [[null, 150], true];
    const extra = Object.assign([[1, 2], 'A'], { note: 'private' });
    expect(deliver(cell(value)).value).toEqual([[null, 150], true]);
    expect(deliver(cell(extra)).value).toEqual([[1, 2], 'A']);
  });

  it.each([
    ['a side of three bounds', [[1, 2, 3], 'A'], 'unsupported-value'],
    ['one side only', [[1, 2]], 'unsupported-value'],
    ['a hole for a side', Array(2), 'unsupported-value'],
    ['a hole for a bound', [Array(2), 'A'], 'unsupported-value'],
    ['an object side', [{}, 'A'], 'unsupported-value'],
    ['a bound that is not finite', [[NaN, 1], 'A'], 'unsupported-value'],
    ['a side past the size limit', ['x'.repeat(8193), 'A'], 'too-large'],
  ])('names %s as omitted', (_, value, reason) => {
    expect(deliver(cell(value))).toMatchObject({ omitted: { value: reason } });
  });

  it('carries a walk as its question and answer, and only those', () => {
    const body = { seed: 'a', derivation: 'path', hops: 2, to: 'c', ids: ['a', 'b', 'c'], private: 1 };
    expect(deliver(walk(body)).value).toEqual({ seed: 'a', derivation: 'path', hops: 2, to: 'c', ids: ['a', 'b', 'c'] });
    expect(deliver(walk({ seed: 'a', derivation: 'path', hops: null, ids: ['a'] })).value).toEqual({ seed: 'a', derivation: 'path', hops: null, ids: ['a'] });
  });

  it.each([
    ['no seed', { derivation: 'ego', hops: 1, ids: [] }, 'unsupported-value'],
    ['a long derivation', { seed: 'a', derivation: 'd'.repeat(65), hops: 1, ids: [] }, 'unsupported-value'],
    ['a negative hop count', { seed: 'a', derivation: 'ego', hops: -1, ids: [] }, 'unsupported-value'],
    ['an object far end', { seed: 'a', derivation: 'path', hops: 1, to: {}, ids: [] }, 'unsupported-value'],
    ['no id list', { seed: 'a', derivation: 'ego', hops: 1 }, 'unsupported-value'],
    ['a seed past the size limit', { seed: 'x'.repeat(8193), derivation: 'ego', hops: 1, ids: [] }, 'too-large'],
    ['an id list past the size limit', { seed: 'a', derivation: 'ego', hops: 1, ids: Array(8193).fill(1) }, 'too-large'],
  ])('names a walk with %s as omitted', (_, body, reason) => {
    expect(deliver(walk(body))).toMatchObject({ omitted: { value: reason } });
  });

  it('reads a value only when it is the record’s own; anything else is carried flat or named', () => {
    expect(deliver(cell([[1, 2], 'A']), { value: [[1, 2], 'A'] })).toMatchObject({ omitted: { value: 'unsupported-value' } });
    expect(deliver(walk({ seed: 'a' }), { value: { seed: 'a' } })).toMatchObject({ omitted: { value: 'unsupported-value' } });
    expect(deliver(walk(['a', 'b'])).value).toEqual(['a', 'b']);
    expect(deliver({ id: 's1', kind: 'match', fields: ['a', 'b'], value: [[1]] })).toMatchObject({ omitted: { value: 'unsupported-value' } });
  });
});
