import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { buildDashboard } from 'vizfootprint/def';
import { openHistoryReader, openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';
import { registerRecordIndex } from '../../../log/recordIndex.js';
import { LinkHost } from './host.coverage.helpers.mjs';

const identity = { stream:'link-demo', generation:'one', dataRevision:'one' };
const human = { requestedBy:'user', computedBy:'user' };
const agent = { requestedBy:'agent', computedBy:'agent' };
const cleanups = [];
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); });

function fixture(source = 'bar') {
  const create = () => buildDashboard({
    data:{data:{rows:[{category:'casual',price:4,rating:2},{category:'work',price:16,rating:1}]}},
    defaultTable:'data',
    actors:{[source]:{actor:'user'},scatter:{actor:'user'}},
    encodings:[
      {viewId:source,chartKind:'bar',channels:['x'],initial:{x:'category'}},
      {viewId:'scatter',chartKind:'point',channels:['x','y'],initial:{x:'price',y:'rating'}},
    ],
  }).createSession();
  const history = openOrderedHistory(create(),identity);
  const directory = mkdtempSync(join(tmpdir(),'viz-native-link-'));
  const host = new LinkHost(join(directory,'reader.sqlite'));
  cleanups.push(() => { host.close(); rmSync(directory,{recursive:true,force:true}); });
  return { history, create, host,
    link: (session, extras = {}) => session.dispatch({verb:'link',source,kind:'point',target:'scatter',
      response:'highlight',cause:agent,...extras}),
    pick: (session, value = 'casual') => session.dispatch({verb:'select',viewId:source,field:'category',value,cause:human}),
    brush: session => session.dispatch({verb:'filter',viewId:'scatter',field:'price',range:[1,9],cause:human}),
  };
}

function issue(reader) {
  expect(reader.qualify()).toBe('ready');
  const id = reader.issue();
  expect(id).toHaveLength(36);
  return {id, body:reader.page(id)};
}

function settle(host, endpoint, reader, page) {
  expect(host.sendPage(reader,endpoint,page)).toBe(true);
  expect(host.receive(endpoint)).toEqual(page);
  expect(host.apply(reader,endpoint,page)).toBe(true);
  expect(reader.accept(page.id)).toBe('accepted');
}

async function linkWindow() {
  const f = fixture();
  const {history,host} = f;
  const endpoint = host.connect();
  const {reader,key} = host.open(history,endpoint);
  expect((await f.pick(history.session)).ok).toBe(true);
  settle(host,endpoint,reader,issue(reader));
  const link = await f.link(history.session), brush = await f.brush(history.session);
  expect([link.commit?.id,brush.commit?.id]).toEqual(['s2','s3']);
  return {...f,endpoint,reader,key,page:issue(reader)};
}

it('delivers the native link and later human brush and recovers pending and accepted replies separately', async () => {
  const {history,host,endpoint,reader,key,page,pick} = await linkWindow();
  const raw = JSON.parse(page.body);
  expect(raw).toMatchObject({ status:'ready', delivery:page.id, boundary:'done', acts:[
    {id:'s2',by:'agent',kind:'link',field:'response',value:{source:'bar',kind:'point',target:'scatter',response:'highlight'}},
    {id:'s3',by:'user',kind:'filter',value:[1,9]},
  ]});
  expect(Object.keys(raw.acts[0].value)).toEqual(['source','kind','target','response']);
  expect(await vizAsTools(history.session,{acts:reader}).call('viz.whats_here',{of:['acts']},
    {toolCallId:'read',historyDeliveryId:page.id})).toEqual(raw);
  expect(host.sendPage(reader,endpoint,page)).toBe(true);
  expect(host.receive(endpoint)).toEqual(page);
  expect((await pick(history.session,'work')).commit?.id).toBe('s4');
  const reopened = host.open(history,endpoint).reader;
  expect(issue(reopened)).toEqual(page);
  expect(host.sendPage(reopened,endpoint,{...page,id:crypto.randomUUID()})).toBe(false);
  expect(host.sendPage(reopened,endpoint,{...page,body:page.body+' '})).toBe(false);
  expect(host.receive(endpoint)).toBeUndefined();
  expect(host.sendPage(reopened,endpoint,page)).toBe(true);
  expect(host.receive(endpoint)).toEqual(page);
  expect(host.apply(reopened,endpoint,page)).toBe(true);
  expect(reopened.accept(page.id)).toBe('accepted');
  const closed = host.snapshot(key);
  expect(closed.state.position).toBe(3);
  expect(closed.receipts.map(row=>row.id)).toContain(page.id);
  expect(closed.inbox.filter(row=>row.id===page.id)).toEqual([page]);
  const retry = host.open(history,endpoint).reader;
  expect(JSON.parse(retry.page(page.id))).toEqual({status:'unavailable'});
  expect(host.sendAcceptance(retry,endpoint,page.id)).toBe(true);
  expect(host.receive(endpoint)).toEqual({id:page.id,status:'accepted'});
  expect(host.snapshot(key)).toEqual(closed);
  expect(JSON.parse(issue(retry).body).acts.map(row=>row.id)).toEqual(['s4']);
});

