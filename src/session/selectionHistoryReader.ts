import { verbOf } from '../branches/features.js';
import { isActor, type Actor } from '../cause/index.js';
import { recordById } from '../log/log.js';
import { SELECTION_CHANGES } from './formatNames.js';
import type { InteractionSession } from './session.js';
import { readCommittedWindow, validCommitId } from './committedWindow.js';

const scope = 'committed-selections';

/**
 * The longest policy revision a grant may carry, in UTF-16 units. The reader
 * holds the grant's revision for its whole registration and compares it on
 * every read, so the cap keeps an unbounded host string out of that loop; it
 * is never stored or served. 128 is the smallest round bound that admits this
 * library's own names: a host that passes `session.revision`
 * (`r-sha256:` and 64 hex, 73 units) as its policy revision is admitted.
 */
export const MAX_POLICY_REVISION_LENGTH = 128;
const encoder = new TextEncoder();

type HistorySource = Pick<InteractionSession, 'cursor' | 'log'>;

export interface SelectionHistoryGrant<Session extends HistorySource = InteractionSession> {
  /** The exact live session to which the host grants access. */
  readonly session: Session;
  readonly revision: string;
  readonly reader: Actor;
  allows(viewId: string, field: string): boolean;
}

type Reason = 'source-unavailable' | 'not-ancestor' | 'entry-limit' |
  'history-not-authorized' | 'invalid-baseline' | 'baseline-unavailable' |
  'unsupported-value' | 'byte-limit' | 'data-work-limit';

function unavailable(reason: Reason, rebaselineAvailable: boolean): string {
  return JSON.stringify({ ...SELECTION_CHANGES, status: 'unavailable', scope, reason, rebaselineAvailable }, null, 1);
}

function ownValue(object: unknown, key: string): unknown {
  if (!object || typeof object !== 'object') return undefined;
  return Object.getOwnPropertyDescriptor(object, key)?.value;
}

/**
 * Internal scalar preview. Each instance belongs to one host registration and one session.
 * The host supplies its current immutable grant and replaces it on revision or revocation.
 * Return the admitted body verbatim. Only the host calls dispose and supplies identity.
 */
export function createSelectionHistoryReader<Session extends HistorySource>(
  source: Session,
  currentGrant: () => SelectionHistoryGrant<Session> | undefined,
) {
  function readGrant(): SelectionHistoryGrant<Session> | undefined {
    try {
      const current = currentGrant();
      return current?.session === source ? current : undefined;
    } catch {
      return undefined;
    }
  }
  const grant = readGrant();
  const revision = grant?.revision;
  const reader = grant?.reader;
  const handles = new Map<string, string | null>();
  let disposed = false;

  function dispose(): void {
    disposed = true;
    handles.clear();
  }

  function authorized(): boolean {
    if (disposed) return false;
    const current = readGrant();
    if (grant && current === grant &&
        typeof revision === 'string' && revision.length > 0 && revision.length <= MAX_POLICY_REVISION_LENGTH && grant.revision === revision &&
        isActor(reader) && grant.reader === reader) return true;
    dispose();
    return false;
  }

  function position(): string | null | undefined {
    try {
      const cursor = source.cursor();
      return cursor === null || validCommitId(cursor) ? cursor : undefined;
    } catch {
      return undefined;
    }
  }

  function refuse(reason: Reason): string {
    if (!authorized()) return unavailable('history-not-authorized', false);
    return unavailable(reason, position() !== undefined);
  }

  function remember(handle: string, cursor: string | null): void {
    if (handles.size === 8) {
      handles.delete(handles.keys().next().value!);
    }
    handles.set(handle, cursor);
  }

  function rebaseline(): string {
    if (!authorized()) return unavailable('history-not-authorized', false);
    const cursor = position();
    if (cursor === undefined) return unavailable('source-unavailable', false);
    const baseline = crypto.randomUUID();
    const body = JSON.stringify({ ...SELECTION_CHANGES, status: 'rebaselined', scope, baseline, pastHistoryRead: false }, null, 1);
    remember(baseline, cursor);
    return body;
  }

  function changes(after?: string): string {
    if (!authorized() || !grant) return unavailable('history-not-authorized', false);
    let from: string | null = null;
    if (after !== undefined) {
      if (typeof after !== 'string' || after.length !== 36 ||
          !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(after)) {
        return refuse('invalid-baseline');
      }
      const held = handles.get(after);
      if (held === undefined) return refuse('baseline-unavailable');
      from = held;
    }
    const cursor = position();
    if (cursor === undefined) return unavailable('source-unavailable', false);
    const window = readCommittedWindow(id => recordById(source.log, id), cursor, from, record => {
      const verb = verbOf(record);
      if (verb !== 'select' && verb !== 'filter') return 'skip';
      if (!validCommitId(record.field)) return 'denied';
      try {
        return grant.allows(record.viewId, record.field) === true ? 'include' : 'denied';
      } catch {
        return 'denied';
      }
    });
    if (!window.ok) {
      // An incomplete chain cannot establish every field grant. Its internal lookup
      // diagnostic must not distinguish it from a denied window on the wire.
      return refuse(window.reason === 'source-unavailable' ? 'history-not-authorized' : window.reason);
    }
    if (!authorized()) return unavailable('history-not-authorized', false);
    const entries = [];
    const changedByOthers: string[] = [];
    let dataUnits = 0;
    for (const record of window.entries) {
      const { id, parent, viewId, field, kind } = record;
      if (kind !== 'point') return refuse('unsupported-value');
      const value = ownValue(record, 'value');
      if (!(value === null || typeof value === 'boolean' || typeof value === 'string' ||
            (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0)))) {
        return refuse('unsupported-value');
      }
      if (typeof value === 'string' && value.length > 8192) return refuse('byte-limit');
      const requestedBy = ownValue(record.cause, 'requestedBy');
      const computedBy = ownValue(record.cause, 'computedBy');
      if (!isActor(requestedBy) || !isActor(computedBy)) return refuse('unsupported-value');
      dataUnits += id.length + (parent?.length ?? 0) + viewId.length + field.length +
        requestedBy.length + computedBy.length + (typeof value === 'string' ? value.length : 0);
      if (requestedBy !== reader) {
        dataUnits += id.length;
        changedByOthers.push(id);
      }
      if (dataUnits > 32768) return refuse('data-work-limit');
      entries.push({ commitId: id, parentCommitId: parent, viewId, kind, field, value, requestedBy, computedBy });
    }
    const to = crypto.randomUUID();
    const body = JSON.stringify({ ...SELECTION_CHANGES, status: 'ready', scope, reader, from: after ?? null, to, entries, changedByOthers }, null, 1);
    if (encoder.encode(body).byteLength > 8192) return refuse('byte-limit');
    if (!authorized()) return unavailable('history-not-authorized', false);
    remember(to, cursor);
    return body;
  }
  return { changes, rebaseline, dispose };
}
