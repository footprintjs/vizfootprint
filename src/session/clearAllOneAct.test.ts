/**
 * "CLEAR ALL" IS ONE ACT AND ONE COMMIT (`select` with `clear`, `./clearAll.ts`).
 *
 * | case                                     | what holds                                                                       |
 * |------------------------------------------|----------------------------------------------------------------------------------|
 * | three selections of three kinds          | ONE commit under `selections:clear`, `clears` in the overview's order; none left |
 * | the selection port and mounted adapters  | hear one cleared clause per view                                                  |
 * | a stale `asOf`, a move while it ran      | refused whole: every selection still in force, no commit                          |
 * | nothing in force; a malformed ask         | refused in a sentence, nothing lands                                              |
 * | one selection in force                   | the ordinary clear of it, byte for byte what a single clear lands                 |
 * | a list of views                          | only those in force among them; a named view with none is passed over            |
 * | a session that requires an offer         | refused without `asOf`, or with a 3.x stamp; lands with the current one           |
 * | one step back                            | every selection back at once                                                      |
 * | `undo` of the commit                     | refused, naming the one step back                                                 |
 * | a seek away and back; a replay           | the fold reads the commit as the walk did; the log's bytes survive the replay    |
 * | an OLD log (one clear per selection)     | replays byte for byte, and folds as it always did                                 |
 * | `clears` on any other record             | refused on the way in, and by the log: only the clear-all shape carries it        |
 * | a host view `selections:bar`; an old     | an ordinary selection: only the exact id AND `clears` mark a clear of several     |
 * |   record on `selections:clear`, no clears|                                                                                   |
 * | a bring-over                             | clears the same views on another path, in one commit                              |
 * | the words                                | "user: cleared 3 selections: category, price, price × rating"                    |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import { CLEAR_ALL_VIEW_ID, actSentence, clearAllAction, clearAllActions, groupedSentences, openOrderedHistory, stepBackTarget, type DispatchAction, type InteractionSession } from './index.js';
import { parseCommitLog, serializeLog } from '../log/index.js';
import { foldStateAt, isClearAll, keyOf, keysOf, logFeatures, planBringOver } from '../branches/index.js';
import type { CommitRecord } from '../log/index.js';
import type { Cause } from '../cause/index.js';

const cause = { requestedBy: 'user', computedBy: 'user', intent: 'clear all' } as const;
const fresh = (opts?: { requireOffer?: boolean }): InteractionSession => buildDashboard(makeDashboardDef()).createSession(opts);

async function land(s: InteractionSession, acts: readonly DispatchAction[]): Promise<void> {
  for (const act of acts) {
    const r = await s.dispatch(act, { as: 'user' });
    if (!r.ok) throw new Error(JSON.stringify(r.rejection));
  }
}

/** A point on bar, a range on scatter, a match on cluster: three kinds on three views. */
async function three(s: InteractionSession): Promise<void> {
  await land(s, [
    { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause },
    { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause },
    { verb: 'select', viewId: 'cluster', field: 'category', values: ['Work', 'Party'], cause },
  ]);
}

/** How a replay stamps a cause: `replayed` after who computed it. */
const replayedCause = ({ requestedBy, computedBy, ...rest }: Cause): Cause => ({ requestedBy, computedBy, replayed: true, ...rest });

const live = async (s: InteractionSession) => (await s.overview()).activeSelections.map((a) => [a.viewId, a.kind, a.value]);

