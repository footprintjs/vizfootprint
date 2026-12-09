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
import type { AgentCallIdentity, Approval } from '../log/index.js';
import { parseAgentCall } from '../log/agentCall.js';
import { orderedActsPart } from './orderedActs.js';
import type { VizPortRefusal, VizPrepare, VizPrepared, VizToolCallContext, VizToolResult, VizToolsOptions, VizToolsPort } from './port.js';
import { heldCopy } from './heldCopy.js';
import { heldAt, landPrepared, readyCall, refusedCall } from './prepared.js';
import { positionMoved, positionOf } from './gestures/position.js';
import { selectionHistoryDoor, type SelectionHistoryTool } from './selectionChanges.js';
export type { VizDeclineOptions, VizHeldRefusal, VizLandOptions, VizPortRefusal, VizPrepare, VizPrepared, VizTool, VizToolCallContext, VizToolResult, VizToolsOptions, VizToolsPort } from './port.js';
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
import { gestureRoute } from './gestures/route.js';
import { declaredActs } from './declaredActs/table.js';
import { MEANINGS_PART } from './surfaceParts.js';
import { withDeclared } from './declaredActs/answer.js';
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

export function vizAsTools(session: InteractionSession, opts: VizToolsOptions & { selectionHistory: NonNullable<VizToolsOptions['selectionHistory']> }): VizToolsPort & VizPrepare & { readonly selectionHistory: SelectionHistoryTool };
export function vizAsTools(session: InteractionSession, opts?: VizToolsOptions): VizToolsPort & VizPrepare;
export function vizAsTools(session: InteractionSession, opts?: VizToolsOptions): VizToolsPort & VizPrepare {
  const projectAnalysisResult = analysisResultProjector(session.id, opts?.analysisResults);
  const selectionActors = opts?.selectionActors === true;
  const ns = opts?.namespace ?? 'viz';
  // an agent's door: its acts are an agent's unless the HOST states another principal on the port itself, never the session's default
  const source: Actor = opts?.as ?? 'agent';
  // the app's meaning table, checked against this session's own views now, once, and held
  const acts = opts?.meanings === undefined ? undefined : declaredActs(session, opts.meanings);
  // the part it adds to `whats_here`, which `of` may then name
  const addedParts: ReadonlySet<string> | undefined = acts === undefined ? undefined : new Set([MEANINGS_PART.part]);

  const { names, served: staticTools } = catalog({
    namespace: ns, names: opts?.names, chartKinds: opts?.chartKinds,
    selectionHistory: Boolean(opts?.selectionHistory), gestures: opts?.gestures, meanings: acts !== undefined,
  });
  const historyDoor = opts?.selectionHistory && selectionHistoryDoor(session, source, names.encode(ns + '.selection_changes'), opts.selectionHistory);
  const history = historyDoor && historyDoor.tool;

  const buildAction = actionBuilder(source);

  const projectDispatch = dispatchProjector(projectAnalysisResult);

  /**
   * The act a dispatch-shaped call would hand the session, or the port's refusal. Nothing lands here: the act lands
   * in `landDispatch`, where the session judges it.
   */
  function dispatchAct(args: Record<string, unknown>, correlationId?: string, declared?: AnalyzeDeclaration): DispatchAction | VizPortRefusal {
    const built = buildAction(args);
    if ('error' in built) return { ok: false, reason: 'PAYLOAD_INVALID', detail: built.error };
    // what `declare_analysis` declares rides onto its own `analyze` act, judged by the session's validator
    const action: DispatchAction = built.verb === 'analyze' && declared !== undefined ? { ...built, ...declared } : built;
    // layer 4: the offer an act answers rides through untouched — the session judges it
    const offered: DispatchAction = (action.verb === 'select' || action.verb === 'filter') && typeof args['asOf'] === 'string' ? { ...action, asOf: args['asOf'] } : action;
    // the host's turn label rides on every act, as it always did, even a verb whose type does not list it
    return correlationId === undefined ? offered : { ...offered, correlationId } as DispatchAction;
  }

  /**
   * Land one act. With an approval (a host's `land({ approval })`), the act is sent with the position the call was
   * prepared at: the SESSION judges it, at the door and again just before the commit, and a moved one is answered
   * as the gesture tools answer it (`POSITION_MOVED`, `./gestures/position.ts`).
   */
  async function landDispatch(action: DispatchAction, agentCall: AgentCallIdentity | undefined, approval?: Approval, at?: string): Promise<VizToolResult> {
    const result = await session.dispatch(action, {
      as: source,
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...(approval !== undefined ? { approval: { ...approval, asOf: at } } : {}),
    });
    if (approval !== undefined && !result.ok && result.rejection.code === 'stale-offer') {
      const now = positionOf(session);
      if (now !== at) return positionMoved(at!, now, 1, 1);
    }
    return withDeclared(projectDispatch(result), acts);
  }

  /** A dispatch-shaped call prepared: refused by the port, or ready with the one act it lands. */
  function preparedDispatch(tool: string, args: Record<string, unknown>, agentCall?: AgentCallIdentity, correlationId?: string, declared?: AnalyzeDeclaration): VizPrepared {
    const act = dispatchAct(args, correlationId, declared);
    if ('ok' in act) return refusedCall(act);
    // the one act a host may land with an approval, or decline: who asked it, and in which call
    const held = heldAt(session, { by: source, ...(agentCall !== undefined ? { agentCall } : {}), acts: [act] });
    return readyCall(tool, (approval) => landDispatch(act, agentCall, approval, held.at), held, act);
  }

  const callProposeChart = proposeChartCall(session, source);
  const gesture = gestureRoute(session, source, opts?.gestures);

  const overviewMaxBytes = opts?.overviewMaxBytes;
  const pathPaging = opts?.pathEventPaging && openPathEventPager(session, opts.readPosition, overviewMaxBytes, selectionActors, names.encode(ns + '.whats_here'), acts);
  const servedTools = pathPaging ? staticTools.map(tool =>
    tool.name === names.encode(ns + '.paths') ? pathEventDescriptor(tool) : tool) : staticTools;
  const admitArguments = argumentAdmission(servedTools);
  // A port has one overview reader. With a byte budget it reads its grant before it judges the request.
  const budgeted = overviewMaxBytes === undefined ? undefined : {
    overview: pathPaging ? pathPaging.overview
      : overviewReader(session, selectionActors, opts?.readPosition, overviewMaxBytes, opts?.pathEventOrigins, acts),
  };
  const ordinaryOverview = budgeted ? undefined
    : overviewReader(session, selectionActors, opts?.readPosition, undefined, opts?.pathEventOrigins, acts);

  function callWhatsHere(args: Record<string, unknown>) {
    const asked = readLensArgs(args, addedParts);
    if ('error' in asked) return { ok: false, reason: 'PAYLOAD_INVALID', detail: asked.error };
    return ordinaryOverview!(asked); // a budgeted port answers `whats_here` before the routing switch
  }
  /** The budgeted `whats_here`: each cause is handed to the reader, which reads its grant before it says any of them. */
  function budgetedWhatsHere(overview: NonNullable<typeof budgeted>['overview'], rawArgs: unknown, context: VizToolCallContext | undefined,
    rejectIdentity: (detail: string) => VizToolResult): VizToolResult | Promise<VizToolResult> {
    const refuse = (why: 'context' | 'arguments') => overview(() => ({ refused: { why } }));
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
    return overview(() => readBudgetRequest(args, addedParts));
  }

  /**
   * Read a call; land nothing, and record nothing. Everything a call does is in the `land` it returns; a refusal
   * that files a gap (a malformed execution identity) is `ready`, and its land files the gap and answers the
   * refusal. What is read is held, on every route, so a later change to the arguments or the context changes
   * nothing that lands: the selection history parses its request here; every other route reads one copy of the
   * arguments and the context taken here (`heldCopy`), the page checks and the grant-first reads included.
   */
  function prepareNow(name: string, sentArgs?: unknown, sentContext?: VizToolCallContext): VizPrepared | Promise<VizPrepared> {
    // the scalar selection history reads its arguments and context here, with its own parser, and holds the request;
    // it reads its grant and moves its marker when it lands
    if (historyDoor && historyDoor.tool.name === name) {
      const answer = historyDoor.prepare(sentArgs, sentContext);
      return readyCall('selection_changes', () => JSON.parse(answer()) as VizToolResult, heldAt(session));
    }
    const heldArgs = heldCopy(sentArgs);
    const context = heldCopy(sentContext);
    // Project ONLY native execution identity; model args cannot stamp it and
    // a richer runtime context cannot smuggle fields onto the saved record.
    const route = names.decode(name)?.slice(ns.length + 1);
    const rejectIdentity = (detail: string) => ({
      ok: false, reason: 'PAYLOAD_INVALID', detail, gap: session.gapLedger.file('guard-failed', 'toolCall', detail, name),
    });
    if (budgeted && route === 'whats_here') {
      // a read: the reader reads its grant before it says anything, refusals included, so all of it is the land
      return readyCall(route, () => budgetedWhatsHere(budgeted.overview, heldArgs, context, rejectIdentity), heldAt(session));
    }
    const identity = parseAgentCall(context, { optional: true, hostContext: true });
    // the refusal files a gap, so it is the land's to file: prepare records nothing
    if (!identity.ok) return readyCall(route ?? name, () => rejectIdentity(identity.detail), heldAt(session));
    const agentCall = identity.identity;
    // An acts page and a path-event page refuse in their own fixed words, as before; each is a read, so it is the land
    const sent = (heldArgs ?? {}) as Record<string, unknown>;
    if (route === 'whats_here' && opts?.acts) {
      return readyCall(route, () => orderedActsPart(session, opts.acts, sent, context) ?? admittedThen(name, heldArgs, callWhatsHere), heldAt(session));
    }
    if (route === 'paths' && pathPaging) {
      return readyCall(route, () => pathPaging.pageIfRequested(sent) ?? admittedThen(name, heldArgs, (args) => callPaths(session, source, args, agentCall, context?.correlationId)), heldAt(session));
    }
    const admitted = admitArguments(name, heldArgs);
    if ('refusal' in admitted) return refusedCall(admitted.refusal);
    const args = admitted.args;
    const correlationId = context?.correlationId;
    // a gesture tool the host asked for reads what it needs at prepare (the session's own reads, nothing lands)
    const gestureCall = gesture(route, args, agentCall, correlationId);
    if (gestureCall !== undefined) return gestureCall;
    switch (route) {
      case 'whats_here':
        return readyCall(route, () => callWhatsHere(args), heldAt(session));
      case 'dispatch':
        return preparedDispatch(route, args, agentCall, correlationId);
      case 'declare_analysis': {
        const analysisId = args['analysisId'];
        if (typeof analysisId !== 'string') {
          return refusedCall({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'declare_analysis requires a string analysisId' });
        }
        const declared = analyzeDeclaration(args);
        if ('error' in declared) return refusedCall({ ok: false, reason: 'PAYLOAD_INVALID', detail: declared.error });
        // who may declare under a name is the session's rule, judged when the declaration would take force
        return preparedDispatch(route, analyzeArguments(args), agentCall, correlationId, declared);
      }
      case 'why': {
        const target = coerceWhyTarget(args['target']);
        if ('error' in target) return refusedCall({ ok: false, reason: 'PAYLOAD_INVALID', detail: target.error });
        const sentLog = context?.agentEventLog;
        return readyCall(route, () => {
          // the port's own reader is asked at the land, as before: a live runtime may append frames meanwhile
          const agentEventLog = sentLog ?? opts?.agentEventLog?.();
          return { ...session.why(target, { ...(agentEventLog !== undefined ? { agentEventLog } : {}) }) };
        }, heldAt(session));
      }
      case 'fork':
        return preparedDispatch(route, forkArguments(args), agentCall, correlationId);
      case 'bookmark':
        return preparedDispatch(route, bookmarkArguments(args), agentCall, correlationId);
      case 'paths':
        // a path's own changes (switch, rename, archive …) are no dispatch act, so this call hands no `act`
        return readyCall(route, () => callPaths(session, source, args, agentCall, correlationId), heldAt(session));
      case 'compare': {
        const [a, b] = [args['a'], args['b']];
        if (typeof a !== 'string' || typeof b !== 'string') {
          return refusedCall({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'compare requires string a and b (path names or commit ids)' });
        }
        return readyCall(route, async () => ({ ...(await session.compare(a, b)) }), heldAt(session));
      }
      case 'chart_kinds':
        return readyCall(route, () => readChartKinds(args['kind']), heldAt(session));
      case 'propose_chart':
        // a proposal lands through the session's own door, not as a dispatch act
        return readyCall(route, () => callProposeChart(args, agentCall, correlationId), heldAt(session));
      default:
        return refusedCall({ ok: false, reason: 'UNKNOWN_TOOL', tools: staticTools.map((t) => t.name) });
    }
  }

  /** A page that was not asked for falls through to the route's ordinary arguments, admitted as every route's are. */
  function admittedThen(name: string, rawArgs: unknown, read: (args: Record<string, unknown>) => VizToolResult | Promise<VizToolResult>): VizToolResult | Promise<VizToolResult> {
    const admitted = admitArguments(name, rawArgs);
    return 'refusal' in admitted ? admitted.refusal : read(admitted.args);
  }

  return {
    ...(history && { selectionHistory: history }),
    ...(pathPaging && { pathEventPaging: { dispose: pathPaging.dispose } }),
    tools: () => structuredClone(servedTools),
    async prepare(name: string, rawArgs?: unknown, context?: VizToolCallContext): Promise<VizPrepared> {
      return prepareNow(name, rawArgs, context);
    },
    // ONE route: prepare, then land. No await between them, so an act reaches the session within `call`, as it always did
    async call(name: string, rawArgs?: unknown, context?: VizToolCallContext): Promise<VizToolResult> {
      const prepared = prepareNow(name, rawArgs, context);
      // a gesture tool reads the session at prepare, so its land follows that read; every other route lands at once
      return landPrepared(prepared instanceof Promise ? await prepared : prepared);
    },
  };
}
