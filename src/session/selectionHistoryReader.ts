import { verbOf } from '../branches/features.js';
import { isActor, type Actor } from '../cause/index.js';
import { readCommittedWindow, validCommitId, type CommittedSource } from './committedWindow.js';

const scope = 'committed-selections';
const schema = 'viz.selection-changes/v1';
const encoder = new TextEncoder();

export interface SelectionHistoryGrant {
  readonly sessionId: string;
  readonly revision: string;
  readonly reader: Actor;
  allows(viewId: string, field: string): boolean;
}

type Reason = 'source-unavailable' | 'not-ancestor' | 'scan-limit' | 'entry-limit' |
  'history-not-authorized' | 'invalid-baseline' | 'baseline-unavailable' |
  'unsupported-value' | 'byte-limit' | 'data-work-limit';

function unavailable(reason: Reason): string {
  return JSON.stringify({ schema, status: 'unavailable', scope, reason, rebaselineAvailable: true }, null, 1);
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
export function createSelectionHistoryReader(
  source: CommittedSource,
  currentGrant: () => SelectionHistoryGrant | undefined,
) {
  function readGrant(): SelectionHistoryGrant | undefined {
    try {
      return currentGrant();
    } catch {
      return undefined;
    }
  }
  const grant = readGrant();
  const sessionId = grant?.sessionId;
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
        typeof sessionId === 'string' && sessionId.length > 0 && sessionId.length <= 64 && grant.sessionId === sessionId &&
        typeof revision === 'string' && revision.length > 0 && revision.length <= 64 && grant.revision === revision &&
        isActor(reader) && grant.reader === reader) return true;
    dispose();
    return false;
  }

  function remember(handle: string, cursor: string | null): void {
    if (handles.size === 8) {
      const oldest = handles.keys().next();
      if (!oldest.done) handles.delete(oldest.value);
    }
    handles.set(handle, cursor);
  }

  function rebaseline(): string {
    if (!authorized()) return unavailable('history-not-authorized');
    const cursor = source.cursor();
    if (cursor !== null && !validCommitId(cursor)) return unavailable('source-unavailable');
    const baseline = crypto.randomUUID();
    const body = JSON.stringify({ schema, status: 'rebaselined', scope, baseline, pastHistoryRead: false }, null, 1);
    remember(baseline, cursor);
    return body;
  }

  function changes(after?: string): string {
    if (!authorized() || !grant) return unavailable('history-not-authorized');
    let from: string | null = null;
    if (after !== undefined) {
      if (typeof after !== 'string' || after.length !== 36 ||
          !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(after)) {
        return unavailable('invalid-baseline');
      }
      const held = handles.get(after);
      if (held === undefined) return unavailable('baseline-unavailable');
      from = held;
    }
    const cursor = source.cursor();
    if (cursor !== null && !validCommitId(cursor)) return unavailable('source-unavailable');
    const window = readCommittedWindow(source, cursor, from, record => {
      const verb = verbOf(record);
      return verb === 'select' || verb === 'filter';
    });
    if (!window.ok) return unavailable(window.reason);
    const entries = [];
    const changedByOthers: string[] = [];
    let dataUnits = 0;
    for (const record of window.entries) {
      const { id, parent, viewId, field, kind } = record;
      if (!validCommitId(field)) return unavailable('source-unavailable');
      try {
        if (!grant.allows(viewId, field)) return unavailable('history-not-authorized');
      } catch {
        return unavailable('history-not-authorized');
      }
      if (kind !== 'point') return unavailable('unsupported-value');
      const value = ownValue(record, 'value');
      if (!(value === null || typeof value === 'boolean' || typeof value === 'string' ||
            (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0)))) {
        return unavailable('unsupported-value');
      }
      if (typeof value === 'string' && value.length > 8192) return unavailable('byte-limit');
      const requestedBy = ownValue(record.cause, 'requestedBy');
      const computedBy = ownValue(record.cause, 'computedBy');
      if (!isActor(requestedBy) || !isActor(computedBy)) return unavailable('unsupported-value');
      dataUnits += id.length + (parent?.length ?? 0) + viewId.length + field.length +
        requestedBy.length + computedBy.length + (typeof value === 'string' ? value.length : 0);
      if (requestedBy !== reader) {
        dataUnits += id.length;
        changedByOthers.push(id);
      }
      if (dataUnits > 32768) return unavailable('data-work-limit');
      entries.push({ commitId: id, parentCommitId: parent, viewId, kind, field, value, requestedBy, computedBy });
    }
    const to = crypto.randomUUID();
    const body = JSON.stringify({ schema, status: 'ready', scope, reader, from: after ?? null, to, entries, changedByOthers }, null, 1);
    if (encoder.encode(body).byteLength > 8192) return unavailable('byte-limit');
    if (!authorized()) return unavailable('history-not-authorized');
    remember(to, cursor);
    return body;
  }
  return { changes, rebaseline, dispose };
}
