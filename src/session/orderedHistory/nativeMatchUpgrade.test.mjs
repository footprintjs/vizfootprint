import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import * as current from 'vizfootprint/session';

// The ordinary suite exercises both format routes in the candidate. Supply the previous
// package's public entries to exercise a real pre-upgrade producer and serving worker.
const legacy = process.env.VIZ_PREVIOUS_SESSION_ENTRY
  ? await import(/* @vite-ignore */ process.env.VIZ_PREVIOUS_SESSION_ENTRY) : current;
const oldBuild = process.env.VIZ_PREVIOUS_DEF_ENTRY
  ? (await import(/* @vite-ignore */ process.env.VIZ_PREVIOUS_DEF_ENTRY)).buildDashboard : buildDashboard;
const scope = {stream:'adoption',generation:'one',dataRevision:'rows-1'};
function create(build) {
  return build({
    data:{products:{rows:[{category:'A',price:60},{category:'B',price:100}]}},
    actors:{bar:{actor:'user',label:'Category'},scatter:{actor:'user',label:'Price'}},
    encodings:[{viewId:'bar',chartKind:'bar',channels:['x'],initial:{x:'category'}},
      {viewId:'scatter',chartKind:'point',channels:['x'],initial:{x:'price'}}],defaultTable:'products',
  }).createSession();
}
function storage() {
  const slots = new Map();
  const retired = new Set();
  const db = { transaction(key, fn) {
    if (retired.has(key)) throw Error('legacy reader partition retired');
    const row = structuredClone(slots.get(key) ?? {receipts:{}});
    const result = fn({
      read:()=>row.state, write: state=>{row.state=state;},
      accepted:id=>row.receipts[id], rememberAcceptance:(id,record)=>{row.receipts[id]=record;},
    });
    slots.set(key,row);
    return result;
  }};
  // This in-process fixture performs the entire move synchronously. A database host needs an atomic transaction.
  const capable = {format:'native-match-v1',openPartition(legacyKey,matchKey) {
    expect(matchKey).not.toBe(legacyKey);
    if (retired.has(legacyKey)) return slots.has(matchKey);
    expect(slots.has(matchKey)).toBe(false);
    slots.set(matchKey,structuredClone(slots.get(legacyKey) ?? {receipts:{}}));
    retired.add(legacyKey);
    slots.delete(legacyKey);
    return true;
  }};
  return {db,capable,position:()=>[...slots.values()][0].state.position};
}
const grant = h => {
  const g = {session:h.session,reader:'consumer',revision:'policy-v1',allows:()=>true};
  return ()=>g;
};
function issue(r) {
  expect(r.qualify()).toBe('ready');
  const id = r.issue();
  expect(id).toHaveLength(36);
  return id;
}
async function dispatch(h, action, by='user') {
  const result = await h.session.dispatch({...action,cause:{requestedBy:by,computedBy:by}});
  expect(result.ok).toBe(true);
  return result.commit.id;
}
const select = values => ({verb:'select',viewId:'bar',field:'category',...values});
const restore = async h => {
  const checkpoint = await h.checkpoint();
  return current.restoreOrderedHistory(()=>create(buildDashboard),scope,checkpoint.body,checkpoint.sha256);
};
describe('host-negotiated match reader upgrade', () => {
  it('recovers a real bodyless ID at its frozen cut, then issues the later brush independently',async () => {
    const h = legacy.openOrderedHistory(create(oldBuild),scope);
    const {db,capable,position} = storage();
    const oldReader = legacy.openHistoryReader(h,db,grant(h));
    const s1 = await dispatch(h,select({value:'A'}));
    const scalarID = issue(oldReader);
    expect(JSON.parse(oldReader.page(scalarID)).acts.map(a=>a.id)).toEqual([s1]);
    expect(oldReader.accept(scalarID)).toBe('accepted');
    const s2 = await dispatch(h,select({values:['A','B']}),'agent');
    const pending = issue(oldReader);
    expect(JSON.parse(oldReader.page(pending))).toEqual({status:'unavailable',reason:'unsupported-value'});
    expect(position()).toBe(1);
    const s3 = await dispatch(h,{verb:'filter',viewId:'scatter',field:'price',range:[60,100]});
    const fresh = await restore(h);
    const open = () => current.openHistoryReader(fresh,db,grant(fresh),undefined,capable);
    const upgraded = open();
    expect(issue(upgraded)).toBe(pending);
    const body = upgraded.page(pending);
    expect(JSON.parse(body)).toMatchObject({delivery:pending,boundary:'done',acts:[{id:s2,value:{values:['A','B']}}]});
    expect(position()).toBe(1);
    expect(() => oldReader.page(pending)).toThrow('partition retired');
    expect(() => oldReader.accept(pending)).toThrow('partition retired');
    const incapable = {...capable,openPartition:()=>false};
    expect(() => current.openHistoryReader(fresh,db,grant(fresh),undefined,incapable)).toThrow('partition unavailable');
    expect(position()).toBe(1);
    const again = open();
    expect(issue(again)).toBe(pending);
    expect(again.page(pending)).toBe(body);
    expect(again.accept(scalarID)).toBe('accepted');
    expect(position()).toBe(1);
    expect(again.accept(pending)).toBe('accepted');
    expect(position()).toBe(2);
    const next = issue(again);
    expect(next).not.toBe(pending);
    expect(JSON.parse(again.page(next)).acts.map(a=>a.id)).toEqual([s3]);
    expect(again.accept(next)).toBe('accepted');
    expect(again.accept(pending)).toBe('accepted');
    expect(position()).toBe(3);
    if (process.env.VIZ_PREVIOUS_SESSION_ENTRY) {
      console.info('Released producer cutover', JSON.stringify({s1,s2,s3,scalarID,pending,next,
        pendingBytes:Buffer.byteLength(body), positions:[1,2,3]}));
    }
  });
  it('keeps a saved exclusion away from a rolled-back worker on the same store',async () => {
    const h = legacy.openOrderedHistory(create(oldBuild),scope);
    const {db,capable,position} = storage();
    const s1 = await dispatch(h,select({values:['Formal','Work'],exclude:true}));
    const previous = legacy.openHistoryReader(h,db,grant(h));
    const id = issue(previous);
    expect(JSON.parse(previous.page(id))).toEqual({status:'unavailable',reason:'unsupported-value'});
    const checkpoint = await h.checkpoint();
    const fresh = await current.restoreOrderedHistory(()=>create(buildDashboard),scope,checkpoint.body,checkpoint.sha256);
    const upgraded = current.openHistoryReader(fresh,db,grant(fresh),undefined,capable);
    expect(issue(upgraded)).toBe(id);
    const body = upgraded.page(id);
    expect(JSON.parse(body).acts).toMatchObject([{id:s1,value:{values:['Formal','Work'],exclude:true}}]);

    const rolledBack = await legacy.restoreOrderedHistory(()=>create(oldBuild),scope,checkpoint.body,checkpoint.sha256);
    const oldAgain = legacy.openHistoryReader(rolledBack,db,grant(rolledBack));
    expect(() => oldAgain.qualify()).toThrow('partition retired');
    expect(() => oldAgain.page(id)).toThrow('partition retired');
    expect(() => oldAgain.accept(id)).toThrow('partition retired');
    expect(position()).toBe(0);

    const capableAgain = current.openHistoryReader(fresh,db,grant(fresh),undefined,capable);
    expect(issue(capableAgain)).toBe(id);
    expect(capableAgain.page(id)).toBe(body);
    expect(capableAgain.accept(id)).toBe('accepted');
    expect(() => oldAgain.accept(id)).toThrow('partition retired');
    expect(position()).toBe(1);
  });
  it('recovers old scalar bytes and a committed acknowledgement without replaying the act',async () => {
    const h=legacy.openOrderedHistory(create(oldBuild),scope), {db,capable,position}=storage();
    const oldReader=legacy.openHistoryReader(h,db,grant(h));
    await dispatch(h,select({value:'A'}));
    const id=issue(oldReader), body=oldReader.page(id);
    const fresh=await restore(h);
    const upgraded=current.openHistoryReader(fresh,db,grant(fresh),undefined,capable);
    expect(issue(upgraded)).toBe(id);
    expect(upgraded.page(id)).toBe(body);
    expect(upgraded.accept(id)).toBe('accepted');
    const reopened=current.openHistoryReader(fresh,db,grant(fresh),undefined,capable);
    expect(reopened.accept(id)).toBe('accepted');
    expect(position()).toBe(1);
    expect(() => current.openHistoryReader(fresh,db,grant(fresh),undefined,{format:'unknown',openPartition:()=>true})).toThrow('partition unavailable');
  });
});
