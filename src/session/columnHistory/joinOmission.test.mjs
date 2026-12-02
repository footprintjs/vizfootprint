import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { openJoinHistory, reopenJoinHistory, reopenJoinWithOmission } from './join.js';
import { apply, extension, identity, offer, source, unavailable } from './joinCase.fixture.mjs';
import { host, native, trialInbox } from './joinHost.fixture.mjs';

const currentCheckpoint = app => app.snapshot().checkpoint;

async function original() {
  const app = host();
  const owner = openJoinHistory(source(),identity,app.options);
  expect((await owner.select('category','A')).ok).toBe(true);
  expect(await owner.seek('s1')).toEqual({ok:true,cursor:'s1'});
  expect((await owner.bookmark('before join')).ok).toBe(true);
  await apply(app,owner,await offer(owner));
  expect(app.position().position).toBe(3);
  return app.snapshot();
}

async function publish(app,mark) {
  const owner = await reopenJoinHistory(source(),identity,app.options,currentCheckpoint(app));
  await app.save(owner);
  const before = app.snapshot();
  mark.oldApplied = before.applied;
  mark.oldReceipts = before.receipts;
  mark.oldInbox = before.inbox;
  const ticket = await owner.stageOmission(extension(),trialInbox);
  expect(ticket).not.toEqual(unavailable);
  expect(await owner.publish(ticket,async plan => {
    mark.attempted = plan.transitionId;
    expect(plan.omission).toMatchObject({transitionId:mark.attempted, position:3,anchor:app.position().anchor,inboxId:trialInbox});
    expect(await app.commit(plan)).toBe('committed');
    throw Error('publication acknowledgement lost');
  })).toEqual({status:'uncertain'});
  expect(await owner.qualify()).toEqual(unavailable);
  const state = app.snapshot();
  expect(state.marker.transitionId).toBe(mark.attempted);
  expect(state.receipts).toEqual(mark.oldReceipts);
  expect(state.inbox).toEqual(mark.oldInbox);
  expect(state.applied).toEqual(mark.oldApplied);
  expect(state.marker.sourceCheckpoint).toBe(before.checkpoint.sha256);
  expect(state.checkpoint.sha256).toBe(state.marker.targetCheckpoint);
}

async function reopen(app,mark,recipient=app.markerReceiver()) {
  expect(recipient.custody.transition.transitionId).toBe(mark.attempted);
  const target = app.target();
  const owner = await reopenJoinWithOmission(extension().definition,target.identity,app.options,currentCheckpoint(app),recipient);
  return { owner, recipient };
}

async function actions(app,mark) {
  const {owner} = await reopen(app,mark);
  expect(app.position()).toMatchObject({position:3});
  expect(await owner.analyze()).toMatchObject({ok:true,analysis:{result:{ok:true}}});
  expect(await owner.brush('score',[3,6])).toMatchObject({ok:true,commit:{id:'s3'}});
  await app.save(owner);
  mark.suffix = native(currentCheckpoint(app));
}

function normalizeReplay(journal) {
  return {
    ...journal,
    log: JSON.parse(journal.log).map(({cause:{replayed:_,...cause}, ...record}) => ({...record,cause})),
  };
}

async function send(app,mark) {
  const {owner,recipient} = await reopen(app,mark);
  expect(normalizeReplay(native(await owner.checkpoint()))).toEqual(normalizeReplay(mark.suffix));
  expect(app.position()).toMatchObject({position:3});
  const id = await offer(owner);
  const body = await owner.page(id);
  const page = JSON.parse(body);
  expect(page).toMatchObject({status:'ready',delivery:id,boundary:'done'});
  expect(page.acts.map(row=>[row.id,row.kind])).toEqual([['s2','analyze'],['s3','filter']]);
  expect(page.acts[0]).toMatchObject({valueOmitted:true,valueOmissionReason:'unsupported'});
  expect(page.acts[0]).not.toHaveProperty('value');
  expect(page.acts[1].value).toEqual([3,6]);
  expect(await owner.accept(id)).toBe('unavailable');
  const bodyOnlyProof = vi.fn(() => true);
  const {owner: crossed} = await reopen(app,mark,{
    ...recipient, consumer:{...recipient.consumer,hasApplied:bodyOnlyProof},
  });
  const before = app.snapshot();
  expect(await crossed.accept(id)).toBe('unavailable');
  expect(bodyOnlyProof).not.toHaveBeenCalled();
  expect(app.snapshot()).toEqual(before);

  await app.options.withAuthority(() => app.apply(id,body,recipient.consumer.receiver));
  expect(recipient.consumer.hasApplied(id,body)).toBe(false);
  expect(app.position().position).toBe(3);
  expect(app.applied()).toEqual([...mark.oldApplied,'s2','s3']);
  mark.delivery = {id,body};
}

