import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { openJoinHistory, reopenJoinHistory } from './join.js';
import { apply, extension, identity, offer, source, unavailable } from './joinCase.fixture.mjs';
import { host, native } from './joinHost.fixture.mjs';

const checkpoint = app => app.snapshot().checkpoint;

async function issueBeforeGrowth(app) {
  const owner = openJoinHistory(source(), identity, app.options);
  expect((await owner.select('category','A')).commit.id).toBe('s1');
  expect(await owner.seek('s1')).toEqual({ok:true,cursor:'s1'});
  expect((await apply(app, owner, await offer(owner))).map(act => act.kind)).toEqual(['select','seek']);
  const original = app.position();
  const empty = await offer(owner);
  expect((await owner.bookmark('after issue')).ok).toBe(true);
  await app.save(owner);
  expect(original.position).toBe(2);
  expect(native(checkpoint(app)).entries).toHaveLength(3);
  return {original,empty};
}

async function materializeEmpty(app, mark) {
  const owner = await reopenJoinHistory(source(), identity, app.options, checkpoint(app));
  expect(await owner.stage(extension())).toEqual(unavailable);
  expect(await offer(owner)).toBe(mark.empty);
  const body = await owner.page(mark.empty);
  expect(JSON.parse(body)).toEqual({status:'ready',delivery:mark.empty,boundary:'done',acts:[]});
  app.apply(mark.empty, body);
  expect(await owner.stage(extension())).toEqual(unavailable);
  expect(app.position()).toEqual(mark.original);
  return body;
}

async function acknowledgeEmpty(app, mark) {
  const owner = await reopenJoinHistory(source(), identity, app.options, checkpoint(app));
  expect(await offer(owner)).toBe(mark.empty);
  expect(await owner.page(mark.empty)).toBe(mark.body);
  const before = app.snapshot();
  app.apply(mark.empty, mark.body);
  expect(await owner.accept(mark.empty)).toBe('accepted');
  expect(Object.keys(app.snapshot().receipts)).toHaveLength(Object.keys(before.receipts).length + 1);
  expect(app.applied()).toEqual(before.applied);
  expect(app.position()).toEqual(mark.original);
  expect(await owner.stage(extension())).toEqual(unavailable);
}

async function drainAndPublish(app, mark) {
  const owner = await reopenJoinHistory(source(), identity, app.options, checkpoint(app));
  const before = app.snapshot();
  expect(await owner.accept(mark.empty)).toBe('accepted');
  expect(app.snapshot()).toEqual(before);
  expect(await owner.stage(extension())).toEqual(unavailable);
  const suffix = await offer(owner);
  expect(suffix).not.toBe(mark.empty);
  expect((await apply(app, owner, suffix)).map(act => act.kind)).toEqual(['bookmark']);
  expect(app.applied()).toHaveLength(3);
  expect(app.position()).toEqual({position:3,anchor:native(checkpoint(app)).entries[2].witness});
  expect(await owner.publish(await owner.stage(extension()), app.commit)).toEqual({status:'published'});
  expect(await owner.qualify()).toEqual(unavailable);
}

async function continueJoined(app, mark) {
  const target = app.target();
  const owner = await reopenJoinHistory(extension().definition, target.identity, app.options, checkpoint(app));
  expect(app.position()).toMatchObject({position:3,anchor:target.anchor});
  expect((await owner.rows('cases')).rowIds).toEqual(['case-a','case-b']);
  expect((await owner.rows('answers')).rowIds).toEqual(['answer-a','answer-b']);
  expect(await owner.accept(mark.empty)).toBe('unavailable');
  expect(await owner.analyze()).toMatchObject({ok:true,analysis:{result:{ok:true}}});
  expect(await owner.brush('score',[3,6])).toMatchObject({ok:true,commit:{id:'s3'}});
  await app.save(owner);
}

async function readJoined(app) {
  const target = app.target();
  const reopened = await reopenJoinHistory(extension().definition, target.identity, app.options, checkpoint(app));
  const history = native(await reopened.checkpoint());
  expect(history.entries.slice(0,3)).toEqual(native(target.checkpoint).entries);
  expect(history.entries.slice(3).map(row => row.id)).toEqual(['s2','s3']);
  const records = JSON.parse(history.log);
  expect(records.slice(1).map(row => row.id)).toEqual(['s2','s3']);
  expect(records[1].value).toBeTypeOf('object');
  expect((await reopened.rows('cases')).rowIds).toEqual(['case-a','case-b']);
  expect((await reopened.rows('answers')).rowIds).toEqual(['answer-a','answer-b']);
  // The analysis act's value is not one this reader carries: it is delivered in place, named as omitted, and the brush follows.
  const page = JSON.parse(await reopened.page(await offer(reopened)));
  expect(page.acts.map(act => [act.id, act.kind, act.omitted])).toEqual([['s2','analyze',{value:'unsupported-value'}], ['s3','filter',undefined]]);
  expect(app.position().position).toBe(3);
}

