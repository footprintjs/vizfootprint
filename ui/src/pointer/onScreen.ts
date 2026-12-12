/**
 * A TOOL CALL ON SCREEN. `onScreen(port, options)` wraps an agent's tool port
 * so that an act a call makes is shown where a person would have made it: the
 * arrow glides to the place and performs the gesture, the act lands at the
 * press, and the tool's result says how it was shown (`shown`).
 *
 * It joins three parts and adds nothing of its own: the port's `prepare` (what
 * act a call would make, before it lands), `placementOf` (where that act is
 * made) and the pointer's `play` (show it, land it at the press). Every
 * sentence comes from the pointer or from `placementOf`.
 *
 * It reads the agent port only as a type, as `placementOf` reads the session's
 * act: the pointer never holds a session or a port of its own making.
 *
 * It never hangs the line: the host's `reveal` is raced against the call's
 * stop and released after `revealWithin`, so a reveal that never settles (or
 * one that waits on this port, whose turn it holds) costs at most that wait.
 *
 * WITH `ask`, a person says yes or no before an act lands: the pointer goes to
 * the place and says so (`wait`, holding the pointer), the host's `ask` is
 * awaited (`./ask.ts`), and then the press is drawn and the act lands with the
 * yes as its approval, or the no is handed to the port's `decline`, or, with
 * no answer, nothing lands. A yes is pressed only while the call would still
 * land where it was prepared (`stale`, asked just before the press). The
 * person's turn is the call's: a waiting ask holds the line, as a play does.
 * With no `ask`, nothing here differs.
 */
import { readLandOptions, type VizHeldRefusal, type VizLandOptions, type VizLooksAt, type VizPrepare, type VizPrepared, type VizShowing, type VizToolCallContext, type VizToolResult, type VizToolsPort } from 'vizfootprint/agent';
import type { DispatchAction } from 'vizfootprint/session';
import { askFor, LONGEST_TIMER, type AskStatus, type OnScreenAnswer, type OnScreenApproval, type OnScreenAsking, type ReadAnswer } from './ask.js';
import { oneAtATime } from './oneAtATime.js';
import type { ConditionPanelLookup } from './conditionPlace.js';
import { placementOf, type NoPlacementReason, type PlacementAnswer, type RecordedAct, type ViewLookup } from './placementOf.js';
import { LANDS_ON } from './play.js';
import type { LandingStatus, Placement, PlayStatus, Pointer, PointerTarget, WaitResult } from './types.js';
import { ASKED_DETAIL, notLandedDetail, said } from './words.js';

import { createCaptions, type StepCaption, type StepCount } from './captions.js';

