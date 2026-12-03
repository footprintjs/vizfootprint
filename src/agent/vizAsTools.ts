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

import { PROSE_SLOTS } from '../prose/index.js';
import type { ProseSlot } from '../prose/index.js';
import type { Actor, Cause } from '../cause/index.js';
import type { AgentCallIdentity } from '../log/index.js';
import { parseAgentCall } from '../log/agentCall.js';
import { orderedActsPart } from './orderedActs.js';
import type { VizPortRefusal, VizTool, VizToolCallContext, VizToolResult, VizToolsOptions, VizToolsPort } from './port.js';
import { createToolNameMap, type VizToolNameStyle } from './toolNames.js';
import { selectionHistoryDescriptor, selectionHistoryTool, type SelectionHistoryTool } from './selectionChanges.js';
export type { VizPortRefusal, VizTool, VizToolCallContext, VizToolResult, VizToolsOptions, VizToolsPort } from './port.js';
import { DISPATCH_VERBS } from '../def/index.js';
import type { InteractionSession } from '../session/index.js';
import type { CellValues, DispatchAction, DispatchResult, AnalysisCommit, FilterRange, ProposeChartResult, WalkAsk, WhyTarget } from '../session/index.js';
import { SURFACE_PARTS, SURFACE_PART_NAMES } from './surfaceParts.js';
import { openPathEventPager } from './pathEventPaging/pager.js';
import { pathEventDescriptor } from './pathEventPaging/request.js';
import { callPaths } from './pathActions.js';
export { HIDDEN_NOT_ERASED } from './pathActions.js';
import { overviewReader } from './overviewReader.js';
import { readBudgetRequest } from './overviewBudget/request.js';
import { overviewRefusal } from './overviewBudget/wire.js';
import { analysisResultProjector } from './compactAnalysis.js';
import type { VizCompactAnalysisResult } from './compactAnalysis.js';
import { WHATS_HERE_DESCRIPTION, DISPATCH_DESCRIPTION, DECLARE_ANALYSIS_DESCRIPTION, WHY_DESCRIPTION, FORK_DESCRIPTION, BOOKMARK_DESCRIPTION, PATHS_DESCRIPTION, COMPARE_DESCRIPTION, PROPOSE_CHART_DESCRIPTION } from './toolMenu/descriptions.js';
import { DECLARE_ANALYSIS_SCHEMA, WHY_SCHEMA, FORK_SCHEMA, BOOKMARK_SCHEMA, PATHS_SCHEMA, COMPARE_SCHEMA, PROPOSE_CHART_SCHEMA, WHATS_HERE_SCHEMA } from './toolMenu/schemas.js';
import { DISPATCH_SCHEMA } from './toolMenu/dispatchSchema.js';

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

/** Coerce a raw tool `target` into a typed {@link WhyTarget} (Mode B fire-time validation). */
function coerceWhyTarget(raw: unknown): WhyTarget | { error: string } {
  if (typeof raw === 'string') return { kind: 'column', column: raw };
  if (raw !== null && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    if (typeof o['column'] === 'string') return { kind: 'column', column: o['column'] };
    if (typeof o['analysisId'] === 'string') return { kind: 'hypothesis', analysisId: o['analysisId'] };
    if (typeof o['viewId'] === 'string' && typeof o['slot'] === 'string' && (PROSE_SLOTS as readonly string[]).includes(o['slot'])) {
      return { kind: 'prose', viewId: o['viewId'], slot: o['slot'] as ProseSlot };
    }
    // the two view-shaped kinds name themselves: a bare { viewId } is ambiguous
    // between what a view HOLDS and what it SHOWS, and a door does not guess
    if (typeof o['viewId'] === 'string' && (o['kind'] === 'selection' || o['kind'] === 'chart')) {
      return { kind: o['kind'], viewId: o['viewId'] };
    }
  }
  return {
    error:
      'why requires target: a column name (string), { column }, { analysisId }, { viewId, slot } for a view\'s words, ' +
      '{ kind: "selection", viewId } for what a view holds, or { kind: "chart", viewId } for what a view shows',
  };
}

/**
 * TL-1 — the one honesty line every hiding action carries back, verbatim (an
 * authored constant, Q8: it is the LIBRARY's words, never runtime data). The UI
 * shows the same sentence on its confirm dialogs, so the human and the model are
 * told exactly the same truth.
 */


export { LENS_MEMO_DEPTH } from './overviewReader.js';

/** What the reader asked for: the parts, and the position they already hold. */
type LensArgs = { readonly of?: ReadonlySet<string>; readonly since?: string } | { readonly error: string };

