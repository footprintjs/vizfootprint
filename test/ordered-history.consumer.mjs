// Offline acceptance fixture for the host-side ordered history entry.
// Uses Lane C's dashboard definition and separate save/reopen processes.
import assert from 'node:assert/strict';
import { saveTwins, reopenTwins } from './ordered-history.twins.mjs';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { allCalculations } from 'vizfootprint/calculations';
import { buildDashboard } from 'vizfootprint/def';
import { vizAsTools, applySurfaceDelta } from 'vizfootprint/agent';
import { openOrderedHistory, openHistoryReader, restoreOrderedHistory } from 'vizfootprint/session';
import ts from 'typescript';

// A normal Viz build excludes fixtures. Compile only Lane C's shared definition in memory.
const fixture = readFileSync(new URL('../src/session/dashboard.fixture.ts', import.meta.url), 'utf8')
  .replace("from '../calculations/index.js'", "from '" + import.meta.resolve('vizfootprint/calculations') + "'");
const { outputText } = ts.transpileModule(fixture, {compilerOptions:{target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.ESNext}});
const { makeDashboardDef } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

const [, , mode, dir] = process.argv;
const identity = { stream:'fixture', generation:'first', dataRevision:'fixed-fixture-rows' };
const menuDigest = 'c87819b33e80425b72b77f7dd58b40aa459ef9d3f5fb864ba2fdea8ee753aecb';
const create = () => buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
const read = path => JSON.parse(readFileSync(path, 'utf8'));
function save(path, value) {
  writeFileSync(path + '.next', JSON.stringify(value));
  renameSync(path + '.next',path);
}
const path = name => join(dir,name+'.json');
const hash = text => createHash('sha256').update(text).digest('hex');
const withoutDelta = ({since,omitted,...state}) => state;
const refused = {status:'unavailable'};

// Synchronous atomic replacement for this single-writer fixture, shared by the two processes.
// Production hosts supply their own serialized transaction with crash-durable commits.
let interrupt;
const store = { transaction(key, operation) {
  const file=path('readers'), data=existsSync(file)?read(file):{};
  const slot=data[key]??={receipts:{}};
  const result=operation({read:()=>slot.state,write:state=>{slot.state=state;},
    accepted:id=>slot.receipts[id],rememberAcceptance:(id,at)=>{slot.receipts[id]=at;}});
  if (interrupt === 'before') { interrupt=undefined; throw new Error('before durable commit'); }
  save(file,data);
  if (interrupt === 'after') { interrupt=undefined; throw new Error('lost reply after durable commit'); }
  return result;
}};
function hostReader(port) {
  return {...port, page(id = port.issue()) { return port.page(id ?? ''); }};
}
function reader(history,name,allows=()=>true,proofIdentity) {
  const grant=Object.freeze({session:history.session,reader:name,revision:'policy-1',allows,proofIdentity});
  let current=grant;
  return {r:hostReader(openHistoryReader(history,store,()=>current)), revoke() {current=undefined;}};
}
function apply(readerName, body) {
  const f=path('consumer'), data=existsSync(f)?read(f):{};
  const slot=data[readerName]??={ids:{},outbox:{}};
  const page=JSON.parse(body);
  assert.equal(page.status,'ready');
  for(const act of page.acts) slot.ids[act.id]=act;
  slot.outbox[page.delivery]=true;
  save(f,data);
  return page;
}
function deliver(r,name) {
  const p=apply(name,r.page());
  assert.equal(r.accept(p.delivery),'accepted');
  return p;
}
function menu(session) {
  const list=vizAsTools(session).tools();
  assert.equal(list.length,9);assert.equal(hash(JSON.stringify(list)),menuDigest);
}
async function picture(s) {
  const o=await s.overview();
  return {cursor:s.cursor(),head:s.head,path:o.paths.current,refs:s.paths({includeArchived:true}),
    events:o.paths.events,gaps:s.gaps(),bookmarks:s.bookmarks(),active:o.activeSelections,asOf:o.asOf};
}
const filter=(s,value)=>s.dispatch({verb:'filter',viewId:'scatter',field:'price',range:value,
  cause:{requestedBy:'user',computedBy:'user'}});
