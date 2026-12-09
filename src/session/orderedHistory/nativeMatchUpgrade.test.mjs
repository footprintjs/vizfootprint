import { describe, expect, it, onTestFinished } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { receiverTransport } from './receiverTransport.fixture.mjs';
import { vizAsTools } from 'vizfootprint/agent';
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
  // These hooks order independent requests at the host's commit and reply boundaries.
  const hooks = {};
  function cross(boundary) {
    const event = hooks[boundary];
    delete hooks[boundary];
    event?.();
  }
  function requireActive(key) {
    if (retired.has(key)) throw Error('legacy reader partition retired');
  }
  function storeFor(bound) { return { transaction(key, fn) {
    requireActive(key);
    const row = structuredClone(slots.get(key) ?? {receipts:{}});
    const result = fn({
      read:()=>row.state, write: state=>{row.state=state;},
      accepted:id=>row.receipts[id], rememberAcceptance:(id,record)=>{row.receipts[id]=record;},
    });
    cross('beforeCommit');
    requireActive(key);
    if (bound && bound !== route.current) throw Error('receiver transaction retired');
    slots.set(key,row);
    cross('afterCommit');
    requireActive(key);
    return result;
  }}; }
  const db = storeFor(undefined);
  // This in-process fixture performs the entire move synchronously. A database host needs an atomic transaction.
  const receiver = {};
  const route = {current:receiver};
  const applications = new Map();
  const apply = body => applications.set(JSON.parse(body).delivery,body);
  // An inbox that keeps the first body per delivery ID and drops later bytes for it as a duplicate.
  const applyFirst = body => { const id = JSON.parse(body).delivery; if (!applications.has(id)) applications.set(id,body); };
  const capable = {receiver, currentReceiver:()=>route.current,
    hasApplied:(id,body)=>applications.get(id)===body, format:'native-match',version:1,openPartition(legacyKey,matchKey) {
    expect(matchKey).not.toBe(legacyKey);
    if (retired.has(legacyKey)) return slots.has(matchKey);
    expect(slots.has(matchKey)).toBe(false);
    slots.set(matchKey,structuredClone(slots.get(legacyKey) ?? {receipts:{}}));
    retired.add(legacyKey);
    slots.delete(legacyKey);
    return true;
  }};
  // This fixture has one authenticated reader scope; its original transport retires with that key.
  function sendLegacy(port, body) {
    if (retired.size) return false;
    port.postMessage(body);
    return true;
  }
  const retiredRows=()=>[...retired].filter(key=>slots.has(key));
  return {db,storeFor,capable,apply,applyFirst,route,hooks,sendLegacy,retiredRows,position:()=>[...slots.values()][0].state.position};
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
    const {db,capable,apply,position} = storage();
    const oldReader = legacy.openHistoryReader(h,db,grant(h));
    const s1 = await dispatch(h,select({value:'A'}));
    const scalarID = issue(oldReader);
    expect(JSON.parse(oldReader.page(scalarID)).acts.map(a=>a.id)).toEqual([s1]);
    expect(oldReader.accept(scalarID)).toBe('accepted');
    const s2 = await dispatch(h,select({values:['A','B']}),'agent');
    const pending = issue(oldReader);
    // A previous producer refused the match and stored no body. This release's ordinary reader names the value as
    // omitted and stores that page as waiting; the upgraded receiver makes it again for its format (below).
    expect(JSON.parse(oldReader.page(pending))).toEqual(legacy !== current ? {status:'unavailable',reason:'unsupported-value'}
      : expect.objectContaining({acts:[expect.objectContaining({id:s2,omitted:{value:'unsupported-value'}})]}));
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
    apply(body);
    expect(again.accept(pending)).toBe('accepted');
    expect(position()).toBe(2);
    const next = issue(again);
    expect(next).not.toBe(pending);
    expect(JSON.parse(again.page(next)).acts.map(a=>a.id)).toEqual([s3]);
    apply(again.page(next));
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
    const {db,capable,apply,position} = storage();
    const s1 = await dispatch(h,select({values:['Formal','Work'],exclude:true}));
    const previous = legacy.openHistoryReader(h,db,grant(h));
    const id = issue(previous);
    expect(JSON.parse(previous.page(id))).toEqual(legacy !== current ? {status:'unavailable',reason:'unsupported-value'}
      : expect.objectContaining({acts:[expect.objectContaining({id:s1,omitted:{value:'unsupported-value'}})]}));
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
    apply(body);
    expect(capableAgain.accept(id)).toBe('accepted');
    expect(() => oldAgain.accept(id)).toThrow('partition retired');
    expect(position()).toBe(1);
  });
  it('recovers old scalar bytes and a committed acknowledgement without replaying the act',async () => {
    const h=legacy.openOrderedHistory(create(oldBuild),scope), {db,capable,apply,position}=storage();
    const oldReader=legacy.openHistoryReader(h,db,grant(h));
    await dispatch(h,select({value:'A'}));
    const id=issue(oldReader), body=oldReader.page(id);
    const fresh=await restore(h);
    const upgraded=current.openHistoryReader(fresh,db,grant(fresh),undefined,capable);
    expect(issue(upgraded)).toBe(id);
    expect(upgraded.page(id)).toBe(body);
    apply(body);
    expect(upgraded.accept(id)).toBe('accepted');
    const reopened=current.openHistoryReader(fresh,db,grant(fresh),undefined,capable);
    expect(reopened.accept(id)).toBe('accepted');
    expect(position()).toBe(1);
    expect(() => current.openHistoryReader(fresh,db,grant(fresh),undefined,{format:'unknown',openPartition:()=>true})).toThrow("This door does not write the receiver's format. It writes: native-match version 1, native-undo version 1, native-link version 1.");
  });
});

