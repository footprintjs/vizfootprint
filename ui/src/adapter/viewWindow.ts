/**
 * A VIEW'S WINDOW, as the adapter reads it off the wire and sends it back.
 *
 * Reading: `views[].window` is kept only as the session serves it — `x` and / or
 * `y`, each two numbers or two strings — and `views[].windowNote` only when it is
 * text. A malformed window is DROPPED, never repaired: a chart that draws a
 * guessed range would claim a zoom nobody made; the whole range is the honest
 * picture of a window that cannot be read.
 *
 * Sending: a renderer's `navigate(viewState)` is the whole window the view
 * should show next (a channel it leaves out shows its whole range), so it is
 * sent as a `window` ask with `null` on each position channel the state does
 * not name. Any other channel it names rides as given, and the session refuses
 * it in words.
 */
import type { ViewWindow, WindowAsk } from 'vizfootprint/session';
import type { NavigateViewState } from '../contract/types.js';
import { own } from './linkedView.js';

const isBounds = (v: unknown): v is readonly [number, number] | readonly [string, string] =>
  Array.isArray(v) && v.length === 2 && ((typeof v[0] === 'number' && typeof v[1] === 'number') || (typeof v[0] === 'string' && typeof v[1] === 'string'));

/** `views[].window` and `views[].windowNote` off one wire row, each kept only when it is what the session serves. */
export function windowOf(row: unknown): { readonly window?: ViewWindow; readonly windowNote?: string } {
  const raw = own(row, 'window');
  const note = own(row, 'windowNote');
  const window: { x?: ViewWindow['x']; y?: ViewWindow['y'] } = {};
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const x = own(raw, 'x');
    const y = own(raw, 'y');
    if (isBounds(x)) window.x = x;
    if (isBounds(y)) window.y = y;
  }
  return {
    ...(Object.keys(window).length > 0 ? { window } : {}),
    ...(typeof note === 'string' ? { windowNote: note } : {}),
  };
}

/** A renderer's whole view state as the `window` a `navigate` asks for: a position channel it does not name shows its whole range. */
export function windowAskOf(viewState: NavigateViewState): WindowAsk {
  return { x: null, y: null, ...viewState } as WindowAsk;
}