async function savePhase() {
  const s=create(),h=openOrderedHistory(s,identity), {r:a}=reader(h,'A'), {r:b}=reader(h,'B');
  menu(s);const port=vizAsTools(s,{as:'agent'});
  assert.equal((await filter(s,[60,120])).ok,true);
  const full=await port.call('viz.whats_here');
  assert.equal((await port.call('viz.dispatch',{verb:'filter',viewId:'scatter',field:'price',range:null})).ok,true);
  const delta=await port.call('viz.whats_here',{since:full.asOf}),current=await port.call('viz.whats_here');
  const rebuilt=applySurfaceDelta(full,delta);assert.equal(rebuilt.ok,true);
  assert.deepEqual(withoutDelta(rebuilt.answer),withoutDelta(current));
  const equivalent=reader(h,'equivalent',()=>true,'same-field-proof').r;
  assert.equal(equivalent.qualify(),'ready');
  const attestedReceipt=deliver(equivalent,'equivalent').delivery;
  assert.equal(b.qualify(),'ready');const bp=apply('B',b.page());
  interrupt='before';assert.throws(()=>b.accept(bp.delivery),/before durable commit/);
  assert.equal(JSON.parse(b.page()).delivery,bp.delivery);
  interrupt='after';assert.throws(()=>b.accept(bp.delivery),/lost reply after durable commit/);
  assert.deepEqual(bp.acts.map(x=>[x.id,x.kind,x.by]),[['s1','filter','user'],['s2','clear','agent']]);
  assert.deepEqual(bp.acts[0].value,[60,120]);
  assert.equal(s.seek('s1','user').ok,true);
  const before=await picture(s);
  assert.equal((await port.call('viz.paths',{action:'rename',name:'main',newName:'analysis-path'})).ok,true);
  const after=await picture(s);
  assert.equal(before.asOf,after.asOf);
  assert.equal(s.renamePath('missing','unused','user').ok,false);
  assert.equal(s.bookmark('kept','s1','user').ok,true);
  assert.equal(h.length,6);
  const firstCut=await h.checkpoint();
  save(path('detached'),firstCut);
  save(path('picture'),await picture(s));
  while(h.length<257) assert.equal((await filter(s,[60,120])).ok,true);
  const expected=Array.from({length:257},(_,i)=>h.at(i).id);
  assert.equal(a.qualify(),'pending');
  assert.deepEqual(JSON.parse(a.page()),refused);
  assert.equal(a.qualify(),'ready');
  const id = a.issue();
  assert.ok(id);
  assert.equal(a.issue(),id);
  save(path('outstanding'),{id});
  const lost=a.page(id);
  assert.equal(JSON.parse(lost).acts.length,20);
  let initialChecks=0;
  const attested=reader(h,'attested',()=>{initialChecks++; return true;},'host-policy-at-cut').r;
  assert.equal(attested.qualify(),'pending');
  assert.equal(initialChecks,256);
  const held=h.at(256).id;
  const denied=reader(h,'denied',act=>act.id!==held);
  assert.equal(denied.r.qualify(),'pending');assert.equal(denied.r.qualify(),'unavailable');
  assert.deepEqual(JSON.parse(denied.r.page()),refused);
  assert.equal((await filter(s,[80,110])).ok,true);assert.equal(h.length,258);
  save(path('checkpoint'),await h.checkpoint());
  save(path('observed'),{pid:process.pid,lost,expected,later:h.at(257).id,bReceipt:bp.delivery,attestedReceipt});
  save(path('twins'),await saveTwins(() => buildDashboard(makeDashboardDef()),identity));
  return {pid:process.pid,defaultDescriptors:9,defaultSha256:menuDigest,defaultDeltaReconstructed:true,qualify:[256,1]};
}
async function reopenPhase() {
  const old=read(path('observed')), c=read(path('checkpoint'));
  assert.notEqual(process.pid,old.pid);
  const cut=read(path('detached')), saved=read(path('picture'));
  for(let i=0;i<2;i++){
    const detached=await restoreOrderedHistory(create,identity,cut.body,cut.sha256);
    assert.equal(detached.length,6);
    assert.deepEqual(await picture(detached.session),saved);
    assert.equal(detached.session.cursor(),'s1');
    assert.equal(saved.path,null);assert.equal(saved.refs[0].name,'analysis-path');
  }
  const h=await restoreOrderedHistory(create,identity,c.body,c.sha256);menu(h.session);
  await assert.rejects(restoreOrderedHistory(create,identity,c.body+' ',c.sha256));
  assert.equal(h.length,258);
  let remainingChecks=0;
  const attested=reader(h,'attested',()=>{remainingChecks++; return true;},'host-policy-at-cut').r;
  assert.equal(attested.qualify(),'ready');
  assert.equal(remainingChecks,1);
  const x=reader(h,'A'),a=x.r,{r:b}=reader(h,'B');
  assert.deepEqual(JSON.parse(a.page()),refused);
  const deniedFresh=reader(h,'A',act=>act.id!==old.expected.at(-1));
  assert.equal(deniedFresh.r.qualify(),'pending');assert.equal(deniedFresh.r.qualify(),'unavailable');
  assert.deepEqual(JSON.parse(deniedFresh.r.page()),refused);
  assert.equal(a.qualify(),'pending');assert.equal(a.qualify(),'ready');
  const retryId=read(path('outstanding')).id;
  assert.equal(a.page(retryId),old.lost);
  const pages=[],ids=[];
  let first;
  for(;;) {
    const body=a.page(),p=apply('A',body); if(!first) { first=p.delivery;apply('A',body); }
    assert.equal(a.accept(p.delivery),'accepted');pages.push(p.acts.length);ids.push(...p.acts.map(v=>v.id));
    assert.ok(Buffer.byteLength(body)<=8192);
    if(p.boundary==='done') break;
  }
  assert.deepEqual(ids,old.expected);assert.equal(pages.length,13);
  assert.equal(a.accept(first),'accepted');
  assert.equal(a.qualify(),'ready');
  const nextId=a.issue();
  assert.deepEqual(JSON.parse(a.page(retryId)),refused);
  assert.equal(a.issue(),nextId);
  assert.deepEqual(deliver(a,'A').acts.map(v=>v.id),[old.later]);
  assert.equal(a.accept(first),'accepted');
  assert.equal(read(path('consumer')).B && Object.keys(read(path('consumer')).B.ids).length,2);
  assert.equal(b.qualify(),'ready');
  const bNext=JSON.parse(b.page());
  assert.deepEqual(bNext.acts.slice(0,4).map(v=>[v.kind,v.by]),[['seek','user'],['rename-path','agent'],['refused','user'],['bookmark','user']]);
  apply('B',JSON.stringify(bNext));assert.equal(b.accept(bNext.delivery),'accepted');
  assert.equal(b.accept(first),'unavailable');
  const savedState=read(path('readers'));
  const deniedFields=[];
  const deniedReceipt=reader(h,'B',act=>{deniedFields.push(act.id);return act.id!=='s1';}).r;
  const deniedResult=deniedReceipt.accept(old.bReceipt);
  const freshFields=[];
  const freshReceipt=reader(h,'B',act=>{freshFields.push(act.id);return true;}).r;
  const freshResult=freshReceipt.accept(old.bReceipt);
  let equivalentChecks=0;
  const equivalent=reader(h,'equivalent',()=>{equivalentChecks++;return true;},'same-field-proof').r;
  const attestedResult=equivalent.accept(old.attestedReceipt);
  const receiptChecks={deniedResult,deniedFields,freshResult,freshFields,attestedResult,equivalentChecks};
  assert.deepEqual(receiptChecks,{deniedResult:'unavailable',deniedFields:['s1'],freshResult:'accepted',
    freshFields:['s1','s2'],attestedResult:'accepted',equivalentChecks:0});
  const revokedDuringCheck=reader(h,'B',()=>{revokedDuringCheck.revoke();return true;});
  assert.equal(revokedDuringCheck.r.accept(old.bReceipt),'unavailable');
  assert.deepEqual(read(path('readers')),savedState);
  assert.equal(b.accept(old.bReceipt),'accepted');
  x.revoke();assert.deepEqual(JSON.parse(a.page()),refused);assert.equal(a.accept(first),'unavailable');
  const other=openOrderedHistory(create(),identity);
  assert.deepEqual(JSON.parse(reader(other,'A').r.page()),refused);
  const ownSession=create(), own=openOrderedHistory(ownSession,identity);
  const grant={session:ownSession,reader:'self',revision:'own'};
  const gr={...grant,allows:()=>true};
  const filtered=hostReader(openHistoryReader(own,store,()=>gr,{revision:'user-only',isOwn:act=>act.by==='user'}));
  for(let i=0;i<257;i++) assert.equal((await filter(ownSession,[60,120])).ok,true);
  assert.equal(filtered.qualify(),'pending');assert.equal(filtered.qualify(),'ready');
  const firstOwn=deliver(filtered,'self'),lastOwn=deliver(filtered,'self');
  assert.deepEqual([firstOwn.acts,lastOwn.acts,firstOwn.omittedOwn,lastOwn.omittedOwn],[[],[],256,1]);
  assert.equal(firstOwn.boundary,'open');assert.equal(lastOwn.boundary,'done');
  const byteProbe = target => {
    const native = create(), history = openOrderedHistory(native,identity);
    const r = reader(history,'byte-reader').r;
    assert.equal(native.renamePath(target,'unused','user').ok,false);
    assert.equal(r.qualify(),'ready');
    const id = r.issue();
    return {r, id, body:r.page(id)};
  };
  const control=byteProbe('x');
  assert.equal(JSON.parse(control.body).acts[0].target,'x');
  const needed=8192-Buffer.byteLength(control.body)+1;
  const exact='é'.repeat(Math.floor(needed/2))+'x'.repeat(needed%2);
  const atLimit=byteProbe(exact), overLimit=byteProbe(exact+'x');
  assert.equal(Buffer.byteLength(atLimit.body),8192);
  assert.equal(JSON.parse(atLimit.body).acts[0].target,exact);
  assert.equal(atLimit.r.accept(atLimit.id),'accepted');
  // One byte over: the refusal is delivered with its target left out and named, and the reader moves past it.
  const over=JSON.parse(overLimit.body).acts[0];
  assert.deepEqual([over.kind,over.target,over.omitted],['refused',undefined,{target:'too-large'}]);
  assert.equal(overLimit.r.accept(overLimit.id),'accepted');

  const older=await restoreOrderedHistory(create,identity,cut.body,cut.sha256);
  while(older.length<20) assert.equal((await filter(older.session,[80,110])).ok,true);
  const stale=reader(older,'A').r;
  assert.equal(stale.accept(first),'unavailable');
  assert.equal(stale.qualify(),'unavailable');
  const legacy = create(), imported = openOrderedHistory(legacy,identity);
  assert.equal((await legacy.replay(JSON.parse(cut.body).log)).ok,true);
  assert.equal(imported.complete,false);
  assert.equal(reader(imported,'legacy').r.qualify(),'unavailable');
  await assert.rejects(imported.checkpoint(),/missing prefix/);

  const receipts=read(path('consumer')).A;
  assert.deepEqual(Object.keys(receipts.ids),[...old.expected,old.later]);
  const twins = await reopenTwins(create,identity,read(path('twins')));
  return {pid:process.pid,twins,receiptChecks,detachedRestoreTwice:true,restoredRefusal:true, attestedColdQualification:[256,remainingChecks],restoredBookmark:true,extraMoves:0,
    pageSizes:pages,acceptedIds:ids,appendInNextWindow:old.later,lostReplyBytesEqual:true, delayedDeliveryFenced:true, acceptedBytes:8192, refusedCandidateBytes:8193, divergedPrefixRefused:true, legacyImportUnavailable:true,
    lostAcknowledgmentRecovered:true, interruptedAcceptanceBeforeAndAfterCommit:true, selfFilteredPages:[256,1],independentBStart:2,wrongReaderAndRevokedGrantRefused:true};
}
if (!mode) {
  const tmp=mkdtempSync(join(tmpdir(),'viz-history-consumer-'));
  try {
    const run=phase=>{
      const r=spawnSync(process.execPath,[fileURLToPath(import.meta.url),phase,tmp],{encoding:'utf8'});
      assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
    };
    const save=run('save'), reopen=run('reopen');console.log(JSON.stringify({save,reopen},null,2));
  } finally {rmSync(tmp,{recursive:true,force:true});}
} else {
  const result=mode==='save'?await savePhase():await reopenPhase();
  console.log(JSON.stringify(result));
}
