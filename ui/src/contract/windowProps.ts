/**
 * A plain view's window, handed to its chart: the window to draw (`RenderState.window`), why a recorded
 * one is not applied (`RenderState.windowNote`), and the door the reset control records the next one
 * through (`RendererCallbacks.navigate`). A layer of a frame has no window of its own, so it gets none.
 */
import type { ChartWindow } from '../charts/window/index.js';
import type { MarkDraw } from './markDraw.js';
import type { NavigateViewState } from './types.js';

export function windowProps(d: MarkDraw): { readonly window?: ChartWindow; readonly windowNote?: string; readonly onWindow?: (window: ChartWindow) => void } {
  if (d.layerId !== undefined) return {};
  return {
    ...(d.window === undefined ? {} : { window: d.window }),
    ...(d.windowNote === undefined ? {} : { windowNote: d.windowNote }),
    // the whole window the view is asked to show next, one entry per channel that has one: a channel left out shows its whole range
    onWindow: (window) => d.callbacks.navigate({ ...window } as NavigateViewState),
  };
}
