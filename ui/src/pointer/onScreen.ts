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
import type { VizPrepare, VizPrepared, VizToolCallContext, VizToolResult, VizToolsPort } from 'vizfootprint/agent';
import type { DispatchAction } from 'vizfootprint/session';
import { oneAtATime } from './oneAtATime.js';
import { placementOf, type NoPlacementReason, type ViewLookup } from './placementOf.js';
import { LANDS_ON } from './play.js';
import type { LandingStatus, PlayStatus, Pointer } from './types.js';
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
}

/** How an act was shown, as a tool result carries it under `shown`. `reason` is present when the act had no placement. */
export interface ShownOnScreen {
  readonly status: PlayStatus;
  readonly says: string;
  readonly reason?: NoPlacementReason;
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

const notLanded = (shown: ShownOnScreen): VizToolResult => ({ ok: false, reason: 'NOT_LANDED', detail: notLandedDetail(shown.status), shown });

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

export function onScreen(port: VizToolsPort & VizPrepare, options: OnScreenOptions): VizToolsPort & VizPrepare {
  const { pointer, views } = options;
  const landOn = options.landOn ?? LANDS_ON;
  const revealWithin = options.revealWithin ?? REVEAL_WITHIN;
  const inTurn = oneAtATime();

  /** Show the act, and land it at the press. `act` is the frozen copy the port handed out at prepare. */
  async function show(ready: Ready, act: DispatchAction): Promise<VizToolResult> {
    const signal = options.signal?.();
    const viewId = viewOf(act);
    // a call stopped before it began is not revealed: the play below says it was stopped, at its place or with none
    if (viewId !== undefined && options.reveal !== undefined && signal?.aborted !== true && await bringOnScreen(options.reveal, viewId, signal, revealWithin)) {
      return notLanded({ status: 'stopped', says: said.stoppedRevealing(viewId) });
    }
    const place = placementOf(act, views);
    if (!place.placed) {
      // nothing is drawn: the pointer shows an act at a place, and this act has none; the sentence rides in the result
      if (signal?.aborted === true) return notLanded({ status: 'stopped', says: said.stoppedWithNoPlace() });
      const shown: ShownOnScreen = { status: 'no-place', reason: place.reason, says: place.words };
      if (!landOn.includes('no-place')) return notLanded(shown);
      return { ...(await ready.land()), shown };
    }
    const played = await pointer.play(place.placement, () => ready.land(), { ...(signal !== undefined ? { signal } : {}), landOn });
    const shown: ShownOnScreen = { status: played.status, says: played.says };
    // `answer` is what `ready.land()` answered: present, as `landed` is true
    return played.landed ? { ...(played.answer as VizToolResult), shown } : notLanded(shown);
  }

  /** A read lands as it is; an act is shown first. The act is read once, here, from what prepare handed out. */
  const landOnScreen = (ready: Ready, act: DispatchAction | undefined): Promise<VizToolResult> => (act === undefined ? ready.land() : show(ready, act));

  return {
    ...(port.selectionHistory !== undefined ? { selectionHistory: port.selectionHistory } : {}),
    ...(port.pathEventPaging !== undefined ? { pathEventPaging: port.pathEventPaging } : {}),
    tools: () => port.tools(),
    async prepare(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizPrepared> {
      const prepared = await port.prepare(name, args, context);
      // a refusal (or a status this version does not know) is handed on as it is
      if (prepared.status !== 'ready') return prepared;
      let landed: Promise<VizToolResult> | undefined;
      const act = prepared.act;
      // a prepared call takes its turn when it is landed, and lands once; it is frozen, as the port's own is
      return Object.freeze({ ...prepared, land: () => (landed ??= inTurn(() => landOnScreen(prepared, act))) });
    },
    // `call` is the same prepare and land, its turn taken when it arrives, so calls made together land in their order
    call(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizToolResult> {
      return inTurn(async () => {
        const prepared = await port.prepare(name, args, context);
        if (prepared.status === 'ready') return landOnScreen(prepared, prepared.act);
        if (prepared.status === 'refused') return prepared.result;
        // a status this version does not know is not landed
        return { ok: false, reason: 'NOT_LANDED', detail: notLandedDetail(undefined) };
      });
    },
  };
}