it('publishes the proved link once and preserves a failure after landing', async () => {
  const {history,host,link}=fixture();
  const {session}=history;
  const recipient=host.connect();
  const {reader}=host.open(history,recipient);
  const failure=new Error('post-land failure');
  const landed=session.landed.bind(session);
  const callback=vi.spyOn(session,'landed').mockImplementationOnce(record=>{
    landed(record);
    throw failure;
  });
  const published=[];
  session.log.port.listen(()=>{
    published.push({ head:session.head, cursor:session.cursor(), page:issue(reader) });
  });
  try {
    await expect(link(session)).rejects.toBe(failure);
  } finally {
    callback.mockRestore();
  }
  expect(session.log.records).toHaveLength(1);
  expect(session.gaps().at(-1)).toMatchObject({code:'effect-failed',target:'s1'});
  expect(published).toHaveLength(1);
  const [release]=published;
  expect(release).toMatchObject({head:'s1',cursor:'s1'});
  expect(JSON.parse(release.page.body).acts).toMatchObject([{id:'s1',kind:'link'}]);
  settle(host,recipient,reader,release.page);
});

it('does not issue protected proof if the link record has no completed journal landing', async () => {
  const {history,host,link}=fixture();
  const recipient=host.connect();
  const {reader}=host.open(history,recipient);
  const failure=new Error('before journal landing');
  const callback=vi.spyOn(history.session,'landed').mockImplementationOnce(()=>{throw failure;});
  try {
    await expect(link(history.session)).rejects.toBe(failure);
  } finally {
    callback.mockRestore();
  }
  expect(history.session.log.records).toHaveLength(1);
  expect(history.complete).toBe(false);
  expect(reader.qualify()).toBe('unavailable');
  expect(reader.issue()).toBeUndefined();
});

