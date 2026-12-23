import type { VizPrepared, VizHeldRefusal, VizShowing, VizToolResult } from 'vizfootprint/agent';
import { ASKED_DETAIL, said, notLandedDetail } from '../words.js';
import type { DispatchAction } from 'vizfootprint/session';
import type { PointerTarget } from '../types.js';
import type { RecordedAct, ViewLookup } from '../placementOf.js';
import { nodesOfWalk } from '../actPlaces/walk.js';
import type { Unplaced, ShownOnScreen, AtAnEnd } from './contract.js';

/** How long a reveal is awaited by default, in ms. */
export const REVEAL_WITHIN = 5000;

/**
 * Every prepared call any `onScreen` handed out, played by that one's pointer when it lands. Each `onScreen` keeps its
 * own as well: one handed back to the `onScreen` that wrapped it is that call; one another `onScreen` wrapped is
 * handed back as it is by an `onScreen` with no `ask`, and refused by one with an `ask` (it cannot add its question to
 * a call another pointer plays).
 */
export const WRAPPED = new WeakSet<object>();

/** A ticket must never wrap a call which already owns a pointer or an approval handler. */
export function isScreenCall(call: VizPrepared): boolean {
  return WRAPPED.has(call);
}

/** Every prepared call that has an ask: one an `onScreen` with `ask` handed out, or one an `onScreen` wrapped over such a call. */
export const ASKING = new WeakSet<object>();

/** An approval stated at `land` beside `ask`: one source of the yes. */
export const ONE_SOURCE: VizHeldRefusal = Object.freeze({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.oneSource });

/** A call whose inner port already asks, reaching an `onScreen` with `ask`: refused before anyone is asked. */
export const ASKED_TWICE: VizPrepared = Object.freeze({ status: 'refused', result: Object.freeze({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.askedTwice }) });

/** A held call another `onScreen` wrapped, handed to one with `ask`: refused, nothing done. */
export const WRAPPED_ELSEWHERE: VizPrepared = Object.freeze({ status: 'refused', result: Object.freeze({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.wrappedElsewhere }) });

/** Whether `first` is a call the host already prepared (a `ready` or a `refused` one), not a tool name. */
export const isHeld = (first: unknown): first is VizPrepared =>
  first !== null && typeof first === 'object' && ((first as { readonly status?: unknown }).status === 'ready' || (first as { readonly status?: unknown }).status === 'refused');

/** The view an act is shown on, if it names one: for a walk the view that draws its nodes, where the edges' view says which. */
export function viewOf(act: DispatchAction, views: ViewLookup): string | undefined {
  const viewId = (act as { readonly viewId?: unknown }).viewId;
  return typeof viewId === 'string' ? nodesOfWalk(act, views)?.viewId ?? viewId : undefined;
}

/** How a look's play ended, in a look's own words where the pointer's sentence names an act that lands; any other sentence (a dispose, no place) is already true of a look. */
export function lookSays(says: string, target: PointerTarget): string {
  if (says === said.stopped(target)) return said.lookStopped(target);
  if (says === said.overtaken(target)) return said.lookOvertaken(target);
  return says;
}

/** The view a shown item brings on screen: the view an act is shown on or a look names (for the focus note of an arrangement, the view it brings to the front); none for a step. */
export function viewToReveal(item: VizShowing, views: ViewLookup): string | undefined {
  if (item.kind === 'look') return item.viewId;
  if (item.kind === 'step') return undefined;
  const viewId = viewOf(item.act, views);
  if (viewId === undefined || !viewId.startsWith('layout:')) return viewId;
  const note = item.act as { readonly field?: unknown; readonly value?: unknown };
  return note.field === 'focus' && typeof note.value === 'string' ? note.value : undefined;
}

/** A shown item as the pointer places it. */
export function recordedOf(item: VizShowing): RecordedAct {
  if (item.kind === 'act') return item.act;
  if (item.kind === 'look') return { look: { viewId: item.viewId, field: item.field, value: item.value } };
  return item.direction === 'to' ? { seek: item.to } : { step: item.direction };
}

/** How an item with no place is shown: not drawn, with the reason and the words. */
export const shownWithNoPlace = (item: Unplaced): ShownOnScreen & { readonly status: 'no-place' } => ({ status: 'no-place', ...(item.reason !== undefined ? { reason: item.reason } : {}), says: item.words });

/** A call that did not land, with the sentence why. */
export const refusedWith = (shown: ShownOnScreen, detail: string): VizToolResult => ({ ok: false, reason: 'NOT_LANDED', detail, shown });
/** A call that did not land at one of the pointer's ends; a look's `detail` names a look, as its `says` does. */
export const notLanded = (shown: AtAnEnd, look = false): VizToolResult => refusedWith(shown, notLandedDetail(shown.status, look));
