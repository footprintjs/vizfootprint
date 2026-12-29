import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity, CommitRecord } from '../../../log/index.js';
import { approvalOf, type Approved } from '../../approvedAct.js';
import type { ResolvedColumn } from '../../../data/index.js';
import { refuses, type Bindings } from '../../../encoding/index.js';
import { PublicationScope } from '../../publicationScope.js';
import { stampCause } from '../../stampCause.js';
import { followSentence } from '../../effectiveEncodings.js';
import { encodingViewId } from '../../namespaces.js';
import { ENCODING_SET_FIELD } from '../../../branches/index.js';
import type { DispatchResult, RefusalGap } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication } from '../changes/publication.js';
import { heldGuard } from '../changes/guards.js';
import { noteFoldCommits } from '../navigation/lineage.js';
import { nextId } from '../changes/id.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { sessionPlace, holdsView } from '../read/views.js';
import { missingView, missingColumn, reject, refusalGap } from '../changes/refusal.js';
import { resolveEncodings, judgeBindings } from '../read/encodings.js';

/**
 * `reencode` — rebind a view's visual CHANNEL to a different data field (the
 * 8th dispatch verb; SPEC Q6, orchestrator-adjudicated). A state-changing
 * transition, same class as `doProbe`: one cause-tagged commit, parented at
 * the cursor (R8 branch-on-act), folded by `rebuildFold` on `seek`.
 *
 * Lands under the `encoding:${viewId}` synthetic identity (mirrors
 * `doAnnotate`'s `annotation:${actor}` / `declareAnalysis`'s `analysis:${id}`
 * pattern above) rather than a new `CommitRecord.kind` — `field` carries the
 * CHANNEL, `value` carries the target field name, both plain strings.
 */
/**
 * The guards every reencode shares: a declared view with an encoding
 * surface, channels it declares, columns visible on this branch. Returns the
 * branch-scoped columns (the validator's facets come from them) or the gap.
 */
export async function reencodeGuards(session: LiveSession, viewId: string, pairs: readonly (readonly [string, string])[]): Promise<{ readonly cols: readonly ResolvedColumn[] } | { readonly gap: RefusalGap }> {
  // 1. the view must be declared (R14: needs-view).
  if (!holdsView(session, viewId)) {
    return { gap: missingView(session, 'reencode', viewId) };
  }
  // 1b. a LAYER's bindings are declared on the layer and stay so in this version: the encoding fold
  //     (initial seeds, fits, effective, follows) is per VIEW. The frame now folds shared scales, but
  //     RE-ENCODING one layer of a frame is still its own packet (../../../def/README.md, "The frame",
  //     not-in-this-version) — a rebind would have to move the frame's domain with it.
  if (sessionPlace(session, viewId)!.layer !== undefined) {
    return { gap: session.gapLedger.file('guard-failed', 'reencode', `"${viewId}" is a layer — its bindings are declared on the layer and cannot be re-encoded; reencode names the view`, viewId) };
  }
  // 2. the view must declare an encoding surface at all (R14: guard-failed —
  //    never guess a channel vocabulary for an undeclared chart kind).
  const decl = session.runtime.views.get(viewId)!.encoding;
  if (!decl) {
    return { gap: session.gapLedger.file('guard-failed', 'reencode', `view "${viewId}" declares no encoding surface`, viewId) };
  }
  if (pairs.length === 0) {
    return { gap: session.gapLedger.file('guard-failed', 'reencode', `a binding set for "${viewId}" names no channel`, viewId) };
  }
  // 3. every channel must be valid for this view's declared chart kind (R14: guard-failed).
  for (const [channel] of pairs) {
    if (!decl.channels.includes(channel)) {
      return {
        gap: session.gapLedger.file('guard-failed', 'reencode', `view "${viewId}" (${decl.chartKind}) has no "${channel}" channel — valid: ${decl.channels.join(', ')}`, channel),
      };
    }
  }
  // 4. every field must be a column VISIBLE on this branch (R14: needs-column /
  //    needs-backend-data) — branch-scoped, same guard as doProbe step 3: a
  //    materialized column absent from the cursor's fold honestly gap-rejects.
  const cols = await effectiveColumnsOf(session, session.defaultTable);
  if ('rejected' in cols) {
    return { gap: session.gapLedger.file('needs-backend-data', 'reencode', cols.rejected, pairs[0]![1]) };
  }
  for (const [, field] of pairs) {
    if (!cols.some((c) => c.name === field)) {
      return { gap: missingColumn(session, 'reencode', field, session.defaultTable, cols) };
    }
  }
  // 5. a channel this view FOLLOWS belongs to the edge (encoding links): its own rebind is refused with the sentence that names the edge
  const followed = resolveEncodings(session, session.runtime.encoding.facetsOf(session.defaultTable, cols)).get(viewId)!.followed; // the view has a surface (step 2)
  for (const [channel] of pairs) {
    const f = followed[channel];
    if (f !== undefined) return { gap: session.gapLedger.file('guard-failed', 'reencode', followSentence(viewId, channel, f), channel) };
  }
  return { cols };
}

