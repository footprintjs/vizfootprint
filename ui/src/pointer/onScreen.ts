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
 */
import type { VizPrepared, VizToolCallContext, VizToolResult, VizToolsPort } from 'vizfootprint/agent';
import type { DispatchAction } from 'vizfootprint/session';
import { oneAtATime } from './oneAtATime.js';
import { placementOf, type NoPlacementReason, type ViewLookup } from './placementOf.js';
import { LANDS_ON } from './play.js';
import type { LandingStatus, PlayStatus, Pointer } from './types.js';
import { said } from './words.js';

export interface OnScreenOptions {
  /** The pointer that shows each act. */
  readonly pointer: Pointer;
  /** The host's lookup from a view id to the view on screen. */
  readonly views: ViewLookup;
  /** The host brings a view on screen (opens its tab, scrolls to it). Awaited before the place is asked. */
  readonly reveal?: (viewId: string) => void | Promise<void>;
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

/** The view an act names, if it names one. */
function viewOf(act: DispatchAction): string | undefined {
  const viewId = (act as { readonly viewId?: unknown }).viewId;
  return typeof viewId === 'string' ? viewId : undefined;
}

const notLanded = (shown: ShownOnScreen): VizToolResult => ({ ok: false, reason: 'NOT_LANDED', shown });

export function onScreen(port: VizToolsPort, options: OnScreenOptions): VizToolsPort {
  const { pointer, views } = options;
  const landOn = options.landOn ?? LANDS_ON;
  const inTurn = oneAtATime();

  /** Show the act, and land it at the press. */
  async function show(ready: Ready, act: DispatchAction): Promise<VizToolResult> {
    const signal = options.signal?.();
    const viewId = viewOf(act);
    if (viewId !== undefined && options.reveal !== undefined) {
      try {
        await options.reveal(viewId);
      } catch {
        // the host could not bring the view on screen: the place is asked anyway, and the play says what it found
      }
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
    return played.landed ? { ...played.answer!, shown } : notLanded(shown);
  }

  /** A read lands as it is; an act is shown first. */
  const landOnScreen = (ready: Ready): Promise<VizToolResult> => (ready.act === undefined ? ready.land() : show(ready, ready.act));

  return {
    ...(port.selectionHistory !== undefined ? { selectionHistory: port.selectionHistory } : {}),
    ...(port.pathEventPaging !== undefined ? { pathEventPaging: port.pathEventPaging } : {}),
    tools: () => port.tools(),
    async prepare(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizPrepared> {
      const prepared = await port.prepare(name, args, context);
      // a refusal (or a status this version does not know) is handed on as it is
      if (prepared.status !== 'ready') return prepared;
      let landed: Promise<VizToolResult> | undefined;
      // a prepared call takes its turn when it is landed, and lands once
      return { ...prepared, land: () => (landed ??= inTurn(() => landOnScreen(prepared))) };
    },
    // `call` is the same prepare and land, its turn taken when it arrives, so calls made together land in their order
    call(name: string, args?: unknown, context?: VizToolCallContext): Promise<VizToolResult> {
      return inTurn(async () => {
        const prepared = await port.prepare(name, args, context);
        if (prepared.status === 'ready') return landOnScreen(prepared);
        if (prepared.status === 'refused') return prepared.result;
        // a status this version does not know is not landed
        return { ok: false, reason: 'NOT_LANDED' };
      });
    },
  };
}
