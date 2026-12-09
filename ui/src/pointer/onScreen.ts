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
 */
import { readLandOptions, type VizLandOptions, type VizPrepare, type VizPrepared, type VizShowing, type VizToolCallContext, type VizToolResult, type VizToolsPort } from 'vizfootprint/agent';
import type { DispatchAction } from 'vizfootprint/session';
import { oneAtATime } from './oneAtATime.js';
import { placementOf, type NoPlacementReason, type RecordedAct, type ViewLookup } from './placementOf.js';
import { LANDS_ON } from './play.js';
import type { LandingStatus, PlayStatus, Pointer, PointerTarget } from './types.js';
import { notLandedDetail, said } from './words.js';

export interface OnScreenOptions {
  /** The pointer that shows each act. */
  readonly pointer: Pointer;
  /** The host's lookup from a view id to the view on screen. */
  readonly views: ViewLookup;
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
}

/**
 * How an act was shown, as a tool result carries it under `shown`. `reason` is present when the act had no placement.
 * `items` is present when a call showed more than one item (`VizPrepared.shows`): what happened to each, in order;
 * `status` and `says` stay the call's own end.
 */
export interface ShownOnScreen {
  readonly status: PlayStatus;
  readonly says: string;
  readonly reason?: NoPlacementReason;
  readonly items?: readonly ShownOnScreen[];
}

type Ready = Extract<VizPrepared, { readonly status: 'ready' }>;

/** How long a reveal is awaited by default, in ms. */
const REVEAL_WITHIN = 5000;
/** The longest delay a host timer holds; a longer wait is no wait at all, so it is waited without a timer. */
const LONGEST_TIMER = 2 ** 31 - 1;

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

/** A call that did not land; a look's `detail` names a look, as its `says` does. */
const notLanded = (shown: ShownOnScreen, look = false): VizToolResult => ({ ok: false, reason: 'NOT_LANDED', detail: notLandedDetail(shown.status, look), shown });

/**
 * Bring a view on screen, best effort: `true` when the call was stopped first. The reveal is released when it
 * settles (or throws), when the stop comes, or when `within` ms pass, whichever is first. `signal` is not yet aborted.
 */