export interface OnScreenOptions {
  /** Default: the pointer's stage. Pass false to hide progress, or render each update (null clears it). */
  readonly captions?: false | ((data: StepCaption | null) => void);
  /** Host-owned position in the larger task, sampled once per shown act. */
  readonly stepCount?: (act: RecordedAct) => StepCount | undefined;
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

type Ready = Extract<VizPrepared, { readonly status: 'ready' }>;

/** What is shown at one of the pointer's own ends. */
type AtAnEnd = ShownOnScreen & { readonly status: PlayStatus };

/** A call that is asked before it lands: what the host's `ask` is told will land. */
type Asked = Omit<OnScreenAsking, 'words' | 'signal'>;

/**
 * An item with no place: an act `placementOf` could not place, a look whose rows the host could not light, or a call
 * that shows nothing at all (`lands`: it lands whatever `landOn` says, as such a call always has).
 */
type Unplaced = { readonly placed: false; readonly reason?: NoPlacementReason; readonly words: string; readonly lands?: true };

/** How long a reveal is awaited by default, in ms. */
const REVEAL_WITHIN = 5000;

/**
 * Every prepared call any `onScreen` handed out, played by that one's pointer when it lands. Each `onScreen` keeps its
 * own as well: one handed back to the `onScreen` that wrapped it is that call; one another `onScreen` wrapped is
 * handed back as it is by an `onScreen` with no `ask`, and refused by one with an `ask` (it cannot add its question to
 * a call another pointer plays).
 */
const WRAPPED = new WeakSet<object>();

/** A ticket must never wrap a call which already owns a pointer or an approval handler. */
export function isScreenCall(call: VizPrepared): boolean {
  return WRAPPED.has(call);
}

/** Every prepared call that has an ask: one an `onScreen` with `ask` handed out, or one an `onScreen` wrapped over such a call. */
const ASKING = new WeakSet<object>();

/** An approval stated at `land` beside `ask`: one source of the yes. */
const ONE_SOURCE: VizHeldRefusal = Object.freeze({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.oneSource });

/** A call whose inner port already asks, reaching an `onScreen` with `ask`: refused before anyone is asked. */
const ASKED_TWICE: VizPrepared = Object.freeze({ status: 'refused', result: Object.freeze({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.askedTwice }) });

/** A held call another `onScreen` wrapped, handed to one with `ask`: refused, nothing done. */
const WRAPPED_ELSEWHERE: VizPrepared = Object.freeze({ status: 'refused', result: Object.freeze({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.wrappedElsewhere }) });

/** Whether `first` is a call the host already prepared (a `ready` or a `refused` one), not a tool name. */
const isHeld = (first: unknown): first is VizPrepared =>
  first !== null && typeof first === 'object' && ((first as { readonly status?: unknown }).status === 'ready' || (first as { readonly status?: unknown }).status === 'refused');

/** The view an act names, if it names one. */
function viewOf(act: DispatchAction): string | undefined {
  const viewId = (act as { readonly viewId?: unknown }).viewId;
  return typeof viewId === 'string' ? viewId : undefined;
}

/** How a look's play ended, in a look's own words where the pointer's sentence names an act that lands; any other sentence (a dispose, no place) is already true of a look. */
function lookSays(says: string, target: PointerTarget): string {
  if (says === said.stopped(target)) return said.lookStopped(target);
  if (says === said.overtaken(target)) return said.lookOvertaken(target);
  return says;
}

/** The view a shown item brings on screen: the view an act or a look names (for the focus note of an arrangement, the view it brings to the front); none for a step. */
function viewToReveal(item: VizShowing): string | undefined {
  if (item.kind === 'look') return item.viewId;
  if (item.kind === 'step') return undefined;
  const viewId = viewOf(item.act);
  if (viewId === undefined || !viewId.startsWith('layout:')) return viewId;
  const note = item.act as { readonly field?: unknown; readonly value?: unknown };
  return note.field === 'focus' && typeof note.value === 'string' ? note.value : undefined;
}

/** A shown item as the pointer places it. */
function recordedOf(item: VizShowing): RecordedAct {
  if (item.kind === 'act') return item.act;
  if (item.kind === 'look') return { look: { viewId: item.viewId, field: item.field, value: item.value } };
  return item.direction === 'to' ? { seek: item.to } : { step: item.direction };
}

/** How an item with no place is shown: not drawn, with the reason and the words. */
const shownWithNoPlace = (item: Unplaced): ShownOnScreen & { readonly status: 'no-place' } => ({ status: 'no-place', ...(item.reason !== undefined ? { reason: item.reason } : {}), says: item.words });

/** A call that did not land, with the sentence why. */
const refusedWith = (shown: ShownOnScreen, detail: string): VizToolResult => ({ ok: false, reason: 'NOT_LANDED', detail, shown });
/** A call that did not land at one of the pointer's ends; a look's `detail` names a look, as its `says` does. */
const notLanded = (shown: AtAnEnd, look = false): VizToolResult => refusedWith(shown, notLandedDetail(shown.status, look));

/**
 * Bring a view on screen, best effort: `true` when the call was stopped first. The reveal is released when it
 * settles (or throws), when the stop comes, or when `within` ms pass, whichever is first. `signal` is not yet aborted.
 */
export function bringOnScreen(reveal: (viewId: string) => void | Promise<void>, viewId: string, signal: AbortSignal | undefined, within = REVEAL_WITHIN): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = (stopped: boolean): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onStop);
      resolve(stopped);
    };
    const onStop = (): void => done(true);
    signal?.addEventListener('abort', onStop, { once: true });
    // NaN or a negative wait is no wait; past the longest timer is waited without one
    if (!(within > LONGEST_TIMER)) timer = setTimeout(() => done(false), within > 0 ? within : 0);
    try {
      // the host could not bring the view on screen: the place is asked anyway, and the play says what it found
      Promise.resolve(reveal(viewId)).then(() => done(false), () => done(false));
    } catch {
      done(false);
    }
  });
}

