import { describe, expect, it } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { buildDashboard } from 'vizfootprint/def';
import { openHistoryReader, openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';
import { makeDashboardDef } from '../dashboard.fixture.js';

const identity = {stream:'match-consumer',generation:'one',dataRevision:'original'};
const create = () => buildDashboard(makeDashboardDef()).createSession();

function consumer() {
  const history = openOrderedHistory(create(),identity);
  const {session} = history;
  const rows = new Map();
  const receipts = new Map();
  const receiver = {};
  const inbox = new Map();
  const apply = body => inbox.set(JSON.parse(body).delivery,body);
  const store = {transaction(key, fn) { return fn({
    read: () => rows.get(key), write: state => rows.set(key,state),
    accepted: id => receipts.get(key + id),
    rememberAcceptance: (id,receipt) => receipts.set(key + id,receipt),
  }); }};
  function open(h = history, allows = () => true) {
    const grant = {session:h.session, reader:'consumer', revision:'projection-1', allows};
    const reader = openHistoryReader(h,store,() => grant, undefined, {format:'native-match',version:1,openPartition:()=>true,receiver,currentReceiver:()=>receiver,hasApplied:(id,body)=>inbox.get(id)===body});
    const port = vizAsTools(h.session,{acts:reader});
    const call = id => port.call('viz.whats_here',{of:['acts']},{toolCallId:'reader-call',historyDeliveryId:id});
    return {reader,call};
  }
  async function dispatch(act, actor) {
    const r = await session.dispatch({...act,cause:{requestedBy:actor,computedBy:actor}});
    expect(r.ok).toBe(true);
    return r.commit;
  }
  const select = (args,actor='user') => dispatch({verb:'select',viewId:'bar',field:'category',...args},actor);
  const brush = () => dispatch({verb:'filter',viewId:'scatter',field:'price',range:[60,120]},'user');
  return {history,open,select,brush,apply,position:()=>Array.from(rows.values())[0].position};
}

function issue(reader) {
  expect(reader.qualify()).toBe('ready');
  const id = reader.issue();
  expect(id).toHaveLength(36);
  return id;
}

describe('native match selections through the ordered-history public reader', () => {
  it.each([false,true])('delivers a match and later brush in order, including exclusion=%s, after reopening',async exclude => {
    const host = consumer();
    const {reader,call} = host.open();
    const start = await host.select({value:'Formal'});
    const first = issue(reader);
    expect(JSON.stringify(await call(first),null,1)).toBe(JSON.stringify({
      status:'ready',delivery:first,boundary:'done',acts:[{
        id:start.id,at:start.id,kind:'select',viewId:'bar',field:'category',value:'Formal',by:'user',computedBy:'user',
      }]},null,1));
    host.apply(reader.page(first));
    expect(reader.accept(first)).toBe('accepted');
    expect(host.position()).toBe(1);
    const values = ['Formal','Work','Formal'];
    const match = await host.select({values,exclude},'agent');
    const brush = await host.brush();
    expect(match.kind).toBe('match');
    const expected = {values,...(exclude ? {exclude:true} : {})};
    expect(match.value).toEqual(expected);
    const id = issue(reader);
    const body = reader.page(id);
    const page = await call(id);
    expect(page).toMatchObject({status:'ready',delivery:id,boundary:'done',acts:[
      {id:match.id,kind:'select',value:expected,by:'agent'},
      {id:brush.id,kind:'filter',value:[60,120],by:'user'},
    ]});
    expect(JSON.stringify(page,null,1)).toBe(body);
    expect(host.position()).toBe(1);
    expect(reader.accept(crypto.randomUUID())).toBe('unavailable');
    const checkpoint = await host.history.checkpoint();
    const cold = await restoreOrderedHistory(create,identity,checkpoint.body,checkpoint.sha256);
    const denied = host.open(cold, act => act.id !== match.id).reader;
    expect(denied.qualify()).toBe('unavailable');
    expect(JSON.parse(denied.page(id))).toEqual({status:'unavailable'});
    expect(denied.accept(id)).toBe('unavailable');
    expect(host.position()).toBe(1);
    const reopened = host.open(cold);
    expect(issue(reopened.reader)).toBe(id);
    expect(reopened.reader.page(id)).toBe(body);
    host.apply(body);
    expect(reopened.reader.accept(id)).toBe('accepted');
    expect(reopened.reader.accept(id)).toBe('accepted');
    expect(host.position()).toBe(3);
  });

  it('retains JSON scalar types, empty sets, and the ordinary native clear', async () => {
    const {select,open} = consumer();
    const values = [false,null,0,'0','漢'];
    await select({values});
    await select({values:[]});
    await select({values:[],exclude:true});
    await select({values:null});
    const {reader,call} = open();
    expect((await call(issue(reader))).acts.map(a => [a.kind,a.value])).toEqual([
      ['select',{values}], ['select',{values:[]}], ['select',{values:[],exclude:true}], ['clear',null],
    ]);
  });

  it('admits exactly 8192 UTF-8 bytes; one extra byte delivers the act with its parts named as omitted', async () => {
    async function firstMatch(text) {
      const host = consumer();
      await host.select({values:[text]});
      const {reader} = host.open();
      const id = issue(reader);
      return {body:reader.page(id),id,reader,host};
    }
    const small = await firstMatch('x');
    expect(JSON.parse(small.body).status).toBe('ready');
    const room = 8192 - Buffer.byteLength(small.body) + 1;
    const exact = '漢'.repeat(Math.floor(room/3)) + 'x'.repeat(room%3);
    const at = await firstMatch(exact);
    expect(Buffer.byteLength(at.body)).toBe(8192);
    expect(JSON.parse(at.body).acts[0].value).toEqual({values:[exact]});
    at.host.apply(at.body);
    expect(at.reader.accept(at.id)).toBe('accepted');
    const over = await firstMatch(exact+'x');
    // The act alone does not fit a page: its largest part is left out and named, the rest delivered.
    expect(JSON.parse(over.body).acts).toEqual([{id:'s1',at:'s1',kind:'select',viewId:'bar',field:'category',by:'user',computedBy:'user',
      omitted:{value:'too-large'}}]);
    await over.host.brush();
    expect(over.reader.page(over.id)).toBe(over.body);
    over.host.apply(over.body);
    expect(over.reader.accept(over.id)).toBe('accepted');
    expect(over.host.position()).toBe(1);
  });

  it('delivers a too-large match in place with its value named as omitted, and the acts after it', async () => {
    const host = consumer();
    const one = await host.select({value:'Formal'});
    const big = await host.select({values:['x'.repeat(8200)]});
    const brush = await host.brush();
    const {reader,call} = host.open();
    const id = issue(reader);
    expect(await call(id)).toMatchObject({status:'ready',boundary:'done',acts:[{id:one.id},
      {id:big.id,kind:'select',omitted:{value:'too-large'}},{id:brush.id,kind:'filter'}]});
    expect((await call(id)).acts[1]).not.toHaveProperty('value');
    host.apply(reader.page(id));
    expect(reader.accept(id)).toBe('accepted');
    expect(host.position()).toBe(3);
  });
});
