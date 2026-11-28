/**
 * vizAsTools(session) — the FIXED agent tool surface (Mode B, mirroring
 * hcifootprint's `skillsAsTools`). The tool array NEVER changes for the life of
 * a session: `whats_here`, `dispatch`, `declare_analysis`, `why`, `fork`,
 * `bookmark`, `paths`, `compare` (BR-1), `propose_chart` (RP-3). Disclosure rides the RESULT channel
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
import type { AgentEventFrame } from '../why/index.js';
import { DISPATCH_VERBS } from '../def/index.js';
import { acceptsOf } from '../encoding/index.js';
import type { InteractionSession } from '../session/index.js';
import type { CellValues, DispatchAction, DispatchResult, AnalysisCommit, FilterRange, GapRow, LayerInfo, ProposeChartResult, WalkAsk, WhyTarget } from '../session/index.js';
import { SURFACE_PARTS, SURFACE_PART_NAMES } from './surfaceParts.js';
import { basisOf } from './basis.js';
import { narrowParts } from './narrow.js';
import type { Omission, SinceDisclosure } from './narrow.js';
import { analysisResultProjector } from './compactAnalysis.js';
import type { CompactAnalysisOptions, VizCompactAnalysisResult } from './compactAnalysis.js';

/** One tool descriptor (shape-compatible with footprintjs `MCPToolDescription` / the MCP SDK `Tool`). */
export interface VizTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
}

/**
 * A tool result — a plain data object; serialize one as the tool_result body.
 *
 * Deliberately open, because the nine tools answer nine different shapes and
 * `call` is routed by a NAME the caller already knows: a union here would make
 * every consumer narrow on something it is not in doubt about. What the
 * openness cost was a consumer having to guess at the ACTS — so the three
 * results that decide something are named below ({@link VizDispatchResult},
 * {@link VizAnalysisResult}, {@link VizProposeChartResult}), and the one
 * question every consumer asked of a bag — *what id did this act land* — has a
 * door of its own in `whatLanded` (`./landed.ts`), rather than a walk per
 * caller.
 */
export type VizToolResult = Record<string, unknown>;

/** A refusal from the PORT itself, before the session was asked: a payload it could not read, or a name it does not route. */
export type VizPortRefusal =
  | { readonly ok: false; readonly reason: 'PAYLOAD_INVALID'; readonly detail: string; readonly gap?: GapRow }
  | { readonly ok: false; readonly reason: 'UNKNOWN_TOOL'; readonly tools: readonly string[] };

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

/** Host execution context, NOT part of any model-visible input schema. */
export interface VizToolCallContext extends AgentCallIdentity {
  /** Optional host-owned turn/batch label; never used to prove the exact join. */
  readonly correlationId?: string;
  readonly agentEventLog?: readonly AgentEventFrame[];
}