it('revalidates the exact inbox ID and bytes before accepting or recovering', async () => {
  const {host,endpoint,reader,key,page} = await linkWindow();
  const alienId = crypto.randomUUID();
  expect(host.apply(reader,endpoint,page)).toBe(true);
  const start = host.snapshot(key);
  host.replaceInbox(key,page.id,alienId,page.body);
  expect(reader.accept(page.id)).toBe('unavailable');
  host.replaceInbox(key,alienId,page.id,page.body+' ');
  expect(reader.accept(page.id)).toBe('unavailable');
  expect(host.snapshot(key).state).toEqual(start.state);
  expect(host.snapshot(key).receipts).toEqual(start.receipts);
  host.replaceInbox(key,page.id,page.id,page.body);
  expect(reader.accept(page.id)).toBe('accepted');
  const settled = host.snapshot(key);
  const receipt = JSON.parse(settled.receipts.find(row=>row.id===page.id).data);

  host.replaceReceipt(key,page.id,entry=>({...entry, linkApplication:{id:alienId,body:page.body}}));
  expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(false);
  host.replaceReceipt(key,page.id,entry=>({...entry, linkApplication:{id:page.id,body:page.body.replace(page.id,alienId)}}));
  expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(false);
  host.replaceReceipt(key,page.id,entry=>({...entry, linkApplication:{id:page.id,body:page.body+' '}}));
  expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(false);
  host.replaceReceipt(key,page.id,entry=>({...entry,link:undefined}));
  expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(false);
  for (const body of ['{','x'.repeat(8193)]) {
    host.replaceReceipt(key,page.id,entry=>({...entry,link:receipt.link,linkApplication:{id:page.id,body}}));
    expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(false);
  }
  host.replaceReceipt(key,page.id,()=>receipt);
  host.replaceInbox(key,page.id,alienId,page.body);
  expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(false);
  host.replaceInbox(key,alienId,page.id,page.body+' ');
  expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(false);
  expect(host.receive(endpoint)).toBeUndefined();
  host.replaceInbox(key,page.id,page.id,page.body);
  expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(true);
  expect(host.receive(endpoint)).toEqual({id:page.id,status:'accepted'});
  expect(host.snapshot(key)).toEqual(settled);
});

it('refuses an unbound protected partition before the reader can issue', () => {
  const {history}=fixture();
  const grant={session:history.session,reader:'link',revision:'one',allows:()=>true};
  const receiver={};
  const openPartition=vi.fn(()=>false);
  const consumer={format:'native-link',version:1,receiver,currentReceiver:()=>receiver,openPartition,hasApplied:()=>false};
  const store={transaction:vi.fn()};
  expect(()=>openHistoryReader(history,store,()=>grant,undefined,consumer))
    .toThrow('native link consumer or store partition unavailable');
  expect(openPartition).toHaveBeenCalledTimes(1);
  expect(store.transaction).not.toHaveBeenCalled();
});

it('withholds a first page when its grant changes after projection', async () => {
  const {history,host,link}=fixture();
  const endpoint=host.connect();
  let pageReads;
  const {reader,key}=host.open(history,endpoint,'native-link',()=>{
    if (pageReads===undefined) return true;
    return ++pageReads===1;
  });
  expect((await link(history.session)).ok).toBe(true);
  expect(reader.qualify()).toBe('ready');
  const id=reader.issue();
  const starting=host.snapshot(key);
  pageReads=0;
  expect(JSON.parse(reader.page(id))).toEqual({status:'unavailable'});
  expect(host.snapshot(key)).toEqual(starting);
  pageReads=undefined;
  expect(JSON.parse(reader.page(id)).acts).toMatchObject([{id:'s1',kind:'link'}]);
});

it('serves the ordinary prefix before a restored link missing live proof', async () => {
  const f=fixture();
  expect((await f.pick(f.history.session)).ok).toBe(true);
  expect((await f.link(f.history.session)).ok).toBe(true);
  const checkpoint=await f.history.checkpoint();
  const restored=await restoreOrderedHistory(f.create,identity,checkpoint.body,checkpoint.sha256);
  const endpoint=f.host.connect();
  const {reader,key}=f.host.open(restored,endpoint);
  const page=issue(reader);
  expect(JSON.parse(page.body)).toMatchObject({status:'ready',boundary:'open',acts:[{id:'s1'}]});
  settle(f.host,endpoint,reader,page);
  expect(f.host.snapshot(key).state.position).toBe(1);
  expect(reader.issue()).toBeUndefined();
});