/** The parts, named, for a refusal sentence — authored constants, in the table's own order. */
const PART_LIST = SURFACE_PARTS.map((p) => p.part).join(', ');

/**
 * Read `of` and `since` off the wire (Mode B fire-time validation). An unknown
 * part name is REFUSED — the reader can fix it, and the sentence names the
 * parts that exist, so the refusal is also the answer to the question they
 * were really asking.
 */
export function readLensArgs(args: Record<string, unknown>): LensArgs {
  const of = args['of'];
  const since = args['since'];
  if (since !== undefined && typeof since !== 'string') {
    return { error: 'whats_here `since` must be a string: an `asOf` from an earlier whats_here answer' };
  }
  if (of === undefined) return since === undefined ? {} : { since };
  if (!Array.isArray(of) || !of.every((name) => typeof name === 'string')) {
    return { error: `whats_here \`of\` must be an array of part names — the parts are ${PART_LIST}` };
  }
  const unknown = of.find((name) => !SURFACE_PART_NAMES.has(name as string));
  if (unknown !== undefined) {
    return { error: `whats_here \`of\` names "${String(unknown)}", which is not a part of this answer — the parts are ${PART_LIST}` };
  }
  return { of: new Set(of as string[]), ...(since === undefined ? {} : { since }) };
}

/** One bound of a `filter` range as it arrives off the wire: a concrete value, or `null` (open-ended). */
type RawBound = number | string | null;

/**
 * Validate a raw `filter.range` array against the `FilterRange` shape
 * (mirrors `src/data`'s `IntervalBounds`, fire-time validated here since Mode
 * B cannot enforce per-verb shape ahead of the call): exactly two elements,
 * each a number, a string, or null; not both null (that is not "open-ended
 * both ways", it is malformed — `range: null` on the whole call is how a
 * model clears a filter); and non-null bounds must share a type — a
 * [number, string] pair is never a legal interval (see `IntervalClause` in
 * `src/data/types.ts`: numeric and date-string bounds never mix).
 */
function isValidFilterRange(range: unknown): range is readonly [RawBound, RawBound] {
  if (!Array.isArray(range) || range.length !== 2) return false;
  const isBound = (v: unknown): v is RawBound => v === null || typeof v === 'number' || typeof v === 'string';
  const [lo, hi] = range as [unknown, unknown];
  if (!isBound(lo) || !isBound(hi)) return false;
  if (lo === null && hi === null) return false;
  if (lo !== null && hi !== null && typeof lo !== typeof hi) return false;
  return true;
}

/**
 * Validate ONE cell side (D30, fire-time — Mode B cannot enforce per-verb
 * shape ahead of the call): an array side must be a legal interval (the
 * `isValidFilterRange` rules verbatim — the two disciplines never fork);
 * anything else must be a plain JSON scalar (number/string/boolean/null —
 * `null` is a real IS-NULL constraint, never a per-side clear).
 */
/** A plain value a match list may carry — a string, number, boolean, or null (IS NULL). */
/**
 * Is this payload a walk QUESTION at all? A sentence when it is not, `null`
 * when it is (including when it is absent — a walk nobody asked for is the
 * default one).
 *
 * SHAPE only, and deliberately: which walks exist, which slots each one takes
 * and how far an ego walk may go are the session's laws
 * (`../session/neighbourhood.ts`, `walkRefusal`) — restating them here would
 * be two owners of one rule, and the agent would get whichever copy drifted
 * last. What this judges is what no session should have to: a `walk` that is
 * not an object, a `derivation` that is not a string, a `hops` that is not a
 * number — a payload, not a question.
 */
function walkPayloadError(walk: unknown): string | null {
  if (walk === undefined) return null;
  if (walk === null || typeof walk !== 'object' || Array.isArray(walk)) {
    return 'walk must be an object naming the walk to run — { derivation }, plus hops for "ego" or to for "path"; omit it for one hop of "ego"';
  }
  const asked = walk as Record<string, unknown>;
  if (asked['derivation'] !== undefined && typeof asked['derivation'] !== 'string') return 'walk.derivation must be a string: "ego", "path" or "component"';
  if (asked['hops'] !== undefined && typeof asked['hops'] !== 'number') return 'walk.hops must be a number (1 or 2), and only an "ego" walk takes one';
  if (asked['to'] !== undefined && !isScalarValue(asked['to'])) return 'walk.to must be one plain value naming the node the path runs to (a string, number or boolean)';
  return null;
}

