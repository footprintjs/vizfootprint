import { type Actor, type Cause, validateCause } from '../../../cause/index.js';
import type { AgentCallIdentity, StatedApproval } from '../../../log/index.js';
import { parseAgentCall } from '../../../log/agentCall.js';
import { approvalOf, readApproved } from '../../approvedAct.js';
import { ledgerRowToRecord, TEST_ANALOG_FIELD, type HypothesisRecord, type TestAct } from '../../../fdr/index.js';
import { gateChartSpec } from '../../../renderer/index.js';
import { deepFreeze } from '../../../detach/index.js';
import { messageOf } from '../../gapLedger.js';
import { CHART_FIELD, chartViewId } from '../../namespaces.js';
import type { ChartHypothesis, ChartView, GapCode, ProposeChartInput, ProposeChartResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication } from '../changes/publication.js';
import { offerStamp, movedSince, movedFrom } from '../changes/guards.js';
import { nextId } from '../changes/id.js';
import { effectiveColumnsOf } from '../read/columns.js';

// ── proposeChart (RP-3: ledger-gated agent-authored charts) ──────────────────

/**
 * The agent-authored charts registered THIS SESSION — deliberately NOT
 * branch-scoped, and the reason is the FDR ledger beside it.
 *
 * A proposal spends multiplicity budget the moment it is made, and this
 * library's standing law is that the ledger counts every test a walker ran,
 * archived paths included ("parking a path must not destroy the statistics",
 * TL-1). A chart IS a ledgered claim: `ledgered: true`, `ledgerStep: n`. If
 * `charts()` hid a chart when you walked to another path, the ledger would
 * still be charging you for a claim you could no longer see — which is the
 * one shape of dishonesty the FDR surface exists to prevent. So the register
 * sits on the same side of the line as `_ledger` and `gapLedger`: a
 * session-local record of what this walker did, not a fold of the trace.
 *
 * Two consequences are stated rather than hidden. A chart proposed on a path
 * you have left still renders (its spec is branch-independent; only its
 * CLAIM was made at a moment, and `view.commitId` names that moment for
 * anyone who wants to check). And a replay of the log rebuilds no charts at
 * all, which is why `adoptPath` skips a chart commit and says so: a proposal
 * is re-proposed, never replayed. See `../../README.md`, law 5.
 */
export function charts(session: LiveSession): readonly ChartView[] {
  return [...session._charts.values()];
}