it('recovers the original pending page on explicit re-enrollment and fences revoked or replaced sends', async () => {
  const {history,host,endpoint,reader,key,page} = await linkWindow();
  const saved = host.snapshot(key);
  host.revoke();
  expect(host.sendPage(reader,endpoint,page)).toBe(false);
  expect(host.receive(endpoint)).toBeUndefined();
  expect(host.snapshot(key)).toEqual(saved);
  const replacement=host.connect();
  const current=host.open(history,replacement).reader;
  expect(host.sendPage(reader,endpoint,page)).toBe(false);
  expect(host.sendPage(reader,replacement,page)).toBe(false);
  expect(host.receive(replacement)).toBeUndefined();
  expect(issue(current)).toEqual(page);
  expect(host.sendPage(current,replacement,page)).toBe(true);
  host.revoke();
  expect(host.receive(replacement)).toEqual(page);
  expect(host.receive(replacement)).toBeUndefined();
});

it('withholds a denied link at send, first acceptance and receipt recovery', async () => {
  const {history,host,endpoint,key,page} = await linkWindow();
  let allowLink = true;
  const {reader} = host.open(history,endpoint,'native-link',act=>act.kind!=='link'||allowLink);
  const saved = host.snapshot(key);
  allowLink = false;
  expect(host.sendPage(reader,endpoint,page)).toBe(false);
  expect(reader.issue()).toBeUndefined();
  expect(reader.accept(page.id)).toBe('unavailable');
  expect(host.receive(endpoint)).toBeUndefined();
  expect(host.snapshot(key)).toEqual(saved);
  allowLink = true;
  expect(host.apply(reader,endpoint,page)).toBe(true);
  const pending = host.snapshot(key);
  host.duringInboxLookup = () => { allowLink=false; };
  expect(reader.accept(page.id)).toBe('unavailable');
  expect(host.snapshot(key)).toEqual(pending);
  allowLink=true;
  host.duringInboxLookup=undefined;
  expect(reader.accept(page.id)).toBe('accepted');
  const settled = host.snapshot(key);
  host.beforeReceiptRead = () => { allowLink=false; };
  expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(false);
  expect(host.receive(endpoint)).toBeUndefined();
  expect(host.snapshot(key)).toEqual(settled);
});

it('checks the current native row when a public projection is stale', async () => {
  const {history,host,endpoint,key,page} = await linkWindow();
  let allowLink = true;
  const {reader} = host.open(history,endpoint,'native-link',act=>act.kind!=='link'||allowLink);
  expect(host.apply(reader,endpoint,page)).toBe(true);
  const pending=host.snapshot(key);
  const stale=history.at(0);
  const at=history.at.bind(history);
  const projection=vi.spyOn(history,'at').mockImplementation(position=>position===1 ? stale : at(position));
  try {
    allowLink=false;
    expect(host.sendPage(reader,endpoint,page)).toBe(false);
    expect(reader.accept(page.id)).toBe('unavailable');
    expect(host.receive(endpoint)).toBeUndefined();
    expect(host.snapshot(key)).toEqual(pending);

    allowLink=true;
    expect(host.sendPage(reader,endpoint,page)).toBe(true);
    expect(host.receive(endpoint)).toEqual(page);
    expect(reader.accept(page.id)).toBe('accepted');
    const settled=host.snapshot(key);

    allowLink=false;
    expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(false);
    expect(host.receive(endpoint)).toBeUndefined();
    expect(host.snapshot(key)).toEqual(settled);

    allowLink=true;
    expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(true);
    expect(host.receive(endpoint)).toEqual({id:page.id,status:'accepted'});
    expect(projection).not.toHaveBeenCalled();
  } finally {
    projection.mockRestore();
  }
});

it('projects the current record and witnesses through the journal owner on first issue', async () => {
  const {history,host,link,pick,brush}=fixture();
  const endpoint=host.connect();
  const port=host.open(history,endpoint);
  expect((await pick(history.session)).ok).toBe(true);
  settle(host,endpoint,port.reader,issue(port.reader));
  expect((await link(history.session)).commit?.id).toBe('s2');
  expect((await brush(history.session)).commit?.id).toBe('s3');
  const stale=history.at(0);
  const at=vi.spyOn(history,'at').mockReturnValue(stale);
  const witness=vi.spyOn(history,'witness').mockReturnValue('stale');
  try {
    const page=issue(port.reader);
    expect(JSON.parse(page.body).acts.map(({id,kind})=>[id,kind])).toEqual([['s2','link'],['s3','filter']]);
    settle(host,endpoint,port.reader,page);
    expect(host.snapshot(port.key).state.position).toBe(3);
    expect(at).not.toHaveBeenCalled();
    expect(witness).not.toHaveBeenCalled();
  } finally {
    witness.mockRestore();
    at.mockRestore();
  }
});