describe('a clear of several selections is one act, one commit', () => {
  it('lands one commit naming every selection it cleared, in the order the overview lists them, and leaves none in force', async () => {
    const s = fresh();
    await three(s);
    const before = (await s.overview()).activeSelections.map((a) => a.viewId);
    const r = await s.dispatch(clearAllAction(cause), { as: 'user' });
    expect(r).toMatchObject({ ok: true, verb: 'select', intent: 'mandatory-analytical' });
    expect(s.log.records).toHaveLength(4);
    const commit = s.log.records[3]!;
    expect(r.ok && r.commit).toBe(commit);
    expect(commit).toMatchObject({ viewId: CLEAR_ALL_VIEW_ID, kind: 'point', field: '*', value: null, predicateSQL: 'null', clientViewIds: [CLEAR_ALL_VIEW_ID], actorMeta: { actor: 'system', label: 'clear all' }, cause: { requestedBy: 'user', intent: 'clear all' } });
    expect(commit.clears).toEqual([
      { viewId: 'bar', kind: 'point', field: 'category' },
      { viewId: 'scatter', kind: 'interval', field: 'price' },
      { viewId: 'cluster', kind: 'match', field: 'category' },
    ]);
    expect(commit.clears!.map((c) => c.viewId)).toEqual(before);
    expect('correlationId' in commit).toBe(false);
    expect(Object.isFrozen(commit.clears)).toBe(true);
    expect(await live(s)).toEqual([]);
    // what each view last selected is remembered, as a single clear remembers it
    expect((await s.overview()).clearedSelections.map((c) => c.viewId).sort()).toEqual(['bar', 'cluster', 'scatter']);
    // the branch fold reads it as three clears, and the trace card counts the kinds it cleared, never its own
    expect([...foldStateAt(s.log.records, commit.id).keys()]).toEqual([]);
    expect(keysOf(commit)).toEqual(['selection:bar', 'selection:scatter', 'selection:cluster']);
    expect(logFeatures(s.log.records).selectionKinds).toEqual(['interval', 'match', 'point']);
  });

  it('a cell and a two-column clear ride their pair; the port and each mounted adapter hear one cleared clause per view', async () => {
    const s = fresh();
    const heard: [string, unknown][] = [];
    s.mountView('bar', { capabilities: { canProbe: true, encodings: ['point'] }, applyClause: (c) => heard.push(['bar', c.value]) });
    s.mountView('scatter', { capabilities: { canProbe: true }, applyClause: (c) => heard.push(['scatter', c.value]) });
    await land(s, [
      { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause },
      { verb: 'select', viewId: 'scatter', fields: ['price', 'rating'], values: [[50, 70], [1, 2]], cause },
    ]);
    heard.length = 0;
    await land(s, [clearAllAction(cause)]);
    expect(s.log.records.at(-1)!.clears).toEqual([
      { viewId: 'bar', kind: 'point', field: 'category' },
      { viewId: 'scatter', kind: 'cell', field: 'price × rating', fields: ['price', 'rating'] },
    ]);
    expect(heard).toEqual([['bar', null], ['scatter', null]]);
    // no clause stands on the port: each view's own clause was cleared
    expect(s.log.port.clauses()).toEqual([]);
  });

  it('one selection in force: the ordinary clear of it, byte for byte what a single clear lands', async () => {
    const [a, b] = [fresh(), fresh()];
    for (const s of [a, b]) await land(s, [{ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause }]);
    await land(a, [{ ...clearAllAction(cause), correlationId: 'turn-1' }]);
    await land(b, [{ ...clearAllActions((await b.overview()).activeSelections, cause)[0]!, correlationId: 'turn-1' }]);
    expect(serializeLog(a.log.records)).toBe(serializeLog(b.log.records));
    expect(a.log.records[1]).toMatchObject({ viewId: 'scatter', value: null, correlationId: 'turn-1' });
  });

  it('a list clears only the selections in force on the views it names; a named view with none is passed over', async () => {
    const s = fresh();
    await three(s);
    await land(s, [{ ...clearAllAction(cause, ['scatter', 'cluster', 'display']), correlationId: 'turn-2' }]);
    expect(s.log.records.at(-1)).toMatchObject({ correlationId: 'turn-2', clears: [{ viewId: 'scatter' }, { viewId: 'cluster' }] });
    expect(await live(s)).toEqual([['bar', 'point', 'Formal']]);
  });
});

