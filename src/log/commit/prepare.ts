import type { CauseSelectionSession } from '../log.js';
import { type CommitInput, type CommitRecord, ClauseRejectedError } from './record.js';
import { citationFields } from '../citationFields.js';
import { copyAgentCall, copyApproval } from './validate.js';
import { isPairKind } from '../../data/types.js';
import { validateCause } from '../../cause/index.js';
import { clearsCarrierProblem, clearsProblems, copyClears } from '../clears.js';
import { copyValue, deepFreeze } from '../../detach/index.js';
import { PROSE_VIEW_PREFIX } from '../proseLane.js';
import { type CauseClauseSpec, isRejection } from '../../selection/index.js';

/** Finish every fallible step before the log can append or notify a listener. */
export function prepareCommit(
  session: Pick<CauseSelectionSession, 'port' | 'registry' | 'stampData' | 'stampResources' | 'stampExtents'>,
  input: CommitInput,
  byId: ReadonlyMap<string, CommitRecord>,
  records: readonly CommitRecord[],
) {
  const stamps = citationFields(input, true);
  if (typeof stamps === 'string') throw new Error(`vizfootprint log: ${stamps}`);
  const offeredIdentity = input.agentCall;
  const identity = offeredIdentity === undefined ? undefined : copyAgentCall(offeredIdentity);
  const offeredApproval = input.approval;
  const approval = offeredApproval === undefined ? undefined : copyApproval(offeredApproval);
  // ── JUDGE ────────────────────────────────────────────────────────────────
  // An id names ONE commit — the law `parseCommitLog` keeps on the way in, kept here on
  // the way out so a log this library writes is one it can read back.
  if (byId.has(input.id)) {
    throw new Error(`vizfootprint log: commit id "${input.id}" is already on this log — an id names one commit`);
  }
  // D30, widened by packet 5: a PAIR-KIND commit (a cell's axes, a neighbourhood's
  // endpoints) carries its authoritative field PAIR; refusing an absent pair here (not
  // downstream) keeps every replica of the wire (fold, replay, adapter) free to trust
  // `fields` on any pair-kind record. It is the FIRST thing judged so the refusal
  // cannot even register a source.
  if (isPairKind(input.kind) && input.fields === undefined) {
    throw new Error(`vizfootprint log: a ${input.kind} commit needs \`fields\` — the two columns it names together`);
  }
  const cause = validateCause(input.cause); // R12 gate at the log boundary too
  // a clear of several selections names each one well, before any source is registered
  const carrier = input.clears === undefined ? undefined : clearsCarrierProblem(input);
  const clearsIssue = input.clears === undefined ? [] : [...(carrier === undefined ? [] : [carrier]), ...clearsProblems(input.clears)];
  if (clearsIssue.length > 0) throw new Error(`vizfootprint log: ${clearsIssue.join('; ')}`);
  const source = session.registry.register(input.viewId, input.actorMeta);
  const clientViewIds = input.clientViewIds ?? [input.viewId];
  const clients = clientViewIds.map((id) =>
    // client sources must be registered too; default self-client is `source`.
    id === input.viewId ? source : session.registry.require(id),
  );

  // ONE copy, used by BOTH doors. The clause the live selection keeps and
  // the record history keeps must not alias the caller's array either: a
  // caller that goes on filling its own array would otherwise be editing
  // the selection that is already standing.
  const value = copyValue(input.value);

  // Prose keeps its record value for the fold, with no data predicate for the port.
  const selectionValue = input.kind === 'point' && input.viewId.startsWith(PROSE_VIEW_PREFIX) ? null : value;
  const spec: CauseClauseSpec =
    isPairKind(input.kind)
      // `fields!` — the refusal at the top of this method already proved it
      // present; `CommitInput` is one interface rather than a discriminated
      // union, so the compiler cannot carry that proof down here.
      ? { kind: input.kind, source, fields: input.fields!, value: value as never, cause, clients }
      : { kind: input.kind, source, field: input.field, value: selectionValue as never, cause, clients };
  const clause = session.port.clause(spec);
  // WHY throw here and not in the port: a port never throws for a shape (its answer is a union); the
  // log's JUDGE phase is where a refused clause becomes an act that did not happen
  if (isRejection(clause)) throw new ClauseRejectedError(clause);
  // …and one cleared clause per selection a clear of several clears, each on its own view's source (which the
  // selection it clears registered): every view's listeners hear its clear, minted here while nothing has moved
  const cleared = (input.clears ?? []).map((c) => {
    const own = session.registry.require(c.viewId);
    const one: CauseClauseSpec = isPairKind(c.kind)
      ? { kind: c.kind, source: own, fields: c.fields!, value: null as never, cause, clients: [own] }
      : { kind: c.kind, source: own, field: c.field, value: null as never, cause, clients: [own] };
    const minted = session.port.clause(one);
    if (isRejection(minted)) throw new ClauseRejectedError(minted);
    return minted;
  });

  const data = input.data ?? session.stampData?.();
  const resourceVersions = input.resources ?? session.stampResources?.();
  const extents = input.extents ?? session.stampExtents?.();
  const record: CommitRecord = {
    id: input.id,
    parent: input.parent,
    ...(input.correlationId !== undefined && { correlationId: input.correlationId }),
    ...(identity !== undefined && { agentCall: identity }),
    ...(approval !== undefined && { approval }),
    viewId: input.viewId,
    actorMeta: source.meta,
    kind: input.kind,
    field: input.field,
    // EVERY container on the record is BUILT here, never aliased to the
    // caller's arrays/objects — so freezing the record cannot reach back and
    // freeze something the caller is still filling in. `value` matters most
    // and is easiest to miss: a multi-select hands in the array the UI is
    // holding, and without this copy the caller's own array would be frozen
    // under it the moment the commit landed.
    value,
    ...(input.fields !== undefined && { fields: [input.fields[0], input.fields[1]] as [string, string] }),
    clientViewIds: [...clientViewIds],
    // WHY String(): a cleared clause carries predicateSQL `null` (what a Mosaic clause carries as its
    // predicate), and the wire has always spelled that `"null"` — the byte every replay pin compares
    predicateSQL: String(clause.predicateSQL),
    cause,
    ts: input.ts ?? records.length,
    ...(data !== undefined && Object.keys(data).length > 0 && { data: { ...data } }),
    ...stamps,
    // absent when the def declares no resource, so a commit reads byte-identically to one written before resources existed
    ...(resourceVersions !== undefined && Object.keys(resourceVersions).length > 0 && { resources: { ...resourceVersions } }),
    // …and absent when no table declares `arrival: 'growing'`, on the same rule and for the same reason: a whole source has no extent, and inventing one would be the commit claiming what its source never declared
    ...(extents !== undefined && Object.keys(extents).length > 0 && { extents: { ...extents } }),
    ...(input.clears !== undefined && { clears: copyClears(input.clears) }),
  };
  // R8, enforced by construction: once a commit lands, it cannot be edited
  // in place. Only `commit()` ever grows `#records` (always via push, never
  // splice/assign), the array itself is private, and `records` hands out a
  // frozen snapshot of it.
  //
  // The freeze is DEEP, not one level. A one-level `Object.freeze(record)`
  // leaves `record.cause` writable — and the cause is the whole point: the
  // record of WHY. Deep means the cause, the value, the field pair, the
  // client ids, the actor meta and both version maps are all sealed.
  // `deepFreeze` walks plain objects and arrays only, so a `value` that is a
  // class instance is left as it stands (src/detach/README.md says so
  // plainly); every value this library itself commits is plain JSON.
  deepFreeze(record);
  return { record, clause, cleared };
}
