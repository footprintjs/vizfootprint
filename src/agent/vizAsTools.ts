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
import type { DispatchAction } from '../session/index.js';
import { openPathEventPager } from './pathEventPaging/pager.js';
import { pathEventDescriptor } from './pathEventPaging/request.js';
import { callPaths } from './pathActions.js';
export { HIDDEN_NOT_ERASED } from './pathActions.js';
import { overviewReader } from './overviewReader.js';
import { readBudgetRequest } from './overviewBudget/request.js';
import { analysisResultProjector } from './compactAnalysis.js';
import { readChartKinds } from './chartKinds/catalog.js';
import { catalog } from './toolMenu/catalog.js';
import { coerceWhyTarget } from './toolCall/whyTarget.js';
import { readLensArgs } from './toolCall/lensArgs.js';
export { readLensArgs } from './toolCall/lensArgs.js';
import { actionBuilder } from './toolCall/action.js';
import type { VizServedDispatchResult } from './toolCall/results.js';
import { dispatchProjector } from './toolCall/project.js';
import { proposeChartCall } from './toolCall/proposeChart.js';
import { analyzeArguments, analyzeDeclaration, bookmarkArguments, forkArguments, type AnalyzeDeclaration } from './toolCall/ownVerb.js';
import { argumentAdmission } from './toolArguments/admission.js';
export type { VizAnalysisResult, VizDispatchOk, VizDispatchRefusal, VizDispatchResult, VizProposeChartResult, VizServedAnalysisResult, VizServedDispatchResult } from './toolCall/results.js';
export { vizToolDescriptors, vizToolNames } from './toolMenu/catalog.js';
export type { VizDescriptorOptions } from './toolMenu/catalog.js';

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
  // an agent's door: its acts are an agent's unless the HOST states another principal on the port itself, never the session's default
  const source: Actor = opts?.as ?? 'agent';

  const { names, served: staticTools } = catalog({
    namespace: ns, names: opts?.names, chartKinds: opts?.chartKinds,
    selectionHistory: Boolean(opts?.selectionHistory),
  });
  const history = opts?.selectionHistory && selectionHistoryTool(session, source, names.encode(ns + '.selection_changes'), opts.selectionHistory);

  const buildAction = actionBuilder(source);

  const projectDispatch = dispatchProjector(projectAnalysisResult);

  async function callDispatch(args: Record<string, unknown>, agentCall?: AgentCallIdentity, correlationId?: string, declared?: AnalyzeDeclaration): Promise<VizServedDispatchResult | VizPortRefusal> {
    const built = buildAction(args);

    if ('error' in built) return { ok: false, reason: 'PAYLOAD_INVALID', detail: built.error };
    // what `declare_analysis` declares rides onto its own `analyze` act, judged by the session's validator
    const action: DispatchAction = built.verb === 'analyze' && declared !== undefined ? { ...built, ...declared } : built;
    // layer 4: the offer an act answers rides through untouched — the session judges it
    const offered: DispatchAction = (action.verb === 'select' || action.verb === 'filter') && typeof args['asOf'] === 'string' ? { ...action, asOf: args['asOf'] } : action;
    const correlated = correlationId === undefined ? offered : { ...offered, correlationId };
    const result = await session.dispatch(correlated, { as: source, ...(agentCall !== undefined ? { agentCall } : {}) });
    return projectDispatch(result);
  }

  const callProposeChart = proposeChartCall(session, source);

  const overviewMaxBytes = opts?.overviewMaxBytes;
  const pathPaging = opts?.pathEventPaging && openPathEventPager(session, opts.readPosition, overviewMaxBytes, selectionActors, names.encode(ns + '.whats_here'));
  const servedTools = pathPaging ? staticTools.map(tool =>
    tool.name === names.encode(ns + '.paths') ? pathEventDescriptor(tool) : tool) : staticTools;
  const admitArguments = argumentAdmission(servedTools);
  // A port has one overview reader. With a byte budget it reads its grant before it judges the request.
  const budgeted = overviewMaxBytes === undefined ? undefined : {
    overview: pathPaging ? pathPaging.overview
      : overviewReader(session, selectionActors, opts?.readPosition, overviewMaxBytes, opts?.pathEventOrigins),
  };
  const ordinaryOverview = budgeted ? undefined
    : overviewReader(session, selectionActors, opts?.readPosition, undefined, opts?.pathEventOrigins);

  function callWhatsHere(args: Record<string, unknown>) {
    const asked = readLensArgs(args);
    if ('error' in asked) return { ok: false, reason: 'PAYLOAD_INVALID', detail: asked.error };
    return ordinaryOverview!(asked); // a budgeted port answers `whats_here` before the routing switch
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
      if (budgeted && route === 'whats_here') {
        // Each cause is handed to the reader, which reads its grant before it says any of them.
        const refuse = (why: 'context' | 'arguments') => budgeted.overview(() => ({ refused: { why } }));
        let identity: ReturnType<typeof parseAgentCall>;
        try {
          identity = parseAgentCall(context, { optional: true, hostContext: true });
        } catch {
          return refuse('context');
        }
        const input = rawArgs === undefined ? {} : rawArgs;
        if (input === null || typeof input !== 'object') return refuse('arguments');
        const args = input as Record<string, unknown>;
        const historyPage = orderedActsPart(session, opts?.acts, args, context, {
          unreadableOverview: () => refuse('arguments'),
          rejectActs: () => identity.ok ? undefined : rejectIdentity(identity.detail),
        });
        if (historyPage !== undefined) return historyPage;
        if (!identity.ok) return refuse('context');
        return budgeted.overview(() => readBudgetRequest(args));
      }
      const identity = parseAgentCall(context, { optional: true, hostContext: true });
      if (!identity.ok) return rejectIdentity(identity.detail);
      const agentCall = identity.identity;
      // An acts page and a path-event page refuse in their own fixed words, as before.
      const sent = (rawArgs ?? {}) as Record<string, unknown>;
      const page = route === 'whats_here' ? orderedActsPart(session, opts?.acts, sent, context)
        : route === 'paths' ? pathPaging?.pageIfRequested(sent) : undefined;
      if (page !== undefined) return page;
      const admitted = admitArguments(name, rawArgs);
      if ('refusal' in admitted) return admitted.refusal;
      const args = admitted.args;
      switch (route) {
        case 'whats_here':
          return callWhatsHere(args);
        case 'dispatch':
          return callDispatch(args, agentCall, context?.correlationId);
        case 'declare_analysis': {
          const analysisId = args['analysisId'];
          if (typeof analysisId !== 'string') {
            return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'declare_analysis requires a string analysisId' };
          }
          const declared = analyzeDeclaration(args);
          if ('error' in declared) return { ok: false, reason: 'PAYLOAD_INVALID', detail: declared.error };
          // who may declare under a name is the session's rule, judged when the declaration would take force
          return callDispatch(analyzeArguments(args), agentCall, context?.correlationId, declared);
        }
        case 'why': {
          const target = coerceWhyTarget(args['target']);
          if ('error' in target) return { ok: false, reason: 'PAYLOAD_INVALID', detail: target.error };
          const agentEventLog = context?.agentEventLog ?? opts?.agentEventLog?.();
          return { ...session.why(target, { ...(agentEventLog !== undefined ? { agentEventLog } : {}) }) };
        }
        case 'fork':
          return callDispatch(forkArguments(args), agentCall, context?.correlationId);
        case 'bookmark':
          return callDispatch(bookmarkArguments(args), agentCall, context?.correlationId);
        case 'paths':
          return callPaths(session, source, args, agentCall, context?.correlationId);
        case 'compare': {
          if (typeof args['a'] !== 'string' || typeof args['b'] !== 'string') {
            return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'compare requires string a and b (path names or commit ids)' };
          }
          return { ...(await session.compare(args['a'], args['b'])) };
        }
        case 'chart_kinds':
          return readChartKinds(args['kind']);
        case 'propose_chart':
          return callProposeChart(args, agentCall, context?.correlationId);
        default:
          return { ok: false, reason: 'UNKNOWN_TOOL', tools: staticTools.map((t) => t.name) };
      }
    },
  };
}