export interface VizToolsPort {
  /** The STATIC tool array — identical bytes for the life of the session. */
  tools(): VizTool[];
  /** Route a tool call by name. Unknown names / verbs return a structured error result. */
  call(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizToolResult>;
}

export interface VizToolsOptions {
  /** Read at why-call time; a live runtime may append frames between calls. */
  agentEventLog?: () => readonly AgentEventFrame[] | undefined;
  /** Namespace prefix for tool names. Default `'viz'`. */
  namespace?: string;
  /** Acting principal stamped on dispatches made through this port. Default: the session's default actor. */
  as?: Actor;
  /** Optional compact successful-analysis output; default preserves the complete native result. */
  analysisResults?: CompactAnalysisOptions;
}

// ── authored-constant descriptions (never interpolate runtime data — Q8) ───────

const WHATS_HERE_DESCRIPTION =
  'Describe the current analytical position: the declared views and their current channel->field visual ' +
  'encodings, the columns you may name (`columns`, keyed by table — a plain view reads ' +
  '`columns[defaultTable]`, so that is the list a select, a filter or a rebind must come from; ' +
  'a LAYER reads its own table, `views[].layers[].table`, and its `accepts` names the columns that fit ITS channels), ' +
  'the active selections in DATA space, the ' +
  'declared analyses with their readiness, the online-FDR ledger, the count of unmet requests ' +
  '(gaps), the encoding plane (per view, `accepts`: the column names that FIT each channel right now — an empty list on a ' +
  'channel the view FOLLOWS through an encoding edge (see `effective.followed`: change the edge, not the channel); ' +
  '`rules`: the house laws as sentences; `encodingPolicy`: whether a misfit is refused or coerced), ' +
  'and the NAMED PATHS of the history (which path you are on, every path with its tip, and ' +
  'how many paths are ARCHIVED — hidden from the list but never erased; the paths tool lists them). ' +
  'Call this first, then act with dispatch. ' +
  'You may ask for LESS: `of` serves only the parts you name, `since` (an `asOf` you already hold) serves only ' +
  'the parts that moved since then. Nothing is ever dropped silently — every part left out is listed on ' +
  '`omitted` with its reason, and asking again without them gets it back. `basis` always rides (the position, ' +
  'the definition\'s revision, each source\'s data version, the session) and `parts` says which parts you may ' +
  'keep and for how long. With no arguments the answer is the whole thing, exactly as before.';

const DISPATCH_DESCRIPTION =
  'Perform ONE semantic interaction. verb is one of: select (a point value on a field, or value: null to ' +
  'clear that view\'s selection — OR MANY values: pass ' +
  'field + values (an array) to keep exactly those, add exclude: true to keep everything BUT them; ' +
  'values: null clears — OR a CELL: ' +
  'pass fields + values instead of field/value to select on TWO fields with one gesture, e.g. a ' +
  'heatmap cell "price 100-150 AND category Formal"; the two constraints land as ONE commit whose ' +
  'predicate is the AND of both sides, and values: null clears the cell — OR a NEIGHBOURHOOD: pass ' +
  'field + seed to walk out from a node, e.g. field "source" and seed "Salmonellosis" on the edges ' +
  'view keeps every edge BETWEEN that disease and its neighbours (the ties inside the walked set; a ' +
  'neighbour\'s tie to a node outside it is one hop further out); the ' +
  'walk runs once, over the rows as they are now, and the commit records the ids it found; ' +
  'add walk to say WHICH walk — two hops, a path to another node, a whole component; ' +
  'seed: null clears), filter (an ' +
  'interval [lo, hi] on a field, or null to clear — see the range parameter for the full shape, ' +
  'including open-ended and date ranges), annotate (an inert note), navigate (move view state — a ' +
  'declared viewId focuses/pans it, field and value are ignored; OR the "layout:<scope>" identity, ' +
  'e.g. "layout:dashboard", rearranges the cockpit — field names the arrangement prop (preset|order|' +
  'focus) and value is its new plain-string value, and this lands a real commit), ' +
  'analyze (run a declared analysis over the current selection), fork (travel the cursor back to a ' +
  'prior commit so your NEXT act branches off it — a sibling, no history rewritten), bookmark (give the ' +
  'current position a name to come back to — kept beside the log: no commit, no branch, no state saved), reencode (rebind a view\'s visual channel, e.g. x, to a ' +
  'different data field — must be a channel valid for that view and a column that FITS it: read ' +
  'whats_here.views[].accepts first; a misfit is refused with the sentence that says why; pass ' +
  '`bindings` to rebind several channels in ONE act — a swap of the axes is one commit, never two), describe (the prose plane: ' +
  'set one of a view\'s words — title, caption, altShort, altLong, howToRead — as a record with you as author and a basis, or ' +
  'PROPOSE it with proposal: true for a person to accept; read views[].prose for every slot and its staleness, views[].proposals ' +
  'for what is on the table — and dashboard.prose / dashboard.proposals for the cockpit\'s own words, set with viewId "dashboard"). This is ' +
  'link (layer 4: edit ONE edge of the link graph — what target does with source\'s kind emission: response ' +
  'filter | highlight | navigate | mirror | none, or null to fall back to the def\'s rule; with kind "encoding" the target ' +
  'FOLLOWS the source\'s channel bindings (response follow | none) — read views[].effective to see what a view shows and which edge it follows; read the graph in ' +
  'whats_here.links first). This is the ONLY way to change state — there is no raw-event path.';

const DECLARE_ANALYSIS_DESCRIPTION =
  'Run a DECLARED analysis by id over the current selection (a columns analysis runs over the full ' +
  'table so its output can materialize). A kind:test analysis lands one row in the online-FDR ledger; ' +
  'a degenerate fit returns an honest flag and spends no wealth. Call whats_here for analysis ids and ' +
  'their readiness.';

const WHY_DESCRIPTION =
  'Ask why something is what it is: returns the MINIMAL cross-tier dependency set (declaring commit, ' +
  'input-selection commits, kernel stages) as machine-shaped {tier,id,kind} records — never prose. ' +
  'target is a materialized column name (string) or { analysisId } for a scalar/test result; ' +
  '{ kind: "selection", viewId } asks why a view HOLDS what it holds (the commit that landed it, the ' +
  'other views\' clauses live under it, and the undo / saved-picture clear / batch siblings that put ' +
  'it there — a cleared view answers nothing-live); { kind: "chart", viewId } asks why a view SHOWS ' +
  'what it shows (the last commit that shaped it, plus every reaching clause with its response, ' +
  'binding, arrangement, link edit and the act that computed each derived column it draws — an ' +
  'untouched chart answers declared-in-def). Tiers that were not threaded come back as typed misses, ' +
  'never faked. When a kernel chain is returned, kernel.limits says where its proof stops (cut by a ' +
  'budget, reads not recorded, untracked input, a value from before the run, uncertain edges, ' +
  'reported outside inputs or calls, or unavailable outside-input evidence) and ' +
  'flags.kernelLimitsReported is true when any applies: report such a chain as partial, never as complete. ' +
  'A reported started call counts even with no named targets. ' +
  'false is NOT proof the chain is complete (undeclared closures, constants or outside work may leave no recorded mark), and it is ' +
  'also false when no kernel chain was returned (see misses).';

const FORK_DESCRIPTION =
  'Travel back: move the read-only cursor to a prior commit id and rebuild the visible selection there. ' +
  'The active branch head is left intact, so the old lineage stays a live branch; your NEXT dispatch or ' +
  'declare_analysis lands as a SIBLING off the fork point (append-only — no history is rewritten, and ' +
  'alpha spent on the branch you left is never refunded). The sibling starts a NAMED path, auto-named ' +
  'from its cause — see the paths tool to list, switch, or rename.';

const BOOKMARK_DESCRIPTION =
  'Name the current cursor position so you can come back to it: a bookmark, kept beside the log — no commit lands, no branch starts, no state is saved. ' +
  'The name is stored as inert data; never parsed.';

const PATHS_DESCRIPTION =
  'Work with the NAMED paths (branches) of the analysis history. action=list shows every path with its ' +
  'tip commit, step count, and which one is current (pass includeArchived: true to see the hidden ones ' +
  'too, each flagged archived); switch moves to a path by name (the cursor jumps ' +
  'to its tip and your next act extends it); rename gives a path a better name; new starts a named path ' +
  'at a prior commit (auto-named from that commit when name is omitted). ' +
  'To tidy up: archive hides a dead-end path, restore un-hides it, discard drops everything after a ' +
  'commit on your own path (the abandoned part is kept as an archived path you can restore), and adopt ' +
  'replays another path\'s steps onto where you stand, one ordinary commit each. NOTHING here deletes ' +
  'anything: hidden is not erased — every step stays in the log, and the statistics remember ' +
  '(archiving or discarding never refunds alpha, never lowers the test count, and never removes a ' +
  'ledger row). Every action is journaled — branch bookkeeping is auditable, and nothing rewrites history.';

const COMPARE_DESCRIPTION =
  'Compare two positions of the analysis history — path names or commit ids. Returns the common ' +
  'ancestor, what CHANGED between the two sides (selections, visual encodings, analyses — the last ' +
  'state per key), what exists on only one side, and per-side row counts under each side\'s ' +
  'selections. Read-only: nothing moves.';

const PROPOSE_CHART_DESCRIPTION =
  'Propose a NEW chart at runtime as a Vega-Lite spec (a single-view mark with an encoding). Give ' +
  'an id, the spec (VL JSON), and a rationale. RULES the host enforces: (1) the spec must NOT carry ' +
  'its own data transforms — no aggregate/bin/timeUnit/calculate/window and no top-level transform: ' +
  'the HOST owns all binning and aggregation, so encode raw fields only; (2) one single-view mark — ' +
  'no facet/repeat/layer/concat; (3) every field you encode must be a real column (call whats_here ' +
  'first to see them). Your chart is a HYPOTHESIS: it is registered in the online-FDR ledger before ' +
  'it renders (it costs a little multiplicity budget and is honestly marked UNTESTED — a chart is ' +
  'never counted as a discovery on its own). If any rule fails, you get back a TYPED gap with the ' +
  'reason and NOTHING renders — read the reason, fix the spec, and propose again.';

// ── static input schemas (Mode B: cannot enforce per-verb shape; fire-time validates) ──

const OPTIONAL_INTENT = {
  intent: { type: 'string', description: 'An inert free-text note stored on the cause. Never parsed or executed.' },
} as const;

const DISPATCH_SCHEMA = {
  type: 'object',
  properties: {
    verb: { type: 'string', enum: [...DISPATCH_VERBS], description: 'The semantic verb.' },
    viewId: {
      type: 'string',
      description:
        'The view identity a select/filter/navigate/reencode targets. For navigate, also accepts the ' +
        '"layout:<scope>" identity (e.g. "layout:dashboard") to rearrange the cockpit layout. For describe, also accepts ' +
        '"dashboard" — the cockpit itself: its caption is the summary of what the whole dashboard shows now (basis: filters/columns/analysisId, never encodings) — and "note:<id>" — a note on the dashboard (the Text tool): a fresh id-shaped id (letters, digits, _ . -) creates it, it carries a title and a caption only, the caption is the body, and refs link its words by ID, never by name: a ref carries exactly one of "commit" (a commit id), "bookmark" (the id of a BOOKMARK, like b1 — whats_here.bookmarks lists the bookmarks with their ids) or "saved" (the id of a SAVED SELECTION, like p1 — whats_here.saved lists the pictures with their ids).',
    },
    field: {
      type: 'string',
      description:
        'The data-space column a select/filter acts on, the target field a reencode rebinds a channel ' +
        'to, or — for a navigate on "layout:<scope>" — the arrangement prop being set (preset|order|focus).',
    },
    value: {
      description:
        'The selected DATA-space point value (select) — or null to CLEAR that view\'s point selection, ' +
        'the same way values: null clears a match and range: null clears a filter. Never omit it on a ' +
        'select: a point either names the value it selects or says null. For a navigate on ' +
        '"layout:<scope>" it is the plain-string new value of the arrangement prop named by field.',
    },
    seed: {
      description:
        'NEIGHBOURHOOD select only: the DATA-space node value the walk starts from (e.g. a disease name), ' +
        'or null to clear it. Use with field, which must name one ENDPOINT column of the acting view\'s ' +
        'table — a column a declared relation points at another table\'s key with; the other end is read ' +
        'off the relations, never guessed. The act keeps every row whose BOTH ends are in the walked set, ' +
        'and the commit records the question (seed, derivation, hops, and to for a path) with its answer (the ids).',
    },
    walk: {
      type: 'object',
      description:
        'NEIGHBOURHOOD select only, and OPTIONAL — WHICH walk to run from the seed. Omit it for the ' +
        'default, one hop of "ego". Every walk is UNDIRECTED (either end joins). derivation: "ego" (the ' +
        'seed and everything within hops of it), "path" (the nodes IN ORDER from the seed to to — a ' +
        'shortest path) or "component" (everything the seed can reach, however far). hops: 1 or 2, and ' +
        'only with "ego" — past two hops an ego set is most of any real graph (a policy), and a path and ' +
        'a component ANSWER their own distance rather than being told one. to: the node a "path" runs to ' +
        '— required there, refused elsewhere; to equal to the seed is the trivial path, and a to nothing ' +
        'joins to the seed records hops: null with just those two nodes (the honest "no path"). A walk ' +
        'whose answer would hold more nodes than a commit records is refused with the count and a remedy.',
    },
    values: {
      type: ['array', 'null'],
      description:
        'Two forms, never both. (1) select WITH field: MANY data-space values on that field — a multi-select ' +
        '(strings, numbers, booleans; null in the list means "is empty"), or null to clear the match. ' +
        '(2) select WITH fields — a CELL: the two sides matching fields, each a plain value (equality; null ' +
        'means "is empty") or a [lo, hi] interval (bucket bounds, inclusive; either bound may be null for ' +
        'open-ended), e.g. [[100, 150], "Formal"]; values: null clears the cell. A cell lands ONE commit whose ' +
        'predicate is the AND of both sides.',
    },
    exclude: {
      type: 'boolean',
      description: 'For a multi-value select only: true keeps everything BUT the listed values (NOT IN). Default false.',
    },
    range: {
      type: ['array', 'null'],
      description:
        'The DATA-space interval for filter, or null to clear. [lo, hi] with both numbers (e.g. price), ' +
        'or both ISO-8601 date strings "YYYY-MM-DD" (e.g. a date column) — the two never mix. Either bound ' +
        'may be null for an OPEN-ENDED range: [150, null] means "150 or more", [null, "2026-05-31"] means ' +
        '"up to that date" — never invent a made-up ceiling/floor number when the user names only one side. ' +
        'Both bounds cannot be null (use range: null on the whole call to clear instead).',
    },
    target: { type: 'string', description: 'The annotation target (annotate) — or, for link, the target view id.' },
    source: { type: 'string', description: 'link only: the source view id whose emission the edge carries.' },
    kind: {
      type: 'string',
      enum: ['point', 'interval', 'cell', 'match', 'encoding'],
      description: 'link only: what the edge carries — an emission kind (a selection), or "encoding" (the source view\'s channel BINDING, so the target follows a rebind; a view has that voice when it declares an encoding surface — see whats_here.links.views).',
    },
    channels: {
      type: 'array',
      items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' } }, required: ['from', 'to'] },
      description: 'link + kind "encoding" only: which channels follow, source channel → target channel. Omit for every channel both views share, by name (written out on the edge).',
    },
    response: {
      type: ['string', 'null'],
      enum: ['filter', 'highlight', 'navigate', 'mirror', 'none', null],
      description: 'link only: what the target does with it — filter drops rows, highlight dims them, navigate moves the viewport, mirror outlines the value, none turns the link off; null un-declares the edit (back to the def\'s rule).',
    },
    mapping: { type: 'array', description: 'link only, optional: [{ from, to }] field renames when the source field is not the target\'s column.' },
    asOf: { type: 'string', description: 'select/filter, optional: whats_here.asOf, copied verbatim — the position the answer you are acting on was made at (whats_here.offers lists the view + kind you may act on, and they are all good AS OF that one position). Stale (the position moved since) is refused, naming the current one; a session may require it.' },
    onClear: { type: 'string', enum: ['leave', 'showAll', 'excludeAll'], description: 'link only, optional: what the target does when the source CLEARS — showAll drops the clause (default), leave keeps the last emission in force, excludeAll keeps nothing.' },
    fold: { type: 'string', description: 'link only: how the emission folds down to the target\'s rows, in words — required when the edge crosses grains (the source emits over an aggregate the target does not show); whats_here.links.views[].grain says each view\'s.' },
    note: { type: 'string', description: 'The inert annotation text (annotate).' },
    analysisId: { type: 'string', description: 'A declared analysis id (analyze).' },
    fromCommitId: { type: 'string', description: 'The commit id to branch off (fork).' },
    label: { type: 'string', description: 'The name for the bookmark (bookmark).' },
    channel: { type: 'string', description: 'The visual channel to rebind, e.g. "x" | "y" | "color" (reencode) — must be valid for the view.' },
    slot: { type: 'string', enum: ['title', 'caption', 'altShort', 'altLong', 'howToRead'], description: 'describe only: which of the view\'s words to set.' },
    record: {
      type: 'object',
      description:
        'describe only: the words as a RECORD — { text, author: { kind: "agent", model? }, levels?: ["construction"|"statistic"|"trend"], basis?: { encodings?, filters?, columns?, analysisId? } }. ' +
        'An agent MUST state a basis (what the words were written against) and may never claim a cause. basis.filters is an OBJECT keyed by view — copy whats_here.filters verbatim ({} when nothing is selected; an empty clause for a view means no selection there; a list is refused); basis.encodings copies whats_here.effectiveEncodings[viewId] (never for "dashboard"). Omit `record` (or pass null) to go back to the def\'s own words.',
    },
    proposal: { type: 'boolean', description: 'describe only: PROPOSE the record for a person to accept instead of stating it (lands in the slot\'s proposal lane, never as the live words). A trend you perceive must be proposed; a statistic may be stated with a basis.' },
    bindings: {
      type: 'object',
      additionalProperties: { type: 'string' },
      description: 'reencode only: several channels in ONE act, channel -> column name (a swap is {x: <the field now on y>, y: <the field now on x>}). Judged as a whole, landed as one commit. Use instead of channel+field.',
    },
    fields: {
      type: 'array',
      description:
        'CELL-select only: the TWO fields selected in one gesture, x side then y side, e.g. ' +
        '["price", "category"]. Use together with values (and omit field/value/range). The view must ' +
        'declare the cell emission kind (a heatmap does; classic charts do not).',
    },
    ...OPTIONAL_INTENT,
  },
  required: ['verb'],
  additionalProperties: false,
} as const;

const DECLARE_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    analysisId: { type: 'string', description: 'A declared analysis id.' },
    ...OPTIONAL_INTENT,
  },
  required: ['analysisId'],
  additionalProperties: false,
} as const;

