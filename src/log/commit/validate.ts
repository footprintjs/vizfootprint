import type { CommitRecord } from './record.js';
import { type AgentCallIdentity, parseAgentCall } from '../agentCall.js';
import { type Approval, parseApproval } from '../approval.js';
import { isActor, ACTORS, parseCause } from '../../cause/index.js';
import { isPairKind } from '../../data/types.js';
import { clearsCarrierProblem, clearsProblems } from '../clears.js';

/**
 * The keys a CommitRecord may carry. Anything else is smuggled, and refused.
 *
 * ADDING A FIELD TO {@link CommitRecord} MEANS ADDING IT HERE, and to
 * `recordProblems` (what makes it valid) and `rebuildRecord` (the data-only
 * rebuild). Miss this list and a log written by the new code is refused by the
 * same code reading it back; miss the rebuild and the field is silently
 * dropped on the way in.
 */
const RECORD_KEYS = new Set([
  'id', 'parent', 'correlationId', 'agentCall', 'approval', 'viewId', 'actorMeta', 'kind', 'field',
  'value', 'fields', 'clientViewIds', 'predicateSQL', 'cause', 'ts', 'data',
  'pointSource', 'bookmarkTargets', 'savedSources', 'resources', 'extents', 'clears',
]);

/**
 * The kinds a commit's wire may carry, as a total map over
 * {@link CommitRecord.kind} — so ADDING A KIND TO THAT UNION MEANS ADDING IT
 * HERE, and the compiler says so. Miss this list and a log written by the new
 * code is refused by the same code reading it back (`recordProblems`), which is
 * the RECORD_KEYS hazard one axis along.
 */
const KINDS_ON_THE_WIRE: Record<CommitRecord['kind'], true> = {
  point: true, interval: true, cell: true, match: true, neighbourhood: true,
};

const RECORD_KINDS: ReadonlySet<string> = new Set(Object.keys(KINDS_ON_THE_WIRE));

/** The result of a non-throwing log parse (mirrors L0 `parseCause`). */
export type CommitLogParseResult =
  | { ok: true; records: CommitRecord[] }
  | { ok: false; problems: string[] };

/**
 * Thrown by `deserializeLog` when a payload is not a well-formed commit log.
 * Carries every problem found with the FIRST bad record, so the message is a
 * sentence a person can act on — never a bare `throw new Error('bad log')`.
 */
export class CommitLogParseError extends Error {
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) {
    super(`invalid commit log: ${problems.join('; ')}`);
    this.name = 'CommitLogParseError';
    this.problems = problems;
  }
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

export function copyAgentCall(raw: AgentCallIdentity): AgentCallIdentity {
  const parsed = parseAgentCall(raw);
  if (!parsed.ok) throw new Error(`vizfootprint log: ${parsed.detail}`);
  return parsed.identity!;
}

/** The approval a record keeps: judged and copied by the shared rule (`../approval.ts`), or the log refuses the commit. */
export function copyApproval(raw: Approval): Approval {
  const parsed = parseApproval(raw);
  if (!parsed.ok) throw new Error(`vizfootprint log: ${parsed.detail}`);
  return parsed.approval!;
}

/** Everything wrong with ONE record's shape, in reading order. Empty = well-formed. */
export function recordProblems(raw: unknown): string[] {
  const problems: string[] = [];
  if (!isPlainObject(raw)) return ['a commit must be a plain object'];

  for (const key of Object.keys(raw)) {
    if (!RECORD_KEYS.has(key)) problems.push(`unknown key "${key}"`);
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0) problems.push('id must be a non-empty string');
  if (!('parent' in raw)) problems.push('missing parent (use null for a root commit)');
  else if (raw.parent !== null && (typeof raw.parent !== 'string' || raw.parent.length === 0)) {
    problems.push('parent must be a commit id or null');
  }
  if ('correlationId' in raw && typeof raw.correlationId !== 'string') {
    problems.push('correlationId, if present, must be a string');
  }
  if ('agentCall' in raw) {
    const identity = parseAgentCall(raw.agentCall);
    if (!identity.ok) problems.push(identity.detail);
  }
  if ('approval' in raw) {
    const approval = parseApproval(raw.approval);
    if (!approval.ok) problems.push(approval.detail);
  }
  if (typeof raw.viewId !== 'string' || raw.viewId.length === 0) problems.push('viewId must be a non-empty string');

  if (!isPlainObject(raw.actorMeta)) problems.push('actorMeta must be an object');
  else {
    const meta = raw.actorMeta;
    if (!isActor(meta.actor)) problems.push(`actorMeta.actor must be one of ${ACTORS.join('|')}`);
    if ('label' in meta && typeof meta.label !== 'string') problems.push('actorMeta.label, if present, must be a string');
    if ('does' in meta && typeof meta.does !== 'string') problems.push('actorMeta.does, if present, must be a string');
  }

  if (typeof raw.kind !== 'string' || !RECORD_KINDS.has(raw.kind)) {
    problems.push(`kind must be one of ${[...RECORD_KINDS].join('|')}`);
  }
  if (typeof raw.field !== 'string') problems.push('field must be a string');

  // `value` is the ONE field whose absence is not a refusal: JSON has no
  // `undefined`, so a commit whose value was undefined comes back with the key
  // gone. Any type is legal here — the value is inert data, like `intent`.
  const hasFields = 'fields' in raw;
  if (hasFields && !(Array.isArray(raw.fields) && raw.fields.length === 2 && isStringArray(raw.fields))) {
    problems.push('fields, if present, must be exactly two column names');
  }
  if (typeof raw.kind === 'string' && isPairKind(raw.kind) && !hasFields) {
    problems.push(`a ${raw.kind} commit needs \`fields\` — the two columns it names together`);
  }

  if (!isStringArray(raw.clientViewIds)) problems.push('clientViewIds must be an array of view ids');
  if (typeof raw.predicateSQL !== 'string') problems.push('predicateSQL must be a string');

  const cause = parseCause(raw.cause);
  if (!cause.ok) problems.push(...cause.problems.map((c) => `cause: ${c}`));

  if (typeof raw.ts !== 'number' || !Number.isFinite(raw.ts)) problems.push('ts must be a finite number');

  if ('data' in raw) {
    const data = raw.data;
    if (!isPlainObject(data) || !Object.values(data).every((v) => typeof v === 'string')) {
      problems.push('data, if present, must map table name to version string');
    }
  }
  if ('resources' in raw) {
    const resources = raw.resources;
    if (!isPlainObject(resources) || !Object.values(resources).every((v) => typeof v === 'string')) {
      problems.push('resources, if present, must map resource name to version string');
    }
  }
  if ('extents' in raw) {
    const extents = raw.extents;
    // a whole number at or above zero: an extent is a COUNT of rows, and a fraction or a negative one would bound a read to nothing anyone could have read
    if (!isPlainObject(extents) || !Object.values(extents).every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 0)) {
      problems.push('extents, if present, must map table name to a whole row count at or above zero');
    }
  }
  if ('clears' in raw) {
    const carrier = clearsCarrierProblem(raw);
    if (carrier !== undefined) problems.push(carrier);
    problems.push(...clearsProblems(raw.clears));
  }
  return problems;
}
