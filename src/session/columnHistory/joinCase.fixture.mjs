import { expect } from 'vitest';
import { definition } from '../../../test/column-history.consumer.mjs';
import { prepareJoinSource, reopenJoinHistory } from './join.js';

export const identity = { stream:'join', generation:'one', dataRevision:'original' };
export const source = () => ({ ...definition(), linkDefault:'none' });
export const unavailable = { status:'unavailable' };

/** A new source, opened as `openDashboardJoin` opens one: from the checkpoint of its empty history. */
export async function openSource(host) {
  const { reader, revision } = host.current();
  const { checkpoint, readerKey } = await prepareJoinSource(source(), identity, reader, revision);
  return reopenJoinHistory(source(), identity, host, checkpoint, readerKey);
}

export function extension() {
  const def = source();
  def.data.answers = { key:'id', rows:[
    { id:'answer-a', caseId:'case-a', score:4 },
    { id:'answer-b', caseId:'case-b', score:8 },
  ], columns:{ id:{role:'identifier'}, caseId:{role:'dimension'}, score:{role:'measure'} } };
  def.relations = [{ from:{table:'answers',column:'caseId'}, to:{table:'cases',column:'id'} }];
  def.analyses = { byCase:{builtin:'groupBy',by:'caseId',measure:'score'} };
  def.actors.scores = { actor:'user' };
  def.encodings.push({ viewId:'scores', chartKind:'bar', channels:['x'],
    layers:[{ layerId:'observations', table:'answers', chartKind:'bar', channels:['x'], initial:{x:'score'} }] });
  return { definition:def, dataRevision:'joined', expectedSource:'original' };
}

export async function offer(owner) {
  expect(await owner.qualify()).toBe('ready');
  const id = await owner.issue();
  expect(typeof id).toBe('string');
  return id;
}

export async function apply(app, owner, id) {
  await app.save(owner);
  const body = await owner.page(id);
  const page = JSON.parse(body);
  expect(page.status).toBe('ready');
  app.apply(id, body);
  expect(await owner.accept(id)).toBe('accepted');
  return page.acts;
}
