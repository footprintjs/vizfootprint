/**
 * A plain view's window, handed to its chart: the window to draw (`RenderState.window`) and the door a
 * gesture or the reset control records the next one through (`RendererCallbacks.navigate`). A layer of a
 * frame has no window of its own, so it gets neither.
 */
import type { ChartWindow } from '../charts/window/index.js';
import type { MarkDraw } from './markDraw.js';
import type { NavigateViewState } from './types.js';

export function windowProps(d: MarkDraw): { readonly window?: ChartWindow; readonly onWindow?: (window: ChartWindow) => void } {
  if (d.layerId !== undefined) return {};
  return {
    ...(d.window === undefined ? {} : { window: d.window }),
    // the whole window the view shows next, one entry per channel that has one: a channel left out shows its whole range
    onWindow: (window) => d.callbacks.navigate({ ...window } as NavigateViewState),
  };
}
