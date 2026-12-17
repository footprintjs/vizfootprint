import type { CommitRecord } from './record.js';
import {
  copyAgentCall,
  copyApproval,
  type CommitLogParseResult,
  isPlainObject,
  recordProblems,
  CommitLogParseError,
} from './validate.js';
import type { AgentCallIdentity } from '../agentCall.js';
import type { Approval } from '../approval.js';
import { copyValue, deepFreeze } from '../../detach/index.js';
import { validateCause } from '../../cause/index.js';
import { copyClears, type ClearedSelection } from '../clears.js';
import type { ActorMeta } from '../../selection/index.js';
import { citationFields } from '../citationFields.js';

/** Serialize a commit log to a portable JSON string. */
export function serializeLog(records: readonly CommitRecord[]): string {
  return JSON.stringify(records);
}

/** Rebuild ONE record data-only, from named fields. Nothing smuggled survives. */
function rebuildRecord(raw: Record<string, unknown>, stamps: Pick<CommitRecord, 'pointSource' | 'bookmarkTargets' | 'savedSources'>): CommitRecord {
  const record: CommitRecord = {
    id: raw.id as string,
    parent: raw.parent as string | null,
    ...(raw.correlationId !== undefined && { correlationId: raw.correlationId as string }),
    ...(raw.agentCall !== undefined && { agentCall: copyAgentCall(raw.agentCall as unknown as AgentCallIdentity) }),
    ...(raw.approval !== undefined && { approval: copyApproval(raw.approval as Approval) }),
    viewId: raw.viewId as string,
    actorMeta: rebuildActorMeta(raw.actorMeta as Record<string, unknown>),
    kind: raw.kind as CommitRecord['kind'],
    field: raw.field as string,
    // copied for the same reason `commit()` copies it: `parseCommitLog` is
    // exported and may be handed live objects, not only `JSON.parse` output
    value: copyValue(raw.value),
    ...('fields' in raw && { fields: [...(raw.fields as string[])] as [string, string] }),
    clientViewIds: [...(raw.clientViewIds as string[])],
    predicateSQL: raw.predicateSQL as string,
    cause: validateCause(raw.cause), // already judged above; this returns the normalized copy
    ts: raw.ts as number,
    ...('data' in raw && { data: { ...(raw.data as Record<string, string>) } }),
    ...stamps,
    ...('resources' in raw && { resources: { ...(raw.resources as Record<string, string>) } }),
    ...('extents' in raw && { extents: { ...(raw.extents as Record<string, number>) } }),
    ...('clears' in raw && { clears: copyClears(raw.clears as ClearedSelection[]) }),
  };
  return deepFreeze(record);
}

function rebuildActorMeta(raw: Record<string, unknown>): ActorMeta {
  return {
    actor: raw.actor as ActorMeta['actor'],
    ...(typeof raw.label === 'string' && { label: raw.label }),
    ...(typeof raw.does === 'string' && { does: raw.does }),
  };
}

/**
 * THE DOOR BACK IN. A commit log arriving from outside this process is judged
 * before anything trusts it — the same R12 firewall discipline `parseCause`
 * applies to a cause, applied to a whole log.
 *
 * Five things are checked, in this order, and the first record that fails
 * stops the parse so the sentence names ONE record rather than a wall of text:
 *
 *  1. every record's SHAPE — required fields present and correctly typed,
 *     no key we do not know, and the `cause` validating through the existing
 *     cause validator;
 *  2. no DUPLICATE ids — the parent-pointer chain is only navigable while an
 *     id names one commit;
 *  3. every PARENT present in the log — a dangling parent is a history with a
 *     hole in it, and the fold would silently stop there;
 *  4. no CYCLES — a parent chain must terminate at a root, or every walk of it
 *     loops forever;
 *  5. records are rebuilt DATA-ONLY from named fields and deeply frozen, so
 *     nothing smuggled through JSON (a `__proto__` own key, an extra property,
 *     a getter) survives the door.
 *
 * Never throws; returns the problems. `deserializeLog` is the throwing twin.
 */
export function parseCommitLog(value: unknown): CommitLogParseResult {
  if (!Array.isArray(value)) return { ok: false, problems: ['log must be a JSON array'] };

  const at = (index: number, raw: unknown): string => {
    const id = isPlainObject(raw) && typeof raw.id === 'string' ? `"${raw.id}"` : '(no id)';
    return `commit #${index} ${id}`;
  };

  const records: CommitRecord[] = [];
  const byId = new Map<string, number>();
  for (const [index, raw] of value.entries()) {
    const problems = recordProblems(raw);
    // ONE sentence, naming the record once and then everything wrong with it
    if (problems.length > 0) return { ok: false, problems: [`${at(index, raw)}: ${problems.join('; ')}`] };
    const stamps = citationFields(raw, false);
    if (typeof stamps === 'string') return { ok: false, problems: [`${at(index, raw)}: ${stamps}`] };
    const record = rebuildRecord(raw as Record<string, unknown>, stamps);
    const first = byId.get(record.id);
    if (first !== undefined) {
      return { ok: false, problems: [`${at(index, raw)}: duplicate id — commit #${first} already has it`] };
    }
    byId.set(record.id, index);
    records.push(record);
  }

  for (const [index, record] of records.entries()) {
    if (record.parent !== null && !byId.has(record.parent)) {
      return { ok: false, problems: [`${at(index, record)}: parent "${record.parent}" is not in the log`] };
    }
  }

  // Cycle check: walk each record's parent chain to a root. `settled` holds the
  // ids already proven to reach one, so the whole sweep stays linear.
  const settled = new Set<string>();
  for (const [index, record] of records.entries()) {
    const walked = new Set<string>();
    let cursor: CommitRecord | undefined = record;
    while (cursor !== undefined && !settled.has(cursor.id)) {
      if (walked.has(cursor.id)) {
        return { ok: false, problems: [`${at(index, record)}: its parent chain loops back to "${cursor.id}" — a commit cannot be its own ancestor`] };
      }
      walked.add(cursor.id);
      cursor = cursor.parent === null ? undefined : records[byId.get(cursor.parent)!];
    }
    for (const id of walked) settled.add(id);
  }

  return { ok: true, records };
}

/**
 * Parse a serialized log back into records, or throw a `CommitLogParseError`
 * whose message names the first bad record. See {@link parseCommitLog} for
 * what is judged and why.
 */
export function deserializeLog(json: string): CommitRecord[] {
  const result = parseCommitLog(JSON.parse(json));
  if (!result.ok) throw new CommitLogParseError(result.problems);
  return result.records;
}
