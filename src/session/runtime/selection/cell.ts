import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import { approvalOf, type Approved } from '../../approvedAct.js';
import { cellFieldLabel, type CellClause } from '../../../data/index.js';
import { copyCellValues, newRangeIssue } from '../../../data/rangeEnd.js';
import type { DispatchVerb } from '../../../def/types.js';
import { stampCause } from '../../stampCause.js';
import { RESERVED_PROBE_FIELDS } from '../../namespaces.js';
import type { CellValues, DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { RANGE_END_NAMES } from './range.js';
import { withPublication, notifyAdapter } from '../changes/publication.js';
import { heldGuard } from '../changes/guards.js';
import { noteCleared } from '../changes/clear.js';
import { nextId } from '../changes/id.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { holdsView, tableFor, metaFor } from '../read/views.js';
import { noteTravel } from '../relations/versions.js';
import { travelFor } from '../relations/fold.js';
import { probeGuard } from '../actions/capabilities.js';
import { takesBackPick } from './takeBack.js';
import { missingView, missingColumn, reject } from '../changes/refusal.js';

/**
 * The CELL probe (D30): one heatmap-cell gesture selects on TWO fields at
 * once and lands ONE cause-tagged commit whose predicate is the AND of both
 * sides — the ruling is one gesture = one commit, never two
 * correlationId-linked ones. Rides the `select` verb (mandatory-analytical;
 * the vocabulary stays at 8 verbs) and the SAME fold key
 * (`selection:${viewId}`, last-wins per view), so branching / compare /
 * time-travel machinery is untouched by construction. `values: null`
 * clears the cell exactly like a cleared interval.
 */
export async function doCellProbe(session: LiveSession,
  viewId: string,
  fields: readonly [string, string],
  values: CellValues,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  asOf?: string,
  approved?: Approved,
): Promise<DispatchResult> {
  return withPublication(session, 'select', async (publication) => {
    const verb: DispatchVerb = 'select';
    // 1. the view must be declared (R14: needs-view) — a layer address names a declared layer of one.
    if (!holdsView(session, viewId)) {
      return reject(session, verb, intent, missingView(session, verb, viewId), as);
    }
    // 2. the view's own door (R14, the two codes of `probeGuard`) — a cell must be a
    //    DECLARED emission kind (the classic charts honestly do not emit cells).
    const takesBack = fields.every((field) => takesBackPick(session, viewId, field, values)); // then nothing about the data is asked (step 3)
    const guard = probeGuard(session, viewId, 'cell', takesBack);
    if (guard) return reject(session, verb, intent, session.gapLedger.file(guard.code, verb, guard.detail, viewId), as);
    // 2b. a cell is a TWO-field gesture — the same field twice is almost
    //     certainly a caller bug, refused honestly rather than landing a
    //     double constraint that looks like a heatmap cell but is not one.
    if (fields[0] === fields[1]) {
      return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `a cell selects on two DIFFERENT fields — got "${fields[0]}" twice`, fields[0]), as);
    }
    // 2c. neither side may target a reserved session field (R6, both sides).
    for (const field of fields) {
      if (RESERVED_PROBE_FIELDS.has(field)) {
        return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `field "${field}" is reserved by the session and cannot be selected on`, field), as);
      }
    }
    // 2d. THE CELL IS READ ONCE, AS DATA (`../../../data/rangeEnd.ts` · `copyCellValues`, the filter door's
    //     `copyRange` for two sides): each side is one plain value or a [low, high] pair of ends, read once
    //     into a plain COPY — what every later step judges, and what the record keeps. A getter, a Proxy
    //     trap or a revoked Proxy is a refusal in words, never a rejected dispatch.
    if (values !== null) {
      const copied = copyCellValues(values, RANGE_END_NAMES);
      if (!copied.ok) return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `select on "${cellFieldLabel(fields)}": ${copied.issue}`, fields[0]), as);
      const sides = copied.values as NonNullable<CellValues>;
      values = sides;
      // 2e. a range side meets the rule for a NEW act's two ends (`newRangeIssue`) here, in words
      for (const [at, side] of sides.entries()) {
        const unruly = Array.isArray(side) ? newRangeIssue(side, RANGE_END_NAMES) : null;
        if (unruly !== null) return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `select on "${cellFieldLabel(fields)}": the ${at === 0 ? 'x' : 'y'} side: ${unruly}`, fields[at]!), as);
      }
    }
    // 3. BOTH fields must be columns VISIBLE on this branch (R14: needs-column
    //    / needs-backend-data) — the doProbe guard, applied to each side.
    const table = tableFor(session, viewId); // a layer's own table; the default for a view
    const cols = await effectiveColumnsOf(session, table);
    if (!takesBack) {
      if ('rejected' in cols) {
        return reject(session, verb, intent, session.gapLedger.file('needs-backend-data', verb, cols.rejected, fields[0]), as);
      }
      for (const field of fields) {
        if (!cols.some((c) => c.name === field)) {
          return reject(session, verb, intent, missingColumn(session, verb, field, table, cols), as);
        }
      }
    }
    publication.judged();
    // 3b. the cell TRAVELS the relations its edges carry, before the commit — the point door's step, the same law
    const landing = values === null ? null : await travelFor(session, viewId, { kind: 'cell', fields: [fields[0], fields[1]], value: values } satisfies CellClause, verb);
    // 4. land ONE cause-tagged compound commit (commit-on-intent). Parent is
    //    the CURSOR: a cell select from a past cursor branches (R8), like doProbe. A named position is judged
    //    again here, as doProbe judges it.
    const moved = heldGuard(session, verb, viewId, asOf, publication.readAt, intent, as);
    if (moved !== null) return moved;
    const stamped = stampCause(cause, verb, as);
    const { record, clause } = publication.commit({
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: nextId(session),
      parent: session._cursor,
      ...(correlationId !== undefined ? { correlationId } : {}),
      viewId,
      actorMeta: metaFor(session, viewId), // a layer lands as its own source under its address
      kind: 'cell',
      field: cellFieldLabel(fields), // display-only joint label; the pair is authoritative
      fields: [fields[0], fields[1]],
      value: values,
      cause: stamped,
    }, ({ record, clause }) => notifyAdapter(session, viewId, clause, verb, record.id));
    session.landed(record);
    if (landing === null) {
      if (record.cause.revertOf === undefined && record.cause.replacedBy === undefined) noteCleared(session, viewId, record.id); // an undo takes the selection back, it does not "clear" it; nor does a clear that makes room for a saved picture — the same rule as the point door
      session.activeFilters.delete(viewId); // a cleared cell releases the view's filter
      session.activeFilterCommits.delete(viewId);
    } else {
      session.clearedFilters.delete(viewId); // a live cell speaks for itself: nothing cleared is remembered beside it
      // the record's own (copied, frozen) pair, never the dispatcher's — the point door's rule, and the fold path's shape
      session.activeFilters.set(viewId, { kind: 'cell', fields: [fields[0], fields[1]], value: record.value as CellClause['value'] });
      session.activeFilterCommits.set(viewId, record.id);
      noteTravel(session, record.id, landing.travel);
    }
    // R3 inbound: hand the resolved clause to a mounted adapter to re-render.
    // OUTBOUND — after the act, and unable to fail it (see notifyAdapter).

    return { ok: true, verb, intent, commit: record };
  });
}
