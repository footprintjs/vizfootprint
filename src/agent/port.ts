import type { openHistoryReader } from '../session/orderedHistory/reader.js';
import type { DispatchAction, InteractionSession } from '../session/index.js';
import type { Actor } from '../cause/index.js';
import type { AgentCallIdentity } from '../log/index.js';
import type { SelectionHistoryGrant } from '../session/selectionHistoryReader.js';
import type { GapRow } from '../session/index.js';
import type { AgentEventFrame } from '../why/index.js';
import type { CompactAnalysisOptions } from './compactAnalysis.js';
import type { SelectionHistoryTool } from './selectionChanges.js';
import type { VizGestureTool } from './gestures/menu.js';
import type { Meanings } from '../meaning/index.js';
import type { VizAttentionReader } from './attention/read.js';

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

/** Host execution context, NOT part of any model-visible input schema. */
export interface VizToolCallContext extends AgentCallIdentity {
  /** Optional host-owned turn/batch label; never used to prove the exact join. */
  readonly correlationId?: string;
  /** Previously issued by this reader. Only the trusted host supplies this id. */
  readonly historyDeliveryId?: string;
  readonly agentEventLog?: readonly AgentEventFrame[];
}

/**
 * One thing a tool that is not one dispatch will do or point at, for a host that
 * shows it (`VizPrepared.shows`):
 * - `act`: an act the land hands the session, as it receives it;
 * - `step`: the cursor moves to the commit `to`, as a step `back`, `forward`, or `to` a named commit;
 * - `look`: a pointer at the mark of `value` on `field` of a view, which selects nothing. `rows` is there only
 *   when the call itself named row ids: the value is a row id of `table`.
 */
export type VizShowing =
  | { readonly kind: 'act'; readonly act: DispatchAction }
  | { readonly kind: 'step'; readonly to: string; readonly direction: 'back' | 'forward' | 'to' }
  | {
      readonly kind: 'look';
      readonly viewId: string;
      readonly field: string;
      readonly value: unknown;
      readonly rows?: { readonly table: string; readonly ids: readonly string[] };
    };

/**
 * What a call would do, before anything lands. More statuses may be added in a
 * minor release: treat one you do not know as "not landed".
 *
 * `ready` means the port could read the call, not that the session will accept
 * it: the session judges the act when it lands, and its refusal is the result.
 */
export type VizPrepared =
  | { readonly status: 'refused'; readonly result: VizToolResult }
  | {
      readonly status: 'ready';
      /** The bare tool name (`dispatch`), whatever the namespace or name style. */
      readonly tool: string;
      /** The one act landing hands the session, equal to what it receives, as a deeply frozen copy; absent for a read and for a tool that lands no single act. */
      readonly act?: DispatchAction;
      /**
       * What a tool that is not one dispatch will do or point at, in order, for a host that shows it: a deeply
       * frozen copy, read from what prepare held, equal to what the land does. Never set together with `act`;
       * absent for a tool that shows nothing.
       */
      readonly shows?: readonly VizShowing[];
      /** Land the call and answer its result. A second call answers the first one's promise: the call never lands twice. */
      land(): Promise<VizToolResult>;
    };

export interface VizToolsPort {
  /** Present only when the host registers the scalar selection history tool. */
  readonly selectionHistory?: SelectionHistoryTool;
  readonly pathEventPaging?: { dispose(): void };
  /** The STATIC tool array — identical bytes for the life of the session. */
  tools(): VizTool[];
  /** Route a tool call by name. Unknown names / verbs return a structured error result. */
  call(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizToolResult>;
}

/**
 * A port that can read a call before it lands it. `vizAsTools` and the approval
 * port offer it beside `VizToolsPort`; their `call` is `prepare`, then `land`.
 */
export interface VizPrepare {
  /**
   * Read a call; land nothing. A refusal that records nothing comes back
   * `refused`; anything else is `ready`, and its `land` does all the call does.
   * What was read is held here: a later change to `args`, to `context` or to the
   * handed-out `act` changes nothing that lands, on every route.
   */
  prepare(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizPrepared>;
}

/** Host authorization for this live reader's complete ordinary overview and optional attribution. */
export interface OverviewReadGrant {
  /** Authorize presence, size and fit decisions for requested parts of this projection. */
  readonly overviewPartSizes?: true;
  /** Authorize the complete native path-event cut and its count. */
  readonly pathEvents?: true;
  readonly session: InteractionSession;
  readonly reader: string;
  readonly revision: string;
  readonly selectionActors?: true;
  readonly pathEventOrigins?: import('../session/orderedHistory/pathOrigin/grant.js').PathEventOriginGrant;
}

export interface VizToolsOptions {
  /** Offer a read-only listing of the library’s built-in charts and their settings. */
  chartKinds?: boolean;
  /**
   * Offer the tools for what a person does with one gesture, each named as it is on the menu: `step` (back,
   * forward, or to a commit), `clear_all`, `rows`, `open` (bring a view to the front) and `hover` (point at a mark,
   * a read). The menu lists them after every other tool, in that order, whatever the order here.
   */
  gestures?: readonly VizGestureTool[];
  /** Cap compact UTF-8 overview replies. Requires a current scoped readPosition grant. */
  overviewMaxBytes?: number;
  /** Enable native path-event paging on a live, budgeted tool port. */
  pathEventPaging?: true;
  /** Bind exact overview read positions to a host-owned grant. Rotate it when the reader or policy changes. */
  readPosition?: () => OverviewReadGrant | undefined;
  /** Include recorded selection and clear actors in this registration's overview answers. */
  selectionActors?: boolean;
  /** Enroll this exact-position port for native path origins under the current row grant. */
  pathEventOrigins?: true;
  /** Serve an ordered acts page only for this live session and the issued host delivery. */
  acts?: Pick<ReturnType<typeof openHistoryReader>, 'page'>;
  /** Bind this registration to the current immutable host grant for the session and acting principal. */
  selectionHistory?: () => SelectionHistoryGrant | undefined;
  /** Read at why-call time; a live runtime may append frames between calls. */
  agentEventLog?: () => readonly AgentEventFrame[] | undefined;
  /** Namespace prefix for tool names. Default `'viz'`. */
  namespace?: string;
  /** Opt in to reversible provider names of at most 64 ASCII characters. */
  names?: import('./toolNames.js').VizToolNameStyle;
  /**
   * Acting principal stamped on every act made through this port. Default:
   * `'agent'` — this is an agent's door, so it never falls back to the
   * session's default actor. A host that serves the port to another principal
   * says so here. Tool arguments cannot set it (`cause` and `as` are refused
   * by name).
   */
  as?: Actor;
  /** Optional compact successful-analysis output; default preserves the complete native result. */
  analysisResults?: CompactAnalysisOptions;
  /**
   * The app's meaning table, only as `readMeanings` served it (`vizfootprint/meaning`), checked against this session's
   * views when the port is made: `viz.whats_here` answers the part `meanings`, and a selection `viz.dispatch` lands
   * answers its `declared` meaning.
   */
  meanings?: Meanings;
  /**
   * Where the person's pointer is now, asked of the host at each `viz.whats_here` answer and carried on it as
   * `attention`. A fact about the moment: nothing is filtered by it and nothing is recorded (`./attention/README.md`).
   */
  attention?: VizAttentionReader;
}