it('withholds an acceptance reply if replacement wins during receipt or inbox lookup', async () => {
  const {history,host,endpoint,reader,key,page} = await linkWindow();
  expect(host.apply(reader,endpoint,page)).toBe(true);
  expect(reader.accept(page.id)).toBe('accepted');
  const settled=host.snapshot(key);
  let replacement;
  host.beforeReceiptRead=()=>{ replacement=host.connect(); };
  expect(host.sendAcceptance(reader,endpoint,page.id)).toBe(false);
  expect(host.receive(endpoint)).toBeUndefined();
  expect(host.receive(replacement)).toBeUndefined();
  host.beforeReceiptRead=undefined;
  const reopened=host.open(history,replacement).reader;
  const previous=replacement;
  host.duringInboxLookup=()=>{ replacement=host.connect(); };
  expect(host.sendAcceptance(reopened,previous,page.id)).toBe(false);
  expect(host.receive(previous)).toBeUndefined();
  expect(host.receive(replacement)).toBeUndefined();
  expect(host.snapshot(key)).toEqual(settled);
  host.duringInboxLookup=undefined;
  expect(host.sendAcceptance(host.open(history,replacement).reader,replacement,page.id)).toBe(true);
  expect(host.receive(replacement)).toEqual({id:page.id,status:'accepted'});
  expect(host.snapshot(key)).toEqual(settled);
});

it('withholds a cold or copied native-looking act and allows a new live append after restore', async () => {
  const {history,create,host,endpoint,reader,key,page,link,pick,brush} = await linkWindow();
  const checkpoint = await history.checkpoint();
  const saved = host.snapshot(key);
  const restored = await restoreOrderedHistory(create,identity,checkpoint.body,checkpoint.sha256);
  expect(restored.at(1)).toMatchObject({id:'s2',kind:'link',value:{source:'bar',kind:'point',target:'scatter',response:'highlight'}});
  const cold=host.open(restored,endpoint).reader;
  expect(cold.qualify()).toBe('unavailable');
  expect(cold.issue()).toBeUndefined();
  expect(host.sendPage(cold,endpoint,page)).toBe(false);
  expect(cold.accept(page.id)).toBe('unavailable');
  expect(host.snapshot(key)).toEqual(saved);

  const records = history.session.log.records;
  const detached = records.map(record=>[record.id,record.id==='s2'?structuredClone(record):record]);
  registerRecordIndex(history.session.log,new Map(detached));
  expect(host.sendPage(reader,endpoint,page)).toBe(false);
  expect(host.snapshot(key)).toEqual(saved);
  registerRecordIndex(history.session.log,new Map(records.map(record=>[record.id,record])));
  expect(host.apply(reader,endpoint,page)).toBe(true);
  expect(reader.accept(page.id)).toBe('accepted');
  const settled=host.snapshot(key);
  expect(host.sendAcceptance(cold,endpoint,page.id)).toBe(false);
  expect(host.snapshot(key)).toEqual(settled);

  const twin=fixture();
  expect((await pick(twin.history.session)).ok).toBe(true);
  const earlier=await twin.history.checkpoint();
  const fresh=await restoreOrderedHistory(twin.create,identity,earlier.body,earlier.sha256);
  const freshEndpoint=twin.host.connect();
  const freshReader=twin.host.open(fresh,freshEndpoint).reader;
  settle(twin.host,freshEndpoint,freshReader,issue(freshReader));
  expect((await link(fresh.session)).ok).toBe(true);
  expect((await brush(fresh.session)).ok).toBe(true);
  expect(JSON.parse(issue(freshReader).body).acts.map(row=>row.id)).toEqual(['s2','s3']);
});