const WHY_SCHEMA = {
  type: 'object',
  properties: {
    target: {
      description:
        'A materialized column name (string), or { column } / { analysisId } for a scalar/test, ' +
        '{ viewId, slot } for a view\'s words, { kind: "selection", viewId } for what a view holds, ' +
        'or { kind: "chart", viewId } for what a view shows.',
    },
  },
  required: ['target'],
  additionalProperties: false,
} as const;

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
 * One LAYER, token-lean: the declared facts as the overview states them, with
 * every column's verdict reduced to the NAMES that fit — the same trade
 * `fullAnswer` makes for a view's own `fits`, and made here too because a
 * layer's verdicts are judged over a whole table of its own. A refusal's
 * sentence arrives with the refusal, when the agent tries the binding.
 */
function leanLayer(layer: LayerInfo): Record<string, unknown> {
  const { fits, ...declared } = layer;
  return { ...declared, ...(fits === undefined ? {} : { accepts: acceptsOf(fits) }) };
}

const FORK_SCHEMA = {
  type: 'object',
  properties: { fromCommitId: { type: 'string', description: 'The commit id to branch off.' }, ...OPTIONAL_INTENT },
  required: ['fromCommitId'],
  additionalProperties: false,
} as const;

const BOOKMARK_SCHEMA = {
  type: 'object',
  properties: { label: { type: 'string', description: 'The name for the bookmark.' }, ...OPTIONAL_INTENT },
  required: ['label'],
  additionalProperties: false,
} as const;

