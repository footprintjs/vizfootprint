/**
 * | Case | Earlier release | Cursor stamp |
 * |---|---|---|
 * | Empty dashboard / first selection | Short hash | o-root / o-s1 |
 * | Bookmark / move / seek back | Follows cursor | Same / stale / usable again |
 * | Earlier printed offer on a voiced act | Could land at its old position | Refusal identifies 3.x and asks for a fresh offer |
 * | Imported commit named root or eight hex digits | Old namespace ambiguous | Each record has its own stamp, distinct from the empty and 3.x forms |
 *
 * Layer 4 offers (step 6) and saved selections: whats_here serves every
 * reachable (view, kind), and ONE `asOf` — the position they are all good
 * at — beside them; an act may name it; a stale one is refused by naming the
 * current one; a session may require one. A note names what it annotates, and
 * a live selection names its commit.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import type { Cause } from '../cause/index.js';

const userCause = (intent?: string): Cause => ({ requestedBy: 'user', computedBy: 'user', ...(intent ? { intent } : {}) });
const withDoes = (): DashboardDef => {
  const def = makeDashboardDef();
  return { ...def, actors: { ...def.actors, bar: { ...def.actors['bar']!, does: 'pick a category' } } };
};
const id = (r: { ok: boolean; commit?: { id: string } }): string => (r.ok && r.commit ? r.commit.id : '');

describe('offers', () => {
  it('one offer per reachable (view, kind), with the does sentence; the POSITION rides once, and only it moves when the position does', async () => {
    const s = buildDashboard(withDoes()).createSession();
    const { offers, asOf } = await s.overview();
    expect(offers.map((o) => `${o.viewId}:${o.kind}`)).toContain('bar:point');
    const views = (await s.overview()).views;
    expect(views.find((v) => v.viewId === 'bar')?.does).toBe('pick a category'); // the sentence rides once, on the view
    expect(views.find((v) => v.viewId === 'scatter')?.does).toBeUndefined();
    // an offer names its NODE and nothing else — the position is not stamped N times
    expect(Object.keys(offers[0]!).sort()).toEqual(['kind', 'viewId']);
    expect(asOf).toBe('o-root');
    expect(offers.some((o) => (o.kind as string) === 'encoding')).toBe(false);
    expect((await s.overview()).offers).toEqual(offers); // the same position, the same answer
    await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: userCause('pick') });
    const after = await s.overview();
    expect(after.offers).toEqual(offers); // a voice is DECLARED — the list itself never moves
    expect(after.asOf).toBe('o-s1');
  });
  it('an act naming the current offer lands; a stale one is refused by naming the current one; an unreachable node is refused', async () => {
    const s = buildDashboard(withDoes()).createSession();
    const first = (await s.overview()).asOf;
    const ok = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', asOf: first, cause: userCause('pick') });
    expect(ok.ok).toBe(true);
    const stale = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Party', asOf: first, cause: userCause('pick again') });
    expect(stale.ok).toBe(false);
    const now = (await s.overview()).asOf;
    if (!stale.ok) {
      expect(stale.rejection.code).toBe('stale-offer');
      expect(stale.rejection.detail).toBe(`asOf ${first} is stale — the position moved since whats_here answered; the current position is ${now}`);
    }
    const unreachable = await s.dispatch({ verb: 'filter', viewId: 'display', field: 'price', range: [1, 2], asOf: 'o-00000000', cause: userCause('brush a readout?') });
    expect(!unreachable.ok && unreachable.rejection.detail).toBe('asOf o-00000000 names view "display" interval — view "display" has no interval voice');
    expect(s.gaps().map((g) => g.code)).toEqual(['stale-offer', 'stale-offer']);
  });
  it('refuses a 3.x offer for this cursor and lets the caller read a usable replacement', async () => {
    const s = buildDashboard(withDoes()).createSession({ requireOffer: true });
    const act = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: userCause() } as const;
    const old = await s.dispatch({ ...act, asOf: 'o-20fd0e45' }); // the actual 3.x root offer
    expect(old.ok).toBe(false);
    if (!old.ok) {
      expect(old.rejection.code).toBe('stale-offer');
      expect(old.rejection.detail).toMatch(/3\.x.*whats_here/);
    }
    expect(s.cursor()).toBeNull();
    const fresh = await s.overview();
    expect((await s.dispatch({ ...act, asOf: fresh.asOf })).ok).toBe(true);
  });

  it('gives malformed offers the ordinary stale response', async () => {
    const s = buildDashboard(withDoes()).createSession();
    for (const stamp of ['o-XXXXXXXX', 'o-123456789', 'o-s2']) {
      const result = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', asOf: stamp, cause: userCause() });
      expect(!result.ok && result.rejection.detail).toContain('the current position is o-root');
    }
    expect(s.cursor()).toBeNull();
  });

  it('keeps the offer through a bookmark, rejects it after a move and accepts it again after seeking back', async () => {
    const s = buildDashboard(withDoes()).createSession({ requireOffer: true });
    const act = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: userCause() } as const;
    const first = await s.dispatch({ ...act, asOf: (await s.overview()).asOf });
    const stamp = (await s.overview()).asOf;
    expect(stamp).toBe('o-s1');
    expect(s.bookmark('here').ok).toBe(true);
    expect((await s.dispatch({ ...act, asOf: stamp })).ok).toBe(true);
    expect((await s.dispatch({ ...act, asOf: stamp })).ok).toBe(false);
    s.seek(id(first));
    expect((await s.overview()).asOf).toBe(stamp);
    expect((await s.dispatch({ ...act, asOf: stamp })).ok).toBe(true);
  });

  it.each(['root', '20fd0e45', 'id:root'])('keeps imported cursor %s distinct from the empty position and earlier offers', async (cursor) => {
    const s = buildDashboard(withDoes()).createSession();
    const first = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: userCause() });
    if (!first.ok || !first.commit) throw new Error('expected a selection');
    const restored = buildDashboard(withDoes()).createSession({ requireOffer: true });
    expect((await restored.replay([{ ...first.commit, id: cursor }])).ok).toBe(true);
    expect(restored.cursor()).toBe(cursor);
    const stamp = (await restored.overview()).asOf;
    expect(stamp).toBe(`o-id:${JSON.stringify(cursor)}`);
    const act = { verb: 'filter', viewId: 'scatter', field: 'price', range: [1, 2], cause: userCause() } as const;
    expect((await restored.dispatch({ ...act, asOf: 'o-root' })).ok).toBe(false);
    expect((await restored.dispatch({ ...act, asOf: 'o-20fd0e45' })).ok).toBe(false);
    expect((await restored.dispatch({ ...act, asOf: stamp })).ok).toBe(true);
  });

  it('a session that requires offers refuses an act that names none, and says which offer would do', async () => {
    const s = buildDashboard(withDoes()).createSession({ requireOffer: true });
    const bare = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: userCause('pick') });
    const offer = (await s.overview()).asOf;
    expect(!bare.ok && bare.rejection.detail).toBe(`this session requires the \`asOf\` from whats_here — the current position is ${offer}`);
    const noKind = await s.dispatch({ verb: 'filter', viewId: 'display', field: 'price', range: [1, 2], cause: userCause('brush') });
    expect(!noKind.ok && noKind.rejection.detail).toBe('this session requires the `asOf` from whats_here — and view "display" has no interval voice');
    const cell = await s.dispatch({ verb: 'select', viewId: 'scatter', fields: ['price', 'rating'], values: [1, 2], cause: userCause('cell') });
    expect(!cell.ok && cell.rejection.code).toBe('stale-offer');
    const match = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', values: ['Formal'], cause: userCause('set') });
    expect(!match.ok && match.rejection.code).toBe('stale-offer');
    const named = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', asOf: offer, cause: userCause('pick') });
    expect(named.ok).toBe(true);
  });
});

describe('replays under requireOffer', () => {
  it('undo and bring-over answer the current offer themselves — a person chose the step, the offer is only the position\'s stamp', async () => {
    const s = buildDashboard(withDoes()).createSession({ requireOffer: true });
    const offer = (await s.overview()).asOf;
    const pick = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', asOf: offer, cause: userCause('pick') });
    expect(pick.ok).toBe(true);
    const undone = await s.undo(id(pick));
    expect(undone.ok).toBe(true);
    expect((await s.overview()).activeSelections).toEqual([]);
    const back = await s.bringOver(id(pick));
    expect(back.ok).toBe(true);
    expect((await s.overview()).activeSelections).toMatchObject([{ viewId: 'bar', value: 'Formal' }]);
    // a filter replay stamps its interval offer the same way
    const brushOffer = (await s.overview()).asOf;
    const brush = await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [50, 150], asOf: brushOffer, cause: userCause('brush') });
    expect(brush.ok).toBe(true);
    expect((await s.undo(id(brush))).ok).toBe(true);
    expect(s.gaps().map((g) => g.code)).toEqual([]);
  });
});

describe('a saved selection applied under requireOffer', () => {
  it('lands — the person chose the picture, and the offer is only the position\'s stamp, recomputed per landed commit', async () => {
    const s = buildDashboard(withDoes()).createSession({ requireOffer: true });
    const pick = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', asOf: (await s.overview()).asOf, cause: userCause('pick') });
    expect(pick.ok).toBe(true);
    const brush = await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [50, 150], asOf: (await s.overview()).asOf, cause: userCause('brush') });
    expect(brush.ok).toBe(true);
    expect(s.saveSelection('mine', { live: 'all' }).ok).toBe(true);
    // clear both, so the apply has to land both — and, in replace mode, clear a stranger first
    await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: null, asOf: (await s.overview()).asOf, cause: userCause() });
    await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: null, asOf: (await s.overview()).asOf, cause: userCause() });
    const stranger = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', values: ['Casual'], asOf: (await s.overview()).asOf, cause: userCause() });
    expect(stranger.ok).toBe(true);
    const applied = await s.applySaved('mine', userCause('bring the picture back'));
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    expect(applied.refused).toEqual([]);
    expect(applied.applied.map((c) => c.viewId)).toEqual(['bar', 'scatter']);
    expect((await s.overview()).activeSelections.map((a) => a.viewId).sort()).toEqual(['bar', 'scatter']);
  });
});

describe('a replayed step whose view lost its voice', () => {
  it('is refused in its own words, never told to call whats_here', async () => {
    const s = buildDashboard(withDoes()).createSession({ requireOffer: true });
    // a step landed under an earlier definition: a select on the readout, which this definition gives no voice
    const { record } = s.log.commit({ id: 'old-1', parent: null, viewId: 'display', actorMeta: { actor: 'user' }, kind: 'point', field: 'category', value: 'Formal', cause: { requestedBy: 'user', computedBy: 'user' } });
    const back = await s.bringOver(record.id);
    expect(back.ok).toBe(false);
    if (!back.ok) expect(back.gap.detail).toBe('this step selects on view "display" point, which that view has no voice for — the definition changed since the step was landed');
  });
});

describe('a note keeps its target across a bring-over', () => {
  it('bringing a note over re-notes the same commit, so a saved selection stays saved on the other branch', async () => {
    const s = buildDashboard(withDoes()).createSession();
    const pick = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: userCause('pick') });
    const note = await s.dispatch({ verb: 'annotate', target: id(pick), note: 'Formal wear', cause: userCause('name it') });
    s.seek(id(pick)); // back before the note — the next act branches
    const carried = await s.bringOver(id(note), { as: 'user' });
    expect(carried.ok && carried.commit).toMatchObject({ viewId: 'annotation:user', field: id(pick), value: 'Formal wear' });
    const loose = await s.dispatch({ verb: 'annotate', target: '', note: 'a loose note', cause: userCause('note') });
    const carriedLoose = await s.bringOver(id(loose), { as: 'user' });
    expect(carriedLoose.ok && carriedLoose.commit).toMatchObject({ field: '__annotation__', value: 'a loose note' });
  });
});

describe('a note names what it annotates; a live selection names its commit', () => {
  it('annotate lands the target in the field; an empty target keeps the plain note field; the live selection carries its commit id', async () => {
    const s = buildDashboard(withDoes()).createSession();
    const pick = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: userCause('pick') });
    const live = (await s.overview()).activeSelections[0]!;
    expect(live.commitId).toBe(id(pick));
    const note = await s.dispatch({ verb: 'annotate', target: id(pick), note: 'Formal wear', cause: userCause('name it') });
    expect(note.ok && note.commit).toMatchObject({ viewId: 'annotation:user', field: id(pick), value: 'Formal wear' });
    const plain = await s.dispatch({ verb: 'annotate', target: '', note: 'a loose note', cause: userCause('note') });
    expect(plain.ok && plain.commit).toMatchObject({ field: '__annotation__', value: 'a loose note' });
  });
});