/**
 * PIN: what a match receiver gets when the ordinary reader of this release has already met the match.
 *
 * | the ordinary reader's page holding the match | the upgraded receiver                        | a fresh match receiver |
 * |----------------------------------------------|----------------------------------------------|------------------------|
 * | accepted (the reader paged past it)          | starts after it: the value never reaches it  | the match with values  |
 * | waiting, not in the inbox                    | the page made again for version 1, same ID   | the match with values  |
 * | waiting, already in the inbox                | not served again; `accept` finishes it       | the match with values  |
 */
describe('a receiver upgraded after the ordinary reader met a match', () => {
  async function paged() {
    const h = current.openOrderedHistory(create(buildDashboard),scope);
    const store = storage();
    const ordinary = current.openHistoryReader(h,store.db,grant(h));
    const s1 = await dispatch(h,select({value:'A'}));
    const s2 = await dispatch(h,select({values:['A','B'],exclude:true}),'agent');
    const id = issue(ordinary);
    const waiting = ordinary.page(id);
    expect(JSON.parse(waiting).acts).toEqual([
      {id:s1,at:s1,kind:'select',viewId:'bar',field:'category',value:'A',by:'user',computedBy:'user'},
      {id:s2,at:s2,kind:'select',viewId:'bar',field:'category',by:'agent',computedBy:'agent',omitted:{value:'unsupported-value'}}]);
    return {h,store,ordinary,s1,s2,id,waiting};
  }
  const upgrade = (h,store) => current.openHistoryReader(h,store.db,grant(h),undefined,store.capable);
  const MATCH = {values:['A','B'],exclude:true};

  async function freshReceiverActs(h) {
    const store = storage();
    const reader = upgrade(h,store);
    const id = issue(reader);
    return JSON.parse(reader.page(id)).acts;
  }

  it('an accepted page: the upgraded receiver starts after the match; a fresh receiver gets it with its values', async () => {
    const {h,store,ordinary,s2,id} = await paged();
    expect(ordinary.accept(id)).toBe('accepted');
    const s3 = await dispatch(h,{verb:'filter',viewId:'scatter',field:'price',range:[60,100]});
    const upgraded = upgrade(h,store);
    const next = issue(upgraded);
    expect(JSON.parse(upgraded.page(next)).acts.map(a=>a.id)).toEqual([s3]);
    expect((await freshReceiverActs(h)).map(a=>a.value ?? null)).toEqual(['A',MATCH,[60,100]]);
    // The host reads the value of a match the ordinary reader named as omitted from the history itself.
    expect(h.at(1)).toMatchObject({id:s2,value:MATCH});
  });

  it('a waiting page not in the inbox: made again for version 1 under the same ID, from the same position', async () => {
    const {h,store,s2,id,waiting} = await paged();
    const upgraded = upgrade(h,store);
    expect(issue(upgraded)).toBe(id);
    const body = upgraded.page(id);
    expect(body).not.toBe(waiting);
    expect(JSON.parse(body)).toMatchObject({delivery:id,boundary:'done',acts:[{value:'A'},{id:s2,value:MATCH}]});
    expect(body).not.toContain('omitted');
    expect(upgraded.page(id)).toBe(body);
    store.apply(body);
    expect(upgraded.accept(id)).toBe('accepted');
    expect(store.position()).toBe(2);
    expect(JSON.parse(body).acts).toEqual(await freshReceiverActs(h));
  });

  it('a waiting page already in the inbox: never served to the receiver again, and acceptance finishes it', async () => {
    const {h,store,id,waiting} = await paged();
    store.apply(waiting);
    const upgraded = upgrade(h,store);
    expect(issue(upgraded)).toBe(id);
    expect(JSON.parse(upgraded.page(id))).toEqual({status:'unavailable'});
    expect(upgraded.accept(id)).toBe('accepted');
    expect(store.position()).toBe(2);
  });

  it('a host that broke the cutover rule: ordinary bytes landing after the page was made again leave the reader waiting until the host replaces them', async () => {
    const {h,store,s1,s2,id,waiting} = await paged();
    const upgraded = upgrade(h,store);
    expect(issue(upgraded)).toBe(id);
    const remade = upgraded.page(id);
    // One delivery ID, two bodies: the bytes for this ID are not the bytes the ordinary route carried.
    expect(remade).not.toBe(waiting);
    expect(JSON.parse(remade).acts.map(a=>a.id)).toEqual(JSON.parse(waiting).acts.map(a=>a.id));
    expect(JSON.parse(remade).acts.map(a=>a.id)).toEqual([s1,s2]);
    // The ordinary copy was still in flight and lands first; the made-again page is then dropped as a duplicate.
    store.applyFirst(waiting);
    store.applyFirst(remade);
    expect(upgraded.accept(id)).toBe('unavailable');
    // The reader serves the same made-again bytes and waits; nothing it can do finishes this ID.
    expect(upgraded.page(id)).toBe(remade);
    expect(upgraded.accept(id)).toBe('unavailable');
    expect(store.position()).toBe(0);
    // The way out is the host's: its inbox holds the bytes the reader serves for that ID (the same acts again).
    store.apply(remade);
    expect(upgraded.accept(id)).toBe('accepted');
    expect(store.position()).toBe(2);
  });
});

