import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { applySurfaceDelta, vizAsTools } from 'vizfootprint/agent';
import { allCalculations } from 'vizfootprint/calculations';
import { buildDashboard } from 'vizfootprint/def';
import { makeDashboardDef } from '../session/dashboard.fixture.js';

const read = (port, args) => port.call('viz.whats_here', args);
// The browser-host transport carries JSON. A receiver replaces its baseline on a full fallback.
function expectCurrent(previous, response, current) {
  if (response.since.served === 'full') {
    const { since, ...replacement } = response;
    expect(JSON.stringify(replacement)).toBe(JSON.stringify(current));
  } else {
    expect(response.since.served).toBe('delta');
    const rebuilt = applySurfaceDelta(previous, response);
    expect(rebuilt.ok).toBe(true);
    expect(JSON.stringify(rebuilt.answer)).toBe(JSON.stringify(current));
  }
}
async function fixture() {
  const session = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
  const select = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' };
  expect((await session.dispatch({ ...select, cause: { requestedBy:'user', computedBy:'user' } })).ok).toBe(true);
  let grant = { session, reader:'server-reader', revision:'fields-v1', selectionActors:true };
  const options = { selectionActors:true, readPosition: () => grant };
  const port = vizAsTools(session, options);
  return { session, select, port, options, grant, change: next => { grant = next; } };
}
// Hold the completed projection so the test can change the host grant before publication.
function holdNextOverview(session) {
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const overview = session.overview.bind(session);
  vi.spyOn(session, 'overview').mockImplementationOnce(async (...args) => {
    const snapshot = await overview(...args);
    entered.resolve(snapshot);
    await release.promise;
    return snapshot;
  });
  return { entered, release };
}

const marker = answer => {
  expect(answer.basis.readPosition).toMatch(/^r-/);
  return answer.basis.readPosition;
};
const missed = result => expect(result.since).toMatchObject({ served:'full', reason:'not-held' });

