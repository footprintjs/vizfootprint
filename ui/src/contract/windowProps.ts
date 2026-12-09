/**
 * A plain view's window, handed to its chart: the window to draw (`RenderState.window`), why a recorded
 * one is not applied (`RenderState.windowNote`), and the door a person's zoom and the reset control record
 * the next one through (`RendererCallbacks.navigate`). What the host's `navigate` answers goes back to the
 * chart: a promise holds the picture of a gesture until it settles. A layer of a frame has no window of its
 * own, so it gets none.
 */
import type { ChartWindow } from '../charts/window/index.js';
import type { MarkDraw } from './markDraw.js';
import type { NavigateViewState } from './types.js';

export function windowProps(d: MarkDraw): { readonly window?: ChartWindow; readonly windowNote?: string; readonly onWindow?: (window: ChartWindow) => unknown } {
  if (d.layerId !== undefined) return {};
  return {
    ...(d.window === undefined ? {} : { window: d.window }),
    ...(d.windowNote === undefined ? {} : { windowNote: d.windowNote }),
    // the whole window the view is asked to show next, one entry per channel that has one: a channel left out shows its whole range
    onWindow: (window) => d.callbacks.navigate({ ...window } as NavigateViewState),
  };
}
