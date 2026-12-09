import type { Actor } from '../../cause/index.js';
import type { AgentCallIdentity, StatedApproval } from '../../log/index.js';
import type { InteractionSession, ProposeChartResult } from '../../session/index.js';
import type { VizPortRefusal } from '../port.js';
import type { VizProposeChartResult } from './results.js';

export function proposeChartCall(session: InteractionSession, source: Actor) {
  /**
   * Route `propose_chart` (RP-3). Fire-time validates the payload (Mode B) then
   * runs the governed pipeline. The result is LEAN — the ledger status + the
   * honest untested-hypothesis marker, never the spec echoed back (the agent
   * already sent it; whats_here later lists the chart, the host renders it).
   * A gate refusal comes back as the typed gap the agent reads and repairs.
   *
   * `commitId`, not the commit: the spec-registration commit's VALUE is the
   * spec payload, so handing the record back would echo the spec after all.
   * The id alone is what a reader needs — it is the MOMENT the claim was made,
   * the same one `whats_here.charts[].commitId` carries, and the anchor a reply
   * cites or a person seeks to. Without it a proposal was the one act on this
   * surface that landed a commit and told nobody which.
   */
  async function callProposeChart(args: Record<string, unknown>, agentCall?: AgentCallIdentity, correlationId?: string, approved: { readonly approval?: StatedApproval } = {}): Promise<VizProposeChartResult | VizPortRefusal> {
    if (typeof args['id'] !== 'string') {
      return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'propose_chart requires a string id' };
    }
    if (args['spec'] === null || typeof args['spec'] !== 'object' || Array.isArray(args['spec'])) {
      return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'propose_chart requires spec to be a Vega-Lite spec object' };
    }
    const claim = typeof args['rationale'] === 'string' ? args['rationale'] : undefined;
    const result: ProposeChartResult = await session.proposeChart(
      { id: args['id'], spec: args['spec'], ...(claim !== undefined ? { claim } : {}), ...(correlationId !== undefined ? { correlationId } : {}) },
      // who approved the proposal, when the host stated it at the land: never read from the arguments
      { as: source, ...(agentCall !== undefined ? { agentCall } : {}), ...approved },
    );
    if (!result.ok) return { ok: false, gap: result.gap };
    return {
      ok: true,
      chartId: result.chartId,
      viewId: result.view.viewId,
      commitId: result.commit.id,
      claim: result.view.claim,
      authoredBy: result.view.authoredBy,
      ledgered: true,
      tested: result.hypothesis.tested,
      ledgerStep: result.fdrStep.step,
      fdrStep: result.fdrStep,
    };
  }
  return callProposeChart;
}
