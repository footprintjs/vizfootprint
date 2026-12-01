import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { openOrderedHistory } from 'vizfootprint/session';
import { registerRecordIndex } from '../../../log/recordIndex.js';
import { makeDashboardDef } from '../../dashboard.fixture.js';
import { nativeHistoryOwners } from '../nativeEntries.js';
import { projectNativeLink } from './projection.js';
import { rememberNativeLink } from './proof.js';

const value = {source:'bar',kind:'point',target:'scatter',response:'highlight'};
const cause = {requestedBy:'agent',computedBy:'agent'};
const cap = 8192;

async function nativeLink() {
  const session = buildDashboard(makeDashboardDef()).createSession();
  const history = openOrderedHistory(session,{stream:'projection',generation:'one',dataRevision:'one'});
  const linked = await session.dispatch({verb:'link',...value,cause});
  expect(linked.ok).toBe(true);
  return {history, record:linked.commit};
}

it('requires the projected position and the current indexed record to agree', async () => {
  const {history,record}=await nativeLink();
  const act=history.at(0);
  expect(projectNativeLink(history,0,act,cap)).toEqual(value);
  expect(projectNativeLink(history,1,act,cap)).toBeUndefined();

  const replacement=Object.freeze({...record,viewId:'link:bar:point→other'});
  registerRecordIndex(history.session.log,new Map([[record.id,replacement]]));
  expect(projectNativeLink(history,0,act,cap)).toBeUndefined();
});

it('withholds a detached link whose indexed edge disagrees with its bounded endpoints', async () => {
  const {history,record}=await nativeLink();
  const owner=nativeHistoryOwners.get(history);
  const replacement=Object.freeze({...record,viewId:'link:bar:point→other'});
  registerRecordIndex(owner.log,new Map([[record.id,replacement]]));
  rememberNativeLink(owner.log,owner.entries[0],replacement,value);
  const act=history.at(0);
  expect(act).toMatchObject({id:record.id,viewId:replacement.viewId});
  expect(projectNativeLink(history,0,act,cap)).toBeUndefined();
});