/** The approval a host stated at a land, as the port's reader read it; `undefined` when it stated none. */
type StatedApproval = Extract<ReturnType<typeof readLandOptions>, { readonly ok: true }>['approval'];
/** Whether two lands state the same approval: the same kind of actor under the same label. */
const sameApproval = (a: NonNullable<StatedApproval>, b: StatedApproval): boolean => a.by === b?.by && a.approver === b?.approver;

export function onScreen(port: VizToolsPort & VizPrepare, options: OnScreenOptions): OnScreenPort {
  return screenPort(port, options, false);
}

/** Tickets also check freshness for a read-only hover and before opening a prompt. */
export function screenPort(port: VizToolsPort & VizPrepare, options: OnScreenOptions, ticketed: boolean): OnScreenPort {
  const { pointer, views, ask, conditionPanels } = options;
  const expired = (ready: Ready) => ticketed && ready.stale!();
  const refresh = () => ({ ok: false, reason: 'refresh_context', shown: { status: 'stopped', says: 'Refresh the chart before showing this action.' } });
  const captions = createCaptions(options.captions === false ? undefined : options.captions ?? pointer.caption, options.stepCount);
  const landOn = options.landOn ?? LANDS_ON;
  const revealWithin = options.revealWithin ?? REVEAL_WITHIN;
  const askWithin = options.askWithin ?? Infinity;
  const inTurn = oneAtATime();
  /** The calls this `onScreen` handed out. */
  const mine = new WeakSet<object>();

  /** Bring a view on screen first, best effort: `true` when the call was stopped meanwhile. A call already stopped is not revealed. */
  const revealed = async (viewId: string | undefined, signal: AbortSignal | undefined): Promise<boolean> =>
    viewId !== undefined && options.reveal !== undefined && signal?.aborted !== true && await bringOnScreen(options.reveal, viewId, signal, revealWithin);

  /**
   * Show the act, and land it at the press. `act` is the frozen copy the port handed out at prepare. A look is a
   * look in every sentence: its stop names the look, not an act.
   */
  async function show(ready: Ready, act: RecordedAct, viewId: string | undefined, signal: AbortSignal | undefined, look = false, asked?: Asked): Promise<VizToolResult> {
    if (expired(ready)) return refresh();
    if (!signal?.aborted) captions.start(act);
    // a call stopped before it began is not revealed: the play below says it was stopped, at its place or with none
    if (!ticketed && await revealed(viewId, signal)) return notLanded({ status: 'stopped', says: said.stoppedRevealing(viewId!) }, look);
    if (expired(ready)) return refresh();
    const place = placementOf(act, views, conditionPanels);
    if (expired(ready)) return refresh();
    if (asked !== undefined) return askThenLand(ready, place, asked, signal, look);
    if (!place.placed) {
      // nothing is drawn: the pointer shows an act at a place, and this act has none; the sentence rides in the result
      if (signal?.aborted === true) return notLanded({ status: 'stopped', says: look ? said.lookStoppedWithNoPlace() : said.stoppedWithNoPlace() }, look);
      return unplaced(ready, { status: 'no-place', reason: place.reason, says: place.words }, look);
    }
    const played = await pointer.play(place.placement, () => ready.land(), {
      ...(signal !== undefined ? { signal } : {}), landOn, ...(ticketed && { stale: ready.stale }),
    });
    const shown: AtAnEnd = { status: played.status, says: look ? lookSays(played.says, place.placement.target) : played.says };
    // `answer` is what `ready.land()` answered: present, as `landed` is true
    return played.landed ? { ...(played.answer as VizToolResult), shown } : notLanded(shown, look);
  }

  /** An item that is not drawn lands as an act with no place does: when `landOn` holds `no-place`. */
  async function unplaced(ready: Ready, shown: AtAnEnd, look = false): Promise<VizToolResult> {
    if (!landOn.includes('no-place')) return notLanded(shown, look);
    return { ...(await ready.land()), shown };
  }

  /**
   * Ask the person, then land the yes or record the no. The pointer goes to the place and says it waits, holding the
   * pointer until the answer (a stop, a dispose or another act ends the wait, and the ask's signal aborts); an act
   * with no place is asked with nothing drawn, unless it could not land anyway.
   */
  async function askThenLand(ready: Ready, place: PlacementAnswer | Unplaced, asked: Asked, signal: AbortSignal | undefined, look: boolean): Promise<VizToolResult> {
    const placement = place.placed ? place.placement : undefined;
    const noPlace: Unplaced | undefined = place.placed ? undefined : place;
    const stoppedHere = (): VizToolResult =>
      notLanded(placement !== undefined ? { status: 'stopped', says: look ? said.lookStopped(placement.target) : said.stopped(placement.target) } : { status: 'stopped', says: look ? said.lookStoppedWithNoPlace() : said.stoppedWithNoPlace() }, look);
    const overtakenHere = (): VizToolResult =>
      notLanded(placement !== undefined ? { status: 'overtaken', says: look ? said.lookOvertaken(placement.target) : said.overtaken(placement.target) } : { status: 'overtaken', says: look ? said.lookOvertakenWithNoPlace() : said.overtakenWithNoPlace() }, look);
    if (noPlace !== undefined) {
      if (signal?.aborted === true) return stoppedHere();
      // an act with no place lands only when `landOn` holds `no-place`: one that could not land is not asked about
      if (noPlace.lands !== true && !landOn.includes('no-place')) return notLanded(shownWithNoPlace(noPlace), look);
    }
    const stop = new AbortController();
    const onStop = (): void => stop.abort();
    signal?.addEventListener('abort', onStop, { once: true });
    try {
      const words = placement !== undefined ? said.asking(placement.target) : said.askingWithNoPlace();
      let answering: Promise<ReadAnswer> | undefined;
      const question = (): Promise<ReadAnswer> => (answering ??= expired(ready)
        ? Promise.resolve({ kind: 'none', why: 'stopped' })
        : askFor(ask!, { ...asked, words }, stop, askWithin));
      // the pointer is held for the whole ask, with a place or none: a stop, a dispose or another act ends the wait,
      // and with it the ask
      const waited: WaitResult = await pointer.wait(placement ?? null, words, { ...(signal !== undefined ? { signal } : {}), until: question, ...(ticketed && { requireVisible: true }) });
      if (waited.status === 'stopped' || waited.status === 'overtaken') {
        // the ask is not wanted any more: its signal aborts, and nothing lands
        stop.abort();
        return waited.status === 'stopped' ? stoppedHere() : overtakenHere();
      }
      if (ticketed && waited.status !== 'waiting') return notLanded({ status: waited.status, says: waited.says });
      const read = await question();
      // what the pointer says of the answer is drawn only where it waits: at a place it found, still its own
      const sayAtPlace = (says: string): void => {
        if (waited.status === 'waiting') pointer.point(placement!, says);
      };
      if (read.kind === 'none') {
        if (read.why === 'stopped') return stoppedHere();
        const says = said.notAnswered(read.why, placement?.target);
        sayAtPlace(says);
        return refusedWith({ status: 'not-answered', says }, ASKED_DETAIL.notAnswered);
      }
      if (read.kind === 'no') return declined(ready, read.decline, placement, sayAtPlace);
      return await landTheYes(ready, read.approval, placement, noPlace, signal, look);
    } finally {
      signal?.removeEventListener('abort', onStop);
    }
  }

  /** The no, handed to the port's `decline` as it is; a port with none records it nowhere, and the result says so. */
  function declined(ready: Ready, decline: Extract<ReadAnswer, { kind: 'no' }>['decline'], placement: Placement | undefined, sayAtPlace: (says: string) => void): VizToolResult {
    const says = placement !== undefined ? said.declined(placement.target) : said.declinedWithNoPlace();
    if (ready.decline === undefined) {
      sayAtPlace(says);
      return refusedWith({ status: 'declined', says }, ASKED_DETAIL.declinedNowhere);
    }
    const answer = ready.decline(decline);
    // a call with no place for a no (it lands no commit, or its session has no door for one): nothing lands, and the no is recorded nowhere
    if (answer['reason'] === 'NOTHING_TO_APPROVE') {
      sayAtPlace(says);
      return refusedWith({ status: 'declined', says }, ASKED_DETAIL.declinedNowhere);
    }
    // a no the port could not read is no answer: nothing was recorded, and the call is still open
    if (answer['reason'] === 'PAYLOAD_INVALID') {
      const unread = said.notAnswered('unreadable', placement?.target);
      sayAtPlace(unread);
      return { ...answer, shown: { status: 'not-answered', says: unread } };
    }
    sayAtPlace(says);
    return { ...answer, shown: { status: 'declined', says } };
  }

  /**
   * The yes: the press is drawn and the call lands with the approval, as the port's own reader read it. The press is
   * drawn only while the port says the call would still land where it was prepared (`stale`, asked just before it);
   * a port with no `stale` cannot say, so the place is highlighted, not pressed. An act with no place on screen is
   * judged by the same `stale`, just before its land. A call with no place for a yes (the
   * port's `NOTHING_TO_APPROVE`: it lands no commit, or its session has no door for one) lands with none, and `says`
   * tells that the yes is recorded nowhere.
   */
  async function landTheYes(ready: Ready, approval: OnScreenApproval, placement: Placement | undefined, noPlace: Unplaced | undefined, signal: AbortSignal | undefined, look: boolean): Promise<VizToolResult> {
    let nowhere = false;
    const land = async (): Promise<VizToolResult> => {
      const answer = await ready.land({ approval });
      if (answer['reason'] !== 'NOTHING_TO_APPROVE') return answer;
      nowhere = true;
      return ready.land();
    };
    const told = (says: string): string => (nowhere ? `${says} ${said.yesRecordedNowhere()}` : says);
    const stale = ready.stale;
    if (placement === undefined) {
      // the session moved while the person was asked: the one rule of a placed act (its press is not drawn), so the
      // call is not landed and nothing is recorded, whether the act has a place on screen or none; the sentence keeps
      // why nothing was drawn (no place, or a look whose rows could not be lit). Asked before `land`, so a port that
      // has no place for the yes (`NOTHING_TO_APPROVE`) never lands the call plainly after a move.
      if (stale?.() === true) return refusedWith({ status: 'moved', says: said.sessionMovedWithNoPlace(noPlace!.words) }, ASKED_DETAIL.sessionMoved);
      const shown = shownWithNoPlace(noPlace!);
      const answer = await land();
      // with no `stale`, a yes with no place says the session was not checked too; the reason it had no place stays
      const unchecked = stale === undefined ? { ...(shown.reason === undefined ? { reason: 'cannot-tell-moved' as const } : {}), says: `${shown.says} ${said.sessionNotChecked()}` } : {};
      const ended = { ...shown, ...unchecked };
      return { ...answer, shown: { ...ended, says: told(ended.says) } };
    }
    const { target } = placement;
    const played = await pointer.play(stale !== undefined ? placement : { ...placement, gesture: 'point' }, land, {
      ...(signal !== undefined ? { signal } : {}),
      landOn,
      ...(stale !== undefined ? { stale: () => stale() } : {}),
    });
    if (played.status === 'moved' && played.says === said.sessionMoved(target, placement.rowIds)) return refusedWith({ status: 'moved', says: played.says }, ASKED_DETAIL.sessionMoved);
    const says = look ? lookSays(played.says, target) : played.says;
    if (!played.landed) return notLanded({ status: played.status, says }, look);
    // with no `stale`, every yes that landed says the session was not checked before the act was drawn
    const shown: AtAnEnd =
      stale !== undefined ? { status: played.status, says }
      : played.status === 'shown' && placement.rowIds === undefined ? { status: 'shown', reason: 'cannot-tell-moved', says: said.cannotTellMoved(target) }
      : { status: played.status, reason: 'cannot-tell-moved', says: `${says} ${said.sessionNotChecked()}` };
    return { ...(played.answer as VizToolResult), shown: { ...shown, says: told(shown.says) } };
  }

  /** Whether the host's other charts are lit for a look's rows, so every later path that does not light them turns them off. */
  let lit = false;
  /** Ask the host's `hover`, in the agent's voice (the rows are lit for its look), contained: `false` when it threw. */
  function hoverSafely(state: { readonly table: string; readonly ids: readonly string[] } | null): boolean {
    try {
      options.hover?.(state, 'agent');
      return true;
    } catch {
      return false;
    }
  }
  /** Light the rows a look names: `false` when the host's `hover` threw, and the look is then not shown. */
  function light(rows: { readonly table: string; readonly ids: readonly string[] }): boolean {
    // lit is set first: a `hover` that threw half way may have lit something, so the next path turns it off
    lit = true;
    return hoverSafely({ table: rows.table, ids: rows.ids });
  }
  /** Turn lit rows off, once. */
  function unlight(): void {
    if (!lit) return;
    lit = false;
    hoverSafely(null);
  }

  /**
   * Play what a tool that is not one dispatch shows, in order: each item but the last is pointed at, and nothing
   * lands with it; the last is played with the land, as an act is. A stop or a takeover before the last lands nothing.
   * With more than one item, `shown.items` says what happened to each, in order.
   */
  async function showAll(ready: Ready, shows: readonly VizShowing[], asked: Asked | undefined): Promise<VizToolResult> {
    const signal = options.signal?.();
    const items: ShownOnScreen[] = [];
    const each = (result: VizToolResult): VizToolResult => {
      const shown = result['shown'] as ShownOnScreen;
      // the items not reached: the call ended before them, and nothing was drawn for them
      while (items.length < shows.length) items.push({ status: shown.status, says: said.notReached() });
      return shows.length > 1 ? { ...result, shown: { ...shown, items } } : result;
    };
    for (const item of shows.slice(0, -1)) {
      if (!signal?.aborted) captions.start(recordedOf(item));
      const viewId = viewToReveal(item);
      if (await revealed(viewId, signal)) {
        const stopped: AtAnEnd = { status: 'stopped', says: said.stoppedRevealing(viewId!) };
        items.push(stopped);
        return each(notLanded(stopped));
      }
      const place = placementOf(recordedOf(item), views, conditionPanels);
      // an item with no place is not drawn, and says so: the next one is pointed at
      if (!place.placed) {
        items.push({ status: 'no-place', reason: place.reason, says: place.words });
        continue;
      }
      const played = await pointer.play({ ...place.placement, gesture: 'point' }, () => undefined, { ...(signal !== undefined ? { signal } : {}), landOn: LANDS_ON });
      const target = place.placement.target;
      if (played.status === 'stopped' || played.status === 'overtaken') {
        const ended: AtAnEnd = { status: played.status, says: played.status === 'stopped' ? said.pointStopped(target) : said.pointOvertaken(target) };
        items.push(ended);
        return each(notLanded(ended));
      }
      items.push({ status: played.status, says: played.says });
    }
    const last = shows[shows.length - 1]!;
    const rows = last.kind === 'look' ? last.rows : undefined;
    let result: VizToolResult;
    // a call already stopped lights nothing: it would only flash, then go dark with the stop
    if (rows !== undefined && signal?.aborted !== true && !light(rows)) {
      captions.start(recordedOf(last));
      // the host could not light the rows: the look is not shown, and the call goes on as an item with no place does
      result = asked !== undefined ? await askThenLand(ready, { placed: false, words: said.notLit() }, asked, signal, true) : await unplaced(ready, { status: 'no-place', says: said.notLit() }, true);
    } else {
      if (rows === undefined) unlight();
      result = await show(ready, recordedOf(last), viewToReveal(last), signal, last.kind === 'look', asked);
    }
    items.push(result['shown'] as ShownOnScreen);
    return each(result);
  }

  /**
   * Whether a call is asked: with `ask`, when EITHER says it may land something: the port (`approvable` is not
   * `false`: a call a host built by hand that does not say is asked), or what it shows (an act, or an item that is
   * not a look). It is not asked only when both say nothing lands: a read, a look.
   */
  const isAsked = (ready: Ready, act: DispatchAction | undefined, shows: readonly VizShowing[] | undefined): boolean =>
    ask !== undefined && (ready.approvable !== false || act !== undefined || shows?.some((item) => item.kind !== 'look') === true);

  /** A read lands as it is; an act is shown first, and so is what a tool that is not one dispatch shows. Each is read once, here, from what prepare handed out. */
  async function landOnScreen(...args: Parameters<typeof perform>): Promise<VizToolResult> {
    let answer: VizToolResult;
    try {
      answer = await perform(...args);
    } catch (error) {
      captions.clear();
      throw error;
    }
    // after the answer, outside its try: the caption follows the act's outcome and never changes it
    captions.finish(answer);
    return answer;
  }
  async function perform(ready: Ready, act: DispatchAction | undefined, shows: readonly VizShowing[] | undefined, looksAt: VizLooksAt | undefined): Promise<VizToolResult> {
    const asked: Asked | undefined = isAsked(ready, act, shows) ? { tool: ready.tool, ...(act !== undefined ? { act } : {}), ...(act === undefined && shows !== undefined ? { shows } : {}) } : undefined;
    if (act !== undefined) return show(ready, act, viewOf(act), options.signal?.(), false, asked);
    if (looksAt !== undefined && (shows === undefined || shows.length === 0)) {
      // a look at a whole view or column names no row: the rows a look at a mark lit go dark, as when a hover ends
      unlight();
      return show(ready, { looksAt }, looksAt.viewId, options.signal?.(), true, asked);
    }
    // a call that shows nothing (a proposed chart, an adopt) is asked with nothing drawn
    if (asked !== undefined && (shows === undefined || shows.length === 0)) return askThenLand(ready, { placed: false, words: said.nothingShown(), lands: true }, asked, options.signal?.(), false);
    if (shows === undefined || shows.length === 0) {
      // the end of a pointing turns the host's lit rows off
      if (ready.tool === 'hover') unlight();
      return ready.land();
    }
    try {
      const result = await showAll(ready, shows, asked);
      // a look whose land did not answer ok (not landed, or a refusal the land answered) leaves nothing lit
      if (result['ok'] !== true) unlight();
      return result;
    } catch (error) {
      unlight();
      throw error;
    }
  }

  return {
    ...(port.selectionHistory !== undefined ? { selectionHistory: port.selectionHistory } : {}),
    ...(port.pathEventPaging !== undefined ? { pathEventPaging: port.pathEventPaging } : {}),
    tools: () => port.tools(),
    async prepare(first: string | VizPrepared, args?: unknown, context?: VizToolCallContext): Promise<VizPrepared> {
      if (isHeld(first)) {
        // a call this `onScreen` handed out is that call: handed back as it is
        if (mine.has(first)) return first;
        // one another `onScreen` handed out is played by that one's pointer: this one cannot add its question to it
        if (isScreenCall(first)) return ask !== undefined ? WRAPPED_ELSEWHERE : first;
      }
      // a call the host already prepared on the port is wrapped as it is: never prepared again, the session never
      // asked twice. A call this one's own port prepared is wrapped as any other, even one another `onScreen` handed it
      const prepared = isHeld(first) ? first : await port.prepare(first, args, context);
      // a refusal (or a status this version does not know) is handed on as it is
      if (prepared.status !== 'ready') return prepared;
      // one call has one ask: a call whose inner port already asks is refused before anyone is asked
      if (ask !== undefined && ASKING.has(prepared)) return ASKED_TWICE;
      const asks = isAsked(prepared, prepared.act, prepared.shows);
      /** The one land this call was shown for: its answer, the approval it carried, and whether its play reached the port's own `land`. */
      let kept: { answer: Promise<VizToolResult>; readonly approval: StatedApproval; reached: boolean } | undefined;
      const { act, shows, looksAt } = prepared;
      // a prepared call takes its turn when it is landed, and is shown and landed once; it is frozen, as the port's
      // own is. What the host states at the land (who approved) is the port's to record and to answer for.
      // `stale` and `decline` are the port's own, handed on as they are.
      const wrapped: VizPrepared = Object.freeze({
        ...prepared,
        land: (landOptions?: VizLandOptions) => {
          const stated = readLandOptions(landOptions);
          // a statement the port cannot read is its refusal, before anything is shown. It is not kept: the call can
          // still be landed, and it is then shown once
          if (!stated.ok) return Promise.resolve(stated.refusal);
          // a call that is asked lands with the person's answer, the one source of the yes: an approval stated here too
          // is refused, and nothing is shown. A call that is not asked hands it to the port, as with no `ask`
          if (asks && stated.approval !== undefined) return Promise.resolve(ONE_SOURCE);
          const first = kept;
          if (first !== undefined) {
            // a repeat of the same call: the kept answer
            if (stated.approval === undefined || sameApproval(stated.approval, first.approval)) return first.answer;
            // an approval the kept land did not carry: the port's own answer, never this wrapper's, once the play has
            // ended. A play that never reached the port landed nothing, and its kept answer says so
            const ports = (): Promise<VizToolResult> => (first.reached ? prepared.land(landOptions) : first.answer);
            return first.answer.then(ports, ports);
          }
          const mine = { approval: stated.approval, reached: false, answer: undefined as unknown as Promise<VizToolResult> };
          // an asked call lands with the person's yes: what it hands this land replaces what was stated, which states no approval
          const reaching: Ready = { ...prepared, land: (asked?: VizLandOptions) => { mine.reached = true; return prepared.land(asked ?? landOptions); } };
          mine.answer = inTurn(() => landOnScreen(reaching, act, shows, looksAt));
          kept = mine;
          // the port had no place for the approval and landed nothing: its answer is not kept either, so the call can
          // still be landed with no approval
          mine.answer.then((answer) => { if (answer['reason'] === 'NOTHING_TO_APPROVE' && kept === mine) kept = undefined; }, () => undefined);
          return mine.answer;
        },
      });
      mine.add(wrapped);
      WRAPPED.add(wrapped);
      if (ask !== undefined || ASKING.has(prepared)) ASKING.add(wrapped);
      return wrapped;
    },
    // `call` is the same prepare and land, its turn taken when it arrives, so calls made together land in their order
    call(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizToolResult> {
      return inTurn(async () => {
        const prepared = await port.prepare(name, args, context);
        if (prepared.status === 'ready' && ask !== undefined && ASKING.has(prepared)) return (ASKED_TWICE as Extract<VizPrepared, { status: 'refused' }>).result;
        if (prepared.status === 'ready' && expired(prepared)) return refresh();
        if (prepared.status === 'ready') return landOnScreen(prepared, prepared.act, prepared.shows, prepared.looksAt);
        if (prepared.status === 'refused') { captions.finish(prepared.result); return prepared.result; }
        // a status this version does not know is not landed
        return { ok: false, reason: 'NOT_LANDED', detail: notLandedDetail(undefined) };
      });
    },
  };
}