const PATHS_SCHEMA = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: ['list', 'switch', 'rename', 'new', 'archive', 'restore', 'discard', 'adopt'],
      description: 'What to do with the named paths.',
    },
    name: {
      type: 'string',
      description:
        'The path name: the switch target, the rename source, an optional custom name for new, or the ' +
        'path to archive / restore / adopt.',
    },
    newName: { type: 'string', description: 'The new name (rename only).' },
    commitId: {
      type: 'string',
      description:
        'The commit id: where a new path starts (new), or the point to keep when discarding — everything ' +
        'AFTER it on your path is hidden (discard; omit to use where the cursor is).',
    },
    includeArchived: {
      type: 'boolean',
      description: 'list only: also list the archived (hidden) paths, each flagged archived. Default false.',
    },
  },
  required: ['action'],
  additionalProperties: false,
} as const;

const COMPARE_SCHEMA = {
  type: 'object',
  properties: {
    a: { type: 'string', description: 'One side: a path name or a commit id.' },
    b: { type: 'string', description: 'The other side: a path name or a commit id.' },
  },
  required: ['a', 'b'],
  additionalProperties: false,
} as const;

const PROPOSE_CHART_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'A stable id for the chart (its view lands under chart:<id>).' },
    spec: { type: 'object', description: 'The Vega-Lite spec as JSON — a single-view mark with an encoding, NO data transforms (the host owns aggregation), NO inline data (the host supplies rows).' },
    rationale: { type: 'string', description: 'The chart\'s claim, e.g. "price vs rating reveals a relationship" — inert data, ledgered with the chart.' },
  },
  required: ['id', 'spec'],
  additionalProperties: false,
} as const;

