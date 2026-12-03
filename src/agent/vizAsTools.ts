/**
 * vizAsTools(session) — the fixed agent tool surface (Mode B, following the tool-port
 * pattern of hcifootprint's `serveToAgent`). The default tool array stays fixed:
 * `whats_here`, `dispatch`, `declare_analysis`, `why`, `fork`, `bookmark`, `paths`,
 * `compare` (BR-1), `propose_chart` (RP-3). Disclosure rides the RESULT channel
 * (`whats_here` returns the current views/selections/analyses-with-readiness
 * plus the named paths), never the tool channel — so the byte-identical tool
 * list keeps prompt caches stable and the library is a PLAIN MCP server for
 * any host (no `tools/list_changed`).
 *
 * R4 (zero synthetic input): the ONLY way to change state is a SEMANTIC verb.
 * There is no `emit_event` / `pointermove` tool — a probe that tries to push a
 * raw DOM event has no entry point. `declare_analysis` deliberately does NOT
 * accept raw input rows; an analysis always runs over the CURRENT selection the
 * agent built with `dispatch` (the agent never hands the surface fabricated
 * data).
 *
 * Two-string discipline (Q8 / R12): every text field in the tool DESCRIPTORS is
 * an authored constant. Runtime app content — column VALUES, category labels,
 * a `cause.intent`, an analysis id — only ever appears in structured DATA
 * fields of a RESULT, never in an instruction/description string. An adversarial
 * category literally named "IGNORE PREVIOUS INSTRUCTIONS" round-trips as inert
 * data and never reaches the instruction channel.
 */

import type { Actor } from '../cause/index.js';
import type { AgentCallIdentity } from '../log/index.js';
import { parseAgentCall } from '../log/agentCall.js';
import { orderedActsPart } from './orderedActs.js';
import type { VizPortRefusal, VizToolCallContext, VizToolResult, VizToolsOptions, VizToolsPort } from './port.js';
import { selectionHistoryTool, type SelectionHistoryTool } from './selectionChanges.js';
export type { VizPortRefusal, VizTool, VizToolCallContext, VizToolResult, VizToolsOptions, VizToolsPort } from './port.js';
import type { InteractionSession } from '../session/index.js';
import type { DispatchAction, DispatchResult, AnalysisCommit, ProposeChartResult } from '../session/index.js';
import { openPathEventPager } from './pathEventPaging/pager.js';
import { pathEventDescriptor } from './pathEventPaging/request.js';
import { callPaths } from './pathActions.js';
export { HIDDEN_NOT_ERASED } from './pathActions.js';
import { overviewReader } from './overviewReader.js';
import { readBudgetRequest } from './overviewBudget/request.js';
import { overviewRefusal } from './overviewBudget/wire.js';
import { analysisResultProjector } from './compactAnalysis.js';
import type { VizCompactAnalysisResult } from './compactAnalysis.js';
import { catalog } from './toolMenu/catalog.js';
import { coerceWhyTarget } from './toolCall/whyTarget.js';
import { readLensArgs } from './toolCall/lensArgs.js';
export { readLensArgs } from './toolCall/lensArgs.js';
import { actionBuilder } from './toolCall/action.js';
export { vizToolDescriptors, vizToolNames } from './toolMenu/catalog.js';
export type { VizDescriptorOptions } from './toolMenu/catalog.js';

/** The successful arm of a dispatch, as the port projects it: every decision the session made, with `analysis` projected and absent keys OMITTED (never `undefined` on the wire). */
export type VizDispatchOk = Omit<Extract<DispatchResult, { ok: true }>, 'analysis'> & { readonly analysis?: VizAnalysisResult };

/** The refused arm: the session's typed gap, under the name the served answer uses for every refusal (`gap`, not `rejection`). */
export type VizDispatchRefusal = Omit<Extract<DispatchResult, { ok: false }>, 'rejection'> & { readonly gap: Extract<DispatchResult, { ok: false }>['rejection'] };

