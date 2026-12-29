import type { openHistoryReader } from '../session/orderedHistory/reader.js';
import type { DispatchAction, InteractionSession } from '../session/index.js';
import type { Actor } from '../cause/index.js';
import type { AgentCallIdentity, Approval } from '../log/index.js';
import type { SelectionHistoryGrant } from '../session/selectionHistoryReader.js';
import type { GapRow } from '../session/index.js';
import type { AgentEventFrame } from '../why/index.js';
import type { CompactAnalysisOptions } from './compactAnalysis.js';
import type { SelectionHistoryTool } from './selectionChanges.js';
import type { VizGestureTool } from './gestures/menu.js';
import type { Meanings } from '../meaning/index.js';
import type { VizAttentionReader } from './attention/read.js';
import type { VizNoteOptions } from './note/route.js';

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

/** A look at a whole view, or at one whole column of it: the view, and the column when there is one. */
export interface VizLooksAt {
  readonly viewId: string;
  /** A column of the view's table. Absent = the whole view. */
  readonly field?: string;
}

/** What a host states when it lands a held call. */
export interface VizLandOptions {
  /**
   * Who approved the call, as the HOST states it: recorded on every commit the call lands (`CommitRecord.approval`).
   * The call then lands only while the session stands where it stood when the call was prepared. The library
   * takes it as stated: it does not check that the approver is someone other than whoever asked for the act.
   */
  readonly approval?: Approval;
}

/** What a host states when someone declines a held call. */
export interface VizDeclineOptions {
  /** Who declined, in the library's actor words. */
  readonly by: Actor;
  /** The host's own label for whoever declined (1 to 256 characters). Kept on the session's gap row, never in an answer. */
  readonly approver?: string;
  /** Why, in the decliner's words: inert text, kept up to 300 characters. */
  readonly reason?: string;
}

/**
 * What a host's own door on a prepared call answers when it does not do what was asked:
 * - `PAYLOAD_INVALID`: the approval or the decline could not be read. Nothing was done; the call can still be landed or declined.
 * - `NOTHING_TO_APPROVE`: the call lands no commit (a read, a step, a fork, a bookmark, a change of a path's name),
 *   so it has no place for an approval or a decline. Nothing was recorded; land it with no approval.
 * - `ALREADY_LANDED`: something of the call landed, or may have (its land has not answered yet, or failed with an
 *   error), so it cannot be declined; or its land was started without the approval now stated, which is recorded nowhere.
 * - `DECLINED`: the call was declined. `declined` says by whom and, when one was given, why. Its `land` answers this too.
 */
export type VizHeldRefusal =
  | { readonly ok: false; readonly reason: 'PAYLOAD_INVALID' | 'NOTHING_TO_APPROVE' | 'ALREADY_LANDED'; readonly detail: string }
  | { readonly ok: false; readonly reason: 'DECLINED'; readonly detail: string; readonly declined: { readonly by: Actor; readonly reason?: string } };

/**
 * What a call would do, before anything lands. More statuses may be added in a
 * minor release: treat one you do not know as "not landed".
 *
 * `refused` is the port's refusal, or the session's: a call that a person may
 * be asked about is put to the session's rules first, so that nobody is asked
 * in vain. `ready` is still no promise: the session judges the act again when it
 * lands, and what changed since, or what only a run shows, is refused there.
 */