/** Land one `encoding:` commit (single channel, or the `*`-marked binding set) and fold it live. */
export function landEncoding(session: LiveSession, publication: PublicationScope, viewId: string, field: string, value: unknown, next: Bindings, cause: Cause, as: Actor | undefined, correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): CommitRecord {
  const stamped = stampCause(cause, 'reencode', as);
  const { record } = publication.commit({
    ...(agentCall !== undefined ? { agentCall } : {}),
    ...approvalOf(approved),
    id: nextId(session),
    parent: session._cursor, // R8 branch-on-act: a reencode from a past cursor branches, exactly like doProbe
    ...(correlationId !== undefined ? { correlationId } : {}),
    viewId: encodingViewId(viewId),
    // STABLE source identity (BR-1 root-cause fix): `encoding:${viewId}` is
    // ONE registry source shared by every reencode of the view, so its meta
    // must not vary by actor — an actor-dependent meta made the SECOND
    // actor's reencode (or an undo/bring-over executed by another actor)
    // throw SourceRegistryError. WHO acted lives in the cause (requestedBy),
    // exactly as doProbe does with the view's declared meta above.
    actorMeta: session.runtime.views.get(viewId)!.meta,
    kind: 'point',
    field,
    value,
    cause: stamped,
  });
  session.landed(record);
  session.activeEncodings.set(viewId, Object.freeze({ ...(session.activeEncodings.get(viewId) ?? {}), ...next }));
  noteFoldCommits(session, session.activeEncodingCommits, viewId, Object.keys(next), record.id); // R4: live, for the same reason activeFilterCommits is — a fold only right after a seek is not a fold
  return record;
}

export async function doReencode(session: LiveSession,
  viewId: string,
  channel: string,
  field: string,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  approved?: Approved,
): Promise<DispatchResult> {
  return withPublication(session, 'reencode', async (publication) => {
    const guarded = await reencodeGuards(session, viewId, [[channel, field]]);
    if ('gap' in guarded) return reject(session, 'reencode', intent, guarded.gap, as);
    // 5. the encoding plane's ONE validator (src/encoding): the channel's
    //    requirement, the built-in absence law and the def's business rules,
    //    judged on the RESULTING bindings (so a two-column rule sees the whole
    //    chart) and against the other views' bindings (dashboard scope). A
    //    refusal is a gap with the sentence — the same sentence the build door
    //    throws and the picker greys with. Under the coerce policy a named
    //    coercer may take the binding instead; the coercion rides the result.
    const judged = judgeBindings(session, viewId, { ...session.viewEncodings(viewId), [channel]: field }, [channel], guarded.cols);
    if (refuses(judged)) return reject(session, 'reencode', intent, refusalGap(session, judged, field), as);
    publication.judged();
    // 6. land ONE cause-tagged commit (commit-on-intent). An approval's position is judged again here, with
    //    nothing awaited before the commit: the reads above may have let another act land.
    const moved = heldGuard(session, 'reencode', viewId, approved?.asOf, publication.readAt, intent, as);
    if (moved !== null) return moved;
    const record = session.landEncoding(publication, viewId, channel, field, { [channel]: field }, cause, as, correlationId, agentCall, approved);
    return { ok: true, verb: 'reencode', intent, commit: record, reencoded: { viewId, channel, field }, ...(judged.length > 0 ? { coerced: judged } : {}) };
  });
}

/**
 * Several channels in ONE act (encoding plane): judged as a whole — a swap
 * never passes through an illegal middle state — and landed as ONE commit
 * (`field` = the `*` marker, `value` = the map), which folds into one key per
 * channel so undo restores every channel and compare sees each.
 */
export async function doReencodeSet(session: LiveSession,
  viewId: string,
  bindings: Readonly<Record<string, string>>,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  approved?: Approved,
): Promise<DispatchResult> {
  return withPublication(session, 'reencode', async (publication) => {
    const pairs = Object.entries(bindings).map(([channel, field]) => [channel, field] as const);
    if (pairs.some(([, field]) => typeof field !== 'string')) {
      return reject(session, 'reencode', intent, session.gapLedger.file('guard-failed', 'reencode', `a binding set maps every channel to a column name`, viewId), as);
    }
    const guarded = await reencodeGuards(session, viewId, pairs);
    if ('gap' in guarded) return reject(session, 'reencode', intent, guarded.gap, as);
    const judged = judgeBindings(session, viewId, { ...session.viewEncodings(viewId), ...bindings }, Object.keys(bindings), guarded.cols);
    if (refuses(judged)) return reject(session, 'reencode', intent, refusalGap(session, judged, viewId), as);
    publication.judged();
    // an approval's position, judged again just before the commit (`doReencode`, step 6)
    const moved = heldGuard(session, 'reencode', viewId, approved?.asOf, publication.readAt, intent, as);
    if (moved !== null) return moved;
    const record = session.landEncoding(publication, viewId, ENCODING_SET_FIELD, { ...bindings }, bindings, cause, as, correlationId, agentCall, approved);
    return { ok: true, verb: 'reencode', intent, commit: record, reencoded: { viewId, bindings }, ...(judged.length > 0 ? { coerced: judged } : {}) };
  });
}