async function acknowledge(app,mark) {
  const {owner,recipient} = await reopen(app,mark);
  const {id,body} = mark.delivery;
  expect(await offer(owner)).toBe(id);
  expect(await owner.page(id)).toBe(body);
  await app.options.withAuthority(() => app.apply(id,body,recipient.consumer.receiver));
  expect(await owner.accept(id)).toBe('accepted');
  expect(app.position().position).toBe(5);
  expect(app.applied()).toEqual([...mark.oldApplied,'s2','s3']);
}

async function reconcile(app,mark) {
  const {owner} = await reopen(app,mark);
  const before = app.snapshot();
  expect(await owner.accept(mark.delivery.id)).toBe('accepted');
  expect(app.snapshot()).toEqual(before);
  expect(app.position()).toEqual({position:5,anchor:mark.suffix.entries[4].witness});
  expect(Object.keys(before.receipts)).toHaveLength(Object.keys(mark.oldReceipts).length+1);
  expect(app.applied()).toEqual([...mark.oldApplied,'s2','s3']);
  const still = (await reopen(app,mark)).owner;
  app.replaceEndpoint();
  expect(await still.accept(mark.delivery.id)).toBe('unavailable');
  expect(app.snapshot()).toEqual(before);
}

const phases = {publish,actions,send,acknowledge,reconcile};
const phase = process.env.VIZ_MARKER_PHASE;
if (phase) {
  it('executes cold joined marker phase ' + phase,async () => {
    const dir = process.env.VIZ_MARKER_STATE;
    const journal = join(dir,'host.json'), marks = join(dir,'marks.json');
    const write = (path,value) => {
      writeFileSync(path+'.new',JSON.stringify(value));
      renameSync(path+'.new',path);
    };
    const input = phase === 'publish'
      ? JSON.parse(readFileSync(process.env.VIZ_MATCHED_ORDINARY,'utf8')).source
      : JSON.parse(readFileSync(journal,'utf8'));
    const mark = phase === 'publish' ? {} : JSON.parse(readFileSync(marks,'utf8'));
    const app = host(input,data => write(journal,data)).cold();
    await phases[phase](app,mark);
    write(marks,mark);
    const state = app.snapshot();
    console.log(JSON.stringify({phase,pid:process.pid,position:app.position().position,anchor:app.position().anchor,
      transition:state.marker.transitionId,delivery:mark.delivery?.id,bodyBytes:mark.delivery && Buffer.byteLength(mark.delivery.body),
      receipts:Object.keys(state.receipts).length,applied:state.applied}));
  });
} else {
  it('moves from the verified ordinary cut to a fresh marker inbox and reconciles once',async () => {
    let app = host(await original());
    const mark = {};
    for (const stage of Object.values(phases)) {
      await stage(app,mark);
      app = app.cold();
    }
  });

  it('leaves the joined fixture without genesis admission or a stale grant', async () => {
    let app = host(await original());
    await publish(app, {});
    app = app.cold();
    const endpoint = app.markerReceiver();
    expect(endpoint.current()).toBeDefined();
    expect(endpoint.consumer.currentReceiver()).toBe(endpoint.consumer.receiver);
    expect(() => endpoint.consumer.openPartition()).toThrow('joined partition must come from publication');
    app.replaceEndpoint();
    expect(endpoint.current()).toBeUndefined();
    expect(endpoint.consumer.currentReceiver()).not.toBe(endpoint.consumer.receiver);
    app.cold();
    expect(endpoint.consumer.currentReceiver()).toBeUndefined();
  });

  it('refuses a used marker inbox and a mismatched publication on reopen',async () => {
    const snapshot = await original();
    const blocked = host({...structuredClone(snapshot),inboxes:{[trialInbox]:'elsewhere'}});
    const staged = await reopenJoinHistory(source(),identity,blocked.options,currentCheckpoint(blocked));
    await blocked.save(staged);
    const ticket = await staged.stageOmission(extension(),trialInbox);
    const before = blocked.snapshot();
    expect(await staged.publish(ticket,blocked.commit)).toEqual(unavailable);
    expect(blocked.snapshot()).toEqual(before);

    let app = host(snapshot);
    const mark = {};
    await publish(app,mark);
    app = app.cold();
    const receiver = app.markerReceiver(), target = app.target(), initial = app.snapshot();
    const crossed = {...receiver,custody:{...receiver.custody,transition:{...receiver.custody.transition,transitionId:'other'}}};
    await expect(reopenJoinWithOmission(extension().definition,target.identity,app.options,currentCheckpoint(app),crossed)).rejects.toThrow(/proof unavailable/);
    let reads = 0;
    const shifted = {...receiver,currentCheckpoint(id,endpoint) {
      return ++reads === 1 ? receiver.currentCheckpoint(id,endpoint) : 'other-checkpoint';
    }};
    await expect(reopenJoinWithOmission(extension().definition,target.identity,app.options,currentCheckpoint(app),shifted)).rejects.toThrow(/proof unavailable/);
    expect(reads).toBe(2);
    expect(app.snapshot()).toEqual(initial);
  });
}
