import assert from 'node:assert/strict';
import { buildDashboard } from 'vizfootprint/def';
import { openDashboardJoin, openHistoryReader, openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';
import { openHost } from './host.mjs';

const identity={stream:'join',generation:'one',dataRevision:'original'};
const next={...identity,dataRevision:'joined'};
const unavailable={status:'unavailable'};
const def=()=>({
  linkDefault:'none',defaultTable:'cases',
  data:{cases:{key:'id',columns:{id:{role:'identifier'},status:{role:'dimension'}},
    rows:[{id:'case-a',status:'open'},{id:'case-b',status:'done'}]}},
  actors:{casesView:{actor:'user'}},
  encodings:[{viewId:'casesView',chartKind:'bar',channels:['x'],initial:{x:'status'}}],
});
function extended() {
  const source=def();
  source.data.answers={key:'id',rows:[{id:'answer-a',caseId:'case-a',score:4},{id:'answer-b',caseId:'case-b',score:8}],
    columns:{id:{role:'identifier'},caseId:{role:'dimension'},score:{role:'measure'}}};
  source.relations=[{from:{table:'answers',column:'caseId'},to:{table:'cases',column:'id'}}];
  source.analyses={byCase:{builtin:'groupBy',by:'caseId',measure:'score'}};
  source.actors.scores={actor:'user'};
  source.encodings.push({viewId:'scores',chartKind:'bar',channels:['x'],
    layers:[{layerId:'observations',table:'answers',chartKind:'bar',channels:['x'],initial:{x:'score'}}]});
  return source;
}
const create = (h,id=identity) => openDashboardJoin({mode:'create-source',definition:def(),identity:id,host:h.api,inboxId:'source'});
const restore = (h,c=h.read().selected.checkpoint) =>
  openDashboardJoin({mode:'reopen-source',definition:def(),identity,host:h.api,checkpoint:c});
const successor = (h,c=h.read().selected.checkpoint) =>
  openDashboardJoin({mode:'reopen-successor',definition:extended(),identity:next,host:h.api,checkpoint:c,receiver:h.receiver()});
async function issue(owner) {
  assert.equal(await owner.qualify(),'ready');
  const id=await owner.issue();
  assert.equal(typeof id,'string');
  return id;
}
async function first(h) {
  const source=await create(h);
  assert.equal(source.status,'source');
  assert.deepEqual(await create(h,{...identity,dataRevision:'another'}),unavailable);
  assert.equal(h.read().claims,1);
  const {owner}=source;
  const older=h.read().selected.checkpoint;
  const first=await owner.select('status','open');
  assert.equal(first.commit.id,'s1');
  await owner.seek('s1');
  await owner.bookmark('start');
  for (let i=0;i<18;i++) await owner.select('status',i%2===0?'done':'open');
  const checkpoint=await owner.checkpoint();
  h.checkpoint(checkpoint);
  assert.deepEqual(await owner.checkpoint(),unavailable);
  const before=h.read();
  assert.deepEqual(await restore(h,older),unavailable);
  assert.deepEqual(await owner.select('status','done'),unavailable);
  const ordinary=openOrderedHistory(buildDashboard(def()).createSession(),identity);
  assert.deepEqual(await restore(h,await ordinary.checkpoint()),unavailable);
  assert.deepEqual(h.read(),before);
  const reopened=await restore(h);
  assert.equal(reopened.status,'source');
  const id=await issue(reopened.owner);
  assert.equal(JSON.parse(await reopened.owner.page(id)).acts.length,20);
  assert.equal(await reopened.owner.accept(id),'unavailable');
  assert.equal(await reopened.owner.applyPending(id),'applied');
  const state=h.read(), page=Object.values(state.inbox)[0];
  assert.equal(page.through,20);
  assert.equal(page.from,0);
  assert.notEqual(page.fromAnchor,page.anchor);
  assert.equal(state.keys[state.selected.readerKey].position,0);
  return {first:page.id,from:page.from,through:page.through};
}
async function drain(h) {
  const {owner}=await restore(h);
  const previous=h.read(), first=Object.values(previous.inbox)[0];
  async function missingProof() {
    const unchanged=h.read();
    assert.equal(await owner.accept(first.id),'unavailable');
    assert.deepEqual(h.read(),unchanged);
  }
  await h.withoutInbox(missingProof);
  await h.withCrossedInbox(async () => {
    await missingProof();
    assert.deepEqual(await owner.applyPending(first.id),unavailable);
  });
  assert.equal(await owner.accept(first.id),'accepted');
  assert.equal(await owner.accept(first.id),'accepted');
  const firstState=h.read();
  assert.equal(firstState.applications.length,20);
  assert.equal(firstState.keys[firstState.selected.readerKey].position,20);
  const id=await issue(owner);
  assert.notEqual(id,first.id);
  assert.equal(JSON.parse(await owner.page(id)).acts.length,1);
  assert.equal(await owner.applyPending(id),'applied');
  assert.equal(await owner.accept(id),'accepted');
  const state=h.read();
  assert.equal(state.applications.length,21);
  const suffix=Object.values(state.inbox).at(-1);
  assert.equal(suffix.fromAnchor,first.anchor);
  assert.equal(suffix.through,21);
  const live=await owner.checkpoint();
  const inferred=extended();
  delete inferred.data.answers.columns;
  assert.deepEqual(await owner.stage({definition:inferred,dataRevision:next.dataRevision},'target'),unavailable);
  assert.deepEqual(await owner.checkpoint(),live);
  assert.deepEqual(h.read(),state);
  return {position:21,anchor:suffix.anchor,applications:state.applications.length};
}
async function publish(h, mode) {
  const {owner}=await restore(h);
  const ticket=await owner.stage({definition:extended(),dataRevision:next.dataRevision},'target');
  assert.notDeepEqual(ticket,unavailable);
  if (mode==='pending') h.pauseAfterFence();
  if (mode==='revoked') h.revokeAfterPublication();
  if (mode==='publish') h.losePublicationReply();
  const result=await owner.publish(ticket);
  assert.deepEqual(result,mode==='immediate'?{status:'published'}:unavailable);
  const state=h.read();
  assert.equal(state.selected.kind,mode==='pending'?'pending':'successor');
  if (mode==='pending') return {pending:state.selected.transitionId};
  assert.equal(state.keys[state.selected.readerKey].position,21);
  assert.equal(state.keys[state.selected.readerKey].anchor,state.selected.transition.anchor);
  assert.equal(state.publications,1);
  return {published:state.publications,position:21,anchor:state.selected.transition.anchor};
}
async function occupied(h, withDelivery) {
  const {owner}=await restore(h);
  const ticket=await owner.stage({definition:extended(),dataRevision:next.dataRevision},'target');
  assert.notDeepEqual(ticket,unavailable);
  h.occupyTargetInbox(withDelivery);
  const before=h.read();
  assert.equal(before.selected.kind,'source');
  assert.deepEqual(await owner.publish(ticket),unavailable);
  assert.deepEqual(h.read(),before);
  assert.equal((await restore(h)).status,'source');
  return {retained:before.keys[before.selected.readerKey].position,withDelivery};
}
async function pending(h) {
  const before=h.read();
  assert.deepEqual(await restore(h,before.selected.source.checkpoint),unavailable);
  assert.deepEqual(await create(h),unavailable);
  assert.deepEqual(h.read(),before);
  h.rejectPending();
  const open=await restore(h);
  assert.equal(open.status,'source');
  assert.equal(h.read().keys[h.read().selected.readerKey].position,21);
  return {retained:21};
}
async function handoff(h) {
  const before=h.read();
  const receiver=h.receiver();
  h.revokeAfterCustodyRead();
  const options={mode:'reopen-successor',definition:extended(),identity:next,host:h.api,
    checkpoint:before.selected.checkpoint,receiver};
  assert.deepEqual(await openDashboardJoin(options),unavailable);
  assert.deepEqual(h.read(),before);
  h.grant();
  h.revokeOnLastRestoreCheck();
  assert.deepEqual(await successor(h),unavailable);
  assert.deepEqual(h.read(),before);
  h.grant();
  const admitted=await successor(h);
  assert.equal(admitted.status,'successor');
  assert.deepEqual(h.read(),before);
  return {published:before.publications,retained:21};
}
async function append(h) {
  const {owner}=await successor(h);
  assert.equal((await owner.analyze()).analysis.result.ok,true);
  assert.ok((await owner.brush('score',[3,6])).commit.id);
  const previous=h.read().selected.checkpoint;
  h.checkpoint(await owner.checkpoint());
  const before=h.read();
  assert.deepEqual(await owner.qualify(),unavailable);
  assert.deepEqual(await successor(h,previous),unavailable);
  assert.deepEqual(h.read(),before);
  return {position:before.keys[before.selected.readerKey].position};
}
async function applySuccessor(h) {
  const {owner}=await successor(h);
  const id=await issue(owner);
  const body=await owner.page(id), page=JSON.parse(body);
  assert.deepEqual(page.acts.map(x=>x.kind),['analyze','filter']);
  assert.equal(page.acts[0].valueOmitted,true);
  assert.equal(Object.hasOwn(page.acts[0],'value'),false);
  assert.equal(await owner.accept(id),'unavailable');
  assert.equal(await owner.applyPending(id),'applied');
  return {id,body};
}
async function acceptSuccessor(h) {
  const {owner}=await successor(h);
  const {id,body}=Object.values(h.read().inbox).at(-1);
  assert.equal(await owner.accept(id),'accepted');
  const s=h.read(), d=Object.values(s.inbox).at(-1);
  assert.equal(d.from,21);
  assert.equal(d.through,23);
  assert.equal(d.fromAnchor,s.selected.transition.anchor);
  assert.equal(s.applications.length,23);
  return {id,body,position:s.keys[s.selected.readerKey].position};
}
async function send(h) {
  await applySuccessor(h);
  return acceptSuccessor(h);
}
async function crossedSuccessor(h, recovering) {
  const {owner}=await successor(h);
  const d=Object.values(h.read().inbox).at(-1);
  assert.deepEqual([d.from,d.through],[21,23]);
  assert.equal(h.read().keys[d.key].position,recovering ? 23 : 21);
  const exact=h.read();
  for (const [field,value] of [['fromAnchor','other-start'],['anchor','other-end'],['from',22],['through',22]]) {
    await h.withCrossedInbox(async ()=>{
      const before=h.read();
      if (!recovering) assert.deepEqual(await owner.applyPending(d.id),unavailable);
      assert.equal(await owner.accept(d.id),'unavailable',field);
      assert.deepEqual(h.read(),before);
    },d.id,field,value);
  }
  assert.deepEqual(h.read(),exact);
  return {position:exact.keys[d.key].position,receipts:Object.keys(exact.receipts).length,applications:exact.applications.length};
}
async function recover(h) {
  const {owner}=await successor(h);
  const before=h.read();
  const delivery=Object.values(before.inbox).at(-1);
  assert.equal(await owner.accept(delivery.id),'accepted');
  assert.equal(await owner.accept(delivery.id),'accepted');
  assert.deepEqual(h.read(),before);
  assert.equal(Object.keys(before.inbox).length,3);
  assert.equal(delivery.through,23);
  assert.equal(delivery.from,21);
  assert.equal(delivery.fromAnchor,before.selected.transition.anchor);
  const page=JSON.parse(delivery.body);
  assert.equal(page.delivery,delivery.id);
  assert.deepEqual(page.acts.map(x=>x.kind),['analyze','filter']);
  assert.equal(page.acts[0].valueOmitted,true);
  return {position:23,applications:before.applications.length,publications:before.publications,
    receipts:Object.keys(before.receipts).length,bytes:Buffer.byteLength(delivery.body),delivery:delivery.id};
}
async function refuseEnrollment(h) {
  const initial=h.read();
  const current=h.api.current;
  h.api.current=()=>undefined;
  assert.deepEqual(await create(h),unavailable);
  h.api.current=()=>{throw Error('grant lookup failed');};
  assert.deepEqual(await create(h),unavailable);
  h.api.current=current;
  const gate=h.api.withAuthority;
  h.api.withAuthority=effect=>gate(()=>{
    h.api.current=()=>undefined;
    return effect();
  });
  assert.deepEqual(await create(h),unavailable);
  h.api.withAuthority=gate;
  h.api.current=current;
  const claim=h.api.claimSource;
  h.api.claimSource=async()=>false;
  assert.deepEqual(await create(h),unavailable);
  h.api.claimSource=async()=>true;
  assert.deepEqual(await create(h),unavailable);
  h.api.claimSource=claim;
  assert.deepEqual(h.read(),initial);
}
async function refuseApplication(h) {
  const {owner}=await restore(h);
  const delivery=Object.values(h.read().inbox).at(-1);
  const before=h.read();
  const apply=h.api.applyPage;
  h.api.applyPage=async()=>{throw Error('application outcome unavailable');};
  assert.deepEqual(await owner.applyPending(delivery.id),unavailable);
  h.api.applyPage=apply;
  assert.deepEqual(await owner.applyPending('missing-delivery'),unavailable);
  const custody=h.api.readCustody;
  const transaction=h.api.store.transaction;
  let remaining;
  h.api.readCustody=stream=>remaining!==undefined && --remaining<0 ? undefined : custody(stream);
  remaining=1;
  assert.deepEqual(await owner.applyPending(delivery.id),unavailable);
  assert.equal(remaining,-1);
  for (const readsAfterTransaction of [0,1]) {
    remaining=undefined;
    h.api.store.transaction=(key,callback)=>{
      const result=transaction(key,callback);
      remaining=readsAfterTransaction;
      return result;
    };
    assert.deepEqual(await owner.applyPending(delivery.id),unavailable);
    assert.equal(remaining,-1);
    h.api.store.transaction=transaction;
  }
  h.api.readCustody=custody;
  assert.deepEqual(h.read(),before);
}
async function refusePublication(h) {
  const {owner}=await restore(h);
  const stage=async()=>{
    const ticket=await owner.stage({definition:extended(),dataRevision:next.dataRevision},'target');
    assert.notDeepEqual(ticket,unavailable);
    return ticket;
  };
  const before=h.read();
  const gate=h.api.withAuthority;
  const prepare=h.api.beginPublication;
  let ticket=await stage();
  h.api.withAuthority=async()=>{throw Error('host gate unavailable');};
  assert.deepEqual(await owner.publish(ticket),unavailable);
  h.api.withAuthority=gate;
  ticket=await stage();
  h.api.beginPublication=async()=>false;
  assert.deepEqual(await owner.publish(ticket),unavailable);
  assert.deepEqual(h.read(),before);
  h.api.beginPublication=prepare;

  // The reader drains a new side act while the selected durable checkpoint stays put.
  await owner.bookmark('unpersisted');
  const id=await issue(owner);
  assert.equal(JSON.parse(await owner.page(id)).acts.length,1);
  assert.equal(await owner.applyPending(id),'applied');
  assert.equal(await owner.accept(id),'accepted');
  ticket=await stage();
  const changed=h.read();
  assert.deepEqual(await owner.publish(ticket),unavailable);
  assert.deepEqual(h.read(),changed);
}
async function mismatchedFence(h, outcome) {
  const {owner}=await restore(h);
  const ticket=await owner.stage({definition:extended(),dataRevision:next.dataRevision},'target');
  assert.notDeepEqual(ticket,unavailable);
  const before=h.read();
  let commits=0;
  if (outcome==='missing') h.api.beginPublication=async()=>true;
  h.api.commitPublication=async()=>{
    commits++;
    return 'refused';
  };
  assert.deepEqual(await owner.publish(ticket),unavailable);
  const after=h.read();
  assert.equal(after.publications,0);
  if (outcome==='missing') {
    assert.equal(commits,0);
    assert.deepEqual(after,before);
  } else {
    assert.equal(commits,1);
    assert.deepEqual(after.selected.source,before.selected);
    assert.deepEqual(await restore(h,before.selected.checkpoint),unavailable);
    assert.deepEqual(h.read(),after);
  }
  assert.deepEqual(await owner.qualify(),unavailable);
}
async function refuseSuccessor(h) {
  const before=h.read();
  const options={mode:'reopen-successor',definition:extended(),identity:next,host:h.api,
    checkpoint:before.selected.checkpoint,receiver:h.receiver()};
  const binding=options.receiver;
  const crossed={...binding,custody:{...binding.custody,transition:{...binding.custody.transition,transitionId:'crossed'}}};
  assert.deepEqual(await openDashboardJoin({...options,receiver:crossed}),unavailable);
  assert.deepEqual(await openDashboardJoin({...options,identity:{...next,generation:'other'}}),unavailable);
  assert.deepEqual(h.read(),before);
}
// The durable state of a host that ran the release before the key rename: custody, positions, receipts and inbox.
async function earlierKeys(h) {
  h.respellKeysAsBeforeTheRename();
  const before=h.read();
  assert.ok(before.selected.readerKey.startsWith('["viz.acts/1",'));
  assert.equal(before.keys[before.selected.readerKey].position,21);
  assert.ok(!JSON.stringify(before).includes('viz.acts\\",null'));
  // The host's code as it was: its store declares nothing. The refusal is in words and nothing is read or written.
  const undeclared={...h.api,store:{transaction:h.api.store.transaction}};
  await assert.rejects(
    openDashboardJoin({mode:'reopen-source',definition:def(),identity,host:undeclared,checkpoint:before.selected.checkpoint}),
    /its store does not declare `holds: \{ name: 'viz\.acts', version: 1 \}`/);
  assert.deepEqual(h.read(),before);
  // The host declares and keeps the earlier records: the stored reader key no longer matches, so the door is
  // unavailable. The position is neither restarted nor moved.
  assert.deepEqual(await restore(h),unavailable);
  assert.deepEqual(h.read(),before);
}
// The same for a published successor: its custody names the value-omission reader key and the transition's two keys.
async function earlierSuccessorKeys(h) {
  h.respellKeysAsBeforeTheRename();
  const before=h.read();
  assert.equal(before.selected.kind,'successor');
  assert.ok(before.selected.readerKey.startsWith('["viz.acts/value-omission-v1",'));
  assert.ok(before.selected.transition.sourceReaderKey.startsWith('["viz.acts/1",'));
  assert.equal(before.selected.transition.targetReaderKey,before.selected.readerKey);
  assert.deepEqual(await successor(h),unavailable);
  assert.deepEqual(h.read(),before);
}
export async function phase(path, name) {
  const host=openHost(path);
  try {
    if (name==='crashPublish') {host.exitAfter('publication');return await publish(host,'publish');}
    if (name==='crashPending') {host.exitAfter('pending');return await publish(host,'pending');}
    if (name==='crashAccept') {host.exitAfter('ack');return await send(host);}
    const phases={first,drain,resolvePending:pending,handoff,append,send,recover,applySuccessor,acceptSuccessor,
      crossFirst:h=>crossedSuccessor(h,false),crossRecover:h=>crossedSuccessor(h,true),
      occupied:h=>occupied(h,true),bound:h=>occupied(h,false),refuseEnrollment,refuseApplication,refusePublication,refuseSuccessor,
      missingFence:h=>mismatchedFence(h,'missing'),unresolvedRefusal:h=>mismatchedFence(h,'unresolved'),earlierKeys,earlierSuccessorKeys};
    return await (phases[name]?.(host) ?? publish(host,name));
  } finally {host.close();}
}
export async function ordinary() {
  const dashboard=buildDashboard(def());
  const history=openOrderedHistory(dashboard.createSession(),identity);
  const saved=await history.checkpoint();
  const reopened=await restoreOrderedHistory(()=>dashboard.createSession(),identity,saved.body,saved.sha256);
  const grant={session:reopened.session,reader:'ordinary',revision:'ordinary',allows:()=>true};
  const store={holds:{name:'viz.acts',version:1},transaction(_key,effect){return effect({read:()=>undefined,write(){},accepted:()=>undefined,rememberAcceptance(){}});}};
  const reader=openHistoryReader(reopened,store,()=>grant);
  assert.equal(typeof reader.page,'function');
  assert.equal(reader.applyPending,undefined);
  assert.equal(reader.pendingApplication,undefined);
}