function isScalarValue(v: unknown): boolean {
  return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
}

function isValidCellSide(side: unknown): side is CellValuesSide {
  if (Array.isArray(side)) return isValidFilterRange(side);
  return side === null || typeof side === 'number' || typeof side === 'string' || typeof side === 'boolean';
}

type CellValuesSide = NonNullable<CellValues>[number];

/** The whole cell payload: exactly two string fields + two valid sides (or values: null to clear). */
function isValidCellFields(fields: unknown): fields is readonly [string, string] {
  return Array.isArray(fields) && fields.length === 2 && fields.every((f) => typeof f === 'string');
}

const baseDescriptors: readonly VizTool[] = [
  { name: 'whats_here', description: WHATS_HERE_DESCRIPTION, inputSchema: WHATS_HERE_SCHEMA },
  { name: 'dispatch', description: DISPATCH_DESCRIPTION, inputSchema: DISPATCH_SCHEMA },
  { name: 'declare_analysis', description: DECLARE_ANALYSIS_DESCRIPTION, inputSchema: DECLARE_ANALYSIS_SCHEMA },
  { name: 'why', description: WHY_DESCRIPTION, inputSchema: WHY_SCHEMA },
  { name: 'fork', description: FORK_DESCRIPTION, inputSchema: FORK_SCHEMA },
  { name: 'bookmark', description: BOOKMARK_DESCRIPTION, inputSchema: BOOKMARK_SCHEMA },
  { name: 'paths', description: PATHS_DESCRIPTION, inputSchema: PATHS_SCHEMA },
  { name: 'compare', description: COMPARE_DESCRIPTION, inputSchema: COMPARE_SCHEMA },
  { name: 'propose_chart', description: PROPOSE_CHART_DESCRIPTION, inputSchema: PROPOSE_CHART_SCHEMA },
];
const historyDescriptors = [...baseDescriptors, selectionHistoryDescriptor('selection_changes')];

export interface VizDescriptorOptions {
  namespace?: string;
  names?: VizToolNameStyle;
  /** Advertise the scalar history tool when the corresponding live port registers a grant. */
  selectionHistory?: boolean;
}

function descriptorSet(includeHistory?: boolean): readonly VizTool[] {
  return includeHistory ? historyDescriptors : baseDescriptors;
}

function catalog(options: VizDescriptorOptions) {
  const namespace = options.namespace ?? 'viz';
  const descriptors = descriptorSet(options.selectionHistory);
  const names = createToolNameMap(namespace, options.names ?? 'dotted', descriptors);
  const served = descriptors.map(tool => ({
    name: names.encode(namespace + '.' + tool.name),
    description: tool.description,
    inputSchema: structuredClone(tool.inputSchema),
  }));
  return { names, served };
}

/** Discover the descriptors without constructing a dashboard or granting any tool access. */
export function vizToolDescriptors(options: VizDescriptorOptions = {}): VizTool[] {
  return catalog(options).served;
}