/**
 * `whats_here`'s two optional narrowings. Both are authored constants (Q8) and
 * both are LOSSLESS: what they leave out is named on `omitted`, and asking
 * again without them gets it back.
 */
const WHATS_HERE_SCHEMA = {
  type: 'object',
  properties: {
    of: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Optional: the top-level parts you want, e.g. ["views", "columns"] — read `parts` for every name. ' +
        'Everything else is left out and listed on `omitted` with reason "not-asked". A name that is not a ' +
        'part is refused in a sentence naming the ones that are. Omit for the whole answer.',
    },
    since: {
      type: 'string',
      description:
        'Optional: an `asOf` from an earlier whats_here — the answer then carries only the parts that MOVED ' +
        'since that position, and lists the rest on `omitted` with reason "unchanged-since". `views` and ' +
        'links.edges come back narrowed to the entries that changed, as { delta: "by-id", by, order, changed }: ' +
        'take what you hold, replace the entries in `changed` by their id, and emit them in `order`. If this ' +
        'port cannot prove a delta from that position it serves the WHOLE answer and says so on `since` — it ' +
        'never guesses one.',
    },
  },
  additionalProperties: false,
} as const;

/**
 * TL-1 — the one honesty line every hiding action carries back, verbatim (an
 * authored constant, Q8: it is the LIBRARY's words, never runtime data). The UI
 * shows the same sentence on its confirm dialogs, so the human and the model are
 * told exactly the same truth.
 */