describe('opt-in live overview positions at the public agent entry', () => {
  it('recovers the exact served bytes twice across a bookmark and keeps the independent offer guard', async () => {
    const { session, port, select } = await fixture();
    const ordinary = vizAsTools(session);
    expect(JSON.stringify(port.tools())).toBe(JSON.stringify(ordinary.tools()));
    expect(createHash('sha256').update(JSON.stringify(port.tools())).digest('hex')).toBe('2e9d6e9ba0272c1bccce0fb58b6c10426a11fa6b6b825ec373386c050b7806fb');
    expect((await read(ordinary)).basis.readPosition).toBeUndefined();
    const before = await read(port), original = marker(before);
    expect(marker(await read(port))).toBe(original);
    expect(session.bookmark('human bookmark', undefined, 'user').ok).toBe(true);
    const after = await read(port);
    expect(marker(after)).not.toBe(original);
    expect(after.asOf).toBe(before.asOf);
    for (let i=0; i<2; ++i) {
      const delta = await read(port,{since:original});
      expect(delta.since.served).toBe('delta');
      expectCurrent(before,delta,after);
    }
    missed(await read(port,{since:before.asOf}));
    expect((await port.call('viz.dispatch',{...select,value:'Work',asOf:before.asOf})).ok).toBe(true);
    expect(await port.call('viz.dispatch',{...select,asOf:before.asOf})).toMatchObject({ok:false,gap:{code:'stale-offer'}});
  });
  it('isolates the two live readers, a reopened port and a rotated grant, including a shared offer stamp', async () => {
    const { session, port, options, grant, change } = await fixture();
    const before = await read(port), original = marker(before);
    const other = {...grant,reader:'other',selectionActors:false};
    const second = vizAsTools(session,{selectionActors:true,readPosition:()=>other});
    expect((await read(second)).activeSelections[0]).not.toHaveProperty('requestedBy');
    expect(before.activeSelections[0].requestedBy).toBe('user');
    // The offer stamp is shared even when the two readers receive different bytes.
    const sharedStamp = await read(second, { since: before.asOf });
    missed(sharedStamp);
    expectCurrent(before, sharedStamp, await read(second));
    for (const target of [second, vizAsTools(session, options)]) {
      const fallback = await read(target,{since:original});
      missed(fallback);
      const full = await read(target);
      expect(marker(full)).not.toBe(original);
      expectCurrent(before,fallback,full);
      if (target === second) expect(fallback.activeSelections[0]).not.toHaveProperty('requestedBy');
    }
    change({...grant,revision:'fields-v2',selectionActors:false});
    const afterChange = await read(port,{since:before.asOf});
    missed(afterChange);
    const newFull = await read(port);
    expect(newFull.activeSelections[0]).not.toHaveProperty('requestedBy');
    expectCurrent(before,afterChange,newFull);
    const staleGrant = await read(port,{since:original});
    missed(staleGrant);
    expectCurrent(before,staleGrant,newFull);
    change(grant);
    missed(await read(port,{since:original}));
  });
  it('evicts the oldest of four complete overviews and keeps the others usable', async () => {
    const { session, port } = await fixture();
    const snapshots = [await read(port)];
    for (const name of ['one','two','three','four']) {
      expect(session.bookmark(name).ok).toBe(true);
      snapshots.push(await read(port));
    }
    const latest = snapshots.at(-1);
    const old = await read(port,{since:marker(snapshots[0])});
    missed(old);
    expectCurrent(snapshots[0],old,latest);
    for (const base of snapshots.slice(1)) {
      const delta = await read(port,{since:marker(base)});
      expect(delta.since.served).toBe('delta');
      expectCurrent(base,delta,latest);
    }
  });
  it('keeps private snapshots detached and only issues exact positions for unrestricted answers', async () => {
    const { session, port } = await fixture();
    const issued = await read(port), held = structuredClone(issued);
    issued.bookmarks.push({id:'caller-only'});
    expect(session.bookmark('real').ok).toBe(true);
    const narrowed = await read(port,{of:['bookmarks'],since:marker(held)});
    expect(narrowed.basis.readPosition).toBeUndefined();
    const fromHeld = await read(port,{since:marker(held)});
    expectCurrent(held,fromHeld,await read(port));
  });
  it('refuses an absent or wrong-session grant and discards a baseline when access changes during an overview', async () => {
    const { session, port, grant, change } = await fixture();
    const before = await read(port), token = marker(before);
    const original = session.overview.bind(session);
    vi.spyOn(session,'overview').mockImplementationOnce(async (...args) => {
      const full = await original(...args);
      change({...grant, revision:'new', selectionActors:false});
      return full;
    });
    const narrowed = await read(port,{since:token});
    missed(narrowed);
    expect(narrowed.activeSelections[0]).not.toHaveProperty('requestedBy');
    expectCurrent(before,narrowed,await read(port));
    vi.spyOn(session,'overview').mockImplementationOnce(async (...args) => {
      const full = await original(...args);
      change(undefined);
      return full;
    });
    expect(await read(port,{since:marker(narrowed)})).toEqual({ok:false,reason:'READ_POSITION_UNAVAILABLE'});
    expect(await read(port)).toEqual({ok:false,reason:'READ_POSITION_UNAVAILABLE'});
    change({...grant,session:buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession()});
    expect(await read(port)).toEqual({ok:false,reason:'READ_POSITION_UNAVAILABLE'});
    change(grant);
    missed(await read(port,{since:token}));
    const failed=vizAsTools(session,{readPosition:()=>{throw Error('grant unavailable');}});
    expect(await read(failed)).toEqual({ok:false,reason:'READ_POSITION_UNAVAILABLE'});
  });
  it.each(['narrow', 'narrow in place', 'revoke'])('rechecks a pending public overview on %s before publishing its baseline', async changeKind => {
    const { session, port, grant, change } = await fixture();
    const original = await read(port);
    const { entered, release } = holdNextOverview(session);
    const pending = read(port, { since: marker(original) });
    expect((await entered.promise).activeSelections[0].requestedBy).toBe('user');
    const restricted = { ...grant, revision: 'restricted', selectionActors: false };
    if (changeKind === 'narrow in place') Object.assign(grant, restricted);
    else change(changeKind === 'narrow' ? restricted : undefined);
    release.resolve();
    const delivered = await pending;
    if (changeKind === 'revoke') {
      expect(delivered).toEqual({ ok: false, reason: 'READ_POSITION_UNAVAILABLE' });
      change(restricted);
    } else {
      missed(delivered);
      expect(delivered.activeSelections[0]).not.toHaveProperty('requestedBy');
      expectCurrent(original, delivered, await read(port));
    }
    const fresh = await read(port, { since: marker(original) });
    missed(fresh);
    expect(fresh.activeSelections[0]).not.toHaveProperty('requestedBy');
    expect(marker(fresh)).not.toBe(marker(original));
  });

  it.each(['replace grant', 'mutate reader ID'])('refuses the pending read when the host swaps readers (%s)', async mode => {
    const { session, port, grant, change } = await fixture();
    const original = await read(port);
    const { entered, release } = holdNextOverview(session);
    const pending = read(port, { since: marker(original) });
    await entered.promise;
    if (mode === 'replace grant') change({ ...grant, reader: 'successor' });
    else grant.reader = 'successor';
    release.resolve();

    expect(await pending).toEqual({ ok: false, reason: 'READ_POSITION_UNAVAILABLE' });
    expect(session.overview).toHaveBeenCalledTimes(1);
    const successor = await read(port, { since: marker(original) });
    missed(successor);
    expect(successor.activeSelections[0].requestedBy).toBe('user');
    expect(marker(successor)).not.toBe(marker(original));
    const full = await read(port);
    expectCurrent(original, successor, full);
    expectCurrent(full, await read(port, { since: marker(successor) }), full);
  });

  it('labels a missing position with an explicit subset and recovers a full baseline on the unrestricted twin', async () => {
    const { session, port, grant } = await fixture();
    const foreignOverview = await read(port);
    const since = marker(foreignOverview);
    const narrowGrant = { ...grant, reader: 'B', selectionActors: false };
    const second = vizAsTools(session, { selectionActors: true, readPosition: () => narrowGrant });
    const held = await read(second);
    for (const ofParts of [['time'], []]) {
      const subset = await read(second, { since, of: ofParts });
      expect(subset.since).toMatchObject({ requested: since, served: 'partial', reason: 'not-held' });
      expect(subset.since.detail).toContain('omit `of`');
      expect(subset).not.toHaveProperty('activeSelections');
      expect(subset.omitted).toContainEqual({ part: 'activeSelections', reason: 'not-asked' });
      expect(subset.basis).not.toHaveProperty('readPosition');
      expect(subset.time).toEqual(ofParts.length ? held.time : undefined);
    }

    const replacement = await read(second, { since });
    missed(replacement);
    expect(replacement.activeSelections[0]).not.toHaveProperty('requestedBy');
    expect(marker(replacement)).toBe(marker(held));
    expectCurrent(foreignOverview, replacement, held);
    const delta = await read(second, { since: marker(replacement) });
    expectCurrent(held, delta, held);
  });

  it('preserves the ordinary disclosure for a missing offer stamp with a subset', async () => {
    const { session } = await fixture();
    const ordinary = vizAsTools(session);
    const since = 'o-not-in-memory';
    const answer = await read(ordinary, { since, of: ['time'] });
    expect(answer.since).toEqual({
      requested: since, served: 'full', reason: 'not-held',
      detail: `no answer served at position ${since} is still held — this port remembers the last 4 positions it answered at, so what follows is the whole answer`,
    });
    expect(answer).toHaveProperty('time');
    expect(answer).not.toHaveProperty('activeSelections');
    expect(answer.basis).not.toHaveProperty('readPosition');
  });

  it('a partial first read creates neither a full position nor a cursor baseline for unseen fields', async () => {
    const {port} = await fixture();
    const part = await read(port,{of:['time']});
    expect(part.basis.readPosition).toBeUndefined();
    expect(part).not.toHaveProperty('activeSelections');
    const fallback = await read(port,{since:part.basis.asOf});
    missed(fallback);
    const full = await read(port);
    expectCurrent(part,fallback,full);
    expect(full.activeSelections[0].value).toBe('Formal');
    const delta = await read(port,{since:marker(fallback)});
    expect(delta.since.served).toBe('delta');
    expectCurrent(full,delta,full);
  });

  it('drops invalid, mutated and repeatedly changing grants without caching a delayed projection', async () => {
    const {port, session, change, grant} = await fixture();
    const first = await read(port);
    grant.reader = 'another';
    missed(await read(port,{since:marker(first)}));
    const next = await read(port);
    grant.revision = 'second';
    missed(await read(port,{since:marker(next)}));
    const attributed = await read(port);
    grant.selectionActors = false;
    const narrow = await read(port,{since:marker(attributed)});
    missed(narrow);
    expect(narrow.activeSelections[0]).not.toHaveProperty('requestedBy');
    for (const invalid of [{reader:''},{reader:4},{revision:''},{revision:null}]) {
      change({...grant,...invalid});
      expect(await read(port)).toEqual({ok:false,reason:'READ_POSITION_UNAVAILABLE'});
    }
    change(grant);
    const original = session.overview.bind(session);
    vi.spyOn(session,'overview').mockImplementation(async (...args) => {
      const full = await original(...args);
      change({...grant});
      return full;
    });
    expect(await read(port)).toEqual({ok:false,reason:'READ_POSITION_UNAVAILABLE'});
  });

});
