/**
 * WHICH CHANNELS A RENDERER CAN DRAW A WINDOW ON, read from its `canPanZoom` (`./types.ts`): `true` is
 * x and y, `{ x?, y? }` the channels named true, `false` none. One reader, for `bindRenderer`'s navigate
 * guard and the conformance kit's navigate arm.
 */
import type { RendererCapabilities } from './types.js';

export type PanZoomChannel = 'x' | 'y';

/** The position channels a renderer declares it can draw a window on, x first. */
export function panZoomChannels(canPanZoom: RendererCapabilities['canPanZoom']): readonly PanZoomChannel[] {
  if (canPanZoom === true) return ['x', 'y'];
  if (canPanZoom === false || canPanZoom === null || typeof canPanZoom !== 'object') return [];
  return (['x', 'y'] as const).filter((channel) => canPanZoom[channel] === true);
}

/** The position channels a view state names that the renderer does not declare (other keys are the session's to judge). */
export function undeclaredChannels(canPanZoom: RendererCapabilities['canPanZoom'], viewState: object): readonly PanZoomChannel[] {
  const declared = panZoomChannels(canPanZoom);
  return (['x', 'y'] as const).filter((channel) => Object.prototype.hasOwnProperty.call(viewState, channel) && !declared.includes(channel));
}