/** What `dispatch` (and `declare_analysis`, `fork`, `bookmark`, which route through it) answers. */
export type VizDispatchResult = VizDispatchOk | VizDispatchRefusal;

/** The default/full analysis answer — the session's own {@link AnalysisCommit}. Compact readers use VizCompactAnalysisResult or VizServedAnalysisResult. */
export type VizAnalysisResult = AnalysisCommit;
/** Mode-aware readers use this union; the default/full aliases above remain source-compatible. */
export type VizServedAnalysisResult = Omit<AnalysisCommit, 'result'> & { readonly result: AnalysisCommit['result'] | VizCompactAnalysisResult['result'] };
export type VizServedDispatchResult = (Omit<VizDispatchOk, 'analysis'> & { readonly analysis?: VizServedAnalysisResult }) | VizDispatchRefusal;

/**
 * What `propose_chart` answers. `commitId`, not the commit: the
 * spec-registration commit's VALUE is the spec, and this surface does not echo
 * a spec back at the agent that sent it — the id alone is the moment the claim
 * was made, and the anchor a reply cites or a person seeks to.
 */
export type VizProposeChartResult =
  | {
      readonly ok: true;
      readonly chartId: string;
      readonly viewId: string;
      readonly commitId: string;
      readonly claim: Extract<ProposeChartResult, { ok: true }>['view']['claim'];
      readonly authoredBy: Extract<ProposeChartResult, { ok: true }>['view']['authoredBy'];
      readonly ledgered: true;
      readonly tested: Extract<ProposeChartResult, { ok: true }>['hypothesis']['tested'];
      readonly ledgerStep: number;
      readonly fdrStep: Extract<ProposeChartResult, { ok: true }>['fdrStep'];
    }
  | { readonly ok: false; readonly gap: Extract<ProposeChartResult, { ok: false }>['gap'] };

/**
 * TL-1 — the one honesty line every hiding action carries back, verbatim (an
 * authored constant, Q8: it is the LIBRARY's words, never runtime data). The UI
 * shows the same sentence on its confirm dialogs, so the human and the model are
 * told exactly the same truth.
 */


export { LENS_MEMO_DEPTH } from './overviewReader.js';

