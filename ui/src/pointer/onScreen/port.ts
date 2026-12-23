import {
  type VizToolsPort, type VizPrepare, type VizToolResult, type VizShowing, type VizLooksAt,
  type VizPrepared, type VizToolCallContext, type VizLandOptions, readLandOptions,
} from 'vizfootprint/agent';
import type { OnScreenOptions, OnScreenPort, Ready, Asked, AtAnEnd, Unplaced, ShownOnScreen } from './contract.js';
import { createCaptions } from '../captions.js';
import { LANDS_ON } from '../play.js';
import {
  REVEAL_WITHIN, notLanded, lookSays, shownWithNoPlace, refusedWith, recordedOf,
  viewToReveal, viewOf, isHeld, isScreenCall, WRAPPED_ELSEWHERE, ASKING, ASKED_TWICE,
  ONE_SOURCE, WRAPPED,
} from './checks.js';
import { oneAtATime } from '../oneAtATime.js';
import { bringOnScreen, type StatedApproval, sameApproval } from './reveal.js';
import { type RecordedAct, placementOf, type PlacementAnswer } from '../placementOf.js';
import { said, ASKED_DETAIL, notLandedDetail } from '../words.js';
import { type ReadAnswer, askFor, type OnScreenApproval } from '../ask.js';
import type { WaitResult, Placement } from '../types.js';
import type { DispatchAction } from 'vizfootprint/session';

/** Tickets also check freshness for a read-only hover and before opening a prompt. */
export function screenPort(port: VizToolsPort & VizPrepare, options: OnScreenOptions, ticketed: boolean): OnScreenPort {
  const { pointer, views, ask, conditionPanels } = options;
  const expired = (ready: Ready) => ticketed && ready.stale!();
  const refresh = () => ({ ok: false, reason: 'refresh_context', shown: { status: 'stopped', says: 'Refresh the chart before showing this action.' } });
  const captions = createCaptions(
    options.captions === false ? undefined : options.captions ?? pointer.caption,
    options.stepCount, options.captionWording,
  );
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
      const viewId = viewToReveal(item, views);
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
      result = await show(ready, recordedOf(last), viewToReveal(last, views), signal, last.kind === 'look', asked);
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
    if (act !== undefined) return show(ready, act, viewOf(act, views), options.signal?.(), false, asked);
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