describe('refused whole, never half', () => {
  it('nothing in force, a malformed ask, or the wrong identity: a sentence, and nothing lands', async () => {
    const s = fresh();
    expect(await s.dispatch(clearAllAction(cause))).toMatchObject({ ok: false, rejection: { code: 'guard-failed', op: 'select', target: CLEAR_ALL_VIEW_ID, detail: 'nothing to clear — no selection is in force here' } });
    await three(s);
    expect(await s.dispatch(clearAllAction(cause, ['line', 'map']))).toMatchObject({ ok: false, rejection: { detail: 'nothing to clear — no selection is in force here on "line", "map"' } });
    // the names it was handed are quoted, escaped, and the list cut by the one list rule
    expect(await s.dispatch(clearAllAction(cause, ['a"b', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6']))).toMatchObject({ ok: false, rejection: { detail: 'nothing to clear — no selection is in force here on "a\\"b", "l1", "l2", "l3", "l4", and 2 more' } });
    for (const clear of [[], 'some', [''], [3], null]) {
      expect(await s.dispatch({ verb: 'select', viewId: CLEAR_ALL_VIEW_ID, clear, cause } as never)).toMatchObject({ ok: false, rejection: { code: 'guard-failed', detail: "select.clear must be 'all' or a list of view ids — the selections it clears in one act" } });
    }
    expect(await s.dispatch({ verb: 'select', viewId: 'bar', clear: 'all', cause } as never)).toMatchObject({ ok: false, rejection: { code: 'guard-failed', detail: 'a clear of several selections names the identity its commit lands under, viewId "selections:clear"' } });
    expect(s.log.records).toHaveLength(3);
    expect(await live(s)).toHaveLength(3);
  });

  it('a stale `asOf` lands nothing: every selection is still in force', async () => {
    const s = fresh();
    await three(s);
    const asOf = (await s.overview()).asOf;
    await land(s, [{ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause }]);
    const r = await s.dispatch({ ...clearAllAction(cause), asOf });
    expect(r).toMatchObject({ ok: false, rejection: { code: 'stale-offer', op: 'select', detail: `asOf ${asOf} is stale — the position moved since whats_here answered; the current position is o-s4` } });
    expect(s.log.records).toHaveLength(4);
    expect(await live(s)).toHaveLength(3);
    // at the current position it lands
    expect((await s.dispatch({ ...clearAllAction(cause), asOf: (await s.overview()).asOf })).ok).toBe(true);
    expect(await live(s)).toEqual([]);
  });

  it('an approval shown another position lands nothing; one shown this position is recorded on the one commit', async () => {
    const s = fresh();
    await three(s);
    const stale = await s.dispatch(clearAllAction(cause), { as: 'agent', approval: { by: 'user', asOf: 'o-s1' } });
    expect(stale).toMatchObject({ ok: false, rejection: { code: 'stale-offer' } });
    expect(await live(s)).toHaveLength(3);
    expect((await s.dispatch(clearAllAction(cause), { as: 'agent', approval: { by: 'user', asOf: 'o-s3' } })).ok).toBe(true);
    expect(s.log.records.at(-1)).toMatchObject({ viewId: CLEAR_ALL_VIEW_ID, approval: { by: 'user' } });
  });

  it('a session that requires an offer: no `asOf` or a 3.x stamp is refused; the current position lands', async () => {
    const s = fresh({ requireOffer: true });
    for (const act of [
      { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause },
      { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause },
    ] as const) await land(s, [{ ...act, asOf: (await s.overview()).asOf }]);
    expect(await s.dispatch(clearAllAction(cause))).toMatchObject({ ok: false, rejection: { code: 'stale-offer', detail: 'this session requires the `asOf` from whats_here — the current position is o-s2' } });
    expect(await s.dispatch({ ...clearAllAction(cause), asOf: 'o-0000abcd' })).toMatchObject({ ok: false, rejection: { code: 'stale-offer', detail: 'This offer uses the 3.x stamp. Read whats_here again and use its asOf for this position.' } });
    expect(s.log.records).toHaveLength(2);
    expect((await s.dispatch({ ...clearAllAction(cause), asOf: (await s.overview()).asOf })).ok).toBe(true);
    expect(await live(s)).toEqual([]);
  });
});

describe('undo is one step', () => {
  it('one step back has every selection back at once; `undo` of the commit is refused and names that step', async () => {
    const s = fresh();
    await three(s);
    const before = await live(s);
    await land(s, [clearAllAction(cause)]);
    const id = s.cursor()!;
    const undo = await s.undo(id);
    expect(undo).toMatchObject({ ok: false, gap: { code: 'guard-failed', op: 'undo', target: id, detail: 'this commit cleared 3 selections in one step — step back to the commit before it to have all 3 back at once; undo cannot put several selections back in one act yet' } });
    s.seek(stepBackTarget(s.log.records, s.cursor())!);
    expect(await live(s)).toEqual(before);
    s.seek(id);
    expect(await live(s)).toEqual([]);
    expect((await s.overview()).clearedSelections.map((c) => c.viewId).sort()).toEqual(['bar', 'cluster', 'scatter']);
  });
});

describe('replay', () => {
  it('a log holding a clear of several selections replays byte for byte and folds to the same state', async () => {
    const s = fresh();
    await three(s);
    await land(s, [clearAllAction(cause)]);
    const wire = serializeLog(s.log.records);
    const parsed = parseCommitLog(JSON.parse(wire));
    expect(parsed.ok).toBe(true);
    const t = fresh();
    expect((await t.replay(wire)).ok).toBe(true);
    expect(serializeLog(t.log.records)).toBe(serializeLog(s.log.records.map((r) => ({ ...r, cause: replayedCause(r.cause) }))));
    expect(await live(t)).toEqual([]);
    expect(t.log.port.clauses().filter((c) => c.value !== null)).toEqual([]);
  });

  it('an OLD log, one clear commit per selection under one id, replays byte for byte and folds as it always did', async () => {
    const s = fresh();
    await three(s);
    // the shape every clear-all before this rule wrote
    await land(s, clearAllActions((await s.overview()).activeSelections, cause, () => 'gesture:old'));
    const old = s.log.records;
    expect(old.slice(3).map((r) => [r.viewId, r.value, r.correlationId, 'clears' in r])).toEqual([
      ['bar', null, 'gesture:old', false], ['scatter', null, 'gesture:old', false], ['cluster', null, 'gesture:old', false],
    ]);
    const t = fresh();
    expect((await t.replay(serializeLog(old))).ok).toBe(true);
    expect(serializeLog(t.log.records)).toBe(serializeLog(old.map((r) => ({ ...r, cause: replayedCause(r.cause) }))));
    expect(await live(t)).toEqual([]);
    t.seek('s4');
    expect((await live(t)).map(([v]) => v)).toEqual(['scatter', 'cluster']);
    // the old steps are still said together, as they always were
    const history = openOrderedHistory(fresh(), { stream: 'old', generation: 'one', dataRevision: 'rows' });
    await three(history.session);
    await land(history.session, clearAllActions((await history.session.overview()).activeSelections, cause, () => 'gesture:old'));
    expect(groupedSentences(Array.from({ length: history.length }, (_, i) => history.at(i)!)).at(-1)).toBe('user: cleared 3 selections');
  });

  it('a log whose clears name the clear\'s own id, or one selection only, is refused on the way in', () => {
    const base = { id: 's1', parent: null, viewId: CLEAR_ALL_VIEW_ID, actorMeta: { actor: 'system' }, kind: 'point', field: '*', value: null, clientViewIds: [CLEAR_ALL_VIEW_ID], predicateSQL: 'null', cause, ts: 0 };
    const itself = parseCommitLog([{ ...base, clears: [{ viewId: 'bar', kind: 'point', field: 'category' }, { viewId: CLEAR_ALL_VIEW_ID, kind: 'point', field: '*' }] }]);
    expect(itself).toMatchObject({ ok: false, problems: [expect.stringContaining('clears[1].viewId "selections:clear" is the clear\'s own id — it holds no selection to clear')] });
    const one = parseCommitLog([{ ...base, clears: [{ viewId: 'bar', kind: 'point', field: 'category' }] }]);
    expect(one).toMatchObject({ ok: false, problems: [expect.stringContaining('clears names one selection — a clear of several selections names two or more')] });
  });

  it('a log whose clears name a view twice, or nothing, is refused on the way in', () => {
    const base = { id: 's1', parent: null, viewId: CLEAR_ALL_VIEW_ID, actorMeta: { actor: 'system' }, kind: 'point', field: '*', value: null, clientViewIds: [CLEAR_ALL_VIEW_ID], predicateSQL: 'null', cause, ts: 0 };
    expect(parseCommitLog([{ ...base, clears: [] }])).toMatchObject({ ok: false, problems: [expect.stringContaining('clears, if present, must be a non-empty list')] });
    const twice = parseCommitLog([{ ...base, clears: [{ viewId: 'bar', kind: 'point', field: 'category' }, { viewId: 'bar', kind: 'point', field: 'category' }] }]);
    expect(twice).toMatchObject({ ok: false, problems: [expect.stringContaining('clears[1].viewId "bar" is named twice')] });
  });
});

describe('only the clear-all shape carries `clears`; only it reads as one', () => {
  it('`clears` added to an ordinary selection is refused on the way in — the fold and the port could not agree on it', async () => {
    const s = fresh();
    await land(s, [
      { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause },
      { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause },
    ]);
    const rows = JSON.parse(serializeLog(s.log.records)) as Record<string, unknown>[];
    rows[1] = { ...rows[1], clears: [{ viewId: 'scatter', kind: 'interval', field: 'price' }] };
    const shape = 'clears is carried only by the one commit of a clear of several selections: viewId "selections:clear", kind point, field "*", value null';
    expect(parseCommitLog(rows)).toMatchObject({ ok: false, problems: [expect.stringContaining(shape)] });
    const t = fresh();
    expect((await t.replay(JSON.stringify(rows))).ok).toBe(false);
    expect(t.log.records).toEqual([]);
    // the clear-all id with a value is no clear-all either
    await land(s, [clearAllAction(cause)]);
    const withValue = JSON.parse(serializeLog(s.log.records)) as Record<string, unknown>[];
    withValue[2] = { ...withValue[2], value: 'Formal' };
    expect(parseCommitLog(withValue)).toMatchObject({ ok: false, problems: [expect.stringContaining(shape)] });
  });

  it('a host view named under `selections:` is an ordinary selection, as it was before the clear-all id existed', async () => {
    const def = makeDashboardDef();
    const s = buildDashboard({ ...def, actors: { ...def.actors, 'selections:bar': { actor: 'user', label: 'Category picker' } } }).createSession();
    await land(s, [{ verb: 'select', viewId: 'selections:bar', field: 'category', value: 'Formal', cause }]);
    const [rec] = s.log.records;
    expect(keyOf(rec!)).toBe('selection:selections:bar');
    expect([...foldStateAt(s.log.records, rec!.id).keys()]).toEqual(['selection:selections:bar']);
    expect(await live(s)).toEqual([['selections:bar', 'point', 'Formal']]);
  });

  it('an old record on a host view named `selections:clear` (no `clears`) reads as an ordinary selection', () => {
    const old = { id: 's1', parent: null, viewId: CLEAR_ALL_VIEW_ID, actorMeta: { actor: 'user' }, kind: 'point', field: 'category', value: 'Formal', clientViewIds: [CLEAR_ALL_VIEW_ID], predicateSQL: "category = 'Formal'", cause, ts: 0 };
    const parsed = parseCommitLog([old]);
    expect(parsed.ok).toBe(true);
    const rec = old as unknown as CommitRecord;
    expect(isClearAll(rec)).toBe(false);
    expect(keyOf(rec)).toBe(`selection:${CLEAR_ALL_VIEW_ID}`);
    expect(foldStateAt([rec], 's1').get(`selection:${CLEAR_ALL_VIEW_ID}`)).toMatchObject({ kind: 'selection', viewId: CLEAR_ALL_VIEW_ID, clause: { value: 'Formal' } });
  });
});

describe('carried to another path', () => {
  it('a bring-over clears the same views on the receiving path, in one commit', async () => {
    const s = fresh();
    await three(s);
    await land(s, [clearAllAction(cause)]);
    const clearId = s.cursor()!;
    s.seek('s3');
    await land(s, [{ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause }]);
    expect(planBringOver(s.log.records, clearId, s.cursor())).toMatchObject({ ok: true, recipe: { apply: 'clear-selections', viewIds: ['bar', 'scatter', 'cluster'] } });
    const r = await s.bringOver(clearId);
    expect(r).toMatchObject({ ok: true });
    expect(s.log.records.at(-1)).toMatchObject({ viewId: CLEAR_ALL_VIEW_ID, cause: { replayedFrom: clearId }, clears: [{ viewId: 'bar' }, { viewId: 'scatter' }, { viewId: 'cluster' }] });
    expect(await live(s)).toEqual([]);
  });
});

describe('the words', () => {
  it('one sentence names how many and which; the list is cut by the one list rule', async () => {
    const history = openOrderedHistory(fresh(), { stream: 'words', generation: 'one', dataRevision: 'rows' });
    const s = history.session;
    await land(s, [
      { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause },
      { verb: 'select', viewId: 'scatter', fields: ['price', 'rating'], values: [[50, 70], [1, 2]], cause },
      { verb: 'select', viewId: 'cluster', field: 'category', values: ['Work'], cause },
    ]);
    await land(s, [clearAllAction(cause)]);
    const act = history.at(history.length - 1)!;
    expect(act).toMatchObject({ kind: 'clear', viewId: CLEAR_ALL_VIEW_ID, value: null, clears: [{ viewId: 'bar' }, { viewId: 'scatter', fields: ['price', 'rating'] }, { viewId: 'cluster' }] });
    expect(actSentence(act)).toBe('user: cleared 3 selections: category, price × rating, category');
    expect(actSentence(act, { listed: 1 })).toBe('user: cleared 3 selections: category, and 2 more');
    expect(groupedSentences([act])).toEqual(['user: cleared 3 selections: category, price × rating, category']);
  });
});
