import type { CaptionOptions } from '../captions.js';
import type { Pointer, LandingStatus, PlayStatus } from '../types.js';
import type { ViewLookup, NoPlacementReason } from '../placementOf.js';
import type { ConditionPanelLookup } from '../conditionPlace.js';
import type { OnScreenAsking, OnScreenAnswer, AskStatus } from '../ask.js';
import type { VizToolsPort, VizPrepare, VizToolCallContext, VizPrepared } from 'vizfootprint/agent';

export interface OnScreenOptions extends CaptionOptions {
  /** The pointer that shows each act. */
  readonly pointer: Pointer;
  /** The host's lookup from a view id to the view on screen. */
  readonly views: ViewLookup;
  /**
   * The host's lookup from a view id to the selector of the element its condition panel (`<ColumnFilter>`) is drawn
   * in. A condition the view's chart has no place for (a range open at one end, several values, a column it does not
   * draw, a view that draws no chart) is then highlighted on that panel, with its words (`placementOf`). Absent: none.
   */
  readonly conditionPanels?: ConditionPanelLookup;
  /**
   * The host brings a view on screen (opens its tab, scrolls to it), best effort. Awaited before the place is
   * asked, but never longer than `revealWithin` and never past the call's stop. It must not wait on the port
   * `onScreen` returns: that call waits for this one's turn, so it runs only once the reveal is released.
   */
  readonly reveal?: (viewId: string) => void | Promise<void>;
  /** How long a reveal is awaited, in ms, before the place is asked anyway. Default 5000; `Infinity` waits for it. */
  readonly revealWithin?: number;
  /** The ends after which an act still lands. Default: `LANDS_ON`. A host whose acts cannot be undone passes `['pressed']`. */
  readonly landOn?: readonly LandingStatus[];
  /** The host's stop, asked once per call that makes an act. */
  readonly signal?: () => AbortSignal | undefined;
  /**
   * Light the rows a look points at on the host's other charts. Called for a look only when the tool call itself
   * named row ids (its field is the table's key), with those ids; with `null` when a later look names none, or the
   * pointing ends. Never called otherwise: a hover's answer counts rows, it does not list their ids.
   *
   * These rows are lit FOR THE AGENT, so every call says so in its second argument, `'agent'` (the session's word
   * for that actor). A host that passes its dashboard hover's `set` itself (`createDashboardHover().set`) is right
   * with no change: the store keeps the agent's lit rows apart from the person's own hover, and ending the one
   * never ends the other. A host that wraps it must pass the actor on, `(state, actor) => hover.set(state, actor)`:
   * a wrapper that drops it lights the rows in the person's voice, and an agent that reads where the person's
   * pointer is (`VizToolsOptions.attention`) is then handed its own look back as the person's.
   */
  readonly hover?: (state: { readonly table: string; readonly ids: readonly string[] } | null, actor: 'agent') => void;
  /**
   * Ask a person before a call lands. Called once for every call that may land something: one the port says lands a
   * commit (`approvable` not `false`; a call a host built by hand that does not say is asked too), whatever it
   * shows, and one that shows an act or an item that is not a look. Not asked only when both say nothing lands (a
   * read, a look). Called after the pointer has gone to the place and said the words (`asking.words`), the pointer
   * held meanwhile; a call with no place on screen, or that shows nothing, is asked with nothing drawn, the pointer
   * held all the same. Answer `{ approval: { by: 'user', approver? } }` for a yes: the press is drawn and the call
   * lands with that approval, unless the port's `stale` says the session moved while the person was asked: then
   * nothing lands and nothing is recorded (`moved`), with a place on screen or none. Answer `{ decline: { by: 'user', approver?, reason? } }` for a no: the port's `decline`
   * records it, nothing is pressed and nothing lands. No answer (`asking.signal` aborts, `askWithin` passes, `ask`
   * throws, the answer is neither shape, or it is not `by: 'user'`: the answer here is the person's): nothing lands
   * and nothing is recorded. The library draws no dialog: this is the host's own.
   */
  readonly ask?: (asking: OnScreenAsking) => Promise<OnScreenAnswer>;
  /** How long an ask is awaited, in ms, before the call ends with no answer. Default `Infinity`: a person takes the time they take. NaN or less than 0 is no wait. */
  readonly askWithin?: number;
}

/** A port wrapped by `onScreen`: its `prepare` reads a call, or takes one the host already prepared on the port and wraps it, never preparing it again. */
export interface OnScreenPort extends VizToolsPort, VizPrepare {
  prepare(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizPrepared>;
  prepare(held: VizPrepared): Promise<VizPrepared>;
}

/**
 * How an act was shown, as a tool result carries it under `shown`. `reason` is present when the act had no placement.
 * `items` is present when a call showed more than one item (`VizPrepared.shows`): what happened to each, in order;
 * `status` and `says` stay the call's own end.
 */
export interface ShownOnScreen {
  /** The pointer's end, or, for a call that was asked (`ask`), `declined` or `not-answered`. */
  readonly status: PlayStatus | AskStatus;
  readonly says: string;
  /**
   * Why the act had no placement; or `cannot-tell-moved`: a yes landed on a port that hands no `stale`, so whether the
   * session moved was not checked before it was drawn (where the play would press, it only highlighted).
   */
  readonly reason?: NoPlacementReason | 'cannot-tell-moved';
  readonly items?: readonly ShownOnScreen[];
}

export type Ready = Extract<VizPrepared, { readonly status: 'ready' }>;

/** What is shown at one of the pointer's own ends. */
export type AtAnEnd = ShownOnScreen & { readonly status: PlayStatus };

/** A call that is asked before it lands: what the host's `ask` is told will land. */
export type Asked = Omit<OnScreenAsking, 'words' | 'signal'>;

/**
 * An item with no place: an act `placementOf` could not place, a look whose rows the host could not light, or a call
 * that shows nothing at all (`lands`: it lands whatever `landOn` says, as such a call always has).
 */
export type Unplaced = { readonly placed: false; readonly reason?: NoPlacementReason; readonly words: string; readonly lands?: true };
