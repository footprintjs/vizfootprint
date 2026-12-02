import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { openOrderedHistory, ORDERED_ACT_KINDS, restoreOrderedHistory } from 'vizfootprint/session';
import { saveTwins, reopenTwins } from '../../../test/ordered-history.twins.mjs';
import { makeDashboardDef } from '../dashboard.fixture.js';
import { recordById, recordCount, registerRecordIndex } from '../../log/recordIndex.js';
import { complete, side } from './recording.js';

const identity = { stream: 'visits', generation: 'one', dataRevision: 'rows' };
const dashboard = () => buildDashboard(makeDashboardDef());
const create = () => dashboard().createSession();
const open = () => openOrderedHistory(create(), identity);
const filter = (s, range = [60, 120]) => s.dispatch({
  verb: 'filter', viewId: 'scatter', field: 'price', range, cause: { requestedBy: 'user', computedBy: 'user' },
});

function restore(data, factory = create) {
  const body = JSON.stringify(data);
  const digest = createHash('sha256').update(body).digest('hex');
  return restoreOrderedHistory(factory, identity, body, digest);
}
it('exports only the represented ordered-history names as a readonly inventory', () => {
  expect([...ORDERED_ACT_KINDS].sort()).toEqual([
    'analyze', 'annotate', 'archive', 'bookmark', 'clear', 'commit', 'describe', 'discard',
    'filter', 'fork', 'link', 'navigate', 'new-path', 'reencode', 'refused', 'rename-path',
    'restore', 'seek', 'select', 'switch-path',
  ]);
  expect(Object.isFrozen(ORDERED_ACT_KINDS)).toBe(true);
});

it('retains attribution for callers and the bookmark allocator on both sides of reopening', async () => {
  const saved = await saveTwins(dashboard, identity);
  const result = await reopenTwins(create, identity, saved);
  expect(result.coldNext).toBe(result.liveNext);
  expect(result.coldAfterSibling).toBe('b42');
});

it('replays recorded navigation without appending new acts', async () => {
  const h = open(), s = h.session;
  expect(await filter(s)).toMatchObject({ ok: true });
  const root = s.cursor();
  expect(await filter(s, null)).toMatchObject({ ok: true });
  expect(h.at(1)).toMatchObject({ kind: 'clear', by: 'user' });
  expect(s.discardFromHere({ at: root, as: 'user' }).ok).toBe(true);
  expect(s.newPathAt(root, 'side', 'agent').ok).toBe(true);
  expect(s.renamePath('side', 'alternate', 'agent').ok).toBe(true);
  expect(s.switchPath('main', 'user').ok).toBe(true);
  expect(s.archivePath('alternate', { as: 'user' }).ok).toBe(true);
  expect(s.restorePath('alternate', { as: 'agent' }).ok).toBe(true);
  expect(s.seek(root, 'user').ok).toBe(true);
  expect(s.bookmark('mark').ok).toBe(true);
  const c = await h.checkpoint();
  const cold = await restoreOrderedHistory(create, identity, c.body, c.sha256);
  expect(cold.length).toBe(h.length);
  expect(cold.session.bookmarks()).toEqual(s.bookmarks());
  expect(cold.session.paths({ includeArchived: true })).toEqual(s.paths({ includeArchived: true }));
  expect(cold.at(-1)).toBeUndefined();
  expect(Array.from({length:h.length}, (_, i) => cold.at(i))).toEqual(Array.from({length:h.length}, (_, i) => h.at(i)));
});

it('requires a fresh native session, an owned stream identity and a complete prefix', async () => {
  for (const stream of [null, '', 'x'.repeat(257)]) {
    expect(() => openOrderedHistory(create(), { ...identity, stream })).toThrow(/identity/);
  }
  const h = open();
  expect(() => openOrderedHistory(h.session, identity)).toThrow(/already attached/);
  const gap = create();
  gap.renamePath('absent', 'other');
  expect(() => openOrderedHistory(gap, identity)).toThrow(/fresh/);
  const withBookmarks = create();
  vi.spyOn(withBookmarks,'bookmarks').mockReturnValue([{id:'b1'}]);
  expect(() => openOrderedHistory(withBookmarks, identity)).toThrow(/fresh/);
  const nonNative = {log:{records:[]}, gaps:()=>[], bookmarks:()=>[]};
  expect(() => openOrderedHistory(nonNative, identity)).toThrow(/fresh/);
  await filter(h.session);
  expect(() => openOrderedHistory(h.session, identity)).toThrow(/fresh/);
  const incoming = open();
  expect(await incoming.session.replay(h.session.log.records)).toMatchObject({ok:true});
  expect(incoming.complete).toBe(false);
  await expect(incoming.checkpoint()).rejects.toThrow(/missing prefix/);
  expect(complete(create())).toBe(false);
  expect(recordCount(nonNative.log)).toBe(0);

  // A lost canonical record cannot become a fabricated projected act.
  const r = h.session.log.records[0];
  registerRecordIndex(h.session.log, new Map([[r.id,{...r,viewId:'chart:legacy'}]]));
  expect(h.at(0)).toMatchObject({kind:'commit'});
  registerRecordIndex(h.session.log, new Map());
  expect(recordById(h.session.log, r.id)).toBeUndefined();
  expect(h.at(0)).toBeUndefined();
  await expect(h.checkpoint()).rejects.toThrow(/missing prefix/);
});