export type VizPrepared =
  | { readonly status: 'refused'; readonly result: VizToolResult }
  | {
      readonly status: 'ready';
      /** The bare tool name (`dispatch`), whatever the namespace or name style. */
      readonly tool: string;
      /**
       * Whether the call lands a commit, so a person's yes or no is about something: `false` exactly when its land
       * lands none (a read, a step, a look, a fork, a bookmark, a navigate to a view, a call refused for its
       * identity, a `clear_all` with nothing in force). When `true`, `land({ approval })` records the approval and
       * `decline` records the no, on a session the library built; on another session both answer
       * `NOTHING_TO_APPROVE` and the call still lands. Read before either door is used. Every port the library
       * builds sets it; optional in the type, as `stale` and `decline` are, for a call a host builds by hand.
       */
      readonly approvable?: boolean;
      /** The one act landing hands the session, equal to what it receives, as a deeply frozen copy; absent for a read and for a tool that lands no single act. */
      readonly act?: DispatchAction;
      /**
       * What a tool that is not one dispatch will do or point at, in order, for a host that shows it: a deeply
       * frozen copy, read from what prepare held, equal to what the land does. Never set together with `act`;
       * absent for a tool that shows nothing.
       */
      readonly shows?: readonly VizShowing[];
      /**
       * What a look at a whole view, or at one whole column of it (`field`), points at: `hover` with no value sets
       * it instead of `act` and `shows`, as a deeply frozen copy. It selects nothing, lands nothing and names no
       * row. A host that shows it points at the column where the view names it (an axis title, a legend, a header)
       * or at the view itself (`onScreen` in `vizfootprint/ui/pointer`); a host that does not know it lands the call
       * as a read.
       */
      readonly looksAt?: VizLooksAt;
      /**
       * Land the call and answer its result. A second call answers the first one's promise: the call never lands twice.
       *
       * `land({ approval })` states who approved it. The approval is recorded on every commit the call lands, and
       * the call lands only where the session stood at prepare. It runs an analysis by its name only while that is the
       * one that stood there then, and adopts a path only while that has the steps it had then (`guard-failed` otherwise,
       * and nothing lands). An adopt stops at the first step that does not land. If the session moved, a call of one act lands
       * nothing and answers `POSITION_MOVED`. A call of several steps (`clear_all`, `open`, an adopted path) is
       * judged step by step: the steps it landed before the session moved stay landed, with the approval, the
       * rest are not sent, and the answer says which. An approval that cannot be read, or one beside a call that
       * lands no commit, is answered as a value ({@link VizHeldRefusal}) and nothing lands.
       *
       * The answer says who KIND approved (`approval.by` on a commit it carries) and never the host's label.
       */
      land(options?: VizLandOptions): Promise<VizToolResult>;
      /**
       * True when the session stands elsewhere than where it stood when this call was prepared, when a relative
       * step would now lead elsewhere, when the analysis that it runs by its name is not known to be the same one, or
       * when the path that it adopts has other steps. A read: ask it any number of times, before or after `land`.
       *
       * The position names the cursor only: the commit the session stands at. Data that changes under an unchanged
       * cursor (a table the host replaced) is not a moved position, here or for an approved `land`.
       *
       * Every port the library builds hands this door and `decline`. Both are optional in the type because a host
       * may build a prepared call of its own (a port it hands to a wrapper), and such a call may have neither.
       */
      stale?(): boolean;
      /**
       * Record that someone declined the call: no commit lands. The session files one gap under `declined` and,
       * where an ordered history is open, its `refused` act. Answers {@link VizHeldRefusal} `DECLINED`, a value a
       * host can hand the model as the tool result. Once only: a second `decline` answers the first one's answer,
       * and `land` then answers it too. A call cannot be declined once something of it landed; a land the session
       * refused whole landed nothing, and leaves the call open to a decline. It does not depend on the position.
       */
      decline?(options: VizDeclineOptions): VizToolResult;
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
   * Read a call; land nothing. A call that is refused as things stand comes back
   * `refused`; anything else is `ready`, and its `land` does all the call does.
   * The session's refusal of an act is on record then, as the one of a land is
   * (`gaps()`); a refusal of the port's own is not.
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
   * a whole column or a whole view, a read). The menu lists them after every other tool, in that order, whatever the order here.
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
  /**
   * Offer `note`: the agent writes a finding into the dashboard's notes, citing the commits, bookmarks or saved
   * selections it rests on, as one `describe` of a note (`./note/README.md`). `true`, or `{ model }` to record the
   * model that writes them as the author's. The menu lists it after every other tool but the gesture tools.
   */
  notes?: boolean | VizNoteOptions;
}