const phases = {
  issue: async (app, mark) => Object.assign(mark,await issueBeforeGrowth(app)),
  body: async (app, mark) => { mark.body = await materializeEmpty(app,mark); },
  ack: acknowledgeEmpty,
  join: drainAndPublish,
  actions: continueJoined,
  reopen: readJoined,
};

if (process.env.VIZ_JOIN_PHASE) {
  const phase = process.env.VIZ_JOIN_PHASE;
  it('qualifies the real cold host phase ' + phase, async () => {
    const dir = process.env.VIZ_JOIN_STATE;
    const journalPath = join(dir,'host.json');
    const marksPath = join(dir,'marks.json');
    const write = (path,value) => {
      writeFileSync(path + '.new', JSON.stringify(value));
      renameSync(path + '.new', path);
    };
    const mark = phase === 'issue' ? {} : JSON.parse(readFileSync(marksPath,'utf8'));
    const retained = phase === 'issue' ? undefined : JSON.parse(readFileSync(journalPath,'utf8'));
    let app = host(retained, data => write(journalPath,data));
    if (phase !== 'issue') app = app.cold();
    await phases[phase](app,mark);
    write(marksPath,mark);
    const data = app.snapshot();
    console.log(JSON.stringify({phase,pid:process.pid,position:app.position().position,
      anchor:app.position().anchor,delivery:mark.empty,bytes:mark.body && Buffer.byteLength(mark.body),
      receipts:Object.keys(data.receipts).length,nativeApplications:data.applied,transition:data.transition}));
  });
} else {
  it('recovers the original empty window after growth and checkpoints the verified join', async () => {
    let app = host();
    const mark = {};
    for (const phase of Object.values(phases)) {
      await phase(app,mark);
      app = app.cold();
    }
  });

  it('refuses a crossed inbox at issue recovery and requires exact application before accepting', async () => {
    const app = host();
    const owner = openJoinHistory(source(), identity, app.options);
    expect((await owner.select('category','A')).ok).toBe(true);
    const id = await offer(owner);
    await app.save(owner);
    const state = app.snapshot();
    const key = Object.keys(state.keys)[0];
    state.inbox[JSON.stringify([key,id])] = {body:'wrong body'};
    const crossed = host(state);
    const reopened = await reopenJoinHistory(source(),identity,crossed.options,state.checkpoint);
    expect(await offer(reopened)).toBe(id);
    expect(JSON.parse(await reopened.page(id))).toEqual(unavailable);
    expect(await reopened.accept(id)).toBe('unavailable');
    expect(crossed.position().position).toBe(0);
    const resumedApp = app.cold();
    const resumed = await reopenJoinHistory(source(),identity,resumedApp.options,state.checkpoint);
    expect(await owner.page(id)).toEqual(unavailable);
    expect(await offer(resumed)).toBe(id);
    const body = await resumed.page(id);
    expect(JSON.parse(body).acts.map(act => act.id)).toEqual(['s1']);
    expect(await resumed.accept(id)).toBe('unavailable');
    resumedApp.apply(id,body);
    expect(await resumed.accept(id)).toBe('accepted');
    expect(resumedApp.position().position).toBe(1);
    const wrong = resumedApp.snapshot();
    delete wrong.inbox[JSON.stringify([key,id])];
    const lost = await reopenJoinHistory(source(),identity,host(wrong).options,wrong.checkpoint);
    expect(await lost.accept(id)).toBe('unavailable');
    expect(await lost.stage(extension())).toEqual(unavailable);
  });

  async function drainedInbox() {
    let app = host();
    const mark = await issueBeforeGrowth(app);
    app = app.cold();
    mark.body = await materializeEmpty(app,mark);
    app = app.cold();
    await acknowledgeEmpty(app,mark);
    const owner = await reopenJoinHistory(source(),identity,app.options,checkpoint(app));
    const suffix = await offer(owner);
    await apply(app,owner,suffix);
    const state = app.snapshot(), key = Object.keys(state.keys)[0];
    const empty = JSON.stringify([key,mark.empty]);
    const bookmark = JSON.stringify([key,suffix]);
    return {state,key,id:mark.empty,empty,bookmark};
  }

  it.each(['later-body','same-id-different-bytes','key','id','from-witness','through-position','missing'])(
    'refuses %s in the original inbox at duplicate ACK and staging', async kind => {
      const {state,id,empty,bookmark} = await drainedInbox();
      const resumed = async data =>
        reopenJoinHistory(source(),identity,host(data).options,data.checkpoint);
      const clean = await resumed(structuredClone(state));
      expect(await clean.accept(id)).toBe('accepted');
      expect(await clean.stage(extension())).not.toEqual(unavailable);
      const entry = state.inbox[empty];
      switch (kind) {
        case 'later-body': entry.body = state.inbox[bookmark].body; break;
        case 'same-id-different-bytes': entry.body += '\n'; break;
        case 'key': entry.key = 'other-key'; break;
        case 'id': entry.id = JSON.parse(bookmark)[1]; break;
        case 'from-witness': entry.fromAnchor = 'other-anchor'; break;
        case 'through-position': entry.through++; break;
        case 'missing': delete state.inbox[empty]; break;
      }
      const crossed = await resumed(state);
      const outcome = [await crossed.accept(id), await crossed.stage(extension())];
      expect(outcome).toEqual(['unavailable',unavailable]);
    },
  );

  it('rechecks exact old inbox bytes after staging before entering the cutover writer', async () => {
    const {state,empty,bookmark} = await drainedInbox();
    const app = host(state), owner = await reopenJoinHistory(source(),identity,app.options,state.checkpoint);
    const ticket = await owner.stage(extension());
    expect(ticket).not.toEqual(unavailable);
    state.inbox[empty].body = state.inbox[bookmark].body;
    const never = () => { throw Error('crossed proof reached publication'); };
    expect(await owner.publish(ticket,never)).toEqual(unavailable);
    expect(app.position().position).toBe(3);
  });

  it('retains the spent allocator floor and refuses changed definitions and existing target state', async () => {
    const app = host();
    const owner = openJoinHistory(source(),identity,app.options);
    expect((await owner.select('category','A')).commit.id).toBe('s1');
    const saved = {id:'p1',name:'spent',at:'2026-12-01T00:00:00Z',by:'user',from:['s41'],
      conditions:[{viewId:'incidents',kind:'point',field:'category',value:'A'}]};
    expect((await owner.restoreSaved([saved])).restored).toEqual(['spent']);
    await expect(owner.checkpoint()).rejects.toThrow('proof unavailable');
    expect((await owner.forgetSaved('spent')).ok).toBe(true);
    const issued = await offer(owner);
    await apply(app,owner,issued);
    const changed = extension();
    changed.definition.data.cases.rows[0].category = 'changed';
    expect(() => owner.stage(changed)).toThrow('proof unavailable');
    const rebound = extension();
    rebound.definition.encodings[0].initial.x = 'id';
    expect(() => owner.stage(rebound)).toThrow('proof unavailable');
    const update = extension();
    const first = await owner.stage(update);
    const before = app.snapshot();
    expect(await owner.publish(first, plan => {
      const crossed = host({...before,keys:{...before.keys,[plan.target.readerKey]:{position:plan.target.position,anchor:plan.target.anchor}}});
      return crossed.commit(plan);
    })).toEqual(unavailable);
    expect(app.snapshot()).toEqual(before);
    const raced = await owner.stage(update);
    const empty = await offer(owner);
    expect(await apply(app,owner,empty)).toEqual([]);
    const never = () => { throw Error('stale reader row reached publication'); };
    expect(await owner.publish(raced,never)).toEqual(unavailable);
    const candidate = await owner.stage(update);
    expect(await owner.publish(candidate, async plan => {
      expect(await app.commit(plan)).toBe('committed');
      throw Error('lost publication response');
    })).toEqual({status:'uncertain'});
    expect(await owner.select('category','B')).toEqual(unavailable);
    const reopenedApp = app.cold(), target = reopenedApp.target();
    const reopened = await reopenJoinHistory(update.definition,target.identity,reopenedApp.options,target.checkpoint);
    expect((await reopened.select('category','B')).commit.id).toBe('s42');
    expect(await reopened.restoreSaved([saved])).toEqual(unavailable);
    expect(await reopened.forgetSaved('spent')).toEqual(unavailable);
  });
}