it('leaves the ordinary and match partitions independent and keeps native removal readable', async () => {
  const f=fixture();
  const {history,host,pick,link,brush}=f;
  const endpoint=host.connect();
  const modes=['ordinary','native-match','native-link'];
  const ports=modes.map(mode=>host.open(history,endpoint,mode));
  expect((await pick(history.session)).ok).toBe(true);
  for (const {reader} of ports) settle(host,endpoint,reader,issue(reader));
  expect((await link(history.session)).ok).toBe(true);
  expect((await brush(history.session)).ok).toBe(true);
  // The ordinary reader gets the act with its value named as omitted, and reads on.
  const ordinary=issue(ports[0].reader);
  expect(JSON.parse(ordinary.body).acts.map(({kind,omitted})=>({kind,omitted}))).toEqual([
    {kind:'link',omitted:{value:'unsupported-value'}},{kind:'filter',omitted:undefined}]);
  settle(host,endpoint,ports[0].reader,ordinary);
  expect(host.snapshot(ports[0].key).state.position).toBe(3);
  // A version-1 match receiver is refused as version 1 was, and keeps its place.
  const match=issue(ports[1].reader);
  expect(JSON.parse(match.body)).toEqual({status:'unavailable',reason:'unsupported-value'});
  expect(ports[1].reader.accept(match.id)).toBe('unavailable');
  expect(host.snapshot(ports[1].key).state.position).toBe(1);
  const prior=ports.slice(0,2).map(({key})=>host.snapshot(key));
  settle(host,endpoint,ports[2].reader,issue(ports[2].reader));
  expect(ports.slice(0,2).map(({key})=>host.snapshot(key))).toEqual(prior);

  const twin=fixture();
  const coldEndpoint=twin.host.connect();
  expect((await twin.link(twin.history.session,{response:null})).ok).toBe(true);
  for (const mode of modes) {
    const {reader}=twin.host.open(twin.history,coldEndpoint,mode);
    expect(JSON.parse(issue(reader).body).acts).toMatchObject([{kind:'link',value:null}]);
  }
});

it('stops before unproved restored, replayed and optional link shapes without issuing the first row', async () => {
  const f=fixture();
  expect((await f.link(f.history.session)).ok).toBe(true);
  const checkpoint=await f.history.checkpoint();
  const restored=await restoreOrderedHistory(f.create,identity,checkpoint.body,checkpoint.sha256);
  const endpoint=f.host.connect();
  const {reader,key}=f.host.open(restored,endpoint);
  expect((await f.link(restored.session)).ok).toBe(true);
  expect(reader.qualify()).toBe('ready');
  expect(reader.issue()).toBeUndefined();
  expect(f.host.snapshot(key).state.position).toBe(0);

  const copy=fixture();
  await copy.history.session.replay(f.history.session.log.records);
  expect(copy.history.at(0).value).toEqual(f.history.at(0).value);
  expect(copy.host.open(copy.history,copy.host.connect()).reader.qualify()).toBe('unavailable');

  const options=fixture();
  expect((await options.link(options.history.session,{onClear:'leave'})).ok).toBe(true);
  const unqualified=options.host.open(options.history,options.host.connect()).reader;
  expect(unqualified.qualify()).toBe('ready');
  expect(unqualified.issue()).toBeUndefined();
});

it('keeps the ordinary append when the log cannot detach the native link value', async () => {
  const f=fixture();
  const originalClone=globalThis.structuredClone;
  const clone=vi.spyOn(globalThis,'structuredClone').mockImplementation((value,options)=>{
    if (value?.source==='bar' && value?.target==='scatter' && value?.response==='highlight') {
      throw new DOMException('local clone refusal','DataCloneError');
    }
    return originalClone(value,options);
  });
  try {
    expect((await f.link(f.history.session)).ok).toBe(true);
  } finally {
    clone.mockRestore();
  }
  expect(f.history.at(0)).toMatchObject({id:'s1',kind:'link'});
  const {reader,key}=f.host.open(f.history,f.host.connect());
  expect(reader.qualify()).toBe('ready');
  expect(reader.issue()).toBeUndefined();
  expect(f.host.snapshot(key).state.position).toBe(0);
});