function durableInbox() {
  const directory = mkdtempSync(join(tmpdir(),'viz-match-inbox-'));
  const file = join(directory,'inbox.db');
  onTestFinished(()=>rmSync(directory,{recursive:true,force:true}));
  function access(fn) {
    const db = new DatabaseSync(file);
    try { return fn(db); } finally { db.close(); }
  }
  access(db=>db.exec(`
    CREATE TABLE inbox (id TEXT PRIMARY KEY, digest TEXT NOT NULL);
    CREATE TABLE applied_act (id TEXT PRIMARY KEY, body TEXT NOT NULL);
  `));
  const digest = body => createHash('sha256').update(body).digest('hex');
  return {
    apply(id,body) {
      const page=JSON.parse(body);
      expect(page.delivery).toBe(id);
      return access(db=>{
        db.exec('BEGIN IMMEDIATE');
        try {
          const {changes}=db.prepare('INSERT OR IGNORE INTO inbox VALUES (?, ?)').run(id,digest(body));
          if (changes) {
            const put=db.prepare('INSERT INTO applied_act VALUES (?, ?)');
            for (const act of page.acts) put.run(act.id,JSON.stringify(act));
          }
          db.exec('COMMIT');
          return changes;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      });
    },
    appliedActs:()=>access(db=>db.prepare('SELECT body FROM applied_act ORDER BY rowid').all().map(row=>JSON.parse(row.body))),
    hasApplied:(id,body)=>access(db=>db.prepare('SELECT digest FROM inbox WHERE id = ?').get(id)?.digest===digest(body)),
  };
}

describe('the receiving host at final handoff', () => {
  it('fences a retained public port, a prepared channel send and an acknowledgement after receiver replacement', async () => {
    const h = current.openOrderedHistory(create(buildDashboard),scope);
    const {storeFor,capable,route,hooks,position} = storage();
    await dispatch(h,select({values:['Formal','Work'],exclude:true}));
    const inbox = durableInbox();
    const option = {...capable,hasApplied:inbox.hasApplied};
    const open = opt => current.openHistoryReader(h,storeFor(opt.receiver),grant(h),undefined,opt);
    const reader = open(option);
    const tools = vizAsTools(h.session,{acts:reader});
    const id = issue(reader);
    const call = () => tools.call('viz.whats_here',{of:['acts']},{toolCallId:'public',historyDeliveryId:id});
    const heldBody = reader.page(id);
    const transport=receiverTransport(()=>route.current);
    const originalEndpoint=transport.connect(capable.receiver);
    expect(reader.accept(id)).toBe('unavailable');
    expect(position()).toBe(0);
    hooks.afterCommit = () => {route.current=undefined;};
    expect(JSON.parse(reader.page(id))).toEqual({status:'unavailable'});
    expect(await call()).toEqual({status:'unavailable'});
    expect(transport.send(capable.receiver,originalEndpoint.port,heldBody)).toBe(false);
    expect(originalEndpoint.take()).toBeUndefined();
    expect(reader.accept(id)).toBe('unavailable');
    expect(position()).toBe(0);

    const successor = {};
    route.current=successor;
    const nextEndpoint=transport.connect(successor);
    expect(await call()).toEqual({status:'unavailable'});
    const fresh = open({...option,receiver:successor});
    expect(issue(fresh)).toBe(id);
    const body = fresh.page(id);
    expect(body).toBe(heldBody);
    expect(transport.send(successor,originalEndpoint.port,body)).toBe(false);
    expect(transport.send(successor,nextEndpoint.port,body)).toBe(true);
    expect(originalEndpoint.take()).toBeUndefined();
    const received = nextEndpoint.take().message;
    expect(nextEndpoint.take()).toBeUndefined();
    expect(received).toBe(body);
    expect(inbox.apply(id,received)).toBe(1);
    expect(inbox.appliedActs()).toMatchObject([{kind:'select',value:{values:['Formal','Work'],exclude:true}}]);
    expect(reader.accept(id)).toBe('unavailable');
    expect(position()).toBe(0);
    // Replacement wins the commit race. Roll back the provisional state and recover the applied ID.
    hooks.beforeCommit=()=>{route.current=undefined;};
    expect(()=>fresh.accept(id)).toThrow('receiver transaction retired');
    expect(position()).toBe(0);
    const third = {};
    route.current=third;
    const resumed=open({...option,receiver:third});
    expect(issue(resumed)).toBe(id);
    // The acceptance commits before the reply, then its receiver disappears.
    hooks.afterCommit=()=>{route.current=undefined;};
    expect(resumed.accept(id)).toBe('unavailable');
    expect(position()).toBe(1);
    expect(inbox.apply(id,received)).toBe(0);
    const finalReceiver = {};
    route.current=finalReceiver;
    const recover = open({...option,receiver:finalReceiver});
    const finalEndpoint=transport.connect(finalReceiver);
    const acceptance=recover.accept(id);
    expect(acceptance).toBe('accepted');
    expect(transport.send(finalReceiver,originalEndpoint.port,acceptance)).toBe(false);
    expect(transport.send(finalReceiver,finalEndpoint.port,acceptance)).toBe(true);
    expect(originalEndpoint.take()).toBeUndefined();
    expect(nextEndpoint.take()).toBeUndefined();
    expect(finalEndpoint.take()).toEqual({message:acceptance});
    expect(finalEndpoint.take()).toBeUndefined();
    expect(inbox.appliedActs()).toHaveLength(1);
    expect(position()).toBe(1);
  });

  it.each(['beforeCommit','afterCommit'])('orders the already-open legacy acceptance against retirement at %s', async boundary => {
    const h = legacy.openOrderedHistory(create(oldBuild),scope);
    const {db,capable,hooks,retiredRows,position} = storage();
    const old = legacy.openHistoryReader(h,db,grant(h));
    await dispatch(h,select({value:'Formal'}));
    const id = issue(old), body = old.page(id);
    const inbox = durableInbox();
    expect(inbox.apply(id,body)).toBe(1);
    const fresh = await restore(h);
    let updated;
    const start = () => current.openHistoryReader(fresh,db,grant(fresh),undefined,{...capable,hasApplied:inbox.hasApplied});
    hooks[boundary] = () => {updated=start();};
    // The old worker has staged its acceptance. Retire before persistence or after it but before its reply.
    expect(() => old.accept(id)).toThrow('partition retired');
    expect(retiredRows()).toEqual([]);
    if (boundary === 'beforeCommit') {
      expect(position()).toBe(0);
      expect(issue(updated)).toBe(id);
      expect(updated.page(id)).toBe(body);
    } else {
      expect(position()).toBe(1);
      expect(JSON.parse(updated.page(id))).toEqual({status:'unavailable'});
    }
    expect(updated.accept(id)).toBe('accepted');
    expect(start().accept(id)).toBe('accepted');
    expect(position()).toBe(1);
    expect(inbox.apply(id,body)).toBe(0);
    // This rollout is one-way. Even a known terminal receipt never un-retires the original key.
    expect(() => old.qualify()).toThrow('partition retired');
    expect(() => old.page(id)).toThrow('partition retired');
    expect(() => old.accept(id)).toThrow('partition retired');
  });

  it.each([true,false])('orders the actual send of a staged scalar reply around cutover, send first=%s',async sendFirst => {
    const h=legacy.openOrderedHistory(create(oldBuild),scope);
    const {db,capable,sendLegacy,position}=storage();
    const old=legacy.openHistoryReader(h,db,grant(h));
    await dispatch(h,select({value:'Formal'}));
    const id=issue(old), staged=old.page(id);
    const fresh=await restore(h);
    const channel=new MessageChannel();
    onTestFinished(()=>{channel.port1.close();channel.port2.close();});
    if (sendFirst) expect(sendLegacy(channel.port1,staged)).toBe(true);
    const newReader=current.openHistoryReader(fresh,db,grant(fresh),undefined,capable);
    expect(sendLegacy(channel.port1,staged)).toBe(false);
    if (sendFirst) expect(receiveMessageOnPort(channel.port2).message).toBe(staged);
    expect(receiveMessageOnPort(channel.port2)).toBeUndefined();
    expect(issue(newReader)).toBe(id);
    expect(newReader.page(id)).toBe(staged);
    expect(position()).toBe(0);
  });

  it('keeps acceptance pending if application evidence is missing, disagrees or cannot be read',async () => {
    const h = current.openOrderedHistory(create(buildDashboard),scope);
    const {db,capable,route,position} = storage();
    const inbox = durableInbox();
    let proof = inbox.hasApplied;
    const options = {...capable,hasApplied:(id,body)=>proof(id,body)};
    const open = opt=>current.openHistoryReader(h,db,grant(h),undefined,opt);
    const reader = open(options);
    await dispatch(h,select({values:['Formal']}));
    const id = issue(reader), body=reader.page(id);
    expect(JSON.parse(body).status).toBe('ready');
    expect(reader.accept(id)).toBe('unavailable');
    inbox.apply(id,JSON.stringify({delivery:id,acts:[]}));
    expect(reader.accept(id)).toBe('unavailable');
    proof=()=>{throw Error('receiver inbox unavailable');};
    expect(reader.accept(id)).toBe('unavailable');
    proof=()=>{route.current=undefined;return true;};
    expect(reader.accept(id)).toBe('unavailable');
    expect(position()).toBe(0);
    expect(()=>open(options)).toThrow('partition unavailable');
    route.current=capable.receiver;
    expect(()=>open({...options,receiver:undefined})).toThrow('partition unavailable');
    expect(()=>open({...options,hasApplied:undefined})).toThrow('partition unavailable');
    expect(()=>open({...options,currentReceiver:()=>{throw Error('no route');}})).toThrow('partition unavailable');
    const legacy = current.openHistoryReader(h,db,grant(h));
    expect(()=>legacy.qualify()).toThrow('partition retired');
  });
});
