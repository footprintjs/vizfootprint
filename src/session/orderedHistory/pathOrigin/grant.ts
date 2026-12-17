import type { OrderedHistory } from '../journal.js';
import { nativeHistoryOwners } from '../nativeEntries.js';
import type { Entry } from '../types.js';
import type { PathsState } from '../../types.js';
import type { InteractionSession } from '../../contract.js';
import { completeNative } from '../recording.js';
import { pathRecorder, type OriginRecorder } from './state.js';

declare const originGrant: unique symbol;
export interface PathEventOriginGrant { readonly [originGrant]: true }
interface FieldGrant { readonly actId: string; readonly by: boolean; readonly id: boolean }
interface Registration { readonly owner: OriginRecorder; readonly allowed: WeakSet<Entry> }
const grants = new WeakMap<PathEventOriginGrant, Registration>();

/** Mint an immutable grant over native rows belonging to this host's exact history. */
export function grantPathEventOrigins(history: OrderedHistory, fields: readonly FieldGrant[]): PathEventOriginGrant {
  const host = nativeHistoryOwners.get(history);
  const owner = host && pathRecorder(host.session);
  if (!host || !owner?.eligible || !host.complete) throw new Error('path-origin history unavailable');

  const allowed = new WeakSet<Entry>();
  for (const field of fields) {
    const row = owner.pairs.rows.get(field.actId);
    if (row && field.by === true && field.id === true) allowed.add(row);
  }
  const token = Object.freeze({}) as PathEventOriginGrant;
  grants.set(token, { owner, allowed });
  return token;
}

export function canReadOrigins(session: InteractionSession, grant: PathEventOriginGrant | undefined): boolean {
  const owner = pathRecorder(session);
  return !!owner?.eligible && completeNative(session, session.log) &&
    (grant === undefined || grants.get(grant)?.owner === owner);
}

export function projectPathOrigins(paths: PathsState, token: PathEventOriginGrant | undefined): PathsState {
  const grant = token && grants.get(token);
  if (!grant) return paths;
  const events = paths.events.map(event => {
    const row = grant.owner.pairs.events.get(event);
    if (!row || !grant.allowed.has(row)) return event;
    return { ...event, origin: { actId: row.id, by: row.by } };
  });
  return { ...paths, events };
}