/** Map only the tools in the selected menu. A foreign or unregistered wire name has no inverse. */
export function vizToolNames(options: { namespace?: string; style?: VizToolNameStyle; selectionHistory?: boolean } = {}) {
  return createToolNameMap(options.namespace ?? 'viz', options.style ?? 'dotted',
    descriptorSet(options.selectionHistory));
}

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

  /** Build the two-slot cause from the port's principal + an inert intent (Q8: intent is data). */
  function causeFor(args: Record<string, unknown>): Cause {
    const intent = typeof args['intent'] === 'string' ? args['intent'] : undefined;
    return { requestedBy: source, computedBy: source, ...(intent !== undefined ? { intent } : {}) };
  }

  function buildAction(args: Record<string, unknown>): DispatchAction | { error: string } {
    const verb = args['verb'];
    if (typeof verb !== 'string' || !(DISPATCH_VERBS as readonly string[]).includes(verb)) {
      return { error: `verb must be one of ${DISPATCH_VERBS.join('|')}` };
    }
    const cause = causeFor(args);
    switch (verb) {
      case 'select': {
        if (typeof args['viewId'] !== 'string') return { error: 'select requires a string viewId' };
        // D30: the CELL form — fields+values selects on two fields in one
        // gesture, landing ONE compound commit (never two linked ones).
        if (args['fields'] !== undefined) {
          if (!isValidCellFields(args['fields'])) {
            return { error: 'cell select requires fields: exactly two column names, x side then y side, e.g. ["price", "category"]' };
          }
          const values = args['values'];
          if (values !== null && (!Array.isArray(values) || values.length !== 2 || !values.every(isValidCellSide))) {
            return {
              error:
                'cell select requires values: the two sides matching fields — each a plain value or a [lo, hi] ' +
                'interval (one bound may be null; never both) — or values: null to clear the cell',
            };
          }
          return {
            verb: 'select',
            viewId: args['viewId'],
            fields: args['fields'],
            values: values === null ? null : ([values[0], values[1]] as CellValues),
            cause,
          };
        }
        if (typeof args['field'] !== 'string') {
          return { error: 'select requires string viewId and field' };
        }
        // packet 5: the NEIGHBOURHOOD form — field (an endpoint) + seed (a node).
        // Read before the match form: `seed` is the one key no other select carries.
        if (args['seed'] !== undefined) {
          const seed = args['seed'];
          if (seed !== null && !isScalarValue(seed)) {
            return { error: 'a neighbourhood select requires seed: one plain value naming the node to walk from (a string, number or boolean) — or seed: null to clear it' };
          }
          // R6: the WALK rides beside the seed, in the session's own words. SHAPE is judged here
          // (a payload that is not a walk question never reaches the session); the three LEGALITY
          // laws — hops is ego-only, 1 or 2; `to` belongs to a path and only to a path — belong to
          // the session's one owner of them (`walkRefusal`), which a saved picture's re-ask meets too.
          const walkShape = walkPayloadError(args['walk']);
          if (walkShape !== null) return { error: walkShape };
          const walk = args['walk'] as WalkAsk | undefined;
          return { verb: 'select', viewId: args['viewId'], field: args['field'], seed, ...(walk === undefined ? {} : { walk }), cause };
        }
        // SET-1: the MATCH form — field + values (many), optional exclude.
        if (args['values'] !== undefined) {
          const values = args['values'];
          if (values !== null && (!Array.isArray(values) || !values.every(isScalarValue))) {
            return { error: 'a multi-value select requires values: an array of plain values (strings, numbers, booleans, null) on field — or values: null to clear' };
          }
          const exclude = args['exclude'];
          if (exclude !== undefined && typeof exclude !== 'boolean') return { error: 'exclude must be true or false' };
          return { verb: 'select', viewId: args['viewId'], field: args['field'], values, ...(exclude === undefined ? {} : { exclude }), cause };
        }
        return { verb: 'select', viewId: args['viewId'], field: args['field'], value: args['value'], cause };
      }
      case 'filter': {
        if (typeof args['viewId'] !== 'string' || typeof args['field'] !== 'string') {
          return { error: 'filter requires string viewId and field' };
        }
        const range = args['range'];
        if (range !== null && !isValidFilterRange(range)) {
          return {
            error:
              'filter.range must be [lo, hi] — both numbers, both ISO date strings ("YYYY-MM-DD"), or one bound ' +
              'null for an open-ended range (e.g. [150, null] means "150 or more") — or null to clear',
          };
        }
        return {
          verb: 'filter',
          viewId: args['viewId'],
          field: args['field'],
          range: range === null ? null : ([range[0], range[1]] as FilterRange),
          cause,
        };
      }
      case 'annotate':
        if (typeof args['target'] !== 'string' || typeof args['note'] !== 'string') {
          return { error: 'annotate requires string target and note' };
        }
        return { verb: 'annotate', target: args['target'], note: args['note'], cause };
      case 'navigate': {
        if (typeof args['viewId'] !== 'string') return { error: 'navigate requires a string viewId' };
        // field/value are OPTIONAL on the wire (a declared-view pan/zoom sends
        // neither) and DispatchAction types them `string | undefined` — a
        // wrong-typed value (e.g. a number) narrows to undefined here rather
        // than being forwarded, which the session's own doLayoutNote guard
        // then reports identically to an omitted value (typeof check, same
        // message) — no guard logic is duplicated here, just type narrowing.
        const field = typeof args['field'] === 'string' ? args['field'] : undefined;
        const value = typeof args['value'] === 'string' ? args['value'] : undefined;
        return {
          verb: 'navigate',
          viewId: args['viewId'],
          ...(field !== undefined ? { field } : {}),
          ...(value !== undefined ? { value } : {}),
          cause,
        };
      }
      case 'analyze':
        if (typeof args['analysisId'] !== 'string') return { error: 'analyze requires a string analysisId' };
        return { verb: 'analyze', analysisId: args['analysisId'], cause };
      case 'fork':
        if (typeof args['fromCommitId'] !== 'string') return { error: 'fork requires a string fromCommitId' };
        return { verb: 'fork', fromCommitId: args['fromCommitId'], cause };
      case 'bookmark':
        if (typeof args['label'] !== 'string') return { error: 'bookmark requires a string label' };
        return { verb: 'bookmark', label: args['label'], cause };
      case 'reencode': {
        if (typeof args['viewId'] !== 'string') return { error: 'reencode requires a string viewId' };
        const set = args['bindings'];
        if (set !== undefined) {
          if (typeof set !== 'object' || set === null || Array.isArray(set) || Object.values(set).some((f) => typeof f !== 'string')) {
            return { error: 'reencode bindings must be an object mapping channel -> column name' };
          }
          return { verb: 'reencode', viewId: args['viewId'], bindings: set as Record<string, string>, cause };
        }
        if (typeof args['channel'] !== 'string' || typeof args['field'] !== 'string') {
          return { error: 'reencode requires string viewId, channel, and field — or bindings for several channels at once' };
        }
        return { verb: 'reencode', viewId: args['viewId'], channel: args['channel'], field: args['field'], cause };
      }
      case 'describe': {
        if (typeof args['viewId'] !== 'string' || typeof args['slot'] !== 'string') return { error: 'describe requires a string viewId and slot' };
        const record = args['record'];
        if (record !== undefined && record !== null && (typeof record !== 'object' || Array.isArray(record))) return { error: 'describe.record must be an object, or null to go back to the def\'s words' };
        return { verb: 'describe', viewId: args['viewId'], slot: args['slot'] as 'title', record: (record ?? null) as null, ...(args['proposal'] === true ? { proposal: true } : {}), cause };
      }
      case 'link': {
        const { source, kind, target, response, mapping, channels, onClear, fold } = args;
        if (typeof source !== 'string' || typeof target !== 'string' || !['point', 'interval', 'cell', 'match', 'encoding'].includes(kind as string)) {
          return { error: 'link requires string source and target view ids and kind: point | interval | cell | match | encoding' };
        }
        const allowed = kind === 'encoding' ? ['follow', 'none'] : ['filter', 'highlight', 'navigate', 'mirror', 'none'];
        if (response !== null && !allowed.includes(response as string)) {
          return { error: `link.response must be ${allowed.join(' | ')}, or null to fall back to the def\'s rule` };
        }
        if (channels !== undefined && (!Array.isArray(channels) || !channels.every((c) => typeof c === 'object' && c !== null && typeof (c as { from?: unknown }).from === 'string' && typeof (c as { to?: unknown }).to === 'string'))) {
          return { error: 'link.channels, if given, must be an array of { from, to } channel names' };
        }
        if (mapping !== undefined && (!Array.isArray(mapping) || !mapping.every((m) => typeof m === 'object' && m !== null && typeof (m as { from?: unknown }).from === 'string' && typeof (m as { to?: unknown }).to === 'string'))) {
          return { error: 'link.mapping, if given, must be an array of { from, to } field names' };
        }
        if (onClear !== undefined && !['leave', 'showAll', 'excludeAll'].includes(onClear as string)) {
          return { error: 'link.onClear, if given, must be leave | showAll | excludeAll' };
        }
        if (fold !== undefined && (typeof fold !== 'string' || fold.length === 0)) {
          return { error: 'link.fold, if given, must be a non-empty sentence: how the emission folds down to the target\'s rows' };
        }
        return {
          verb: 'link',
          source,
          kind: kind as 'point' | 'interval' | 'cell' | 'match' | 'encoding',
          target,
          response: response as 'filter' | 'highlight' | 'navigate' | 'mirror' | 'none' | 'follow' | null,
          ...(channels !== undefined ? { channels: channels as { from: string; to: string }[] } : {}),
          ...(mapping !== undefined ? { mapping: mapping as readonly { from: string; to: string }[] } : {}),
          ...(onClear !== undefined ? { onClear: onClear as 'leave' | 'showAll' | 'excludeAll' } : {}),
          ...(fold !== undefined ? { fold: fold as string } : {}),
          cause,
        };
      }
      /* v8 ignore next 2 -- defensive exhaustiveness fallback: `verb` was already checked against
         (DISPATCH_VERBS as readonly string[]).includes(verb) above, and the switch enumerates all
         8 DISPATCH_VERBS members as cases, so `verb` can never reach `default` through any public
         call path (vizAsTools.call / mcpServer's tools/call route only ever construct `args` from
         JSON-typed tool arguments, never bypass buildAction). Kept as a type-narrowing belt, not a
         reachable branch. */
      default:
        return { error: `unhandled verb "${verb}"` };
    }
  }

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