function bringOnScreen(reveal: (viewId: string) => void | Promise<void>, viewId: string, signal: AbortSignal | undefined, within: number): Promise<boolean> {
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

export function onScreen(port: VizToolsPort & VizPrepare, options: OnScreenOptions): VizToolsPort & VizPrepare {
  const { pointer, views } = options;
  const landOn = options.landOn ?? LANDS_ON;
  const revealWithin = options.revealWithin ?? REVEAL_WITHIN;
  const inTurn = oneAtATime();

  /** Bring a view on screen first, best effort: `true` when the call was stopped meanwhile. A call already stopped is not revealed. */
  const revealed = async (viewId: string | undefined, signal: AbortSignal | undefined): Promise<boolean> =>
    viewId !== undefined && options.reveal !== undefined && signal?.aborted !== true && await bringOnScreen(options.reveal, viewId, signal, revealWithin);

  /**
   * Show the act, and land it at the press. `act` is the frozen copy the port handed out at prepare. A look is a
   * look in every sentence: its stop names the look, not an act.
   */
  async function show(ready: Ready, act: RecordedAct, viewId: string | undefined, signal: AbortSignal | undefined, look = false): Promise<VizToolResult> {
    // a call stopped before it began is not revealed: the play below says it was stopped, at its place or with none
    if (await revealed(viewId, signal)) return notLanded({ status: 'stopped', says: said.stoppedRevealing(viewId!) }, look);
    const place = placementOf(act, views);
    if (!place.placed) {
      // nothing is drawn: the pointer shows an act at a place, and this act has none; the sentence rides in the result
      if (signal?.aborted === true) return notLanded({ status: 'stopped', says: look ? said.lookStoppedWithNoPlace() : said.stoppedWithNoPlace() }, look);
      return unplaced(ready, { status: 'no-place', reason: place.reason, says: place.words }, look);
    }
    const played = await pointer.play(place.placement, () => ready.land(), { ...(signal !== undefined ? { signal } : {}), landOn });
    const shown: ShownOnScreen = { status: played.status, says: look ? lookSays(played.says, place.placement.target) : played.says };
    // `answer` is what `ready.land()` answered: present, as `landed` is true
    return played.landed ? { ...(played.answer as VizToolResult), shown } : notLanded(shown, look);
  }

  /** An item that is not drawn lands as an act with no place does: when `landOn` holds `no-place`. */
  async function unplaced(ready: Ready, shown: ShownOnScreen, look = false): Promise<VizToolResult> {
    if (!landOn.includes('no-place')) return notLanded(shown, look);
    return { ...(await ready.land()), shown };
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
  async function showAll(ready: Ready, shows: readonly VizShowing[]): Promise<VizToolResult> {
    const signal = options.signal?.();
    const items: ShownOnScreen[] = [];
    const each = (result: VizToolResult): VizToolResult => {
      const shown = result['shown'] as ShownOnScreen;
      // the items not reached: the call ended before them, and nothing was drawn for them
      while (items.length < shows.length) items.push({ status: shown.status, says: said.notReached() });
      return shows.length > 1 ? { ...result, shown: { ...shown, items } } : result;
    };
    for (const item of shows.slice(0, -1)) {
      const viewId = viewToReveal(item);
      if (await revealed(viewId, signal)) {
        const stopped: ShownOnScreen = { status: 'stopped', says: said.stoppedRevealing(viewId!) };
        items.push(stopped);
        return each(notLanded(stopped));
      }
      const place = placementOf(recordedOf(item), views);
      // an item with no place is not drawn, and says so: the next one is pointed at
      if (!place.placed) {
        items.push({ status: 'no-place', reason: place.reason, says: place.words });
        continue;
      }
      const played = await pointer.play({ ...place.placement, gesture: 'point' }, () => undefined, { ...(signal !== undefined ? { signal } : {}), landOn: LANDS_ON });
      const target = place.placement.target;
      if (played.status === 'stopped' || played.status === 'overtaken') {
        const ended: ShownOnScreen = { status: played.status, says: played.status === 'stopped' ? said.pointStopped(target) : said.pointOvertaken(target) };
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
      // the host could not light the rows: the look is not shown, and the call goes on as an item with no place does
      result = await unplaced(ready, { status: 'no-place', says: said.notLit() }, true);
    } else {
      if (rows === undefined) unlight();
      result = await show(ready, recordedOf(last), viewToReveal(last), signal, last.kind === 'look');
    }
    items.push(result['shown'] as ShownOnScreen);
    return each(result);
  }

  /** A read lands as it is; an act is shown first, and so is what a tool that is not one dispatch shows. Each is read once, here, from what prepare handed out. */
  async function landOnScreen(ready: Ready, act: DispatchAction | undefined, shows: readonly VizShowing[] | undefined): Promise<VizToolResult> {
    if (act !== undefined) return show(ready, act, viewOf(act), options.signal?.());
    if (shows === undefined || shows.length === 0) {
      // the end of a pointing turns the host's lit rows off
      if (ready.tool === 'hover') unlight();
      return ready.land();
    }
    try {
      const result = await showAll(ready, shows);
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
    async prepare(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizPrepared> {
      const prepared = await port.prepare(name, args, context);
      // a refusal (or a status this version does not know) is handed on as it is
      if (prepared.status !== 'ready') return prepared;
      /** The one land this call was shown for: its answer, the approval it carried, and whether its play reached the port's own `land`. */
      let kept: { answer: Promise<VizToolResult>; readonly approval: StatedApproval; reached: boolean } | undefined;
      const { act, shows } = prepared;
      // a prepared call takes its turn when it is landed, and is shown and landed once; it is frozen, as the port's
      // own is. What the host states at the land (who approved) is the port's to record and to answer for.
      // `stale` and `decline` are the port's own, handed on as they are.
      return Object.freeze({
        ...prepared,
        land: (options?: VizLandOptions) => {
          const stated = readLandOptions(options);
          // a statement the port cannot read is its refusal, before anything is shown. It is not kept: the call can
          // still be landed, and it is then shown once
          if (!stated.ok) return Promise.resolve(stated.refusal);
          const first = kept;
          if (first !== undefined) {
            // a repeat of the same call: the kept answer
            if (stated.approval === undefined || sameApproval(stated.approval, first.approval)) return first.answer;
            // an approval the kept land did not carry: the port's own answer, never this wrapper's, once the play has
            // ended. A play that never reached the port landed nothing, and its kept answer says so
            const ports = (): Promise<VizToolResult> => (first.reached ? prepared.land(options) : first.answer);
            return first.answer.then(ports, ports);
          }
          const mine = { approval: stated.approval, reached: false, answer: undefined as unknown as Promise<VizToolResult> };
          const reaching: Ready = { ...prepared, land: () => { mine.reached = true; return prepared.land(options); } };
          mine.answer = inTurn(() => landOnScreen(reaching, act, shows));
          kept = mine;
          // the port had no place for the approval and landed nothing: its answer is not kept either, so the call can
          // still be landed with no approval
          mine.answer.then((answer) => { if (answer['reason'] === 'NOTHING_TO_APPROVE' && kept === mine) kept = undefined; }, () => undefined);
          return mine.answer;
        },
      });
    },
    // `call` is the same prepare and land, its turn taken when it arrives, so calls made together land in their order
    call(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizToolResult> {
      return inTurn(async () => {
        const prepared = await port.prepare(name, args, context);
        if (prepared.status === 'ready') return landOnScreen(prepared, prepared.act, prepared.shows);
        if (prepared.status === 'refused') return prepared.result;
        // a status this version does not know is not landed
        return { ok: false, reason: 'NOT_LANDED', detail: notLandedDetail(undefined) };
      });
    },
  };
}