it('rejects inconsistent or incomplete checkpoints before exposing a restored history', async () => {
  const h = open();
  await filter(h.session);
  const c = await h.checkpoint();
  await expect(restoreOrderedHistory(create,identity,c.body + ' ',c.sha256)).rejects.toThrow(/digest/);
  const data = JSON.parse(c.body);
  for (const key of ['version', 'stream', 'generation', 'dataRevision']) {
    await expect(restore({...data, [key]:'different'})).rejects.toThrow(/identity/);
  }
  for (const lineage of [false,'short']) await expect(restore({...data,lineage})).rejects.toThrow(/lineage/);
  for (const field of ['head','cursor']) await expect(restore({...data,[field]:'missing'})).rejects.toThrow(/cursor/);
  for (const bookmarkCounter of [null, NaN, 1.5, -1, Number.MAX_SAFE_INTEGER]) {
    await expect(restore({...data, bookmarkCounter})).rejects.toThrow(/allocation/);
  }
  await expect(restore({...data, dashboardRevision:'different'})).rejects.toThrow(/fresh matching/);
  await expect(restore(data, () => ({}))).rejects.toThrow(/fresh matching/);
  await expect(restore(data, () => h.session)).rejects.toThrow(/fresh matching/);
  for (const key of ['gaps','bookmarks']) {
    const other = create();
    vi.spyOn(other,key).mockReturnValue([{}]);
    await expect(restore(data, () => other)).rejects.toThrow(/fresh matching/);
  }
  for (const ok of [true,false]) {
    const other = create();
    vi.spyOn(other,'replay').mockImplementation(async () => {
      if (ok) other.renamePath('absent','unused');
      return {ok};
    });
    await expect(restore(data, () => other)).rejects.toThrow(/native replay/);
  }
  for (const result of [{refused:['mark'],reidentified:[],restored:[]},
    {refused:[],reidentified:['mark'],restored:[]},{refused:[],reidentified:[],restored:['other']}]) {
    const other=create();
    vi.spyOn(other,'restoreBookmarks').mockReturnValue(result);
    await expect(restore(data, () => other)).rejects.toThrow(/bookmark restore/);
  }
  vi.spyOn(h.session,'cursor').mockReturnValue('unrecorded');
  await expect(h.checkpoint()).rejects.toThrow(/untracked/);
});

it('validates the identity, order and reference targets of navigation rows', async () => {
  const h = open();
  await filter(h.session);
  const data = JSON.parse((await h.checkpoint()).body);
  const recorded = data.entries[0], at = data.cursor;
  const side = { id:'move', witness:crypto.randomUUID(), kind:'seek', to:at, at, by:'agent' };
  const invalid = [
    {...side, id:null}, {...side,id:recorded.id}, {...side,witness:null}, {...side,witness:'short'},
    {...side,witness:recorded.witness}, {...side,at:null}, {...side,to:'absent'}, {...side,kind:'commit'},
    {...side,kind:'switch-path',name:'main',to:'different'}, {...side,kind:'new-path',name:'path',to:'missing'},
    {...side,kind:'discard',name:'main',to:'missing'}, {...side,kind:'discard',name:'absent', kept:'kept'},
  ];
  for (const row of invalid) await expect(restore({...data,entries:[recorded,row]})).rejects.toThrow(/inconsistent/);
  await expect(restore({...data,entries:[]})).rejects.toThrow(/inconsistent/);
  await expect(restore({...data,entries:[{...recorded,id:'different'}]})).rejects.toThrow(/inconsistent/);
  await expect(restore({...data,entries:[recorded,{...side,kind:'future-action'}]})).rejects.toThrow(/unknown/);
  const forked = await restore({...data,entries:[recorded,{...side,kind:'fork'}]});
  expect(forked.session.cursor()).toBe(at);
});

it('records an explicitly observed position even if the session cursor has since moved', async () => {
  const h = open();
  await filter(h.session);
  const observed = h.session.cursor();
  await filter(h.session, null);
  expect(h.session.cursor()).not.toBe(observed);
  side(h.session, 'agent', { kind:'refused', op:'fork', code:'guard-failed' }, observed);
  expect(h.at(2)).toMatchObject({ kind:'refused', by:'agent', at:observed });
});
