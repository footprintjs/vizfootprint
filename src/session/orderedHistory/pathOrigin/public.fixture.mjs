import { vizAsTools } from 'vizfootprint/agent';
import { grantPathEventOrigins, openOrderedHistory, restoreOrderedHistory } from 'vizfootprint/session';
import { create, identity, other } from '../undo/public.fixture.mjs';

export { create, identity, other };
export const rows = history => Array.from({length: history.length}, (_, i) => history.at(i));
export const fields = history => rows(history).map(row => ({ actId: row.id, by: true, id: true }));
export function allow(history, permitted = fields(history)) {
  return { session: history.session, reader: 'reader', revision: 'one',
    pathEventOrigins: grantPathEventOrigins(history, permitted) };
}
export function portFor(history, current) {
  const grant = current ? undefined : allow(history);
  return vizAsTools(history.session, { pathEventOrigins: true, readPosition: current ?? (() => grant) });
}
export const read = (port, args) => port.call('viz.whats_here', args);
export const unavailable = { ok: false, reason: 'READ_POSITION_UNAVAILABLE' };

export async function fresh() {
  const session = create();
  const history = openOrderedHistory(session, identity, {pathEventOrigins:true});
  await other(session, 'A');
  return { history, session };
}
export function pointer(history, version = 4) {
  return { version, lineage: history.lineage, dashboardRevision: history.session.revision };
}
export function recover(saved, trusted, nativeUndo = false) {
  return restoreOrderedHistory(create, identity, saved.body, saved.sha256,
    { pathEventOrigins: trusted, ...(nativeUndo && {nativeUndo:true}) });
}
