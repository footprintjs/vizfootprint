import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import type { UndoOperation } from '../../orderedHistory/undo/operation.js';
import { pointSource } from '../../noteCitation/read.js';
import { approvalOf, type Approved } from '../../approvedAct.js';
import { notOnePlainValue } from '../../../data/index.js';
import { isClearedSelection } from '../../../branches/fold.js';
import { copyRange, newRangeIssue } from '../../../data/rangeEnd.js';
import type { DispatchVerb } from '../../../def/types.js';
import { frameScaleOf, unaddressableClause, unaddressableValueRefusal } from '../../../encoding/index.js';
import { stampCause } from '../../stampCause.js';
import { probeClause } from '../../wire.js';
import { RESERVED_PROBE_FIELDS } from '../../namespaces.js';
import { bindPointAppend } from '../../pointApproval/native.js';
import type { DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { RANGE_END_NAMES } from './range.js';
import { landRecord, withPublication, notifyAdapter } from '../changes/publication.js';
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

export async function doProbe(session: LiveSession,
  viewId: string,
  field: string,
  value: unknown,
  kind: 'point' | 'interval' | 'match',
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  undo?: UndoOperation,
  asOf?: string,
  approved?: Approved,
): Promise<DispatchResult> {
  return withPublication(session, kind === 'interval' ? 'filter' : 'select', async (publication) => {
    const verb: DispatchVerb = kind === 'interval' ? 'filter' : 'select';
    // 1. the view must be declared (R14: needs-view) — a layer address names a declared layer of one.
    if (!holdsView(session, viewId)) {
      return reject(session, verb, intent, missingView(session, verb, viewId), as);
    }
    // 2. the view's own door (R14): what it DECLARES (`guard-failed`) and whether the table it draws is
    //    here yet (`needs-act`) — one guard, and it says which code it is refused under.
    const takesBack = takesBackPick(session, viewId, field, value); // then nothing about the data is asked (steps 3 and 3c)
    const guard = probeGuard(session, viewId, kind, takesBack);
    if (guard) return reject(session, verb, intent, session.gapLedger.file(guard.code, verb, guard.detail, viewId), as);
    // 2b. a probe may not target a reserved session field (R6: keep the log's
    //     test-analog channel uncorruptible by an ordinary select/filter).
    if (RESERVED_PROBE_FIELDS.has(field)) {
      return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `field "${field}" is reserved by the session and cannot be selected on`, field), as);
    }
    // 2b'. A RANGE IS READ ONCE, AS DATA (`../../../data/rangeEnd.ts` · `copyRange`): every later step reads the
    //      plain COPY, and the copy is what the record keeps — a Proxy or a getter cannot be judged as one
    //      range and kept as another, and a getter that throws is a refusal, never a rejected dispatch. Its
    //      ends are judged by the one rule for two ends at 3d, once the column has had its say.
    if (kind === 'interval' && value !== null) {
      const copied = copyRange(value, RANGE_END_NAMES);
      if (!copied.ok) return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `${verb} on "${field}": ${copied.issue}`, field), as);
      value = copied.range;
    }
    // 2c. what the clause compares the column with is ONE PLAIN VALUE each. Anything else — an array
    //     as a point's value above all — has no single literal: the recorded SQL used to carry its
    //     text unquoted, and the rows it kept were not the rows that SQL names.
    const unplain = notOnePlainValue(kind, value);
    if (unplain !== null) return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `${verb} on "${field}": ${unplain}`, field), as);
    // 3. the field must be a column VISIBLE on this branch (R14: needs-column /
    //    needs-backend-data). A materialized column absent from the cursor's
    //    branch fold is honestly `needs-column` here — branch isolation.
    const table = tableFor(session, viewId); // a layer's own table; the default for a view
    const cols = await effectiveColumnsOf(session, table);
    if (!takesBack) {
      if ('rejected' in cols) {
        return reject(session, verb, intent, session.gapLedger.file('needs-backend-data', verb, cols.rejected, field), as);
      }
      const column = cols.find((c) => c.name === field);
      if (column === undefined) {
        return reject(session, verb, intent, missingColumn(session, verb, field, table, cols), as);
      }
      // 3c. …AND THE VALUES MUST BE ABLE TO ADDRESS IT. A clause of the wrong quantity keeps no row, and
      //     until this step it LANDED: a drag across a band drawn over a column of numbers emitted a set
      //     of SPELLINGS, the door took it, the commit went on the record and every picture emptied — 4
      //     commits before the drag and 5 after, the refusal ledger unchanged, 185 marks in force and
      //     then 0. A landed clause that kept nothing is worse than a refusal AND worse than the dead
      //     gesture it replaced, because the record now claims the question was answered. So it is
      //     refused BY NAME, under a code an agent can branch on, with the column and what it was
      //     handed (`unaddressableClause` / `unaddressableValueRefusal`, `../../../encoding/frame.ts` — the
      //     value-level tier of law 13, whose own interval sentence this quotes verbatim). The scale is
      //     the column's own through `frameScaleOf`, never re-derived; a type nothing folds from, and a
      //     column folded as CATEGORIES (whose fold names every cell it meets, so a column reported as
      //     text may honestly hold numbers), are not judged at all — refused on evidence, never on
      //     ignorance. The chart tier lands the column's own values now (`slotValues`,
      //     `vizfootprint/ui/primitives`), so this fence is what the NEXT one meets.
      const scale = frameScaleOf(column.type);
      const unaddressable = unaddressableClause(kind, value, scale);
      if (unaddressable !== null) {
        // `scale` is defined here by construction: `unaddressableClause` answers null for an unfolded one
        return reject(session, verb, intent, session.gapLedger.file('unaddressable-value', verb, unaddressableValueRefusal(`view "${viewId}"`, field, kind, scale!, unaddressable.delivered), field), as);
      }
    }
    // 3d. THE RULE FOR A NEW ACT'S TWO ENDS (`../../../data/rangeEnd.ts` · `newRangeIssue`): finite numbers or
    //     documented moments, one kind, the low end not above the high end — the rule the agent's admission
    //     asks too. A STORED range (a replay, a restore) is never asked this; it is read as it was written
    //     (`readStoredRange`). After 3c, so an end of the wrong kind for its column keeps that sentence.
    const unruly = kind === 'interval' && value !== null ? newRangeIssue(value, RANGE_END_NAMES) : null;
    if (unruly !== null) return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `${verb} on "${field}": ${unruly}`, field), as);
    publication.judged();
    // 3b. the clause TRAVELS the relations its edges carry, BEFORE the commit is written (`travelFor`): an engine
    //     read, like step 3's, that cannot fail the act — a refusal is filed beside it. Nothing to travel for a clear.
    const landing = isClearedSelection({ kind, value }) ? null : await travelFor(session, viewId, probeClause(kind, field, value), verb);
    // 4. land the cause-tagged clause commit (commit-on-intent) + update the active filter set.
    //    Parent is the CURSOR: a probe from a past cursor branches (R8 branch-on-act). A named position is
    //    judged again here, with nothing awaited before the commit: the reads above may have let another act land.
    const moved = heldGuard(session, verb, viewId, asOf, publication.readAt, intent, as);
    if (moved !== null) return moved;
    const stamped = stampCause(cause, verb, as);
    const { record, clause } = publication.commit(bindPointAppend(session, cause, {
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: nextId(session),
      parent: session._cursor,
      ...(correlationId !== undefined ? { correlationId } : {}),
      viewId,
      ...(session.recordNoteCitations && (kind === 'point' || session.recordNoteGroups) && value !== null
        && { pointSource: pointSource(session, tableFor(session, viewId)) }),
      actorMeta: metaFor(session, viewId), // a layer lands as its own source under its address
      kind,
      field,
      value,
      cause: stamped,
    }), ({ record, clause }) => notifyAdapter(session, viewId, clause, verb, record.id));
    if (undo) landRecord(session, record, undo);
    else session.landed(record);
    if (landing === null) {
      if (record.cause.revertOf === undefined && record.cause.replacedBy === undefined) noteCleared(session, viewId, record.id); // an undo takes the selection back, it does not "clear" it; nor does a clear that makes room for a saved picture
      session.activeFilters.delete(viewId);
      session.activeFilterCommits.delete(viewId); // a cleared selection is no longer an input dependency
    } else {
      session.clearedFilters.delete(viewId);
      // THE LIVE CLAUSE IS THE RECORD'S. The travel above judged the probe over the DISPATCHER's own
      // value (a match's `values` array, an interval's `range` pair), and the log has since copied
      // and deep-frozen it into `record.value`. Keeping the probe's clause would keep the caller's
      // array: a `push` after the act moved the live selection while the record stood still (pinned
      // in matchSelect.test.ts), and the memory engine's set, built once per array (`predicate.ts` ·
      // `membershipOf`), would then read one thing while `resolvePredicateSQL` re-read another. The
      // seek/fold path (`rebuildFold`'s live-clause ternary) builds from the record; so does this.
      session.activeFilters.set(viewId, probeClause(kind, field, record.value));
      session.activeFilterCommits.set(viewId, record.id); // a superseded select on the same view drops out here
      noteTravel(session, record.id, landing.travel); // what the clause became elsewhere, keyed like the commit that landed it
    }
    // R3 inbound: hand the resolved clause to a mounted adapter to re-render.
    // OUTBOUND — after the act, and unable to fail it (see notifyAdapter).

    return { ok: true, verb, intent, commit: record };
  });
}
