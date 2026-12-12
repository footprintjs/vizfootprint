import type { VizPrepare, VizPrepared, VizToolResult, VizToolsPort } from 'vizfootprint/agent';
import { bringOnScreen, isScreenCall, screenPort, type OnScreenOptions } from './onScreen.js';
import { screenId } from './screenId.js';

/** Trusted host input. Always bind the original typed cell or the two visible axis bounds. */
export type VizChartAction = { readonly viewId: string; readonly field: string } & (
  | { readonly kind: 'hover'; readonly value: string | number | boolean }
  | { readonly kind: 'select'; readonly value: string | number | boolean; readonly intent: string; readonly asOf?: string }
  | { readonly kind: 'brush'; readonly range: readonly [number, number] | readonly [string, string]; readonly intent: string; readonly asOf?: string }
);

export interface VizChartActionsOptions extends Omit<OnScreenOptions, 'landOn' | 'signal' | 'ask' | 'conditionPanels'> {
  /** Identifies this viewer, grant, data and visible bindings. Return null to withhold access. */
  readonly revision: () => string | null;
  /** Abort on a change of viewer or scope, on cancellation and on unmount. */
  readonly signal: AbortSignal;
  /** A human confirms every selection and interval. */
  readonly ask: NonNullable<OnScreenOptions['ask']>;
}

type Offer = { readonly ok: true; readonly ticket: string } | { readonly ok: false; readonly reason: string };
export interface VizChartActions {
  /** Host only. Prepare one allowed target against the current session. */
  offer(action: VizChartAction): Promise<Offer>;
  /** The only input needed from the assistant is a ticket from this instance. Consumed even on a decline. */
  perform(ticket: string): Promise<VizToolResult>;
  /** Clear the agent's linked highlight, preserving the viewer's own hover. */
  clearHover(): void;
}

type Ready = Extract<VizPrepared, { status: 'ready' }>;
const refused = (reason: string) => ({ ok: false as const, reason });

/** Bind only the actions a host offers. Keep placement, gestures, approvals and history on the native port. */
export function createVizChartActions(port: VizToolsPort & VizPrepare, options: VizChartActionsOptions): VizChartActions {
  const { signal, revision, ask, hover } = options;
  if (typeof ask !== 'function') throw new TypeError('Provide a viewer approval handler');
  const pending = new Map<string, { viewId: string; action: Ready }>();
  let lit = false;
  function clearHover() {
    if (!lit) return;
    lit = false;
    try {
      hover!(null, 'agent');
    } catch {
      // A host removing a highlight may already have unmounted.
    }
  }
  signal.addEventListener('abort', () => { pending.clear(); clearHover(); }, { once: true });
  // Consume in the existing screen queue, before revealing a target or asking the viewer.
  const screen = screenPort({
    ...port,
    async prepare(ticket) {
      const item = pending.get(ticket);
      pending.delete(ticket);
      if (!item) return { status: 'refused', result: refused('unknown_ticket') };
      const { viewId, action } = item;
      const moved = { status: 'refused' as const, result: refused('refresh_context') };
      if (action.stale!()) return moved;
      // Reveal before the screen port can light linked rows or start a caption.
      clearHover();
      if (options.reveal) {
        if (action.stale!()) return moved;
        await bringOnScreen(options.reveal, viewId, signal, options.revealWithin);
      }
      return action.stale!() ? moved : action;
    },
  }, {
    ...options, ask, reveal: undefined, signal: () => signal, landOn: ['pressed', 'shown'],
    hover(state, actor) {
      if (state === null) return clearHover();
      if (hover && !signal.aborted) {
        lit = true;
        hover(state, actor);
      }
    },
  }, true);

  async function offer(action: VizChartAction): Promise<Offer> {
    const stamp = revision();
    if (typeof stamp !== 'string' || !stamp || signal.aborted) return refused('unavailable');
    const { viewId, field, kind } = action;
    if (!viewId || !field) return refused('invalid_target');
    let ready: VizPrepared;
    if (kind === 'hover' || kind === 'select') {
      const { value } = action;
      if (typeof value !== 'string' && typeof value !== 'boolean' && !Number.isFinite(value)) return refused('invalid_target');
      ready = kind === 'hover'
        ? await port.prepare('viz.hover', { viewId, field, value })
        : await port.prepare('viz.dispatch', { viewId, field, verb: 'select', value, intent: action.intent, asOf: action.asOf });
    } else if (kind === 'brush') {
      const { range } = action;
      if (!Array.isArray(range) || range.length !== 2) return refused('invalid_target');
      const a = range[0], b = range[1];
      if (typeof a !== typeof b || !(typeof a === 'string' || (Number.isFinite(a) && Number.isFinite(b)))) return refused('invalid_target');
      ready = await port.prepare('viz.dispatch', { viewId, field, verb: 'filter', range: [a, b], intent: action.intent, asOf: action.asOf });
    } else return refused('unsupported_action');
    if (ready.status === 'refused') return refused('unavailable');
    const read = kind === 'hover';
    if (isScreenCall(ready) || !ready.stale || !ready.decline || ready.approvable !== (read ? false : true)) return refused('unsupported_port');
    const stale = () => signal.aborted || revision() !== stamp || ready.stale!();
    if (stale()) return refused('refresh_context');
    if (pending.size >= 24) {
      for (const [key, item] of pending) if (item.action.stale!()) pending.delete(key);
      if (pending.size >= 24) return refused('too_many_offers');
      if (stale()) return refused('refresh_context');
    }
    const ticket = screenId();
    const bound: Ready = {
      ...ready, stale,
      decline: answer => stale() ? refused('refresh_context') : ready.decline!(answer),
      // Never let the general port retry a change without a recorded approval.
      land: async approval => {
        if (stale()) return refused('refresh_context');
        if (!read && !approval?.approval) return refused('approval_required');
        const result = await ready.land(approval);
        return read && stale() ? refused('refresh_context') : result;
      },
    };
    pending.set(ticket, { viewId, action: bound });
    return { ok: true, ticket };
  }

  return { offer, perform: ticket => screen.call(ticket), clearHover };
}