export const HIDDEN_NOT_ERASED = 'Hidden, not erased — the statistics remember.';

function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_.-]/g, '_');
}

/**
 * How many recent POSITIONS a port remembers the full answer at, so a `since`
 * from one of them can be proven rather than guessed.
 *
 * Small on purpose. A reader's loop is *ask in full once, then `since` every
 * turn*, and each of those answers is itself remembered at its own position —
 * so four covers that loop with room for a reader that skipped a turn or two,
 * and a reader who has fallen further behind is told so (`not-held`) and
 * served in full. Remembering more would mean holding more copies of the
 * largest thing this library serves in order to help a case the honest answer
 * already handles.
 */
export const LENS_MEMO_DEPTH = 4;

/** One position this port answered at, and the FULL answer it served there. */
interface RememberedAnswer {
  readonly full: Record<string, unknown>;
  readonly serialized: string;
  /**
   * Two DIFFERENT full answers were served at this position — the data
   * refreshed, or a record beside the log moved, without the cursor moving. A
   * reader holds one of them and this port cannot tell which, so a delta from
   * here cannot be proven and is refused rather than guessed.
   */
  readonly ambiguous: boolean;
}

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

export function vizAsTools(session: InteractionSession, opts?: VizToolsOptions): VizToolsPort {
  const projectAnalysisResult = analysisResultProjector(session.id, opts?.analysisResults);
  const ns = opts?.namespace ?? 'viz';
  const source: Actor = opts?.as ?? session.defaultActor;

  const NAMES = {
    whatsHere: sanitize(`${ns}.whats_here`),
    dispatch: sanitize(`${ns}.dispatch`),
    declare: sanitize(`${ns}.declare_analysis`),
    why: sanitize(`${ns}.why`),
    fork: sanitize(`${ns}.fork`),
    bookmark: sanitize(`${ns}.bookmark`),
    paths: sanitize(`${ns}.paths`),
    compare: sanitize(`${ns}.compare`),
    proposeChart: sanitize(`${ns}.propose_chart`),
  };

  const staticTools: VizTool[] = [
    { name: NAMES.whatsHere, description: WHATS_HERE_DESCRIPTION, inputSchema: structuredClone(WHATS_HERE_SCHEMA) },
    { name: NAMES.dispatch, description: DISPATCH_DESCRIPTION, inputSchema: structuredClone(DISPATCH_SCHEMA) },
    { name: NAMES.declare, description: DECLARE_ANALYSIS_DESCRIPTION, inputSchema: structuredClone(DECLARE_ANALYSIS_SCHEMA) },
    { name: NAMES.why, description: WHY_DESCRIPTION, inputSchema: structuredClone(WHY_SCHEMA) },
    { name: NAMES.fork, description: FORK_DESCRIPTION, inputSchema: structuredClone(FORK_SCHEMA) },
    { name: NAMES.bookmark, description: BOOKMARK_DESCRIPTION, inputSchema: structuredClone(BOOKMARK_SCHEMA) },
    { name: NAMES.paths, description: PATHS_DESCRIPTION, inputSchema: structuredClone(PATHS_SCHEMA) },
    { name: NAMES.compare, description: COMPARE_DESCRIPTION, inputSchema: structuredClone(COMPARE_SCHEMA) },
    { name: NAMES.proposeChart, description: PROPOSE_CHART_DESCRIPTION, inputSchema: structuredClone(PROPOSE_CHART_SCHEMA) },
  ];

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

  /**
   * Route the `paths` tool — mutations go through the SESSION methods (never
   * the refs directly). TL-1: the lifecycle actions (archive / restore /
   * discard / adopt) hide and move refs; not one of them deletes a step, and
   * the results say so in plain words the model reads back.
   */
  async function callPaths(args: Record<string, unknown>, agentCall?: AgentCallIdentity, correlationId?: string): Promise<VizToolResult> {
    switch (args['action']) {
      case 'list': {
        const list = session.paths({ includeArchived: args['includeArchived'] === true });
        return {
          ok: true,
          current: list.find((p) => p.active)?.name ?? null,
          paths: list,
          archived: session.paths({ includeArchived: true }).filter((p) => p.archived === true).length,
        };
      }
      case 'switch': {
        if (typeof args['name'] !== 'string') {
          return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths switch requires a string name' };
        }
        return { ...session.switchPath(args['name']) };
      }
      case 'rename': {
        if (typeof args['name'] !== 'string' || typeof args['newName'] !== 'string') {
          return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths rename requires string name and newName' };
        }
        return { ...session.renamePath(args['name'], args['newName']) };
      }
      case 'new': {
        const commitId = args['commitId'];
        const name = args['name'];
        if (typeof commitId !== 'string') {
          return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths new requires a string commitId' };
        }
        if (name !== undefined && typeof name !== 'string') {
          return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths new name, if present, must be a string' };
        }
        return { ...session.newPathAt(commitId, name) };
      }
      case 'archive': {
        if (typeof args['name'] !== 'string') {
          return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths archive requires a string name' };
        }
        const res = session.archivePath(args['name'], { as: source });
        return res.ok ? { ...res, note: HIDDEN_NOT_ERASED } : { ...res };
      }
      case 'restore': {
        if (typeof args['name'] !== 'string') {
          return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths restore requires a string name' };
        }
        return { ...session.restorePath(args['name'], { as: source }) };
      }
      case 'discard': {
        const commitId = args['commitId'];
        if (commitId !== undefined && typeof commitId !== 'string') {
          return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths discard commitId, if present, must be a string' };
        }
        const res = session.discardFromHere({ ...(commitId !== undefined ? { at: commitId } : {}), as: source });
        return res.ok ? { ...res, note: HIDDEN_NOT_ERASED } : { ...res };
      }
      case 'adopt': {
        if (typeof args['name'] !== 'string') {
          return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths adopt requires a string name' };
        }
        return { ...(await session.adoptPath(args['name'], { as: source, ...(agentCall !== undefined ? { agentCall } : {}), ...(correlationId !== undefined ? { correlationId } : {}) })) };
      }
      default:
        return {
          ok: false,
          reason: 'PAYLOAD_INVALID',
          detail: 'paths action must be one of list|switch|rename|new|archive|restore|discard|adopt',
        };
    }
  }

  /**
   * The last few positions this port answered at, so a `since` from one of
   * them is PROVEN against the answer that was actually served rather than
   * recomputed from a fold that may have moved for another reason. Keyed by
   * `asOf`, which is what a reader hands back. See {@link LENS_MEMO_DEPTH}.
   */
  const memo = new Map<string, RememberedAnswer>();

  /**
   * Remember the FULL answer at this position — on every call, narrowed or
   * not, because after applying a delta a reader HOLDS the full answer at the
   * position it was made at, and that is exactly what the next `since` names.
   *
   * Two different answers at one position mark it ambiguous, for good: a
   * reader holds one of them and nothing here can say which.
   */
  function remember(asOf: string, full: Record<string, unknown>): void {
    const serialized = JSON.stringify(full);
    const held = memo.get(asOf);
    if (held !== undefined) {
      if (held.serialized !== serialized) memo.set(asOf, { full, serialized, ambiguous: true });
      return;
    }
    memo.set(asOf, { full, serialized, ambiguous: false });
    // oldest position first out — a Map keeps insertion order, and re-serving at a
    // position it already holds does not move that position back to the front
    for (const oldest of memo.keys()) {
      if (memo.size <= LENS_MEMO_DEPTH) break;
      memo.delete(oldest);
    }
  }

  /** The WHOLE answer, before any narrowing: what the session decided, plus the answer's own stamp. */
  async function fullAnswer(): Promise<Record<string, unknown>> {
    // Token-lean projection of the encoding plane: the NAMES that fit each
    // channel (`accepts`) instead of every column's verdict — a refusal's
    // sentence arrives with the refusal, when the agent asks.
    const o = await session.overview();
    // `effective.bindings` already rides as `effectiveEncodings`; per view only what FOLLOWS and what was REFUSED stay
    return {
      ok: true,
      ...o,
      views: o.views.map(({ fits, effective, ...view }) => ({
        ...view,
        // a LAYER's verdicts are reduced the same way the view's are, for the same reason
        // — the spread keeps `layers` where it was, so only the value changes
        ...(view.layers === undefined ? {} : { layers: view.layers.map(leanLayer) }),
        ...(fits === undefined ? {} : { accepts: acceptsOf(fits) }),
        ...(effective === undefined ? {} : { effective: { followed: effective.followed, refused: effective.refused } }),
      })),
      // policy as data: what a reader may keep, and for how long (byte-stable, so a delta pays nothing for it)
      parts: SURFACE_PARTS,
      // and what all of it was true as of — never omitted, because narrowing is when it matters most
      basis: basisOf({ asOf: o.asOf, revision: session.revision, session: session.id, sources: o.sources }),
    };
  }

  /**
   * Serve `whats_here`, narrowed to what this reader asked for.
   *
   * With no `of` and no `since` the answer is the whole thing, byte for byte —
   * that is the law the rest of this hangs off, and it is why the narrowing
   * runs through one path rather than being special-cased away.
   */
  async function callWhatsHere(args: Record<string, unknown>): Promise<VizToolResult> {
    const asked = readLensArgs(args);
    if ('error' in asked) return { ok: false, reason: 'PAYLOAD_INVALID', detail: asked.error };
    const full = await fullAnswer();
    const asOf = full['asOf'] as string;
    // look the reader's position up BEFORE remembering this one: a `since` naming
    // the CURRENT position must mean the answer served there last, not this one
    const held = asked.since === undefined ? undefined : memo.get(asked.since);
    remember(asOf, full);

    let previous: Record<string, unknown> | undefined;
    let since: SinceDisclosure | undefined;
    if (asked.since !== undefined) {
      if (held === undefined) {
        since = {
          requested: asked.since,
          served: 'full',
          reason: 'not-held',
          detail: `no answer served at position ${asked.since} is still held — this port remembers the last ${LENS_MEMO_DEPTH} positions it answered at, so what follows is the whole answer`,
        };
      } else if (held.ambiguous) {
        since = {
          requested: asked.since,
          served: 'full',
          reason: 'not-held',
          detail: `position ${asked.since} named more than one answer in this session — the data or a record beside the log moved while the cursor did not — so a delta from it cannot be proven; what follows is the whole answer`,
        };
      } else {
        previous = held.full;
        since = { requested: asked.since, served: 'delta' };
      }
    }

    const narrowed = narrowParts(full, {
      ...(asked.of === undefined ? {} : { wanted: asked.of }),
      ...(previous === undefined ? {} : { previous }),
    });
    const omitted: readonly Omission[] = narrowed.omitted;
    return {
      ok: true,
      ...narrowed.parts,
      basis: full['basis'],
      ...(since === undefined ? {} : { since }),
      // absent when nothing was left out, so the whole answer is byte-identical to what it always was
      ...(omitted.length === 0 ? {} : { omitted }),
    };
  }

  return {
    tools: () => structuredClone(staticTools),
    async call(name: string, rawArgs?: unknown, context?: VizToolCallContext): Promise<VizToolResult> {
      // Project ONLY native execution identity; model args cannot stamp it and
      // a richer runtime context cannot smuggle fields onto the saved record.
      const identity = parseAgentCall(context, { optional: true, hostContext: true });
      if (!identity.ok) return { ok: false, reason: 'PAYLOAD_INVALID', detail: identity.detail, gap: session.gapLedger.file('guard-failed', 'toolCall', identity.detail, name) };
      const agentCall = identity.identity;
      const args = (rawArgs ?? {}) as Record<string, unknown>;
      switch (name) {
        case NAMES.whatsHere:
          return callWhatsHere(args);
        case NAMES.dispatch:
          return callDispatch(args, agentCall, context?.correlationId);
        case NAMES.declare: {
          if (typeof args['analysisId'] !== 'string') {
            return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'declare_analysis requires a string analysisId' };
          }
          return callDispatch({ verb: 'analyze', analysisId: args['analysisId'], ...(args['intent'] !== undefined ? { intent: args['intent'] } : {}) }, agentCall, context?.correlationId);
        }
        case NAMES.why: {
          const target = coerceWhyTarget(args['target']);
          if ('error' in target) return { ok: false, reason: 'PAYLOAD_INVALID', detail: target.error };
          const agentEventLog = context?.agentEventLog ?? opts?.agentEventLog?.();
          return { ...session.why(target, { ...(agentEventLog !== undefined ? { agentEventLog } : {}) }) };
        }
        case NAMES.fork:
          return callDispatch({ verb: 'fork', ...args }, agentCall, context?.correlationId);
        case NAMES.bookmark:
          return callDispatch({ verb: 'bookmark', ...args }, agentCall, context?.correlationId);
        case NAMES.paths:
          return await callPaths(args, agentCall, context?.correlationId);
        case NAMES.compare: {
          if (typeof args['a'] !== 'string' || typeof args['b'] !== 'string') {
            return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'compare requires string a and b (path names or commit ids)' };
          }
          return { ...(await session.compare(args['a'], args['b'])) };
        }
        case NAMES.proposeChart:
          return callProposeChart(args, agentCall, context?.correlationId);
        default:
          return { ok: false, reason: 'UNKNOWN_TOOL', tools: staticTools.map((t) => t.name) };
      }
    },
  };
}