export async function proposeChart(session: LiveSession, input: ProposeChartInput, opts: { as?: Actor; agentCall?: AgentCallIdentity; approval?: StatedApproval } = {}): Promise<ProposeChartResult> {
  return withPublication(session, 'proposeChart', async (publication) => {
    const identity = parseAgentCall(opts.agentCall, { optional: true });
    if (!identity.ok) return { ok: false, gap: session.gapLedger.file('guard-failed', 'proposeChart', identity.detail, input.id) };
    const agentCall = identity.identity;
    // who approved the proposal, as the host states it beside it (`../../approvedAct.ts`): on both commits it lands
    const stated = readApproved(opts.approval);
    if (!stated.ok) return { ok: false, gap: session.gapLedger.file('guard-failed', 'proposeChart', stated.detail, input.id) };
    const approved = stated.approved;
    // a position the approver was shown: judged here and again below, with nothing awaited before the two commits
    const elsewhere = (): ProposeChartResult | undefined => approved?.asOf === undefined || approved.asOf === offerStamp(session)
      ? undefined
      : { ok: false, gap: session.gapLedger.file('stale-offer', 'proposeChart', movedSince(session, approved.asOf), input.id) };
    /** …and the position the chart's columns were read at (`heldGuard`), once they have been read. */
    const movedUnder = (): ProposeChartResult | undefined => {
      const moved = movedFrom(session, publication.readAt);
      return moved === undefined ? undefined : { ok: false, gap: session.gapLedger.file('stale-offer', 'proposeChart', moved, input.id) };
    };
    const movedAtDoor = elsewhere();
    if (movedAtDoor !== undefined) return movedAtDoor;
    const { id, spec, correlationId } = input;
    const as = opts.as;
    const file = (code: GapCode, detail: string, target?: string): ProposeChartResult => ({
      ok: false,
      gap: session.gapLedger.file(code, 'proposeChart', detail, target),
    });

    // 0. the id must be a usable, unique handle (a re-used id would collide the view/ledger row).
    if (typeof id !== 'string' || id.trim().length === 0) {
      return file('chart-invalid-spec', 'chart id must be a non-empty string', typeof id === 'string' ? id : '');
    }
    if (session._charts.has(id)) {
      return file('chart-hypothesis-rejected', `a chart with id "${id}" was already proposed — pick a fresh id`, id);
    }

    // 1 + 2. schema-valid → capability-check, via the pure runtime-free shape
    //        gate (no Vega-Lite in the library; the bridge shares this gate).
    const gate = gateChartSpec(spec);
    if (!gate.ok) {
      const code: GapCode =
        gate.reason === 'invalid-spec'
          ? 'chart-invalid-spec'
          : gate.reason === 'unsupported-composition'
            ? 'chart-unsupported-composition'
            : 'chart-transforms-not-owned';
      return file(code, gate.detail, id);
    }

    // 3. hypothesis grounding: the chart CLAIMS a relationship over the fields it
    //    encodes — those must be REAL, branch-visible columns, else the claim is
    //    over nothing. A rejected hypothesis the agent reads back and repairs.
    const cols = await effectiveColumnsOf(session, session.defaultTable);
    if ('rejected' in cols) return file('needs-backend-data', cols.rejected, id);
    const fields = gate.facts.encodedFields;
    if (fields.length === 0) {
      return file('chart-hypothesis-rejected', 'the chart encodes no data field — it makes no claim to ledger', id);
    }
    const known = new Set(cols.map((c) => c.name));
    const missing = fields.filter((f) => !known.has(f));
    if (missing.length > 0) {
      return file(
        'chart-hypothesis-rejected',
        `the chart claims a relationship over column(s) absent from "${session.defaultTable}": ${missing.join(', ')}`,
        missing.join(', '),
      );
    }

    // ── every gate passed: register the hypothesis in the LORD++ ledger BEFORE it renders ──
    // A chart is AGENT-computed (not system): keep `computedBy` as authored,
    // UNLIKE `analyze` (which R1-forces 'system'). validateCause is the R12 gate.
    const validated = validateCause(input.cause ?? { requestedBy: as ?? session.defaultActor, computedBy: as ?? session.defaultActor });
    const requestedBy: Actor = as ?? validated.requestedBy;
    const computedBy: Actor = as ?? validated.computedBy;
    const stamped: Cause = { requestedBy, computedBy, ...(validated.intent !== undefined ? { intent: validated.intent } : {}) };
    const claim = typeof input.claim === 'string' && input.claim.length > 0 ? input.claim : `${fields.join(' vs ')} reveals a relationship`;

    // The spec's wire form is rendered HERE, while this is still a judgement
    // and nothing has moved. `gateChartSpec` judges the spec's SHAPE, not
    // whether it can be written down: a spec carrying a BigInt, or a reference
    // back to itself, passes every gate above and then makes `JSON.stringify`
    // throw. That throw used to happen BETWEEN the two commits this act lands —
    // after the FDR ledger had spent a step and the `pValue` hypothesis commit
    // was already history — leaving a chart that half-exists: a ledgered claim,
    // on the trace, for a chart with no spec and no view. Refused up here, the
    // act simply does not happen.
    let payload: string;
    try {
      payload = JSON.stringify({ spec, claim, authoredBy: computedBy });
    } catch (error) {
      return file('chart-invalid-spec', `the chart spec cannot be written to the trace — it must be plain JSON: ${messageOf(error)}`, id);
    }
    // the columns were read from the engine above, so another act may have landed meanwhile
    const movedSinceDoor = elsewhere() ?? movedUnder();
    if (movedSinceDoor !== undefined) return movedSinceDoor;

    publication.judged();
    // (a) the ledgered hypothesis — an UNTESTED visual claim entered at p = 1.0:
    //     it COSTS multiplicity budget (an agent cannot fish charts for free) but
    //     can never be a discovery (reject is always false at p=1). Landed as a
    //     `pValue` commit so `hypothesisRecordsFromLog` re-derives it on replay.
    const hRecord: HypothesisRecord = { hypothesisId: correlationId ?? id, pValue: 1, timestamp: ++session.testClock };
    const fdrStep = session.fdrStepper.step(hRecord);
    session._ledger.push(deepFreeze(fdrStep)); // an audit row is finished when it lands (see the other push site)
    const { record: hypothesisCommit } = publication.commit({
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: nextId(session),
      parent: session._cursor, // R8 branch-on-act: proposing from a past cursor branches first
      ...(correlationId !== undefined ? { correlationId } : {}),
      viewId: chartViewId(id),
      actorMeta: { actor: computedBy },
      kind: 'point',
      field: TEST_ANALOG_FIELD,
      // ONE shape on this lane, for every writer of it: the act, and the
      // p-value it entered at. A chart's act is the chart, read over the table
      // its claim was judged against just above.
      value: { id, table: session.defaultTable, pValue: 1, ...ledgerRowToRecord(fdrStep) } satisfies TestAct,
      cause: stamped,
    });
    session.landed(hypothesisCommit);

    // (b) register the chart as a session view (the render source). The gated
    //     spec is stored as a JSON STRING (inert like the annotation note — the
    //     log's clause factory takes a primitive value), so it round-trips
    //     structuredClone + JSON with the rest of the log. Rendered above, in
    //     the judge phase — nothing between the two commits may throw.
    const { record: specCommit } = publication.commit({
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: nextId(session),
      parent: session._cursor,
      ...(correlationId !== undefined ? { correlationId } : {}),
      viewId: chartViewId(id),
      actorMeta: { actor: computedBy },
      kind: 'point',
      field: CHART_FIELD,
      value: payload,
      cause: stamped,
    });
    session.landed(specCommit);

    const hypothesis: ChartHypothesis = { chartId: id, claim, authoredBy: computedBy, tested: false, pValueUsed: 1, fdrStep };
    const view: ChartView = {
      chartId: id,
      viewId: chartViewId(id),
      spec,
      claim,
      authoredBy: computedBy,
      commitId: specCommit.id,
      ledgerStep: fdrStep.step,
    };
    session._charts.set(id, deepFreeze(view)); // a proposed chart is finished when it lands: `charts()` and `overview().charts` hand it out

    return { ok: true, chartId: id, view, hypothesis, commit: specCommit, fdrStep };
  });
}