it('keeps a detached but mismatched record value out of the protected reader', async () => {
  const f=fixture();
  const originalClone=globalThis.structuredClone;
  const clone=vi.spyOn(globalThis,'structuredClone').mockImplementation((value,options)=>{
    const detached=originalClone(value,options);
    if (value?.source==='bar' && value?.target==='scatter' && value?.response==='highlight') {
      detached.response='none';
    }
    return detached;
  });
  try {
    expect((await f.link(f.history.session)).ok).toBe(true);
  } finally {
    clone.mockRestore();
  }
  expect(f.history.at(0)).toMatchObject({id:'s1',kind:'link',value:{response:'none'}});
  const {reader}=f.host.open(f.history,f.host.connect());
  expect(reader.qualify()).toBe('ready');
  expect(reader.issue()).toBeUndefined();
});

it('bounds endpoint work and the full escaped page without advancing past an oversized link', async () => {
  const endpointName='"'+ '漢'.repeat(1000);
  async function served(source, earlier) {
    const f=fixture(source);
    const {history,host}=f;
    const endpoint=host.connect();
    const {reader,key}=host.open(history,endpoint);
    if (earlier!==undefined) {
      const pick=await history.session.dispatch({verb:'select',viewId:'scatter',field:'price',value:earlier,cause:human});
      expect(pick.ok).toBe(true);
    }
    expect((await f.link(history.session)).ok).toBe(true);
    return {...f,reader,key,endpoint,page:issue(reader)};
  }
  const baseline=await served(endpointName,4);
  const baselineBytes=Buffer.byteLength(baseline.page.body);
  expect(baselineBytes).toBeGreaterThan(6000);
  const pad=Math.floor((8192-baselineBytes)/2);
  const source=endpointName+'a'.repeat(pad);
  const earlier=(8192-baselineBytes)%2===0 ? 4 : 40;
  const exact=await served(source,earlier);
  expect(Buffer.byteLength(exact.page.body)).toBe(8192);
  expect(JSON.parse(exact.page.body).acts[1].value.source).toBe(source);
  const overflowWithPrefix=await served(source,earlier*10);
  const expected=JSON.parse(exact.page.body);
  expected.acts[0].value=earlier*10;
  expect(Buffer.byteLength(JSON.stringify(expected,null,1))).toBe(8193);
  expect(JSON.parse(overflowWithPrefix.page.body)).toMatchObject({
    status:'ready',boundary:'open',acts:[{id:'s1',value:earlier*10}],
  });
  settle(overflowWithPrefix.host,overflowWithPrefix.endpoint,overflowWithPrefix.reader,overflowWithPrefix.page);
  expect(overflowWithPrefix.host.snapshot(overflowWithPrefix.key).state.position).toBe(1);
  const overflow=await served(endpointName+'a'.repeat(pad+100));
  expect(JSON.parse(overflow.page.body)).toEqual({status:'unavailable',reason:'entry-too-large'});
  expect(overflow.reader.accept(overflow.page.id)).toBe('unavailable');
  expect(overflow.host.snapshot(overflow.key).state.position).toBe(0);
  const raw=await served('b'.repeat(8193),4);
  expect(JSON.parse(raw.page.body)).toMatchObject({status:'ready',boundary:'open',acts:[{id:'s1'}]});
  settle(raw.host,raw.endpoint,raw.reader,raw.page);
  const tail=raw.reader.issue();
  expect(JSON.parse(raw.reader.page(tail))).toEqual({status:'unavailable',reason:'entry-too-large'});
  expect(raw.host.snapshot(raw.key).state.position).toBe(1);
});
