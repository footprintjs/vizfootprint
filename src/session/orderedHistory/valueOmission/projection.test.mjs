import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { openOrderedHistory } from 'vizfootprint/session';
import { registerRecordIndex } from '../../../log/recordIndex.js';
import { makeDashboardDef } from '../../dashboard.fixture.js';
import { nativeHistoryOwners } from '../nativeEntries.js';
import { side } from '../recording.js';
import { openOmissionProjection } from './projection.js';

const identity = { stream: 'projection', generation: 'one', dataRevision: 'rows' };
const open = () => openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(), identity);
const fits = () => true;
const allowed = { act: true, value: true, marker: true, reason: true, size: true };
const projection = (history, decide = () => allowed) => openOmissionProjection(history, {
  session: history.session, reader: 'reader', revision: 'rule', proofIdentity: 'grant', decide,
}, 'inbox', 8192);
const select = async history => {
  expect((await history.session.dispatch({
    verb: 'select', viewId: 'bar', field: 'category', value: 'Formal',
    cause: { requestedBy:'user', computedBy:'user' },
  })).ok).toBe(true);
  return history.session.log.records[0];
};

it('copies each allowed side act without native witness bytes', () => {
  const history = open();
  const sides = [
    { kind: 'seek', to: 's1' }, { kind: 'fork', to: 's2' },
    { kind: 'switch-path', name: 'test', to: 's1' }, { kind: 'new-path', name: 'new', to: 's2' },
    { kind: 'rename-path', from: 'old', name: 'new' },
    { kind: 'archive', name: 'test' }, { kind: 'restore', name: 'test' },
    { kind: 'discard', name: 'test', to: 's1', kept: 'kept' },
    { kind: 'bookmark', name: 'new', op: 'create', bookmark: 'b1' },
    { kind: 'refused', op: 'select', code: 'needs-view', target: 'other' },
    { kind: 'refused', op: 'select', code: 'needs-view' },
  ];
  for (const entry of sides) side(history.session, 'user', entry, 's1');
  const reader = projection(history, () => ({ act: true }));
  sides.forEach((act, offset) => {
    const projected = reader.project(offset, fits, fits);
    expect(projected.act).toEqual({ id: projected.proof.id, at: 's1', by: 'user', ...act });
    expect(projected.proof.requires).toEqual(['act']);
  });
});

it('requires native ownership and exact occurrence, witness and canonical record', async () => {
  const history = open();
  const record = await select(history);
  const reader = projection(history);
  const matched = reader.project(0, fits, fits);
  const span = reader.span(0, 1, [matched.proof]);
  expect(reader.recheck(0, 1, span, 1)).toBe(true);
  expect(projection({ ...history })).toBeUndefined();
  expect(reader.project(1, fits, fits)).toBe('unavailable');
  expect(reader.project(0, fits, () => false)).toBe('unavailable');
  expect(projection(history, () => ({})).project(0, fits, fits)).toBe('unavailable');
  expect(projection(history, () => { throw Error('policy offline'); }).permits(0)).toBe(false);
  expect(projection(history, () => { throw Error('policy offline'); }).project(0, fits, fits)).toBe('unavailable');

  for (const row of [matched.proof.id, { ...matched.proof, requires: [] }, null]) {
    expect(reader.recheck(0, 1, { ...span, rows: [row] }, 1)).toBe(false);
  }
  expect(reader.recheck(0, 1, { ...span, rows: null }, 1)).toBe(false);
  expect(reader.recheck(0, 1, { ...span, rows: [] }, 1)).toBe(false);

  const native = nativeHistoryOwners.get(history);
  native.entries[0] = { ...native.entries[0], witness: 'different' };
  expect(reader.permits(0, matched.proof)).toBe(false);
  native.entries[0] = { ...native.entries[0], witness: matched.proof.throughAnchor };
  registerRecordIndex(history.session.log, new Map([[record.id, { ...record, id: 'crossed' }]]));
  expect(reader.project(0, fits, fits)).toBe('unavailable');
  registerRecordIndex(history.session.log, new Map());
  expect(reader.permits(0)).toBe(false);
});

it('keeps byte-fit facts separate from permissions for optional marker fields', async () => {
  const history = open();
  const record = await select(history);
  const reader = projection(history);
  expect(reader.project(0, () => false, fits)).toBeUndefined();
  const onlySmallMarker = act => act.valueOmitted === true && !('valueOmissionReason' in act) && !('valueBytes' in act);
  expect(reader.project(0, onlySmallMarker, fits).act)
    .toEqual({ id: record.id, kind: 'select', valueOmitted: true });

  registerRecordIndex(history.session.log, new Map([[record.id, { ...record, viewId: 'chart:retained' }]]));
  const markerOnly = projection(history, () => ({ act: true, marker: true }));
  expect(markerOnly.project(0, fits, fits).act).toEqual({ id: record.id, kind: 'commit', valueOmitted: true });
});