export function vizAsTools(session: InteractionSession, opts: VizToolsOptions & { selectionHistory: NonNullable<VizToolsOptions['selectionHistory']> }): VizToolsPort & { readonly selectionHistory: SelectionHistoryTool };
export function vizAsTools(session: InteractionSession, opts?: VizToolsOptions): VizToolsPort;
export function vizAsTools(session: InteractionSession, opts?: VizToolsOptions): VizToolsPort {
  const projectAnalysisResult = analysisResultProjector(session.id, opts?.analysisResults);
  const selectionActors = opts?.selectionActors === true;
  const ns = opts?.namespace ?? 'viz';
  const source: Actor = opts?.as ?? session.defaultActor;

  const { names, served: staticTools } = catalog({
    namespace: ns, names: opts?.names, selectionHistory: Boolean(opts?.selectionHistory),
  });
  const history = opts?.selectionHistory && selectionHistoryTool(session, source, names.encode(ns + '.selection_changes'), opts.selectionHistory);

  const buildAction = actionBuilder(source);

  /**
   * The `DispatchResult` as the agent reads it. Everything the session DECIDED
   * rides — the four that used to be dropped are the ones the agent cannot
   * learn any other way:
   *
   *  - `coerced` — the binding did not fit as asked and a named coercer took
   *    it. Without it a re-encode reads as "done" when the surface is showing
   *    something else.
   *  - `linked` — the edge as it now stands after an edit (or the base edge an
   *    un-declare fell back to), which is not what was asked for.
   *  - `described` — the slot as it now stands, including whether it is already
   *    STALE against what is on screen.
   *  - `proposed` — the proposal as it now stands, carrying the PROPOSING
   *    COMMIT's id. An accept names a proposal that landed earlier, so this is
   *    the only place that id is served; without it an agent cannot cite the
   *    words it just put on the table.
   *
   * `described` is deliberately spread with an `undefined` check rather than a
   * truthiness one: a describe that goes back to the def's own words answers
   * `described: null`, and `null` is the answer, not an absence.
   */
  function projectDispatch(result: DispatchResult): VizServedDispatchResult {
    if (!result.ok) {
      return { ok: false, verb: result.verb, intent: result.intent, gap: result.rejection };
    }
    return {
      ok: true,
      verb: result.verb,
      intent: result.intent,
      ...(result.commit ? { commit: result.commit } : {}),
      ...(result.analysis ? { analysis: projectAnalysis(result.analysis) } : {}),
      ...(result.bookmark ? { bookmark: result.bookmark } : {}),
      ...(result.annotated ? { annotated: result.annotated } : {}),
      ...(result.navigatedTo ? { navigatedTo: result.navigatedTo } : {}),
      ...(result.reencoded ? { reencoded: result.reencoded } : {}),
      ...(result.coerced ? { coerced: result.coerced } : {}),
      ...(result.linked ? { linked: result.linked } : {}),
      ...(result.described !== undefined ? { described: result.described } : {}),
      ...(result.proposed ? { proposed: result.proposed } : {}),
    };
  }

  function projectAnalysis(a: AnalysisCommit): VizServedAnalysisResult {
    return {
      analysisId: a.analysisId,
      kind: a.kind,
      result: projectAnalysisResult(a),
      ...(a.commit ? { commit: a.commit } : {}),
      ...(a.hypothesis ? { hypothesis: a.hypothesis } : {}),
      ...(a.fdrStep ? { fdrStep: a.fdrStep } : {}),
      ...(a.materialized ? { materialized: a.materialized } : {}),
      ...(a.gap ? { gap: a.gap } : {}),
    };
  }

  async function callDispatch(args: Record<string, unknown>, agentCall?: AgentCallIdentity, correlationId?: string): Promise<VizServedDispatchResult | VizPortRefusal> {
    const action = buildAction(args);

    if ('error' in action) return { ok: false, reason: 'PAYLOAD_INVALID', detail: action.error };
    // layer 4: the offer an act answers rides through untouched — the session judges it
    const offered: DispatchAction = (action.verb === 'select' || action.verb === 'filter') && typeof args['asOf'] === 'string' ? { ...action, asOf: args['asOf'] } : action;
    const correlated = correlationId === undefined ? offered : { ...offered, correlationId };
    const result = await session.dispatch(correlated, { as: source, ...(agentCall !== undefined ? { agentCall } : {}) });
    return projectDispatch(result);
  }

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
  async function callProposeChart(args: Record<string, unknown>, agentCall?: AgentCallIdentity, correlationId?: string): Promise<VizProposeChartResult | VizPortRefusal> {
    if (typeof args['id'] !== 'string') {
      return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'propose_chart requires a string id' };
    }
    if (args['spec'] === null || typeof args['spec'] !== 'object' || Array.isArray(args['spec'])) {
      return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'propose_chart requires spec to be a Vega-Lite spec object' };
    }
    const claim = typeof args['rationale'] === 'string' ? args['rationale'] : undefined;
    const result: ProposeChartResult = await session.proposeChart(
      { id: args['id'], spec: args['spec'], ...(claim !== undefined ? { claim } : {}), ...(correlationId !== undefined ? { correlationId } : {}) },
      { as: source, ...(agentCall !== undefined ? { agentCall } : {}) },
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

  const overviewMaxBytes = opts?.overviewMaxBytes;
  const pathPaging = opts?.pathEventPaging && openPathEventPager(session, opts.readPosition, overviewMaxBytes, selectionActors);
  const servedTools = pathPaging ? staticTools.map(tool =>
    tool.name === names.encode(ns + '.paths') ? pathEventDescriptor(tool) : tool) : staticTools;
  const serveOverview = pathPaging ? pathPaging.overview : overviewReader(session, selectionActors, opts?.readPosition, overviewMaxBytes, opts?.pathEventOrigins);

  function callWhatsHere(args: Record<string, unknown>) {
    const asked = readLensArgs(args);
    if ('error' in asked) return { ok: false, reason: 'PAYLOAD_INVALID', detail: asked.error };
    return serveOverview(asked);
  }
  return {
    ...(history && { selectionHistory: history }),
    ...(pathPaging && { pathEventPaging: { dispose: pathPaging.dispose } }),
    tools: () => structuredClone(servedTools),
    async call(name: string, rawArgs?: unknown, context?: VizToolCallContext): Promise<VizToolResult> {
      if (history && history.name === name) return JSON.parse(history.read(rawArgs, context)) as VizToolResult;
      // Project ONLY native execution identity; model args cannot stamp it and
      // a richer runtime context cannot smuggle fields onto the saved record.
      const route = names.decode(name)?.slice(ns.length + 1);
      const rejectIdentity = (detail: string) => ({
        ok: false, reason: 'PAYLOAD_INVALID', detail, gap: session.gapLedger.file('guard-failed', 'toolCall', detail, name),
      });
      if (overviewMaxBytes !== undefined && route === 'whats_here') {
        let identity: ReturnType<typeof parseAgentCall>;
        try {
          identity = parseAgentCall(context, { optional: true, hostContext: true });
        } catch {
          return overviewRefusal();
        }
        const input = rawArgs === undefined ? {} : rawArgs;
        if (input === null || typeof input !== 'object') return overviewRefusal();
        const args = input as Record<string, unknown>;
        const historyPage = orderedActsPart(session, opts?.acts, args, context, {
          unreadableOverview: overviewRefusal,
          rejectActs: () => identity.ok ? undefined : rejectIdentity(identity.detail),
        });
        if (historyPage !== undefined) return historyPage;
        if (!identity.ok) return overviewRefusal();
        const asked = readBudgetRequest(args, overviewMaxBytes);
        return asked === undefined ? overviewRefusal() : serveOverview(asked);
      }
      const identity = parseAgentCall(context, { optional: true, hostContext: true });
      if (!identity.ok) return rejectIdentity(identity.detail);
      const agentCall = identity.identity;
      const args = (rawArgs ?? {}) as Record<string, unknown>;
      switch (route) {
        case 'whats_here':
          return orderedActsPart(session, opts?.acts, args, context) ?? callWhatsHere(args);
        case 'dispatch':
          return callDispatch(args, agentCall, context?.correlationId);
        case 'declare_analysis': {
          if (typeof args['analysisId'] !== 'string') {
            return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'declare_analysis requires a string analysisId' };
          }
          return callDispatch({ verb: 'analyze', analysisId: args['analysisId'], ...(args['intent'] !== undefined ? { intent: args['intent'] } : {}) }, agentCall, context?.correlationId);
        }
        case 'why': {
          const target = coerceWhyTarget(args['target']);
          if ('error' in target) return { ok: false, reason: 'PAYLOAD_INVALID', detail: target.error };
          const agentEventLog = context?.agentEventLog ?? opts?.agentEventLog?.();
          return { ...session.why(target, { ...(agentEventLog !== undefined ? { agentEventLog } : {}) }) };
        }
        case 'fork':
          return callDispatch({ verb: 'fork', ...args }, agentCall, context?.correlationId);
        case 'bookmark':
          return callDispatch({ verb: 'bookmark', ...args }, agentCall, context?.correlationId);
        case 'paths':
          return pathPaging?.pageIfRequested(args) ?? await callPaths(session, source, args, agentCall, context?.correlationId);
        case 'compare': {
          if (typeof args['a'] !== 'string' || typeof args['b'] !== 'string') {
            return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'compare requires string a and b (path names or commit ids)' };
          }
          return { ...(await session.compare(args['a'], args['b'])) };
        }
        case 'propose_chart':
          return callProposeChart(args, agentCall, context?.correlationId);
        default:
          return { ok: false, reason: 'UNKNOWN_TOOL', tools: staticTools.map((t) => t.name) };
      }
    },
  };
}
